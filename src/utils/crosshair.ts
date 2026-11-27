export type CrosshairStyle =
  | 'cross'
  | 'dot'
  | 'cross-dot'
  | 'x'
  | 'circle-dot'
  | 'brackets';

export type CrosshairHotkey = 'F8' | 'F7' | 'F6' | 'F4' | 'Insert' | 'Home';

export interface CrosshairConfig {
  style: CrosshairStyle;
  color: string;
  size: number;
  thickness: number;
  gap: number;
  opacity: number;
  outline: boolean;
  outlineWidth: number;
  centerDot: boolean;
  dotSize: number;
  offsetX: number;
  offsetY: number;
  hotkey?: CrosshairHotkey;
}

export interface CrosshairPreset {
  id: string;
  name: string;
  config: CrosshairConfig;
  isCustom?: boolean;
}

export const CROSSHAIR_STYLE_LABELS: Record<CrosshairStyle, string> = {
  cross: 'Cruz Aberta',
  dot: 'Ponto',
  'cross-dot': 'Cruz + Ponto',
  x: 'Diagonal (X)',
  'circle-dot': 'Círculo + Ponto',
  brackets: 'Colchetes',
};

export const CROSSHAIR_SWATCHES: { hex: string; name: string }[] = [
  { hex: '#facc15', name: 'Amarelo' },
  { hex: '#ffffff', name: 'Branco' },
  { hex: '#ef4444', name: 'Vermelho' },
  { hex: '#22c55e', name: 'Verde Neon' },
  { hex: '#06b6d4', name: 'Ciano' },
  { hex: '#3b82f6', name: 'Azul' },
  { hex: '#ec4899', name: 'Rosa' },
  { hex: '#a855f7', name: 'Roxo Sapekas' },
];

export const DEFAULT_CROSSHAIR_CONFIG: CrosshairConfig = {
  style: 'cross-dot',
  color: '#facc15',
  size: 14,
  thickness: 3,
  gap: 6,
  opacity: 100,
  outline: true,
  outlineWidth: 1,
  centerDot: true,
  dotSize: 3,
  offsetX: 0,
  offsetY: 0,
  hotkey: 'F8',
};

export const DEFAULT_CROSSHAIR_PRESETS: CrosshairPreset[] = [
  {
    id: 'preset-dot-fivem',
    name: 'Pontinho FiveM',
    config: {
      style: 'dot',
      color: '#ffffff',
      size: 10,
      thickness: 2,
      gap: 4,
      opacity: 100,
      outline: true,
      outlineWidth: 1,
      centerDot: true,
      dotSize: 4,
      offsetX: 0,
      offsetY: 0,
    },
  },
  {
    id: 'preset-cross-cs2',
    name: 'Cruz Clássica FPS',
    config: {
      style: 'cross',
      color: '#22c55e',
      size: 12,
      thickness: 2,
      gap: 5,
      opacity: 100,
      outline: true,
      outlineWidth: 1,
      centerDot: false,
      dotSize: 2,
      offsetX: 0,
      offsetY: 0,
    },
  },
  {
    id: 'preset-valorant-cyan',
    name: 'Valorant Ciano',
    config: {
      style: 'cross-dot',
      color: '#06b6d4',
      size: 10,
      thickness: 2,
      gap: 4,
      opacity: 95,
      outline: true,
      outlineWidth: 1,
      centerDot: true,
      dotSize: 2,
      offsetX: 0,
      offsetY: 0,
    },
  },
  {
    id: 'preset-sapekas-purple',
    name: 'Sapekas Roxo',
    config: {
      style: 'circle-dot',
      color: '#a855f7',
      size: 14,
      thickness: 2,
      gap: 6,
      opacity: 100,
      outline: true,
      outlineWidth: 1,
      centerDot: true,
      dotSize: 3,
      offsetX: 0,
      offsetY: 0,
    },
  },
];

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function clampNum(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, Math.round(value)));
}

export function normalizeHexColor(raw: string, fallback = '#facc15'): string {
  const clean = String(raw || '').trim();
  if (HEX_COLOR_RE.test(clean)) return clean.toLowerCase();
  if (/^[0-9a-fA-F]{6}$/.test(clean)) return `#${clean.toLowerCase()}`;
  return fallback;
}

