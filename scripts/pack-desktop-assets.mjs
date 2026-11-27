import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const distDir = path.resolve(rootDir, 'dist');
const outPakPath = path.resolve(rootDir, 'desktop', 'native', 'sapekas_app.pak');

if (!fs.existsSync(distDir)) {
  console.error(`dist directory not found at ${distDir}. Run "npm run build" first.`);
  process.exit(1);
}

const SKIP_FILES = new Set([
  '/sw.js',
  '/registerSW.js',
  '/manifest.webmanifest',
]);

function getMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  switch (ext) {
    case '.html':
      return 'text/html; charset=utf-8';
    case '.js':
    case '.mjs':
      return 'application/javascript; charset=utf-8';
    case '.css':
      return 'text/css; charset=utf-8';
    case '.png':
      return 'image/png';
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.svg':
      return 'image/svg+xml';
    case '.ico':
      return 'image/x-icon';
    case '.json':
      return 'application/json; charset=utf-8';
    case '.woff':
      return 'font/woff';
    case '.woff2':
      return 'font/woff2';
    case '.webp':
      return 'image/webp';
    default:
      return 'application/octet-stream';
  }
}

function collectFiles(dir, prefix = '') {
  const results = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    const rel = `${prefix}/${entry.name}`;
    if (entry.isDirectory()) {
      if (rel === '/src' || rel === '/assets/aistudio') continue;
      results.push(...collectFiles(full, rel));
    } else if (entry.isFile()) {
      if (SKIP_FILES.has(rel)) continue;
      if (/^\/workbox-.*\.js$/.test(rel)) continue;
      if (/^\/assets\/workbox-window.*\.js$/.test(rel)) continue;
      if (/^\/(pwa-.*|apple-touch-icon)\.png$/.test(rel)) continue;
      if (rel.endsWith('.map')) continue;

      let buf = fs.readFileSync(full);
      if (rel === '/index.html') {
        // Strip external Google Fonts links and SW tags so offline WebView2 never stalls on network lookups
        let html = buf.toString('utf8');
        html = html.replace(/<link[^>]+fonts\.googleapis\.com[^>]*>\s*/gi, '');
        html = html.replace(/<link[^>]+fonts\.gstatic\.com[^>]*>\s*/gi, '');
        html = html.replace(/<link[^>]+rel="manifest"[^>]*>\s*/gi, '');
        html = html.replace(/<script[^>]+registerSW\.js[^>]*><\/script>\s*/gi, '');
        buf = Buffer.from(html, 'utf8');
      }

      results.push({
        route: rel,
        mime: getMimeType(rel),
        data: buf,
      });
    }
  }
  return results;
}

const files = collectFiles(distDir);
if (!files.some((f) => f.route === '/index.html')) {
  console.error('Missing /index.html inside dist/');
  process.exit(1);
}

// Binary layout:
// [0..7]   "SPKPAK1\0" (8 bytes)
// [8..11]  uint32 LE entryCount
// Header entries (each):
//   uint16 LE pathLen
//   uint16 LE mimeLen
//   uint32 LE dataOffset
//   uint32 LE dataLength
//   char[pathLen] path (UTF-8)
//   char[mimeLen] mime (UTF-8)
// Followed by raw payload bytes.

let tableSize = 12;
const prepared = files.map((f) => {
  const pathBuf = Buffer.from(f.route, 'utf8');
  const mimeBuf = Buffer.from(f.mime, 'utf8');
  tableSize += 12 + pathBuf.length + mimeBuf.length;
  return { pathBuf, mimeBuf, data: f.data, route: f.route };
});

let cursor = tableSize;
for (const item of prepared) {
  item.offset = cursor;
  cursor += item.data.length;
}

const outBuf = Buffer.alloc(cursor);
Buffer.from('SPKPAK1\0', 'ascii').copy(outBuf, 0);
outBuf.writeUInt32LE(prepared.length, 8);

let tblPtr = 12;
for (const item of prepared) {
  outBuf.writeUInt16LE(item.pathBuf.length, tblPtr);
  outBuf.writeUInt16LE(item.mimeBuf.length, tblPtr + 2);
  outBuf.writeUInt32LE(item.offset, tblPtr + 4);
  outBuf.writeUInt32LE(item.data.length, tblPtr + 8);
  item.pathBuf.copy(outBuf, tblPtr + 12);
  item.mimeBuf.copy(outBuf, tblPtr + 12 + item.pathBuf.length);
  tblPtr += 12 + item.pathBuf.length + item.mimeBuf.length;
  item.data.copy(outBuf, item.offset);
}

fs.writeFileSync(outPakPath, outBuf);
console.log(
  `Packed ${prepared.length} assets into ${path.relative(rootDir, outPakPath)} (${(outBuf.length / 1024).toFixed(1)} KB)`
);
