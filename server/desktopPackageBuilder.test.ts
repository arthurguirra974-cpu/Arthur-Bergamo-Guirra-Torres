import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { buildDesktopSourceZip, buildZipArchive, crc32 } from './desktopPackageBuilder';

test('crc32 matches standard IEEE 802.3 check vector', () => {
  assert.equal(crc32(Buffer.from('123456789', 'ascii')), 0xcbf43926);
});

test('buildZipArchive generates valid PKZIP archive with local and central headers', () => {
  const zip = buildZipArchive([
    { name: 'hello.txt', data: Buffer.from('Sapekas Optimizer Test', 'utf8') },
    { name: 'nested/data.json', data: Buffer.from('{"ok":true}', 'utf8') },
  ]);

  assert.equal(zip.readUInt32LE(0), 0x04034b50); // Local File Header
  assert.ok(zip.includes(Buffer.from('hello.txt', 'utf8')));
  assert.ok(zip.includes(Buffer.from('nested/data.json', 'utf8')));
  // End of Central Directory (last 22 bytes)
  assert.equal(zip.readUInt32LE(zip.length - 22), 0x06054b50);
  assert.equal(zip.readUInt16LE(zip.length - 14), 2); // total entries = 2
});

test('buildDesktopSourceZip includes complete native WebView2 + TopMost Crosshair project', () => {
  const panelUrl = 'https://sapekas-painel.run.app';
  const zip = buildDesktopSourceZip(panelUrl);

  const requiredEntries = [
    'SapekasOptimizer-Desktop/src/Program.cs',
    'SapekasOptimizer-Desktop/src/MainWindow.cs',
    'SapekasOptimizer-Desktop/src/CrosshairOverlayForm.cs',
    'SapekasOptimizer-Desktop/src/LocalPanelServer.cs',
    'SapekasOptimizer-Desktop/SapekasOptimizer.csproj',
    'SapekasOptimizer-Desktop/app.manifest',
    'SapekasOptimizer-Desktop/sapekas-icon.ico',
    'SapekasOptimizer-Desktop/Build-SapekasOptimizer.bat',
    'SapekasOptimizer-Desktop/LEIA-ME.txt',
    'SapekasOptimizer-Desktop/sapekas.config.json',
    'SapekasOptimizer-Desktop/tools/SapekasMiraFixa.exe',
  ];

  for (const name of requiredEntries) {
    assert.ok(
      zip.includes(Buffer.from(name, 'utf8')),
      `Expected ZIP archive to contain ${name}`
    );
  }
});

test('desktop C# sources enforce WebView2 embedded window, TopMost click-through crosshair, and C# 5 csc.exe compatibility', () => {
  const csFiles = [
    'desktop/src/Program.cs',
    'desktop/src/MainWindow.cs',
    'desktop/src/CrosshairOverlayForm.cs',
    'desktop/src/LocalPanelServer.cs',
  ];

  for (const relPath of csFiles) {
    const content = fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
    // Reject C# 6+ features that would break built-in Windows .NET 4.x csc.exe
    assert.ok(!content.includes('#nullable'), `${relPath} must not use #nullable`);
    assert.ok(!/\$\"/.test(content), `${relPath} must not use interpolated strings $"..."`);
    assert.ok(!/\?\./.test(content), `${relPath} must not use null-conditional ?. operator`);
    assert.ok(!/\busing var\b/.test(content), `${relPath} must not use C# 8 using var`);
  }

  const mainCs = fs.readFileSync(path.resolve(process.cwd(), 'desktop/src/MainWindow.cs'), 'utf8');
  assert.match(mainCs, /Microsoft\.Web\.WebView2\.WinForms/);
  assert.match(mainCs, /NewWindowRequested/);
  assert.match(mainCs, /e\.Handled = true/);
  assert.match(mainCs, /window\.__SAPEKAS_DESKTOP__/);
  assert.match(mainCs, /CloseOverlayCompletely/);

  const overlayCs = fs.readFileSync(
    path.resolve(process.cwd(), 'desktop/src/CrosshairOverlayForm.cs'),
    'utf8'
  );
  assert.match(overlayCs, /UpdateLayeredWindow/);
  assert.match(overlayCs, /WS_EX_TRANSPARENT/);
  assert.match(overlayCs, /WS_EX_TOPMOST/);
  assert.match(overlayCs, /WS_EX_NOACTIVATE/);
  assert.match(overlayCs, /WM_NCHITTEST/);
  assert.match(overlayCs, /HTTRANSPARENT/);
  assert.match(overlayCs, /Screen\.PrimaryScreen\.Bounds/);
  assert.match(overlayCs, /RegisterHotKey/);
  assert.match(overlayCs, /SetWindowPos/);
  assert.ok(!/Cursor\.Position/.test(overlayCs), 'Crosshair must NEVER follow Cursor.Position');
});
