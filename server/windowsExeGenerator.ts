import fs from 'node:fs';
import path from 'node:path';
import {
  clampCrosshairConfig,
  hexToRgb,
  type CrosshairConfig,
} from '../src/utils/crosshair.ts';
import {
  buildPe64Executable,
  utf16leNull,
  X64Assembler,
} from './peBuilder.ts';

const DEFAULT_ICON_PATH = path.resolve(
  process.cwd(),
  'server',
  'assets',
  'sapekas-icon.ico'
);

let cachedIcoBuffer: Buffer | null | undefined;

function loadMascotIcon(): Buffer | null {
  if (cachedIcoBuffer !== undefined) return cachedIcoBuffer;
  try {
    if (fs.existsSync(DEFAULT_ICON_PATH)) {
      cachedIcoBuffer = fs.readFileSync(DEFAULT_ICON_PATH);
      return cachedIcoBuffer;
    }
  } catch {
    // Fall back gracefully if icon file is unavailable
  }
  cachedIcoBuffer = null;
  return null;
}

const WINDOWS_APP_MANIFEST = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<assembly xmlns="urn:schemas-microsoft-com:asm.v1" manifestVersion="1.0">
  <assemblyIdentity version="2.0.0.0" processorArchitecture="amd64" name="Sapekas.Optimizer.Desktop" type="win32"/>
  <description>Sapekas Optimizer</description>
  <trustInfo xmlns="urn:schemas-microsoft-com:asm.v3">
    <security>
      <requestedPrivileges>
        <requestedExecutionLevel level="asInvoker" uiAccess="false"/>
      </requestedPrivileges>
    </security>
  </trustInfo>
  <compatibility xmlns="urn:schemas-microsoft-com:compatibility.v1">
    <application>
      <supportedOS Id="{8e0f7a12-bfb3-4fe8-b9a5-48fd50a15a9a}"/>
    </application>
  </compatibility>
  <application xmlns="urn:schemas-microsoft-com:asm.v3">
    <windowsSettings>
      <dpiAware xmlns="http://schemas.microsoft.com/SMI/2005/WindowsSettings">true/pm</dpiAware>
      <dpiAwareness xmlns="http://schemas.microsoft.com/SMI/2016/WindowsSettings">PerMonitorV2, PerMonitor</dpiAwareness>
    </windowsSettings>
  </application>
</assembly>`;

/**
 * Strictly validates a panel URL before embedding it inside a Windows executable.
 * Blocks quotes, whitespace, `%` (Windows env expansion), shell metacharacters,
 * and non-http(s) schemes.
 */
export function validateExecutablePanelUrl(
  rawUrl: string,
  fallback = 'http://localhost:3000'
): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed || trimmed.length > 240) return fallback;
  if (/[\s"'%<>\\|&;$`\x00-\x1f\x7f]/.test(trimmed)) {
    return fallback;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return fallback;
    }
    const cleanPath =
      parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/, '');
    const normalized = `${parsed.origin}${cleanPath}`;
    if (normalized.length > 240 || /[\s"'%<>\\|&;$`]/.test(normalized)) {
      return fallback;
    }
    return normalized;
  } catch {
    return fallback;
  }
}

const NATIVE_EXE_TEMPLATE_PATH = path.resolve(
  process.cwd(),
  'server',
  'assets',
  'SapekasOptimizerNative.exe'
);

const NATIVE_CONFIG_MAGIC = Buffer.alloc(32);
Buffer.from('SAPEKAS_NATIVE_CONFIG_V4', 'ascii').copy(NATIVE_CONFIG_MAGIC, 0);
const PANEL_URL_SLOT_BYTES = 512 * 2; // wchar_t panelUrl[512] in UTF-16LE

/**
 * Produces a standalone, single-file, 64-bit Windows WebView2 native GUI executable
 * (`SapekasOptimizer.exe`) with:
 * - Own native window (`SapekasOptimizer`) + custom purple mascot icon (zero external browser)
 * - Embedded offline SPA bundle served locally on 127.0.0.1 (opens UI immediately even offline)
 * - Zero server secrets inside the binary; validates License Keys online against the backend URL
 * - Integrated TopMost click-through GDI+ Crosshair overlay + global hotkey
 * - Integrated native Windows optimization engine + UAC elevation + Registry backup/restore
 */
