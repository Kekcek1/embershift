#!/usr/bin/env node
/* Full browser playthrough: three rooms, objectives, contracts, evacuation. */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = path.resolve(process.argv[2] || '.');
const url = pathToFileURL(path.join(root, 'index.html')).href;
const browser = ['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'].find(existsSync);
if (!browser) { console.error('browser not found'); process.exit(2); }
const tmpRoot = process.env.OPENCODE_TMP || 'G:\\0_PROGRAMS\\opencode-2.2.1\\tmp';
await mkdir(tmpRoot, { recursive: true });
const profile = await mkdtemp(path.join(tmpRoot, 'embers-play-'));
const port = 9950 + Math.floor(Math.random() * 40);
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

try {
  let wsUrl = null;
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline && !wsUrl) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(1000) });
      if (res.ok) { const list = await res.json(); wsUrl = list.find((t) => t.type === 'page')?.webSocketDebuggerUrl ?? null; }
    } catch {}
    if (!wsUrl) await sleep(150);
  }
  if (!wsUrl) throw new Error('chrome did not start');
  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', () => reject(new Error('cdp failed')), { once: true });
  });
  let seq = 0;
  const pending = new Map();
  ws.addEventListener('message', (event) => {
    let msg; try { msg = JSON.parse(event.data); } catch { return; }
    if (!msg.id) return;
    const p = pending.get(msg.id); if (!p) return;
    pending.delete(msg.id);
    if (msg.error) p.reject(new Error(msg.error.message)); else p.resolve(msg.result);
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++seq; pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async (expression) => {
    const res = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
    return res.result.value;
  };
  const key = async (type, k, code, vk) => {
    const p = { type, key: k, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk };
    if (type === 'keyDown' && k.length === 1) p.text = k;
    await send('Input.dispatchKeyEvent', p);
  };

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Page.navigate', { url: `${url}?debug=1` });
  await sleep(900);
  await evaluate(`__embershift.start(20261126, 0)`);
  await sleep(300);
  await evaluate(`__embershift.app.intro = 0`);

  const log = [];
  for (let stage = 0; stage < 3; stage++) {
    const info = await evaluate(`(() => {
      __embershift.app.intro = 0;
      const s = __embershift.state();
      return { stage: s.run.stage, module: s.objects.length ? __embershift.currentRoom().module : '?', objects: s.objects };
    })()`);
    const goals = info.objects.filter(o => ['resident', 'crate', 'valve', 'vent'].includes(o.type) && !o.done);
    for (const o of goals) {
      const hold = o.type === 'valve' ? 9000 : (o.type === 'vent' ? 2500 : 2600);
      await evaluate(`(() => {
        const o = __embershift.state().objects.find(x => x.type === '${o.type}' && x.x === ${o.x} && x.y === ${o.y});
        __embershift.teleport(o.x * 12 - 2, o.y * 12);
        __embershift.app.run.hp = 5; __embershift.app.run.o2 = 100; __embershift.app.run.risk = 0;
        __embershift.app.run.heat = 60; __embershift.app.run.heatOn = true; __embershift.app.run.tools = 5;
      })()`);
      await sleep(120);
      await key('keyDown', 'e', 'KeyE', 69);
      await sleep(hold);
      await key('keyUp', 'e', 'KeyE', 69);
      await sleep(120);
    }
    const status = await evaluate(`(() => {
      const s = __embershift.state();
      const done = s.objects.filter(o => ['resident','crate','valve','vent'].includes(o.type));
      const room = __embershift.currentRoom();
      __embershift.teleport(room.exit.x * 12 + 2, room.exit.y * 12);
      return { stage: s.run.stage, done: done.map(o => o.type + ':' + o.done), rescued: s.run.rescued, blueprints: s.run.blueprints, relays: s.run.relays };
    })()`);
    log.push(status);
    await sleep(120);
    await key('keyDown', 'e', 'KeyE', 69);
    await sleep(150);
    await key('keyUp', 'e', 'KeyE', 69);
    await sleep(500);
    const now = await evaluate('__embershift.state()');
    if (now.screen === 'contract') {
      await key('keyDown', 'Enter', 'Enter', 13);
      await sleep(150);
      await key('keyUp', 'Enter', 'Enter', 13);
      await sleep(500);
    }
  }

  const finalState = await evaluate(`(() => { const s = __embershift.state(); const stored = JSON.parse(localStorage.getItem('embershift.save.v1')); return { screen: s.screen, run: s.run, checkpoint: s.checkpoint, meta: stored && stored.meta }; })()`);
  console.log('ROOMS', JSON.stringify(log));
  console.log('FINAL', JSON.stringify({ screen: finalState.screen, rooms: finalState.run && finalState.run.rooms, rescued: finalState.run && finalState.run.rescued, blueprints: finalState.run && finalState.run.blueprints, relays: finalState.run && finalState.run.relays, meta: finalState.meta && { runs: finalState.meta.runs, wins: finalState.meta.wins, survivors: finalState.meta.survivors, blueprints: finalState.meta.blueprints, relays: finalState.meta.relays } }));
  const ok = finalState.screen === 'result' && finalState.meta && finalState.meta.wins === 1 && finalState.checkpoint === false;
  console.log(ok ? 'PLAYTHROUGH OK' : 'PLAYTHROUGH FAIL');
  ws.close();
  process.exitCode = ok ? 0 : 1;
} catch (e) {
  console.error('PLAYTHROUGH ERROR', e.message);
  process.exitCode = 1;
} finally {
  kill();
  for (let i = 0; i < 20; i++) {
    try { await rm(profile, { recursive: true, force: true }); break; } catch { await sleep(150); }
  }
}
