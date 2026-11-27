import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import {
  buildSapekasCrosshairExe,
  validateExecutablePanelUrl,
} from './windowsExeGenerator.ts';

export interface ZipEntryInput {
  name: string;
  data: Buffer;
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC32_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * Pure TypeScript PKZIP builder (Deflate + CRC32 + UTF-8 filenames).
 * Requires zero external binaries (zip/7z) so the server builds valid .zip
 * archives reliably on any Linux/Windows host.
 */
export function buildZipArchive(entries: ZipEntryInput[]): Buffer {
  const localChunks: Buffer[] = [];
  const centralChunks: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const cleanName = entry.name.replace(/\\/g, '/').replace(/^\/+/, '');
    const nameBuf = Buffer.from(cleanName, 'utf8');
    const raw = entry.data;
    const compressed = zlib.deflateRawSync(raw);
    const useDeflate = compressed.length < raw.length;
    const payload = useDeflate ? compressed : raw;
    const method = useDeflate ? 8 : 0;
    const crc = crc32(raw);

    // Local File Header (30 bytes + filename)
    const lfh = Buffer.alloc(30);
    lfh.writeUInt32LE(0x04034b50, 0);
    lfh.writeUInt16LE(20, 4); // version needed: 2.0
    lfh.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    lfh.writeUInt16LE(method, 8);
    lfh.writeUInt16LE(0, 10); // mod time
    lfh.writeUInt16LE(0x5421, 12); // mod date
    lfh.writeUInt32LE(crc, 14);
    lfh.writeUInt32LE(payload.length, 18);
    lfh.writeUInt32LE(raw.length, 22);
    lfh.writeUInt16LE(nameBuf.length, 26);
    lfh.writeUInt16LE(0, 28); // extra len

    localChunks.push(lfh, nameBuf, payload);

    // Central Directory Header (46 bytes + filename)
    const cdh = Buffer.alloc(46);
    cdh.writeUInt32LE(0x02014b50, 0);
    cdh.writeUInt16LE(20, 4); // version made by
    cdh.writeUInt16LE(20, 6); // version needed
    cdh.writeUInt16LE(0x0800, 8); // UTF-8 flag
    cdh.writeUInt16LE(method, 10);
    cdh.writeUInt16LE(0, 12);
    cdh.writeUInt16LE(0x5421, 14);
    cdh.writeUInt32LE(crc, 16);
    cdh.writeUInt32LE(payload.length, 20);
    cdh.writeUInt32LE(raw.length, 24);
    cdh.writeUInt16LE(nameBuf.length, 28);
    cdh.writeUInt16LE(0, 30); // extra len
    cdh.writeUInt16LE(0, 32); // comment len
    cdh.writeUInt16LE(0, 34); // disk start
    cdh.writeUInt16LE(0, 36); // internal attrs
    cdh.writeUInt32LE(0, 38); // external attrs
    cdh.writeUInt32LE(offset, 42); // relative offset of local header

    centralChunks.push(cdh, nameBuf);
    offset += lfh.length + nameBuf.length + payload.length;
  }

  const centralDir = Buffer.concat(centralChunks);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localChunks, centralDir, eocd]);
}

function collectFilesRecursively(
  dirPath: string,
  archivePrefix: string,
  out: ZipEntryInput[]
): void {
  if (!fs.existsSync(dirPath)) return;
  const items = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const item of items) {
    if (item.name === 'node_modules' || item.name === 'build' || item.name === 'release') {
      continue;
    }
    const fullPath = path.join(dirPath, item.name);
    const entryName = `${archivePrefix}/${item.name}`;
    if (item.isDirectory()) {
      collectFilesRecursively(fullPath, entryName, out);
    } else if (item.isFile()) {
      out.push({
        name: entryName,
        data: fs.readFileSync(fullPath),
      });
    }
  }
}

/**
 * Packages the complete native Windows Desktop project (WebView2 WinForms shell,
 * integrated TopMost UpdateLayeredWindow crosshair overlay, 1-click Build-SapekasOptimizer.bat,
 * mascot icon, manifest, prebuilt dist/ static assets, and standalone MiraFixa.exe)
 * into a downloadable ZIP archive.
 */
export function buildDesktopSourceZip(rawPanelUrl: string, rootDir = process.cwd()): Buffer {
  const safeUrl = validateExecutablePanelUrl(rawPanelUrl, '');
  const desktopDir = path.resolve(rootDir, 'desktop');
  const distDir = path.resolve(rootDir, 'dist');

  const entries: ZipEntryInput[] = [];
  collectFilesRecursively(desktopDir, 'SapekasOptimizer-Desktop', entries);

  // Include built frontend dist/ inside desktop bundle so offline/standalone mode works
  if (fs.existsSync(distDir)) {
    collectFilesRecursively(distDir, 'SapekasOptimizer-Desktop/dist', entries);
  }

  // Embed pre-configured sapekas.config.json pointing to the owner's panelUrl
  const configJson = JSON.stringify(
    {
      appName: 'Sapekas Optimizer',
      panelUrl: safeUrl,
      integratedCrosshair: true,
    },
    null,
    2
  );
  entries.push({
    name: 'SapekasOptimizer-Desktop/sapekas.config.json',
    data: Buffer.from(configJson, 'utf8'),
  });

  // Include standalone native PE32+ crosshair tool as a bonus helper
  const defaultCrosshairExe = buildSapekasCrosshairExe({});
  entries.push({
    name: 'SapekasOptimizer-Desktop/tools/SapekasMiraFixa.exe',
    data: defaultCrosshairExe,
  });

  return buildZipArchive(entries);
}
