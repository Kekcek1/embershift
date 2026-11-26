#!/usr/bin/env node
/* One headless Chrome, several deterministic screenshots via CDP. */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = path.resolve(process.argv[2] || '.');
const outDir = path.resolve(process.argv[3] || 'shots');
const base = pathToFileURL(path.join(root, 'index.html')).href;
const shots = [
  { name: 'atlas-1280', w: 1280, h: 800, q: 'screen=atlas&lang=ru' },
  { name: 'sectors-1280', w: 1280, h: 800, q: 'screen=sectors&lang=ru' },
  { name: 'records-1280', w: 1280, h: 800, q: 'screen=records&lang=ru' },
  { name: 'game-1280', w: 1280, h: 800, q: 'screen=game&lang=ru&seed=20261126' },
  { name: 'intro-1280', w: 1280, h: 800, q: 'screen=game&intro=1&lang=ru&seed=20261126' },
  { name: 'pause-1280', w: 1280, h: 800, q: 'screen=pause&lang=ru&seed=20261126' },
  { name: 'help-1280', w: 1280, h: 800, q: 'screen=help&lang=ru&seed=20261126' },
  { name: 'contract-1280', w: 1280, h: 800, q: 'screen=contract&lang=ru&seed=20261126' },
  { name: 'result-1280', w: 1280, h: 800, q: 'screen=result&outcome=win&lang=ru&seed=20261126' },
  { name: 'result-loss-1280', w: 1280, h: 800, q: 'screen=result&outcome=loss&lang=ru&seed=20261126' },
  { name: 'atlas-1280-en', w: 1280, h: 800, q: 'screen=atlas&lang=en' },
  { name: 'sectors-1280-en', w: 1280, h: 800, q: 'screen=sectors&lang=en' },
  { name: 'game-390', w: 390, h: 844, q: 'screen=game&lang=ru&seed=20261126' },
  { name: 'intro-390', w: 390, h: 844, q: 'screen=game&intro=1&lang=ru&seed=20261126' },
  { name: 'pause-390', w: 390, h: 844, q: 'screen=pause&lang=ru&seed=20261126' },
  { name: 'help-390', w: 390, h: 844, q: 'screen=help&lang=ru&seed=20261126' },
  { name: 'atlas-390', w: 390, h: 844, q: 'screen=atlas&lang=ru' },
  { name: 'sectors-390', w: 390, h: 844, q: 'screen=sectors&lang=ru' },
  { name: 'records-390', w: 390, h: 844, q: 'screen=records&lang=ru' },
  { name: 'contract-390', w: 390, h: 844, q: 'screen=contract&lang=ru&seed=20261126' },
  { name: 'result-390', w: 390, h: 844, q: 'screen=result&outcome=win&lang=ru&seed=20261126' },
  { name: 'result-loss-390', w: 390, h: 844, q: 'screen=result&outcome=loss&lang=ru&seed=20261126' },
  { name: 'game-768', w: 768, h: 1024, q: 'screen=game&lang=ru&seed=20261126' }
];

const browser = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
].find(existsSync);
if (!browser) { console.error('browser not found'); process.exit(2); }

await mkdir(outDir, { recursive: true });
const tmpRoot = process.env.OPENCODE_TMP || 'G:\\0_PROGRAMS\\opencode-2.2.1\\tmp';
await mkdir(tmpRoot, { recursive: true });
const profile = await mkdtemp(path.join(tmpRoot, 'embershot-'));
const port = 9400 + Math.floor(Math.random() * 400);
const child = spawn(browser, [
  '--headless=new', '--disable-gpu', '--mute-audio', '--hide-scrollbars',
  '--no-first-run', '--no-default-browser-check', '--disable-extensions',
  '--disable-background-networking', '--allow-file-access-from-files',
  '--remote-allow-origins=*', `--remote-debugging-port=${port}`,
  `--user-data-dir=${profile}`, '--window-size=1280,800', 'about:blank'
], { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
child.stderr.resume();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const kill = () => {
  if (child.pid) child.kill();
  if (process.platform === 'win32') {
    const script = `$p='${profile}'; Get-CimInstance Win32_Process -Filter "Name='chrome.exe' OR Name='msedge.exe'" | Where-Object { $_.CommandLine -like "*$p*" } | ForEach-Object { taskkill /PID $_.ProcessId /T /F }`;
    spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', script], { stdio: 'ignore', windowsHide: true });
  }
};

let ws = null;
try {
  let wsUrl = null;
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline && !wsUrl) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(1000) });
      if (res.ok) {
        const list = await res.json();
        wsUrl = list.find((t) => t.type === 'page')?.webSocketDebuggerUrl ?? null;
      }
    } catch {}
    if (!wsUrl) await sleep(150);
  }
  if (!wsUrl) throw new Error('chrome did not start');
  ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', () => reject(new Error('cdp failed')), { once: true });
  });
  let seq = 0;
  const pending = new Map();
  ws.addEventListener('message', (event) => {
    let msg; try { msg = JSON.parse(event.data); } catch { return; }
    if (!msg.id) return;
    const p = pending.get(msg.id);
    if (!p) return;
    pending.delete(msg.id);
    if (msg.error) p.reject(new Error(msg.error.message)); else p.resolve(msg.result);
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
  await send('Page.enable');
  await send('Runtime.enable');
  for (const s of shots) {
    await send('Emulation.setDeviceMetricsOverride', {
      width: s.w, height: s.h, deviceScaleFactor: 1, mobile: false
    });
    await send('Page.navigate', { url: `${base}?${s.q}` });
    await sleep(1100);
    const result = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    await writeFile(path.join(outDir, `${s.name}.png`), Buffer.from(result.data, 'base64'));
    console.log(`${s.name}: ${s.w}x${s.h}`);
  }
  ws.close();
} finally {
  kill();
  for (let i = 0; i < 20; i++) {
    try { await rm(profile, { recursive: true, force: true }); break; } catch { await sleep(150); }
  }
}