const VALID_HOTKEYS: CrosshairHotkey[] = ['F8', 'F7', 'F6', 'F4', 'Insert', 'Home'];

export function clampCrosshairConfig(input: Partial<CrosshairConfig>): CrosshairConfig {
  const validStyles: CrosshairStyle[] = [
    'cross',
    'dot',
    'cross-dot',
    'x',
    'circle-dot',
    'brackets',
  ];
  const style: CrosshairStyle =
    input.style && validStyles.includes(input.style)
      ? input.style
      : DEFAULT_CROSSHAIR_CONFIG.style;
  const hotkey: CrosshairHotkey =
    input.hotkey && VALID_HOTKEYS.includes(input.hotkey) ? input.hotkey : 'F8';

  return {
    style,
    color: normalizeHexColor(input.color ?? DEFAULT_CROSSHAIR_CONFIG.color),
    size: clampNum(input.size ?? DEFAULT_CROSSHAIR_CONFIG.size, 2, 40, 14),
    thickness: clampNum(input.thickness ?? DEFAULT_CROSSHAIR_CONFIG.thickness, 1, 8, 3),
    gap: clampNum(input.gap ?? DEFAULT_CROSSHAIR_CONFIG.gap, 0, 20, 6),
    opacity: clampNum(input.opacity ?? DEFAULT_CROSSHAIR_CONFIG.opacity, 20, 100, 100),
    outline: typeof input.outline === 'boolean' ? input.outline : DEFAULT_CROSSHAIR_CONFIG.outline,
    outlineWidth: clampNum(
      input.outlineWidth ?? DEFAULT_CROSSHAIR_CONFIG.outlineWidth,
      1,
      3,
      1
    ),
    centerDot:
      typeof input.centerDot === 'boolean'
        ? input.centerDot
        : DEFAULT_CROSSHAIR_CONFIG.centerDot,
    dotSize: clampNum(input.dotSize ?? DEFAULT_CROSSHAIR_CONFIG.dotSize, 1, 10, 3),
    offsetX: clampNum(input.offsetX ?? DEFAULT_CROSSHAIR_CONFIG.offsetX, -30, 30, 0),
    offsetY: clampNum(input.offsetY ?? DEFAULT_CROSSHAIR_CONFIG.offsetY, -30, 30, 0),
    hotkey,
  };
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = normalizeHexColor(hex);
  const r = parseInt(clean.slice(1, 3), 16);
  const g = parseInt(clean.slice(3, 5), 16);
  const b = parseInt(clean.slice(5, 7), 16);
  return { r, g, b };
}

/**
 * Generates a self-contained Windows .bat launcher that spawns a native
 * click-through, transparent, always-on-top crosshair overlay on Windows 10/11
 * using WinForms + Win32 WS_EX_TRANSPARENT (no external compiler required).
 * Works over any Borderless Windowed game. Hotkeys: F8 toggle, F9 close.
 */
