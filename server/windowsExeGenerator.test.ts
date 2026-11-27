import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCrosshairGdiCommands,
  buildSapekasCrosshairExe,
  buildSapekasOptimizerExe,
  hexToWin32ColorRef,
  validateExecutablePanelUrl,
} from './windowsExeGenerator';

function assertValidPe64Gui(buf: Buffer, expectedDlls: string[]) {
  assert.ok(buf.length >= 2048, `Expected PE binary >= 2048 bytes, got ${buf.length}`);
  // DOS MZ signature
  assert.equal(buf.subarray(0, 2).toString('ascii'), 'MZ');
  const peOffset = buf.readUInt32LE(0x3c);
  assert.ok(peOffset >= 0x40 && peOffset < buf.length - 256);
  // PE\0\0 signature
  assert.equal(buf.subarray(peOffset, peOffset + 4).toString('ascii'), 'PE\0\0');
  // COFF Machine = AMD64 (0x8664)
  assert.equal(buf.readUInt16LE(peOffset + 4), 0x8664);
  const numSections = buf.readUInt16LE(peOffset + 6);
  assert.ok(numSections >= 2 && numSections <= 24, `Unexpected section count: ${numSections}`);

  // Optional Header Magic = PE32+ (0x020B)
  const optOffset = peOffset + 24;
  assert.equal(buf.readUInt16LE(optOffset), 0x020b);
  // Subsystem = IMAGE_SUBSYSTEM_WINDOWS_GUI (2) -> zero console window
  assert.equal(buf.readUInt16LE(optOffset + 68), 2);
  // Entry point RVA must be non-zero
  const entryRva = buf.readUInt32LE(optOffset + 16);
  assert.ok(entryRva >= 0x1000, `Expected non-zero entryRva >= 0x1000, got 0x${entryRva.toString(16)}`);

  // Verify section names (.text, .rdata, .rsrc) and bounds
  const optSize = buf.readUInt16LE(peOffset + 20);
  const secTableOffset = optOffset + optSize;
  const sectionNames: string[] = [];
  for (let i = 0; i < numSections; i += 1) {
    const off = secTableOffset + i * 40;
    const rawName = buf.subarray(off, off + 8).toString('ascii').replace(/\0+$/, '');
    sectionNames.push(rawName);
    const rawSize = buf.readUInt32LE(off + 16);
    const rawPtr = buf.readUInt32LE(off + 20);
    assert.ok(rawPtr + rawSize <= buf.length, `Section ${rawName} exceeds file bounds`);
  }
  assert.ok(sectionNames.includes('.text'));
  assert.ok(sectionNames.includes('.rdata'));
  assert.ok(sectionNames.includes('.rsrc'));

  // Verify expected DLL import names appear in the PE binary
  const ascii = buf.toString('latin1');
  for (const dll of expectedDlls) {
    assert.ok(ascii.includes(dll), `Expected DLL import ${dll} in PE binary`);
  }
}

test('validateExecutablePanelUrl accepts clean http/https URLs and blocks injection', () => {
  assert.equal(
    validateExecutablePanelUrl('https://sapekas.example.com/painel/'),
    'https://sapekas.example.com/painel'
  );
  assert.equal(
    validateExecutablePanelUrl('https://sapekas.example.com" & calc.exe'),
    'http://localhost:3000'
  );
  assert.equal(
    validateExecutablePanelUrl('javascript:alert(1)'),
    'http://localhost:3000'
  );
  assert.equal(
    validateExecutablePanelUrl('https://evil.com/%PATH%'),
    'http://localhost:3000'
  );
});

