import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildClientInstallerBat,
  buildExeBuilderBat,
  sanitizePanelUrl,
} from './clientDistribution';

test('sanitizePanelUrl allows valid http/https origins and strips injection characters', () => {
  assert.equal(
    sanitizePanelUrl('https://sapekas.example.com/'),
    'https://sapekas.example.com'
  );
  assert.equal(
    sanitizePanelUrl('https://sapekas.example.com/app/'),
    'https://sapekas.example.com/app'
  );
  assert.equal(
    sanitizePanelUrl('javascript:alert(1)', 'https://fallback.local'),
    'https://fallback.local'
  );
  assert.equal(
    sanitizePanelUrl('https://sapekas.example.com" & calc.exe', 'https://fallback.local'),
    'https://fallback.local'
  );
});

test('buildClientInstallerBat produces valid Windows installer with desktop shortcut and mascot icon', () => {
  const bat = buildClientInstallerBat('https://sapekas.example.com/');
  assert.match(bat, /@echo off/);
  assert.match(bat, /set "APP_URL=https:\/\/sapekas\.example\.com"/);
  assert.match(bat, /set "ICON_URL=https:\/\/sapekas\.example\.com\/spk-mascot\.png"/);
  assert.match(bat, /Sapekas Optimizer\.lnk/);
  assert.match(bat, /--app=/);
});

test('buildExeBuilderBat emits native csc.exe winexe compiler with embedded C# launcher source', () => {
  const bat = buildExeBuilderBat('https://sapekas.example.com');
  assert.match(bat, /csc\.exe/);
  assert.match(bat, /\/target:winexe/);
  assert.match(bat, /SapekasOptimizer\.exe/);
  assert.match(bat, /\/win32icon:/);

  const b64Match = bat.match(/FromBase64String\('([A-Za-z0-9+/=]+)'\)/);
  assert.ok(b64Match && b64Match[1]);
  const decodedCs = Buffer.from(b64Match[1], 'base64').toString('utf8');
  assert.match(decodedCs, /class SapekasDesktopApp/);
  assert.match(decodedCs, /https:\/\/sapekas\.example\.com/);
  assert.match(decodedCs, /--user-data-dir=/);
});
