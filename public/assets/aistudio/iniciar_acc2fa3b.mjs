import {createUtilityServer} from './server.mjs';
import {spawn} from 'node:child_process';

const address = 'http://127.0.0.1:8795';

function openBrowser() {
  if (process.argv.includes('--no-browser')) return;
  spawn('rundll32.exe', ['url.dll,FileProtocolHandler', address], {
    windowsHide: true,
    detached: true,
    stdio: 'ignore'
  }).unref();
}

let running = false;
try {
  const response = await fetch(address + '/api/build', { signal: AbortSignal.timeout(1500) });
  running = response.ok && (await response.text()).includes('lamion-dll-compat-v10');
} catch {}

if (running) {
  console.log('O painel já está iniciado. Abrindo...');
  openBrowser();
} else {
  const server = createUtilityServer();
  server.on('error', error => {
    console.error(error.code === 'EADDRINUSE' ? 'A porta 8795 está ocupada por outro programa. Feche-o e tente novamente.' : error.message);
    process.exitCode = 1;
  });
  server.listen(8795, '127.0.0.1', () => {
    console.log('==================================================');
    console.log('      LÂMION VIP - TOTALMENTE DESBLOQUEADO        ');
    console.log('      Sem proteção de Discord | Sem chave de licença');
    console.log('      Painel iniciado em: ' + address);
    console.log('==================================================');
    openBrowser();
  });
}