test('buildSapekasOptimizerExe emits a standalone native WebView2 PE64 GUI app with online auth URL and zero secrets', () => {
  const prevKeySecret = process.env.SAPEKAS_KEY_SECRET;
  const prevSessionSecret = process.env.SESSION_SECRET;
  const prevAdminKey = process.env.SAPEKAS_ADMIN_KEY;
  process.env.SAPEKAS_KEY_SECRET = 'TEST_SECRET_VALUE_SHOULD_NOT_BE_IN_EXE_001';
  process.env.SESSION_SECRET = 'TEST_SESSION_SECRET_SHOULD_NOT_BE_IN_EXE_002';
  process.env.SAPEKAS_ADMIN_KEY = 'TEST_ADMIN_KEY_SHOULD_NOT_BE_IN_EXE_003';

  try {
    const url = 'https://sapekas-backend.onrender.com';
    const exe = buildSapekasOptimizerExe(url);
    assertValidPe64Gui(exe, ['KERNEL32.dll', 'USER32.dll', 'SHELL32.dll', 'ADVAPI32.dll', 'gdiplus.dll', 'WS2_32.dll', 'WINHTTP.dll']);

    // Patched UTF-16LE online backend URL inside SAPEKAS_NATIVE_CONFIG_V4 (zero secret bytes)
    assert.ok(exe.includes(Buffer.from('SAPEKAS_NATIVE_CONFIG_V4', 'ascii')));
    assert.ok(!exe.includes(Buffer.from('SAPEKAS_NATIVE_CONFIG_V3', 'ascii')));
    assert.ok(exe.includes(Buffer.from(url, 'utf16le')), 'Expected UTF-16LE backend URL inside SapekasOptimizer.exe');

    // Must NEVER embed server secrets or legacy offline HMAC key verification strings
    assert.ok(!exe.includes(Buffer.from('TEST_SECRET_VALUE_SHOULD_NOT_BE_IN_EXE_001', 'ascii')));
    assert.ok(!exe.includes(Buffer.from('TEST_SESSION_SECRET_SHOULD_NOT_BE_IN_EXE_002', 'ascii')));
    assert.ok(!exe.includes(Buffer.from('TEST_ADMIN_KEY_SHOULD_NOT_BE_IN_EXE_003', 'ascii')));
    assert.ok(!exe.includes(Buffer.from('VerifySapekasKeySignature', 'ascii')));

    // Embedded SPKPAK1 asset bundle (HTML/CSS/JS/images packed inside .exe so UI opens even offline)
    assert.ok(exe.includes(Buffer.from('SPKPAK1\0', 'ascii')), 'Expected embedded SPKPAK1 bundle inside SapekasOptimizer.exe');
    assert.ok(exe.includes(Buffer.from('/index.html', 'utf8')), 'Expected /index.html inside SPKPAK1');
    assert.ok(exe.includes(Buffer.from('/spk-mascot.png', 'utf8')), 'Expected /spk-mascot.png inside SPKPAK1');

    // WinHTTP desktop client header & graceful offline backend status payload
    assert.ok(exe.includes(Buffer.from('X-Sapekas-Client: desktop-webview2', 'utf16le')));
    assert.ok(exe.includes(Buffer.from('backendOnline":false', 'utf8')));

    // Client .exe local server must block admin endpoints and never expose admin key generation UI
    assert.ok(exe.includes(Buffer.from('/api/auth/bootstrap-admin', 'utf8')));
    assert.ok(exe.includes(Buffer.from('/api/auth/admin-key-claim', 'utf8')));
    assert.ok(exe.includes(Buffer.from('/api/keys', 'utf8')));
    assert.ok(!exe.includes(Buffer.from('Sapekas_Admin_Bootstrap', 'utf8')));

    // Native WebView2 window, desktop bridge, and TopMost Mira Fixa overlay markers
    assert.ok(exe.includes(Buffer.from('SapekasOptimizerMainWnd', 'utf16le')));
    assert.ok(exe.includes(Buffer.from('SapekasMiraOverlayWnd', 'utf16le')));
    assert.ok(exe.includes(Buffer.from('window.__SAPEKAS_DESKTOP__', 'utf16le')));

    // Must NEVER launch external Chrome or Microsoft Edge browsers
    assert.ok(!exe.includes(Buffer.from('msedge.exe', 'utf16le')));
    assert.ok(!exe.includes(Buffer.from('chrome.exe', 'utf16le')));
  } finally {
    if (prevKeySecret === undefined) delete process.env.SAPEKAS_KEY_SECRET;
    else process.env.SAPEKAS_KEY_SECRET = prevKeySecret;
    if (prevSessionSecret === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = prevSessionSecret;
    if (prevAdminKey === undefined) delete process.env.SAPEKAS_ADMIN_KEY;
    else process.env.SAPEKAS_ADMIN_KEY = prevAdminKey;
  }
});

test('buildCrosshairGdiCommands supports all 6 crosshair styles and outline ordering', () => {
  assert.equal(hexToWin32ColorRef('#ff0088'), 0x008800ff);
  assert.notEqual(hexToWin32ColorRef('#030201'), 0x00010203); // colorkey collision guard

  const styles = ['cross', 'dot', 'cross-dot', 'x', 'circle-dot', 'brackets'] as const;
  for (const style of styles) {
    const cmds = buildCrosshairGdiCommands({
      style,
      color: '#a855f7',
      size: 14,
      thickness: 2,
      gap: 4,
      outline: true,
      outlineWidth: 1,
      centerDot: true,
      dotSize: 3,
    });
    assert.ok(cmds.length >= 2, `Style ${style} should produce GDI commands`);
    // First command with outline=true should be black outline (0x00000000)
    assert.equal(cmds[0].colorref, 0x00000000);
  }
});

test('buildSapekasCrosshairExe emits a valid 64-bit Windows GUI PE executable with GDI/User32 imports', () => {
  const exe = buildSapekasCrosshairExe({
    style: 'cross-dot',
    color: '#c084fc',
    size: 16,
    thickness: 2,
    gap: 5,
    opacity: 95,
    outline: true,
    outlineWidth: 1,
    offsetX: 2,
    offsetY: -1,
  });
  assertValidPe64Gui(exe, ['KERNEL32.dll', 'USER32.dll', 'GDI32.dll']);
  assert.ok(exe.includes(Buffer.from('SapekasMiraWnd', 'utf16le')));
  assert.ok(exe.includes(Buffer.from('Sapekas Mira Fixa', 'utf16le')));
});
