const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const TUNNEL_URL_FILE = path.join(__dirname, '.tunnel_url');
const BIN_PATH = path.join(__dirname, 'bin', 'cloudflared');

let cloudflaredProc = null;

function startTunnel() {
  console.log('[TUNNEL] Iniciando Cloudflare Tunnel...');
  cloudflaredProc = spawn(BIN_PATH, ['tunnel', '--url', 'http://localhost:4000'], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const handleOutput = (data) => {
    const text = data.toString();
    process.stdout.write(text);
    const match = text.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);
    if (match) {
      const url = match[0];
      console.log('\n[TUNNEL] ✅ URL pública ativa detectada:', url);
      fs.writeFileSync(TUNNEL_URL_FILE, url, 'utf8');
    }
  };

  cloudflaredProc.stdout.on('data', handleOutput);
  cloudflaredProc.stderr.on('data', handleOutput);

  cloudflaredProc.on('exit', (code, signal) => {
    console.warn(`[TUNNEL] cloudflared finalizado (código: ${code}, sinal: ${signal}). Reiniciando em 3s...`);
    try { fs.unlinkSync(TUNNEL_URL_FILE); } catch {}
    setTimeout(startTunnel, 3000);
  });
}

process.on('SIGINT', () => {
  if (cloudflaredProc) cloudflaredProc.kill();
  try { fs.unlinkSync(TUNNEL_URL_FILE); } catch {}
  process.exit(0);
});

process.on('SIGTERM', () => {
  if (cloudflaredProc) cloudflaredProc.kill();
  try { fs.unlinkSync(TUNNEL_URL_FILE); } catch {}
  process.exit(0);
});

startTunnel();
