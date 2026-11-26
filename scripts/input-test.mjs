#!/usr/bin/env node
/* Browser input + persistence acceptance test. One Chrome, fresh profile. */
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
const profile = await mkdtemp(path.join(tmpRoot, 'embers-input-'));
const port = 9800 + Math.floor(Math.random() * 150);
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

const results = [];
let failed = 0;
function check(name, cond, extra) {
  results.push({ name, ok: !!cond, extra });
  if (!cond) failed++;
}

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
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: `${url}?debug=1` });
  await sleep(900);

  // Start a real run (not demo) and verify entry.
  let st = await evaluate(`(() => { __embershift.start(20261126, 0); return __embershift.state(); })()`);
  check('run starts', st.screen === 'game' && st.run && st.run.stage === 0 && st.player, st);
  check('run checkpoint saved', st.checkpoint === true, st.checkpoint);

  // Desktop keyboard movement.
  await sleep(200);
  const beforeX = (await evaluate('__embershift.state().player.x'));
  await key('keyDown', 'd', 'KeyD', 68);
  await sleep(550);
  await key('keyUp', 'd', 'KeyD', 68);
  await sleep(80);
  const afterX = (await evaluate('__embershift.state().player.x'));
  check('keyboard moves player', afterX > beforeX + 2, { beforeX, afterX });

  // Keyboard interaction with a nearby resident.
  const placed = await evaluate(`(() => {
    const s = __embershift.state();
    const r = s.objects.find(o => o.type === 'resident' && !o.done);
    if (!r) return null;
    __embershift.teleport(r.x * 12 - 2, r.y * 12);
    return { rescued: __embershift.state().run.rescued, target: r };
  })()`);
  check('resident target found', !!placed, placed);
  if (placed) {
    await key('keyDown', 'e', 'KeyE', 69);
    await sleep(2200);
    await key('keyUp', 'e', 'KeyE', 69);
    await sleep(120);
    const rescued = await evaluate('__embershift.state().run.rescued');
    check('keyboard interaction rescues', rescued > placed.rescued, { before: placed.rescued, after: rescued });
  }

  // Persistence: checkpoint survives reload and restores the same room.
  const before = await evaluate(`(() => { __embershift.save(); const s = __embershift.state(); const r = __embershift.currentRoom(); return { hash: s.roomHash, run: s.run, room: { stage: s.run.stage, module: r.module, hash: __embershift.roomHash(r), entrance: r.entrance, exit: r.exit, objects: r.objects.length } }; })()`);
  await send('Page.navigate', { url: `${url}?debug=1` });
  await sleep(900);
  const restored = await evaluate(`(() => { const s = __embershift.state(); return { checkpoint: s.checkpoint, screen: s.screen }; })()`);
  check('checkpoint restored after reload', restored.checkpoint === true && restored.screen === 'atlas', restored);
  const resumed = await evaluate(`(() => { __embershift.continueRun(); const s = __embershift.state(); const r = __embershift.currentRoom(); return { hash: s.roomHash, run: s.run, screen: s.screen, room: { stage: s.run.stage, module: r.module, hash: __embershift.roomHash(r), entrance: r.entrance, exit: r.exit, objects: r.objects.length } }; })()`);
  check('resume returns to run', resumed.screen === 'game', resumed.screen);
  check('resume same room hash', resumed.hash === before.hash, { before: before.room, after: resumed.room });
  check('resume same run state', resumed.run && before.run &&
    resumed.run.stage === before.run.stage && resumed.run.hp === before.run.hp &&
    resumed.run.tools === before.run.tools && resumed.run.heatOn === before.run.heatOn,
    { before: { stage: before.run.stage, hp: before.run.hp }, after: resumed.run && { stage: resumed.run.stage, hp: resumed.run.hp } });

  // Victory and loss persistence.
  const win = await evaluate(`(() => {
    const sr = ESCore.scriptedRun(20261126, 0); __embershift.app.run = sr.run;
    __embershift.finish('won', '');
    return { screen: __embershift.state().screen, meta: __embershift.state(), stored: JSON.parse(localStorage.getItem('embershift.save.v1')) };
  })()`);
  check('victory reaches result', win.screen === 'result', win.screen);
  check('victory saves meta', win.stored && win.stored.meta.wins === 1, win.stored && win.stored.meta);
  check('victory clears checkpoint', win.stored && win.stored.checkpoint === null, win.stored && win.stored.checkpoint);

  const loss = await evaluate(`(() => {
    const run = ESCore.scriptedLoss(20261127, 1); __embershift.app.run = run;
    __embershift.app.screen = 'game';
    __embershift.finish('lost', 'collapse');
    const stored = JSON.parse(localStorage.getItem('embershift.save.v1'));
    return { screen: __embershift.state().screen, stored };
  })()`);
  check('loss reaches result', loss.screen === 'result', loss.screen);
  check('loss saves meta', loss.stored && loss.stored.meta.losses === 1, loss.stored && loss.stored.meta);

  // Corrupt save must start fresh and preserve unrelated keys.
  await evaluate(`(() => {
    localStorage.setItem('unrelated.key', 'keep-me');
    localStorage.setItem('embershift.save.v1', '{broken json');
  })()`);
  await send('Page.navigate', { url: `${url}?debug=1` });
  await sleep(900);
  const corrupt = await evaluate(`(() => ({
    screen: __embershift.state().screen,
    meta: __embershift.state().run === null,
    unrelated: localStorage.getItem('unrelated.key'),
    broken: !!localStorage.getItem('embershift.save.v1.broken')
  }))()`);
  check('corrupt save starts fresh', corrupt.screen === 'atlas' && corrupt.meta, corrupt);
  check('corrupt save keeps unrelated data', corrupt.unrelated === 'keep-me', corrupt);
  check('corrupt save archived', corrupt.broken === true, corrupt);

  // Menu clicks: atlas -> sectors -> run.
  const clickInternal = async (ix, iy) => {
    const rect = await evaluate(`(() => { const r = document.querySelector('canvas').getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height }; })()`);
    const x = rect.left + ix * rect.width / 384;
    const y = rect.top + iy * rect.height / 216;
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  };
  await clickInternal(284, 45);
  await sleep(350);
  const afterNew = await evaluate('__embershift.state().screen');
  check('atlas click opens sectors', afterNew === 'sectors', afterNew);
  await clickInternal(70, 100);
  await sleep(450);
  const afterSector = await evaluate('__embershift.state()');
  check('sector click starts a run', afterSector.screen === 'game' && afterSector.run && afterSector.run.stage === 0, { screen: afterSector.screen, stage: afterSector.run && afterSector.run.stage });

  // Real update-driven loss path (risk reaches 100).
  await evaluate(`(() => { __embershift.app.intro = 0; __embershift.app.run.risk = 99.9; })()`);
  await sleep(900);
  const realLoss = await evaluate(`(() => { const s = __embershift.state(); const stored = JSON.parse(localStorage.getItem('embershift.save.v1')); return { screen: s.screen, losses: stored && stored.meta.losses, checkpoint: stored && stored.checkpoint }; })()`);
  check('risk collapse reaches result', realLoss.screen === 'result', realLoss);
  check('risk collapse saves loss', realLoss.losses === 1 && realLoss.checkpoint === null, realLoss);

  // Mobile touch: stick and action button.
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: `${url}?screen=game&seed=20261126` });
  await sleep(900);
  const touchMode = await evaluate('__embershift.state().touchMode');
  check('mobile layout enables touch', touchMode === true, touchMode);
  const stick = await evaluate(`(() => {
    const c = document.querySelector('canvas'); const r = c.getBoundingClientRect();
    c.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 9, pointerType: 'touch', bubbles: true, clientX: r.left + 30, clientY: r.top + r.height * 0.65 }));
    const a = __embershift.app.stick.active && __embershift.app.stick.dx === 0;
    c.dispatchEvent(new PointerEvent('pointermove', { pointerId: 9, pointerType: 'touch', bubbles: true, clientX: r.left + 70, clientY: r.top + r.height * 0.65 }));
    const b = __embershift.app.stick.dx > 0.2;
    c.dispatchEvent(new PointerEvent('pointerup', { pointerId: 9, pointerType: 'touch', bubbles: true, clientX: r.left + 70, clientY: r.top + r.height * 0.65 }));
    return { active: a, moved: b, cleared: !__embershift.app.stick.active };
  })()`);
  check('touch stick works', stick.active && stick.moved, stick);
  const action = await evaluate(`(() => {
    const c = document.querySelector('canvas'); const r = c.getBoundingClientRect();
    c.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 11, pointerType: 'touch', bubbles: true, clientX: r.left + r.width * 0.85, clientY: r.top + r.height * 0.65 }));
    const held = __embershift.app.actionHeld === true;
    c.dispatchEvent(new PointerEvent('pointerup', { pointerId: 11, pointerType: 'touch', bubbles: true, clientX: r.left + r.width * 0.85, clientY: r.top + r.height * 0.65 }));
    return { held, cleared: __embershift.app.actionHeld === false };
  })()`);
  check('touch action button works', action.held && action.cleared, action);

  ws.close();
} catch (e) {
  check('input test exception', false, e.message);
} finally {
  kill();
  for (let i = 0; i < 20; i++) {
    try { await rm(profile, { recursive: true, force: true }); break; } catch { await sleep(150); }
  }
}

for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.ok ? '' : '  ' + JSON.stringify(r.extra)}`);
console.log(failed ? `INPUT FAIL: ${failed}/${results.length}` : `INPUT OK: ${results.length} checks`);
process.exit(failed ? 1 : 0);