export function buildWindowsCrosshairOverlayBat(
  rawConfig: CrosshairConfig,
  presetName = 'Sapekas Mira Fixa'
): string {
  const cfg = clampCrosshairConfig(rawConfig);
  const { r, g, b } = hexToRgb(cfg.color);
  // Avoid pure magenta (#ff00ff) colliding with the WinForms TransparencyKey
  const safeR = r === 255 && g === 0 && b === 255 ? 254 : r;
  const safeName = presetName.replace(/[^a-zA-Z0-9 _-]/g, '').slice(0, 40) || 'Sapekas Mira Fixa';
  const alphaFloat = (cfg.opacity / 100).toFixed(2);

  const psScript = `
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

$csharp = @"
using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Runtime.InteropServices;
using System.Windows.Forms;

public class SapekasCrosshairForm : Form {
    private const int WS_EX_LAYERED = 0x80000;
    private const int WS_EX_TRANSPARENT = 0x20;
    private const int WS_EX_TOPMOST = 0x8;
    private const int WS_EX_TOOLWINDOW = 0x80;
    private const int WM_HOTKEY = 0x0312;
    private const int VK_F8 = 0x77;
    private const int VK_F9 = 0x78;

    [DllImport("user32.dll")]
    private static extern bool RegisterHotKey(IntPtr hWnd, int id, uint fsModifiers, uint vk);
    [DllImport("user32.dll")]
    private static extern bool UnregisterHotKey(IntPtr hWnd, int id);

    private bool crosshairVisible = true;
    private readonly string styleName = "${cfg.style}";
    private readonly Color mainColor = Color.FromArgb(${safeR}, ${g}, ${b});
    private readonly int lineSize = ${cfg.size};
    private readonly int thickness = ${cfg.thickness};
    private readonly int gap = ${cfg.gap};
    private readonly bool drawOutline = ${cfg.outline ? 'true' : 'false'};
    private readonly int outlineWidth = ${cfg.outlineWidth};
    private readonly bool drawCenterDot = ${cfg.centerDot ? 'true' : 'false'};
    private readonly int dotSize = ${cfg.dotSize};
    private readonly int offsetX = ${cfg.offsetX};
    private readonly int offsetY = ${cfg.offsetY};

    public SapekasCrosshairForm() {
        this.Text = "${safeName}";
        this.FormBorderStyle = FormBorderStyle.None;
        this.ShowInTaskbar = false;
        this.TopMost = true;
        this.StartPosition = FormStartPosition.Manual;
        this.BackColor = Color.Magenta;
        this.TransparencyKey = Color.Magenta;
        this.Opacity = ${alphaFloat};
        this.DoubleBuffered = true;

        int box = 220;
        Rectangle screen = Screen.PrimaryScreen.Bounds;
        this.Size = new Size(box, box);
        this.Location = new Point(
            (screen.Width - box) / 2 + offsetX,
            (screen.Height - box) / 2 + offsetY
        );
    }

    protected override CreateParams CreateParams {
        get {
            CreateParams cp = base.CreateParams;
            cp.ExStyle |= WS_EX_LAYERED | WS_EX_TRANSPARENT | WS_EX_TOPMOST | WS_EX_TOOLWINDOW;
            return cp;
        }
    }

    protected override void OnHandleCreated(EventArgs e) {
        base.OnHandleCreated(e);
        RegisterHotKey(this.Handle, 1, 0, VK_F8);
        RegisterHotKey(this.Handle, 2, 0, VK_F9);
    }

    protected override void OnFormClosing(FormClosingEventArgs e) {
        UnregisterHotKey(this.Handle, 1);
        UnregisterHotKey(this.Handle, 2);
        base.OnFormClosing(e);
    }

    protected override void WndProc(ref Message m) {
        if (m.Msg == WM_HOTKEY) {
            int id = m.WParam.ToInt32();
            if (id == 1) {
                crosshairVisible = !crosshairVisible;
                this.Invalidate();
            } else if (id == 2) {
                Application.Exit();
            }
        }
        base.WndProc(ref m);
    }

    private void DrawBar(Graphics gr, float x, float y, float w, float h) {
        if (drawOutline) {
            using (SolidBrush ob = new SolidBrush(Color.FromArgb(230, 8, 8, 12))) {
                gr.FillRectangle(ob, x - outlineWidth, y - outlineWidth, w + outlineWidth * 2, h + outlineWidth * 2);
            }
        }
        using (SolidBrush b = new SolidBrush(mainColor)) {
            gr.FillRectangle(b, x, y, w, h);
        }
    }

    protected override void OnPaint(PaintEventArgs e) {
        base.OnPaint(e);
        if (!crosshairVisible) return;
        Graphics gr = e.Graphics;
        gr.SmoothingMode = SmoothingMode.AntiAlias;
        float cx = this.Width / 2f;
        float cy = this.Height / 2f;
        float halfT = thickness / 2f;

        if (styleName == "cross" || styleName == "cross-dot") {
            DrawBar(gr, cx - halfT, cy - gap - lineSize, thickness, lineSize);
            DrawBar(gr, cx - halfT, cy + gap, thickness, lineSize);
            DrawBar(gr, cx - gap - lineSize, cy - halfT, lineSize, thickness);
            DrawBar(gr, cx + gap, cy - halfT, lineSize, thickness);
        } else if (styleName == "x") {
            float d1 = gap * 0.72f;
            float d2 = (gap + lineSize) * 0.72f;
            if (drawOutline) {
                using (Pen op = new Pen(Color.FromArgb(230, 8, 8, 12), thickness + outlineWidth * 2)) {
                    gr.DrawLine(op, cx - d2, cy - d2, cx - d1, cy - d1);
                    gr.DrawLine(op, cx + d1, cy - d1, cx + d2, cy - d2);
                    gr.DrawLine(op, cx - d2, cy + d2, cx - d1, cy + d1);
                    gr.DrawLine(op, cx + d1, cy + d1, cx + d2, cy + d2);
                }
            }
            using (Pen p = new Pen(mainColor, thickness)) {
                gr.DrawLine(p, cx - d2, cy - d2, cx - d1, cy - d1);
                gr.DrawLine(p, cx + d1, cy - d1, cx + d2, cy - d2);
                gr.DrawLine(p, cx - d2, cy + d2, cx - d1, cy + d1);
                gr.DrawLine(p, cx + d1, cy + d1, cx + d2, cy + d2);
            }
        } else if (styleName == "circle-dot") {
            float radius = Math.Max(4, lineSize);
            if (drawOutline) {
                using (Pen op = new Pen(Color.FromArgb(230, 8, 8, 12), thickness + outlineWidth * 2)) {
                    gr.DrawEllipse(op, cx - radius, cy - radius, radius * 2, radius * 2);
                }
            }
            using (Pen p = new Pen(mainColor, thickness)) {
                gr.DrawEllipse(p, cx - radius, cy - radius, radius * 2, radius * 2);
            }
        } else if (styleName == "brackets") {
            float span = gap + lineSize;
            float arm = Math.Max(4, lineSize * 0.55f);
            DrawBar(gr, cx - span, cy - span, arm, thickness);
            DrawBar(gr, cx - span, cy - span, thickness, arm);
            DrawBar(gr, cx + span - arm, cy - span, arm, thickness);
            DrawBar(gr, cx + span - thickness, cy - span, thickness, arm);
            DrawBar(gr, cx - span, cy + span - thickness, arm, thickness);
            DrawBar(gr, cx - span, cy + span - arm, thickness, arm);
            DrawBar(gr, cx + span - arm, cy + span - thickness, arm, thickness);
            DrawBar(gr, cx + span - thickness, cy + span - arm, thickness, arm);
        }

        if (styleName == "dot" || styleName == "cross-dot" || styleName == "circle-dot" || drawCenterDot) {
            float ds = Math.Max(2, styleName == "dot" ? Math.Max(dotSize, thickness + 2) : dotSize);
            if (drawOutline) {
                using (SolidBrush ob = new SolidBrush(Color.FromArgb(230, 8, 8, 12))) {
                    gr.FillEllipse(ob, cx - ds / 2f - outlineWidth, cy - ds / 2f - outlineWidth, ds + outlineWidth * 2, ds + outlineWidth * 2);
                }
            }
            using (SolidBrush b = new SolidBrush(mainColor)) {
                gr.FillEllipse(b, cx - ds / 2f, cy - ds / 2f, ds, ds);
            }
        }
    }
}
"@

Add-Type -TypeDefinition $csharp -ReferencedAssemblies System.Windows.Forms,System.Drawing
[System.Windows.Forms.Application]::Run((New-Object SapekasCrosshairForm))
`.trim();

  const encodeUtf16LeBase64 = (text: string): string => {
    const bytes = new Uint8Array(text.length * 2);
    for (let i = 0; i < text.length; i += 1) {
      const code = text.charCodeAt(i);
      bytes[i * 2] = code & 0xff;
      bytes[i * 2 + 1] = (code >>> 8) & 0xff;
    }
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  };

  const encodedPs = encodeUtf16LeBase64(psScript);

  return [
    '@echo off',
    'title Sapekas Optimizer - Mira Fixa Overlay',
    'echo ==========================================================',
    `echo   Sapekas Optimizer - Mira Fixa (${safeName})`,
    'echo ==========================================================',
    'echo   Estilo : ' + cfg.style + ' | Cor : ' + cfg.color + ' | Tamanho : ' + cfg.size + 'px',
    'echo   Atalhos: [F8] Mostrar / Ocultar Mira   [F9] Encerrar',
    'echo   Dica   : Use o jogo em "Janela sem Bordas" (Borderless).',
    'echo ==========================================================',
    `start "" /B powershell -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -EncodedCommand ${encodedPs}`,
    'echo Mira Fixa iniciada na tela! Pressione F8 para ocultar/mostrar ou F9 para fechar.',
    'timeout /t 3 >nul',
    'exit /b 0',
  ].join('\r\n');
}