export function buildSapekasOptimizerExe(rawBackendUrl: string): Buffer {
  const backendUrl = validateExecutablePanelUrl(rawBackendUrl);
  if (!fs.existsSync(NATIVE_EXE_TEMPLATE_PATH)) {
    throw new Error(
      `Native WebView2 template not found at ${NATIVE_EXE_TEMPLATE_PATH}`
    );
  }

  const exeBuffer = Buffer.from(fs.readFileSync(NATIVE_EXE_TEMPLATE_PATH));
  const magicOffset = exeBuffer.indexOf(NATIVE_CONFIG_MAGIC);
  if (
    magicOffset < 0 ||
    magicOffset + NATIVE_CONFIG_MAGIC.length + PANEL_URL_SLOT_BYTES > exeBuffer.length
  ) {
    throw new Error('Invalid SapekasOptimizerNative.exe config marker.');
  }

  const urlOffset = magicOffset + NATIVE_CONFIG_MAGIC.length;
  exeBuffer.fill(0, urlOffset, urlOffset + PANEL_URL_SLOT_BYTES);
  const urlUtf16 = Buffer.from(backendUrl, 'utf16le');
  urlUtf16.copy(
    exeBuffer,
    urlOffset,
    0,
    Math.min(urlUtf16.length, PANEL_URL_SLOT_BYTES - 2)
  );

  return exeBuffer;
}

// ---------------------------------------------------------------------------
// Native Always-On-Top Transparent Click-Through Crosshair Overlay (.exe)
// ---------------------------------------------------------------------------

export interface GdiDrawCommand {
  /** 1 = FillRect, 2 = Filled Ellipse, 3 = Line, 4 = Hollow Ellipse */
  type: 1 | 2 | 3 | 4;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** Win32 COLORREF (0x00BBGGRR) */
  colorref: number;
  width: number;
}

const OVERLAY_BOX_SIZE = 180;
const COLORKEY_BGR = 0x00010203; // RGB(3, 2, 1) — never collides with crosshair colors or #000000 outline
const BLACK_OUTLINE_BGR = 0x00000000;

export function hexToWin32ColorRef(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  // Prevent accidental colorkey match
  if (r === 3 && g === 2 && b === 1) return 0x00010204;
  return ((b & 0xff) << 16) | ((g & 0xff) << 8) | (r & 0xff);
}

/**
 * Converts a CrosshairConfig into a deterministic list of Win32 GDI primitives
 * centered inside the 180x180 overlay window (outline drawn first, foreground on top).
 */
export function buildCrosshairGdiCommands(rawConfig: Partial<CrosshairConfig>): GdiDrawCommand[] {
  const cfg = clampCrosshairConfig(rawConfig);
  const cx = Math.floor(OVERLAY_BOX_SIZE / 2);
  const cy = Math.floor(OVERLAY_BOX_SIZE / 2);
  const fg = hexToWin32ColorRef(cfg.color);
  const t = cfg.thickness;
  const halfT = Math.floor(t / 2);
  const g = cfg.gap;
  const s = cfg.size;
  const ow = cfg.outline ? cfg.outlineWidth : 0;

  const cmds: GdiDrawCommand[] = [];

  const pushRect = (x: number, y: number, w: number, h: number) => {
    if (ow > 0) {
      cmds.push({
        type: 1,
        x1: x - ow,
        y1: y - ow,
        x2: x + w + ow,
        y2: y + h + ow,
        colorref: BLACK_OUTLINE_BGR,
        width: 0,
      });
    }
    cmds.push({
      type: 1,
      x1: x,
      y1: y,
      x2: x + w,
      y2: y + h,
      colorref: fg,
      width: 0,
    });
  };

  const pushCrossArms = () => {
    const armRects = [
      // Top
      { x: cx - halfT, y: cy - g - s, w: t, h: s },
      // Bottom
      { x: cx - halfT, y: cy + g, w: t, h: s },
      // Left
      { x: cx - g - s, y: cy - halfT, w: s, h: t },
      // Right
      { x: cx + g, y: cy - halfT, w: s, h: t },
    ];
    if (ow > 0) {
      for (const r of armRects) {
        cmds.push({
          type: 1,
          x1: r.x - ow,
          y1: r.y - ow,
          x2: r.x + r.w + ow,
          y2: r.y + r.h + ow,
          colorref: BLACK_OUTLINE_BGR,
          width: 0,
        });
      }
    }
    for (const r of armRects) {
      cmds.push({
        type: 1,
        x1: r.x,
        y1: r.y,
        x2: r.x + r.w,
        y2: r.y + r.h,
        colorref: fg,
        width: 0,
      });
    }
  };

  const pushDot = (radius: number) => {
    const r = Math.max(1, Math.round(radius));
    if (ow > 0) {
      cmds.push({
        type: 2,
        x1: cx - r - ow,
        y1: cy - r - ow,
        x2: cx + r + ow + 1,
        y2: cy + r + ow + 1,
        colorref: BLACK_OUTLINE_BGR,
        width: 0,
      });
    }
    cmds.push({
      type: 2,
      x1: cx - r,
      y1: cy - r,
      x2: cx + r + 1,
      y2: cy + r + 1,
      colorref: fg,
      width: 0,
    });
  };

  if (cfg.style === 'cross' || cfg.style === 'cross-dot') {
    pushCrossArms();
  } else if (cfg.style === 'dot') {
    const radius = Math.max(2, Math.round(Math.max(cfg.dotSize, Math.round(cfg.size / 3))));
    pushDot(radius);
  } else if (cfg.style === 'x') {
    const d1 = Math.round(g * 0.72);
    const d2 = Math.round((g + s) * 0.72);
    const lines = [
      [cx - d2, cy - d2, cx - d1, cy - d1],
      [cx + d1, cy - d1, cx + d2, cy - d2],
      [cx - d2, cy + d2, cx - d1, cy + d1],
      [cx + d1, cy + d1, cx + d2, cy + d2],
    ];
    if (ow > 0) {
      for (const [x1, y1, x2, y2] of lines) {
        cmds.push({
          type: 3,
          x1,
          y1,
          x2,
          y2,
          colorref: BLACK_OUTLINE_BGR,
          width: t + ow * 2,
        });
      }
    }
    for (const [x1, y1, x2, y2] of lines) {
      cmds.push({ type: 3, x1, y1, x2, y2, colorref: fg, width: t });
    }
  } else if (cfg.style === 'circle-dot') {
    const r = Math.max(5, g + Math.round(s * 0.65));
    if (ow > 0) {
      cmds.push({
        type: 4,
        x1: cx - r,
        y1: cy - r,
        x2: cx + r,
        y2: cy + r,
        colorref: BLACK_OUTLINE_BGR,
        width: t + ow * 2,
      });
    }
    cmds.push({
      type: 4,
      x1: cx - r,
      y1: cy - r,
      x2: cx + r,
      y2: cy + r,
      colorref: fg,
      width: t,
    });
  } else if (cfg.style === 'brackets') {
    const dist = Math.max(5, g + Math.round(s * 0.55));
    const len = Math.max(4, Math.round(s * 0.55));
    // 4 corners (8 horizontal/vertical bars)
    pushRect(cx - dist, cy - dist, len, t);
    pushRect(cx - dist, cy - dist, t, len);
    pushRect(cx + dist - len, cy - dist, len, t);
    pushRect(cx + dist - t, cy - dist, t, len);
    pushRect(cx - dist, cy + dist - t, len, t);
    pushRect(cx - dist, cy + dist - len, t, len);
    pushRect(cx + dist - len, cy + dist - t, len, t);
    pushRect(cx + dist - t, cy + dist - len, t, len);
  }

  if (
    cfg.style === 'cross-dot' ||
    cfg.style === 'circle-dot' ||
    (cfg.centerDot && cfg.style !== 'dot')
  ) {
    pushDot(Math.max(1, Math.round(cfg.dotSize / 2)));
  }

  return cmds;
}

