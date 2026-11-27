import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWindowsCrosshairOverlayBat,
  clampCrosshairConfig,
  DEFAULT_CROSSHAIR_CONFIG,
  DEFAULT_CROSSHAIR_PRESETS,
  hexToRgb,
  normalizeHexColor,
} from './crosshair';

test('normalizeHexColor validates and normalizes hex values safely', () => {
  assert.equal(normalizeHexColor('#A855F7'), '#a855f7');
  assert.equal(normalizeHexColor('22c55e'), '#22c55e');
  assert.equal(normalizeHexColor('invalid', '#ffffff'), '#ffffff');
});

test('clampCrosshairConfig constrains numeric ranges and rejects invalid styles', () => {
  const clamped = clampCrosshairConfig({
    // @ts-expect-error testing invalid runtime style fallback
    style: 'unknown-style',
    color: 'not-a-color',
    size: 999,
    thickness: -4,
    gap: 50,
    opacity: 5,
    offsetX: -120,
    offsetY: 120,
  });

  assert.equal(clamped.style, DEFAULT_CROSSHAIR_CONFIG.style);
  assert.equal(clamped.color, DEFAULT_CROSSHAIR_CONFIG.color);
  assert.equal(clamped.size, 40);
  assert.equal(clamped.thickness, 1);
  assert.equal(clamped.gap, 20);
  assert.equal(clamped.opacity, 20);
  assert.equal(clamped.offsetX, -30);
  assert.equal(clamped.offsetY, 30);
});

test('hexToRgb converts hex color accurately', () => {
  assert.deepEqual(hexToRgb('#a855f7'), { r: 168, g: 85, b: 247 });
  assert.deepEqual(hexToRgb('#ffffff'), { r: 255, g: 255, b: 255 });
});

test('default crosshair presets all sanitize cleanly', () => {
  assert.ok(DEFAULT_CROSSHAIR_PRESETS.length >= 4);
  for (const preset of DEFAULT_CROSSHAIR_PRESETS) {
    const clean = clampCrosshairConfig(preset.config);
    assert.equal(clean.style, preset.config.style);
    assert.equal(clean.color, preset.config.color);
  }
});

test('buildWindowsCrosshairOverlayBat emits valid Windows WinForms click-through overlay launcher', () => {
  const bat = buildWindowsCrosshairOverlayBat(
    {
      ...DEFAULT_CROSSHAIR_CONFIG,
      style: 'dot',
      color: '#a855f7',
      size: 16,
    },
    'Pontinho Pro'
  );

  assert.match(bat, /@echo off/);
  assert.match(bat, /Pontinho Pro/);
  assert.match(bat, /\[F8\] Mostrar \/ Ocultar Mira/);
  assert.match(bat, /-EncodedCommand [A-Za-z0-9+/=]+/);

  // Decode the UTF-16LE base64 payload and verify Win32 click-through + style + color
  const match = bat.match(/-EncodedCommand ([A-Za-z0-9+/=]+)/);
  assert.ok(match && match[1]);
  const decodedPs = Buffer.from(match[1], 'base64').toString('utf16le');
  assert.match(decodedPs, /WS_EX_TRANSPARENT/);
  assert.match(decodedPs, /TopMost = true/);
  assert.match(decodedPs, /styleName = "dot"/);
  assert.match(decodedPs, /Color\.FromArgb\(168, 85, 247\)/);
});
