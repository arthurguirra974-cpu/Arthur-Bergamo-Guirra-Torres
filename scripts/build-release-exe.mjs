import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildSapekasOptimizerExe,
  validateExecutablePanelUrl,
} from '../server/windowsExeGenerator.ts';

const rawTarget =
  process.argv[2] ||
  process.env.BACKEND_URL ||
  process.env.APP_URL ||
  'http://localhost:3000';

const safeUrl = validateExecutablePanelUrl(rawTarget);
const outDir = path.resolve(process.cwd(), 'desktop', 'release');
const outFile = path.resolve(outDir, 'SapekasOptimizer.exe');

const exe = buildSapekasOptimizerExe(safeUrl);
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(outFile, exe);

console.log(
  `SapekasOptimizer.exe gerado em ${path.relative(process.cwd(), outFile)} (${(exe.length / 1024 / 1024).toFixed(2)} MB) -> backend: ${safeUrl}`
);