function serializeDrawCommands(cmds: GdiDrawCommand[]): Buffer {
  // 28 bytes per command + 28-byte zero terminator
  const buf = Buffer.alloc((cmds.length + 1) * 28);
  cmds.forEach((cmd, idx) => {
    const off = idx * 28;
    buf.writeUInt32LE(cmd.type, off);
    buf.writeInt32LE(cmd.x1, off + 4);
    buf.writeInt32LE(cmd.y1, off + 8);
    buf.writeInt32LE(cmd.x2, off + 12);
    buf.writeInt32LE(cmd.y2, off + 16);
    buf.writeUInt32LE(cmd.colorref >>> 0, off + 20);
    buf.writeUInt32LE(cmd.width >>> 0, off + 24);
  });
  return buf;
}

/**
 * Compiles a genuine, standalone, portable 64-bit Windows PE32+ GUI executable
 * (`SapekasMiraFixa.exe`) that pins the user's exact crosshair permanently on top
 * of the Windows screen & borderless games:
 * - WS_EX_TOPMOST | WS_EX_LAYERED | WS_EX_TRANSPARENT | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE
 * - Click-through (never steals mouse clicks or keyboard focus from the game)
 * - 250ms SetWindowPos(HWND_TOPMOST) reinforcement timer so it stays on top of games
 * - Single-instance replacement (launching a new crosshair replaces any previous instance)
 * - Global hotkeys: F8 toggles visibility, F9 closes cleanly
 */
export function buildSapekasCrosshairExe(rawConfig: Partial<CrosshairConfig>): Buffer {
  const cfg = clampCrosshairConfig(rawConfig);
  const drawCmds = buildCrosshairGdiCommands(cfg);
  const drawTableBuf = serializeDrawCommands(drawCmds);
  const alphaByte = Math.max(30, Math.min(255, Math.round((cfg.opacity / 100) * 255)));

  const asm = new X64Assembler();

  // ======================== Entry Point (WinMainCRTStartup) ========================
  // Entry RSP % 16 == 8. Push 4 callee-saved regs (32B) -> still RSP % 16 == 8.
  // sub rsp, 0xF8 (248B) -> RSP % 16 == 0!
  //   [rsp + 0x00 .. 0x5F]: shadow space + args 5..12 for CreateWindowExW
  //   [rsp + 0x60 .. 0xAF]: WNDCLASSEXW (80 bytes)
  //   [rsp + 0xB0 .. 0xDF]: MSG (48 bytes)
  const ENTRY_STACK = 0xf8;
  const WC_OFF = 0x60;
  const MSG_OFF = 0xb0;

  asm
    .push('rbx') // rbx = hInstance
    .push('rsi') // rsi = window X
    .push('rdi') // rdi = window Y
    .push('r12') // r12 = hwnd
    .subRspImm32(ENTRY_STACK);

  // Close any previously running SapekasMiraFixa window so we don't stack two crosshairs
  asm
    .leaRegData('rcx', 'wndClass')
    .xorRegReg32('rdx')
    .callIat('USER32.dll!FindWindowW')
    .testReg64('rax')
    .je('no_prev_wnd')
    .movRegReg('rcx', 'rax')
    .movReg32Imm('rdx', 0x0010) // WM_CLOSE
    .xorRegReg32('r8')
    .xorRegReg32('r9')
    .callIat('USER32.dll!PostMessageW')
    .label('no_prev_wnd');

  // hInstance = GetModuleHandleW(NULL)
  asm
    .xorRegReg32('rcx')
    .callIat('KERNEL32.dll!GetModuleHandleW')
    .movRegReg('rbx', 'rax');

  // X = (GetSystemMetrics(0) - 180) / 2 + offsetX
  asm
    .xorRegReg32('rcx') // SM_CXSCREEN = 0
    .callIat('USER32.dll!GetSystemMetrics')
    .subReg32Imm('rax', OVERLAY_BOX_SIZE)
    .sarReg32By1('rax')
    .addRegImm32('rax', cfg.offsetX)
    .movRegReg('rsi', 'rax');

  // Y = (GetSystemMetrics(1) - 180) / 2 + offsetY
  asm
    .movReg32Imm('rcx', 1) // SM_CYSCREEN = 1
    .callIat('USER32.dll!GetSystemMetrics')
    .subReg32Imm('rax', OVERLAY_BOX_SIZE)
    .sarReg32By1('rax')
    .addRegImm32('rax', cfg.offsetY)
    .movRegReg('rdi', 'rax');

  // Zero-initialize WNDCLASSEXW (80 bytes = 10 qwords at [rsp + WC_OFF])
  for (let i = 0; i < 10; i += 1) {
    asm.movMemRspDispImm64(WC_OFF + i * 8, 0);
  }
  // Fill WNDCLASSEXW fields
  asm
    .movMemRspDispImm32(WC_OFF + 0x00, 80) // cbSize = 80
    .movMemRspDispImm32(WC_OFF + 0x04, 3) // CS_HREDRAW | CS_VREDRAW
    .leaRegLabel('rax', 'WndProc')
    .movMemRspDispReg64(WC_OFF + 0x08, 'rax') // lpfnWndProc
    .movMemRspDispReg64(WC_OFF + 0x18, 'rbx') // hInstance
    .leaRegData('rax', 'wndClass')
    .movMemRspDispReg64(WC_OFF + 0x40, 'rax') // lpszClassName
    .leaRegRspDisp('rcx', WC_OFF)
    .callIat('USER32.dll!RegisterClassExW');

  // CreateWindowExW(
  //   WS_EX_TOPMOST|WS_EX_TRANSPARENT|WS_EX_TOOLWINDOW|WS_EX_LAYERED|WS_EX_NOACTIVATE (0x080800A8),
  //   L"SapekasMiraWnd", L"Sapekas Mira Fixa",
  //   WS_POPUP | WS_VISIBLE (0x90000000),
  //   X, Y, 180, 180, NULL, NULL, hInstance, NULL)
  asm
    .movReg32Imm('rcx', 0x080800a8)
    .leaRegData('rdx', 'wndClass')
    .leaRegData('r8', 'wndTitle')
    .movReg32Imm('r9', 0x90000000)
    .movMemRspDispReg64(0x20, 'rsi') // X
    .movMemRspDispReg64(0x28, 'rdi') // Y
    .movMemRspDispImm64(0x30, OVERLAY_BOX_SIZE) // width
    .movMemRspDispImm64(0x38, OVERLAY_BOX_SIZE) // height
    .movMemRspDispImm64(0x40, 0) // hWndParent
    .movMemRspDispImm64(0x48, 0) // hMenu
    .movMemRspDispReg64(0x50, 'rbx') // hInstance
    .movMemRspDispImm64(0x58, 0) // lpParam
    .callIat('USER32.dll!CreateWindowExW')
    .movRegReg('r12', 'rax')
    .testReg64('r12')
    .je('entry_exit');

  // SetLayeredWindowAttributes(hwnd, COLORKEY_BGR, alphaByte, LWA_COLORKEY | LWA_ALPHA = 3)
  asm
    .movRegReg('rcx', 'r12')
    .movReg32Imm('rdx', COLORKEY_BGR)
    .movReg32Imm('r8', alphaByte)
    .movReg32Imm('r9', 3)
    .callIat('USER32.dll!SetLayeredWindowAttributes');

  // SetWindowPos(hwnd, HWND_TOPMOST(-1), 0, 0, 0, 0, SWP_NOSIZE|SWP_NOMOVE|SWP_NOACTIVATE|SWP_SHOWWINDOW = 0x53)
  asm
    .movRegReg('rcx', 'r12')
    .movRegImm32('rdx', -1)
    .xorRegReg32('r8')
    .xorRegReg32('r9')
    .movMemRspDispImm64(0x20, 0)
    .movMemRspDispImm64(0x28, 0)
    .movMemRspDispImm64(0x30, 0x53)
    .callIat('USER32.dll!SetWindowPos');

  // SetTimer(hwnd, 1, 250, NULL) — keeps overlay pinned topmost over games
  asm
    .movRegReg('rcx', 'r12')
    .movReg32Imm('rdx', 1)
    .movReg32Imm('r8', 250)
    .xorRegReg32('r9')
    .callIat('USER32.dll!SetTimer');

  // RegisterHotKey(hwnd, 1, 0, VK_F8 = 0x77) — Toggle hide/show
  asm
    .movRegReg('rcx', 'r12')
    .movReg32Imm('rdx', 1)
    .xorRegReg32('r8')
    .movReg32Imm('r9', 0x77)
    .callIat('USER32.dll!RegisterHotKey');

  // RegisterHotKey(hwnd, 2, 0, VK_F9 = 0x78) — Close overlay
  asm
    .movRegReg('rcx', 'r12')
    .movReg32Imm('rdx', 2)
    .xorRegReg32('r8')
    .movReg32Imm('r9', 0x78)
    .callIat('USER32.dll!RegisterHotKey');

  // Standard Win32 Message Loop
  asm
    .label('msg_loop')
    .leaRegRspDisp('rcx', MSG_OFF)
    .xorRegReg32('rdx')
    .xorRegReg32('r8')
    .xorRegReg32('r9')
    .callIat('USER32.dll!GetMessageW')
    .cmpReg32Imm('rax', 0)
    .jle('entry_exit')
    .leaRegRspDisp('rcx', MSG_OFF)
    .callIat('USER32.dll!TranslateMessage')
    .leaRegRspDisp('rcx', MSG_OFF)
    .callIat('USER32.dll!DispatchMessageW')
    .jmp('msg_loop');

  asm
    .label('entry_exit')
    .xorRegReg32('rcx')
    .callIat('KERNEL32.dll!ExitProcess');

  // ======================== WndProc(hwnd, msg, wParam, lParam) ========================
  // Entry RSP % 16 == 8. Push 7 callee-saved regs (56B) -> RSP % 16 == 0!
  // sub rsp, 0xE0 (224B) -> RSP % 16 == 0!
  //   [rsp + 0x00 .. 0x3F]: shadow space + stack args for SetWindowPos / Ellipse
  //   [rsp + 0x40 .. 0x8F]: PAINTSTRUCT (80 bytes)
  //   [rsp + 0x90 .. 0x9F]: RECT (16 bytes)
  //   [rsp + 0xA0]: saved oldBrush / oldPen handle
  //   [rsp + 0xA8]: saved oldPen2 handle
  const WP_STACK = 0xe0;
  const PS_OFF = 0x40;
  const RC_OFF = 0x90;
  const OLD_OBJ1_OFF = 0xa0;
  const OLD_OBJ2_OFF = 0xa8;

  asm
    .label('WndProc')
    .push('rbx') // rbx = hwnd
    .push('rsi') // rsi = wParam
    .push('rdi') // rdi = lParam
    .push('r12') // r12 = msg
    .push('r13') // r13 = hdc
    .push('r14') // r14 = drawCmd pointer
    .push('r15') // r15 = temp GDI brush/pen handle
    .subRspImm32(WP_STACK)
    .movRegReg('rbx', 'rcx')
    .movRegReg('r12', 'rdx')
    .movRegReg('rsi', 'r8')
    .movRegReg('rdi', 'r9');

  // Dispatch WM_NCHITTEST (0x0084), WM_ERASEBKGND (0x0014), WM_PAINT (0x000F), WM_TIMER (0x0113), WM_HOTKEY (0x0312), WM_DESTROY (0x0002)
  asm
    .cmpReg32Imm('r12', 0x0084)
    .je('on_nchittest')
    .cmpReg32Imm('r12', 0x0014)
    .je('on_erasebkgnd')
    .cmpReg32Imm('r12', 0x000f)
    .je('on_paint')
    .cmpReg32Imm('r12', 0x0113)
    .je('on_timer')
    .cmpReg32Imm('r12', 0x0312)
    .je('on_hotkey')
    .cmpReg32Imm('r12', 0x0002)
    .je('on_destroy');

  // Default: DefWindowProcW(hwnd, msg, wParam, lParam)
  asm
    .movRegReg('rcx', 'rbx')
    .movRegReg('rdx', 'r12')
    .movRegReg('r8', 'rsi')
    .movRegReg('r9', 'rdi')
    .callIat('USER32.dll!DefWindowProcW')
    .jmp('wp_ret');

  // ---- WM_NCHITTEST: Return HTTRANSPARENT (-1) so mouse clicks always pass through ----
  asm
    .label('on_nchittest')
    .movRegImm32('rax', -1)
    .jmp('wp_ret');

  // ---- WM_ERASEBKGND: Return 1 to avoid opaque background flash ----
  asm
    .label('on_erasebkgnd')
    .movReg32Imm('rax', 1)
    .jmp('wp_ret');

  // ---- WM_TIMER: Reinforce HWND_TOPMOST while visible without stealing focus ----
  asm
    .label('on_timer')
    .movRegReg('rcx', 'rbx')
    .movRegImm32('rdx', -21) // GWLP_USERDATA (0 = visible, 1 = hidden)
    .callIat('USER32.dll!GetWindowLongPtrW')
    .testReg64('rax')
    .jne('wp_ret_zero')
    .movRegReg('rcx', 'rbx')
    .movRegImm32('rdx', -1) // HWND_TOPMOST
    .xorRegReg32('r8')
    .xorRegReg32('r9')
    .movMemRspDispImm64(0x20, 0)
    .movMemRspDispImm64(0x28, 0)
    .movMemRspDispImm64(0x30, 0x13) // SWP_NOSIZE | SWP_NOMOVE | SWP_NOACTIVATE
    .callIat('USER32.dll!SetWindowPos')
    .jmp('wp_ret_zero');

  // ---- WM_HOTKEY: id=1 (F8 toggle), id=2 (F9 exit) ----
  asm
    .label('on_hotkey')
    .cmpReg64Imm('rsi', 2)
    .je('hotkey_close')
    .cmpReg64Imm('rsi', 1)
    .jne('wp_ret_zero')
    // Toggle hidden state stored in GWLP_USERDATA
    .movRegReg('rcx', 'rbx')
    .movRegImm32('rdx', -21)
    .callIat('USER32.dll!GetWindowLongPtrW')
    .xorRegImm32('rax', 1)
    .movRegReg('r15', 'rax') // r15 = new hidden state (0 or 1)
    .movRegReg('rcx', 'rbx')
    .movRegImm32('rdx', -21)
    .movRegReg('r8', 'r15')
    .callIat('USER32.dll!SetWindowLongPtrW')
    .testReg64('r15')
    .jne('hotkey_hide')
    // Show without activating (SW_SHOWNA = 8)
    .movRegReg('rcx', 'rbx')
    .movReg32Imm('rdx', 8)
    .callIat('USER32.dll!ShowWindow')
    .jmp('wp_ret_zero')
    .label('hotkey_hide')
    .movRegReg('rcx', 'rbx')
    .xorRegReg32('rdx') // SW_HIDE = 0
    .callIat('USER32.dll!ShowWindow')
    .jmp('wp_ret_zero')
    .label('hotkey_close')
    .movRegReg('rcx', 'rbx')
    .callIat('USER32.dll!DestroyWindow')
    .jmp('wp_ret_zero');

  // ---- WM_DESTROY ----
  asm
    .label('on_destroy')
    .movRegReg('rcx', 'rbx')
    .movReg32Imm('rdx', 1)
    .callIat('USER32.dll!KillTimer')
    .movRegReg('rcx', 'rbx')
    .movReg32Imm('rdx', 1)
    .callIat('USER32.dll!UnregisterHotKey')
    .movRegReg('rcx', 'rbx')
    .movReg32Imm('rdx', 2)
    .callIat('USER32.dll!UnregisterHotKey')
    .xorRegReg32('rcx')
    .callIat('USER32.dll!PostQuitMessage')
    .jmp('wp_ret_zero');

  // ---- WM_PAINT: Clear with colorkey + execute precomputed GDI DrawCmd table ----
  asm
    .label('on_paint')
    .movRegReg('rcx', 'rbx')
    .leaRegRspDisp('rdx', PS_OFF)
    .callIat('USER32.dll!BeginPaint')
    .movRegReg('r13', 'rax') // r13 = hdc
    // Fill entire 180x180 window with transparent colorkey
    .movReg32Imm('rcx', COLORKEY_BGR)
    .callIat('GDI32.dll!CreateSolidBrush')
    .movRegReg('r15', 'rax')
    .movMemRspDispImm32(RC_OFF + 0, 0)
    .movMemRspDispImm32(RC_OFF + 4, 0)
    .movMemRspDispImm32(RC_OFF + 8, OVERLAY_BOX_SIZE)
    .movMemRspDispImm32(RC_OFF + 12, OVERLAY_BOX_SIZE)
    .movRegReg('rcx', 'r13')
    .leaRegRspDisp('rdx', RC_OFF)
    .movRegReg('r8', 'r15')
    .callIat('USER32.dll!FillRect')
    .movRegReg('rcx', 'r15')
    .callIat('GDI32.dll!DeleteObject');

  // Iterate through drawTable entries (28 bytes each, terminated by type == 0)
  asm
    .leaRegData('r14', 'drawTable')
    .label('draw_loop')
    .movReg32MemBaseDisp('rax', 'r14', 0) // type
    .testReg32('rax')
    .je('paint_done')
    .cmpReg32Imm('rax', 1)
    .je('cmd_rect')
    .cmpReg32Imm('rax', 2)
    .je('cmd_ellipse_fill')
    .cmpReg32Imm('rax', 3)
    .je('cmd_line')
    .cmpReg32Imm('rax', 4)
    .je('cmd_ellipse_stroke')
    .jmp('draw_next');

  // Case 1: FillRect
  asm
    .label('cmd_rect')
    .movReg32MemBaseDisp('rcx', 'r14', 20) // colorref
    .callIat('GDI32.dll!CreateSolidBrush')
    .movRegReg('r15', 'rax')
    .movReg32MemBaseDisp('rax', 'r14', 4)
    .movMemRspDispReg32(RC_OFF + 0, 'rax')
    .movReg32MemBaseDisp('rax', 'r14', 8)
    .movMemRspDispReg32(RC_OFF + 4, 'rax')
    .movReg32MemBaseDisp('rax', 'r14', 12)
    .movMemRspDispReg32(RC_OFF + 8, 'rax')
    .movReg32MemBaseDisp('rax', 'r14', 16)
    .movMemRspDispReg32(RC_OFF + 12, 'rax')
    .movRegReg('rcx', 'r13')
    .leaRegRspDisp('rdx', RC_OFF)
    .movRegReg('r8', 'r15')
    .callIat('USER32.dll!FillRect')
    .movRegReg('rcx', 'r15')
    .callIat('GDI32.dll!DeleteObject')
    .jmp('draw_next');

  // Case 2: Filled Ellipse (dot / centerDot)
  asm
    .label('cmd_ellipse_fill')
    .movReg32MemBaseDisp('rcx', 'r14', 20) // colorref
    .callIat('GDI32.dll!CreateSolidBrush')
    .movRegReg('r15', 'rax')
    .movRegReg('rcx', 'r13')
    .movRegReg('rdx', 'r15')
    .callIat('GDI32.dll!SelectObject')
    .movMemRspDispReg64(OLD_OBJ1_OFF, 'rax')
    .movReg32Imm('rcx', 8) // NULL_PEN = 8
    .callIat('GDI32.dll!GetStockObject')
    .movRegReg('rcx', 'r13')
    .movRegReg('rdx', 'rax')
    .callIat('GDI32.dll!SelectObject')
    .movMemRspDispReg64(OLD_OBJ2_OFF, 'rax')
    .movRegReg('rcx', 'r13')
    .movsxdReg64MemBaseDisp('rdx', 'r14', 4) // left
    .movsxdReg64MemBaseDisp('r8', 'r14', 8) // top
    .movsxdReg64MemBaseDisp('r9', 'r14', 12) // right
    .movsxdReg64MemBaseDisp('rax', 'r14', 16) // bottom
    .movMemRspDispReg64(0x20, 'rax')
    .callIat('GDI32.dll!Ellipse')
    // Restore old pen & brush, delete brush
    .movRegReg('rcx', 'r13')
    .movReg64MemRspDisp('rdx', OLD_OBJ2_OFF)
    .callIat('GDI32.dll!SelectObject')
    .movRegReg('rcx', 'r13')
    .movReg64MemRspDisp('rdx', OLD_OBJ1_OFF)
    .callIat('GDI32.dll!SelectObject')
    .movRegReg('rcx', 'r15')
    .callIat('GDI32.dll!DeleteObject')
    .jmp('draw_next');

  // Case 3: Stroked Line (X style)
  asm
    .label('cmd_line')
    .xorRegReg32('rcx') // PS_SOLID = 0
    .movReg32MemBaseDisp('rdx', 'r14', 24) // width
    .movReg32MemBaseDisp('r8', 'r14', 20) // colorref
    .callIat('GDI32.dll!CreatePen')
    .movRegReg('r15', 'rax')
    .movRegReg('rcx', 'r13')
    .movRegReg('rdx', 'r15')
    .callIat('GDI32.dll!SelectObject')
    .movMemRspDispReg64(OLD_OBJ1_OFF, 'rax')
    .movRegReg('rcx', 'r13')
    .movsxdReg64MemBaseDisp('rdx', 'r14', 4)
    .movsxdReg64MemBaseDisp('r8', 'r14', 8)
    .xorRegReg32('r9')
    .callIat('GDI32.dll!MoveToEx')
    .movRegReg('rcx', 'r13')
    .movsxdReg64MemBaseDisp('rdx', 'r14', 12)
    .movsxdReg64MemBaseDisp('r8', 'r14', 16)
    .callIat('GDI32.dll!LineTo')
    .movRegReg('rcx', 'r13')
    .movReg64MemRspDisp('rdx', OLD_OBJ1_OFF)
    .callIat('GDI32.dll!SelectObject')
    .movRegReg('rcx', 'r15')
    .callIat('GDI32.dll!DeleteObject')
    .jmp('draw_next');

  // Case 4: Hollow Stroked Ellipse (circle-dot style)
  asm
    .label('cmd_ellipse_stroke')
    .xorRegReg32('rcx') // PS_SOLID = 0
    .movReg32MemBaseDisp('rdx', 'r14', 24) // width
    .movReg32MemBaseDisp('r8', 'r14', 20) // colorref
    .callIat('GDI32.dll!CreatePen')
    .movRegReg('r15', 'rax')
    .movRegReg('rcx', 'r13')
    .movRegReg('rdx', 'r15')
    .callIat('GDI32.dll!SelectObject')
    .movMemRspDispReg64(OLD_OBJ1_OFF, 'rax')
    .movReg32Imm('rcx', 5) // NULL_BRUSH = 5
    .callIat('GDI32.dll!GetStockObject')
    .movRegReg('rcx', 'r13')
    .movRegReg('rdx', 'rax')
    .callIat('GDI32.dll!SelectObject')
    .movMemRspDispReg64(OLD_OBJ2_OFF, 'rax')
    .movRegReg('rcx', 'r13')
    .movsxdReg64MemBaseDisp('rdx', 'r14', 4)
    .movsxdReg64MemBaseDisp('r8', 'r14', 8)
    .movsxdReg64MemBaseDisp('r9', 'r14', 12)
    .movsxdReg64MemBaseDisp('rax', 'r14', 16)
    .movMemRspDispReg64(0x20, 'rax')
    .callIat('GDI32.dll!Ellipse')
    .movRegReg('rcx', 'r13')
    .movReg64MemRspDisp('rdx', OLD_OBJ2_OFF)
    .callIat('GDI32.dll!SelectObject')
    .movRegReg('rcx', 'r13')
    .movReg64MemRspDisp('rdx', OLD_OBJ1_OFF)
    .callIat('GDI32.dll!SelectObject')
    .movRegReg('rcx', 'r15')
    .callIat('GDI32.dll!DeleteObject');

  asm
    .label('draw_next')
    .addRegImm32('r14', 28)
    .jmp('draw_loop');

  asm
    .label('paint_done')
    .movRegReg('rcx', 'rbx')
    .leaRegRspDisp('rdx', PS_OFF)
    .callIat('USER32.dll!EndPaint');

  asm
    .label('wp_ret_zero')
    .xorRegReg32('rax')
    .label('wp_ret')
    .addRspImm32(WP_STACK)
    .pop('r15')
    .pop('r14')
    .pop('r13')
    .pop('r12')
    .pop('rdi')
    .pop('rsi')
    .pop('rbx')
    .ret();

  return buildPe64Executable({
    assembler: asm,
    imports: [
      {
        dllName: 'KERNEL32.dll',
        functions: ['GetModuleHandleW', 'ExitProcess'],
      },
      {
        dllName: 'USER32.dll',
        functions: [
          'FindWindowW',
          'PostMessageW',
          'GetSystemMetrics',
          'RegisterClassExW',
          'CreateWindowExW',
          'SetLayeredWindowAttributes',
          'SetWindowPos',
          'SetTimer',
          'KillTimer',
          'RegisterHotKey',
          'UnregisterHotKey',
          'GetMessageW',
          'TranslateMessage',
          'DispatchMessageW',
          'DefWindowProcW',
          'BeginPaint',
          'EndPaint',
          'FillRect',
          'ShowWindow',
          'DestroyWindow',
          'PostQuitMessage',
          'GetWindowLongPtrW',
          'SetWindowLongPtrW',
        ],
      },
      {
        dllName: 'GDI32.dll',
        functions: [
          'CreateSolidBrush',
          'CreatePen',
          'SelectObject',
          'DeleteObject',
          'GetStockObject',
          'Ellipse',
          'MoveToEx',
          'LineTo',
        ],
      },
    ],
    rdataBlobs: {
      wndClass: utf16leNull('SapekasMiraWnd'),
      wndTitle: utf16leNull('Sapekas Mira Fixa'),
      drawTable: drawTableBuf,
    },
    icoBuffer: loadMascotIcon(),
    manifestXml: WINDOWS_APP_MANIFEST,
  });
}
