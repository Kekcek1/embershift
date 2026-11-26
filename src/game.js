/* EMBERSHIFT - game runtime. */
(function () {
  'use strict';

  var C = window.ESCore;
  var F = window.ESFont;
  var I = window.ESI18N;
  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');

  var W = 384;
  var H = 216;
  var TS = 12;
  var PLAY_Y = 22;
  var PLAY_H = 168;
  var BOT_Y = 190;
  var COLS = W / TS;
  var ROWS = PLAY_H / TS;
  var KEY = 'embershift.save.v1';

  var COL = {
    ink: '#14100f', deep: '#241a16', wood: '#3d2a20', clay: '#6b4630',
    sand: '#a9774d', bone: '#e9d7b0', cream: '#f6ecd2', ember: '#d9542b',
    flame: '#f2a23c', teal: '#2f6b62', water: '#4d9aa8', toxic: '#8a5a8f'
  };

  var ICONS = {
    heart: ['..#.#..', '.#####.', '#######', '#######', '.#####.', '..###..', '...#...'],
    tank: ['..###..', '.#...#.', '#..#..#', '#..#..#', '#..#..#', '#..#..#', '.#####.'],
    flame: ['...#...', '..##...', '..#.#..', '.#..#..', '.#..##.', '##...#.', '..###..'],
    wrench: ['....##.', '...#.#.', '..#..#.', '.#..#..', '#..#...', '#.#....', '##.....'],
    crack: ['...#...', '..#.#..', '.#...#.', '#..#..#', '...#...', '..#.#..', '.#...#.'],
    relay: ['...###.', '..#...#', '..#...#', '..#...#', '..#...#', '..#...#', '..#####'],
    blueprint: ['####.', '#...#', '#.#.#', '#...#', '#.#.#', '#...#', '####.'],
    spore: ['.#...#.', '..###..', '.#####.', '#######', '.#####.', '..###..', '.#...#.'],
    drop: ['...#...', '..###..', '.#####.', '#######', '#######', '.#####.', '..###..'],
    shield: ['.#####.', '#.....#', '#.....#', '.#...#.', '..###..', '...#...', '...#...'],
    lock: ['..###..', '.#...#.', '.#...#.', '#######', '#.....#', '#..#..#', '#######'],
    check: ['.......', '.....#.', '....##.', '#..#...', '#.#....', '##.....', '.......'],
    pause: ['.##.##.', '.##.##.', '.##.##.', '.##.##.', '.##.##.', '.##.##.', '.......'],
    dot: ['.......', '.......', '..##...', '..##...', '.......', '.......', '.......'],
    exit: ['..###..', '.#...#.', '#..#..#', '#..#..#', '#..#..#', '.#...#.', '..###..']
  };

  var app;
  var actx = null;

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function t(key, vars) { return I.t(app.lang, key, vars); }
  function h2(x, y) { return C.mix32((x * 73856093) ^ (y * 19349663)); }

  function txt(s, x, y, color, scale, align) {
    F.draw(ctx, s, x + 1, y + 1, COL.ink, scale || 1, align);
    F.draw(ctx, s, x, y, color, scale || 1, align);
  }
  function textPlain(s, x, y, color, scale, align) {
    F.draw(ctx, s, x, y, color, scale || 1, align);
  }
  function lineH(scale) { return 7 * (scale || 1) + 2; }

  function drawIcon(name, x, y, s, color) {
    var rows = ICONS[name] || ICONS.dot;
    ctx.fillStyle = color;
    for (var r = 0; r < rows.length; r++) {
      for (var c = 0; c < rows[r].length; c++) {
        if (rows[r][c] === '#') ctx.fillRect(x + c * s, y + r * s, s, s);
      }
    }
  }

  function panel(x, y, w, h, fill, border) {
    ctx.fillStyle = fill || COL.deep;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = border || COL.wood;
    ctx.fillRect(x, y, w, 1);
    ctx.fillRect(x, y + h - 1, w, 1);
    ctx.fillRect(x, y, 1, h);
    ctx.fillRect(x + w - 1, y, 1, h);
    ctx.fillStyle = COL.clay;
    ctx.fillRect(x + 2, y + 2, 1, 1);
    ctx.fillRect(x + w - 3, y + 2, 1, 1);
    ctx.fillRect(x + 2, y + h - 3, 1, 1);
    ctx.fillRect(x + w - 3, y + h - 3, 1, 1);
  }

  function bar(x, y, w, h, frac, color, bg) {
    ctx.fillStyle = bg || COL.ink;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, Math.round(w * clamp(frac, 0, 1)), h);
    ctx.fillStyle = COL.clay;
    ctx.fillRect(x, y, w, 1);
    ctx.fillRect(x, y + h - 1, w, 1);
  }

  function addButton(x, y, w, h, label, action, opts) {
    opts = opts || {};
    var idx = app.ui.buttons.length;
    var b = { x: x, y: y, w: w, h: h, label: label, action: action, opts: opts, idx: idx };
    app.ui.buttons.push(b);
    drawButton(b, app.ui.focus === idx && !opts.hud);
    return b;
  }

  function addHit(x, y, w, h, action) {
    var idx = app.ui.buttons.length;
    app.ui.buttons.push({ x: x, y: y, w: w, h: h, action: action, idx: idx, custom: true });
    return idx;
  }

  function drawButton(b, focused) {
    var opts = b.opts || {};
    ctx.fillStyle = opts.primary ? COL.wood : COL.deep;
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.fillStyle = focused ? COL.flame : COL.clay;
    ctx.fillRect(b.x, b.y, b.w, 1);
    ctx.fillRect(b.x, b.y + b.h - 1, b.w, 1);
    ctx.fillRect(b.x, b.y, 1, b.h);
    ctx.fillRect(b.x + b.w - 1, b.y, 1, b.h);
    if (focused) {
      ctx.fillStyle = COL.ember;
      ctx.fillRect(b.x + 2, b.y + 2, 1, 1);
      ctx.fillRect(b.x + b.w - 3, b.y + 2, 1, 1);
      ctx.fillRect(b.x + 2, b.y + b.h - 3, 1, 1);
      ctx.fillRect(b.x + b.w - 3, b.y + b.h - 3, 1, 1);
    }
    var sc = fitScale(b.label, b.w - 10, opts.scale || 2);
    txt(b.label, b.x + b.w / 2, b.y + Math.floor((b.h - 7 * sc) / 2), focused ? COL.cream : COL.bone, sc, 'center');
  }

  function dirButton(x, y, w, h, label, action) {
    return addButton(x, y, w, h, label, action, { scale: 1 });
  }

  function fitScale(label, maxW, pref) {
    var s = pref || 2;
    while (s > 1 && F.measure(label, s) > maxW) s--;
    if (F.measure(label, s) > maxW) return 1;
    return s;
  }

  function drawFocus(x, y, w, h) {
    ctx.fillStyle = COL.flame;
    ctx.fillRect(x, y, w, 1);
    ctx.fillRect(x, y + h - 1, w, 1);
    ctx.fillRect(x, y, 1, h);
    ctx.fillRect(x + w - 1, y, 1, h);
  }

  function truncate(s, max) {
    return s.length > max ? s.slice(0, max - 1) + '.' : s;
  }

  function wrapLines(s, maxW, scale) {
    return F.wrap(s, maxW, scale).split('\n');
  }

  // ---------- storage ----------

  function loadStore() {
    var out = { meta: C.defaultMeta(), settings: C.defaultSettings(), checkpoint: null, status: 'new', raw: null };
    var raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { out.status = 'blocked'; return out; }
    if (!raw) return out;
    out.raw = raw;
    try {
      var obj = JSON.parse(raw);
      if (!obj || obj.v !== 1) throw new Error('bad version');
      var dm = C.defaultMeta();
      var m = obj.meta || {};
      out.meta = Object.assign(dm, m);
      out.meta.unlocks = Object.assign(C.defaultMeta().unlocks, m.unlocks || {});
      if (!Array.isArray(out.meta.best)) out.meta.best = [];
      if (typeof out.meta.survivors !== 'number') out.meta.survivors = 0;
      if (typeof out.meta.blueprints !== 'number') out.meta.blueprints = 0;
      if (typeof out.meta.relays !== 'number') out.meta.relays = 0;
      if (typeof out.meta.runs !== 'number') out.meta.runs = 0;
      if (out.meta.team !== 'menders') out.meta.team = 'engineer';
      var ds = C.defaultSettings();
      out.settings = Object.assign(ds, obj.settings || {});
      if (out.settings.lang !== 'ru' && out.settings.lang !== 'en') out.settings.lang = 'ru';
      out.settings.sound = out.settings.sound !== false;
      out.settings.motion = out.settings.motion !== false;
      out.checkpoint = obj.checkpoint || null;
      out.status = 'ok';
    } catch (e) {
      out.status = 'corrupt';
      try { localStorage.setItem(KEY + '.broken', raw); } catch (e2) {}
    }
    return out;
  }

  function persist() {
    if (app.demo) return;
    try {
      localStorage.setItem(KEY, JSON.stringify({
        v: 1, meta: app.meta, settings: app.settings, checkpoint: app.checkpoint
      }));
      app.saveOk = true;
    } catch (e) {
      if (!app.storageWarned) {
        app.storageWarned = true;
        toast(t('save_corrupt'));
      }
    }
  }

  function dailySeed(d) {
    d = d || new Date();
    return (d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate()) >>> 0;
  }

  function isoWeek(d) {
    var date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    var day = date.getUTCDay() || 7;
    date.setUTCDate(date.getUTCDate() + 4 - day);
    var yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
    return { year: date.getUTCFullYear(), week: Math.ceil(((date - yearStart) / 86400000 + 1) / 7) };
  }

  function weeklyModifier(d) {
    var iw = isoWeek(d || new Date());
    var list = ['calm', 'damp', 'spore', 'ember'];
    return list[(iw.year + iw.week) % list.length];
  }

  // ---------- audio ----------

  function ensureAudio() {
    if (!app.settings.sound) return null;
    if (!actx) {
      try {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (AC) actx = new AC();
      } catch (e) { actx = null; }
    }
    if (actx && actx.state === 'suspended') actx.resume();
    return actx;
  }

  function tone(freq, dur, type, vol, at, slide) {
    var a = ensureAudio();
    if (!a) return;
    try {
      var o = a.createOscillator();
      var g = a.createGain();
      o.type = type || 'square';
      o.frequency.setValueAtTime(freq, at || a.currentTime);
      if (slide) o.frequency.linearRampToValueAtTime(slide, (at || a.currentTime) + dur);
      g.gain.setValueAtTime(0.0001, at || a.currentTime);
      g.gain.exponentialRampToValueAtTime(vol || 0.04, (at || a.currentTime) + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, (at || a.currentTime) + dur);
      o.connect(g);
      g.connect(a.destination);
      o.start(at || a.currentTime);
      o.stop((at || a.currentTime) + dur + 0.02);
    } catch (e) {}
  }

  function sfx(kind) {
    if (!app.settings.sound) return;
    var a = ensureAudio();
    if (!a) return;
    var now = a.currentTime;
    if (kind === 'click') tone(440, 0.04, 'square', 0.03, now);
    else if (kind === 'pickup') { tone(660, 0.06, 'square', 0.04, now); tone(880, 0.07, 'square', 0.03, now + 0.05); }
    else if (kind === 'ok') { tone(523, 0.07, 'square', 0.04, now); tone(784, 0.09, 'square', 0.035, now + 0.07); }
    else if (kind === 'relay') { tone(300, 0.05, 'square', 0.04, now); tone(170, 0.08, 'sawtooth', 0.03, now + 0.04); }
    else if (kind === 'hurt') { tone(120, 0.14, 'sawtooth', 0.06, now, 60); }
    else if (kind === 'sealed') { tone(180, 0.1, 'square', 0.04, now); }
    else if (kind === 'win') { tone(523, 0.12, 'square', 0.04, now); tone(659, 0.12, 'square', 0.04, now + 0.12); tone(784, 0.2, 'square', 0.04, now + 0.24); }
    else if (kind === 'lose') { tone(220, 0.18, 'sawtooth', 0.05, now, 110); tone(110, 0.3, 'sawtooth', 0.04, now + 0.18, 55); }
  }

  // ---------- state helpers ----------

  function toast(msg) {
    app.toastText = msg;
    app.toastT = 2.1;
    var el = document.getElementById('sr-status');
    if (el) el.textContent = msg;
  }

  function setScreen(name) {
    app.screen = name;
    app.screenTime = 0;
    app.ui.buttons = [];
    app.ui.focus = 0;
    app.paused = false;
    app.help = false;
    app.abandonArmed = false;
    app.fade = 0.22;
    var el = document.getElementById('sr-status');
    if (el) {
      var names = { atlas: 'atlas_title', sectors: 'sector_select', game: 'room_of', contract: 'contract_title', result: 'result_score', records: 'records' };
      el.textContent = I.t(app.lang, names[name] || 'title');
    }
  }

  function currentSectorLetter(idx) {
    return ['A', 'B', 'C'][idx] || 'A';
  }

  function sectorFor(seed, idx) {
    return C.generateSector(seed, idx);
  }

  function goalText() {
    if (!app.room) return '';
    var mod = C.MODULES[app.room.module];
    var total = objectiveTotal();
    var done = objectiveDoneCount();
    var key = mod.objective === 'rescue' ? 'goal_rescue' :
      mod.objective === 'valve' ? 'goal_valve' :
      mod.objective === 'vent' ? 'goal_vent' : 'goal_crate';
    var label = t(key, { n: total });
    return t('objective') + ': ' + label + ' ' + done + '/' + total;
  }

  function goalShortText() {
    if (!app.room) return '';
    var mod = C.MODULES[app.room.module];
    var done = objectiveDoneCount();
    var total = objectiveTotal();
    var key = mod.objective === 'rescue' ? 'goal_short_rescue' :
      mod.objective === 'valve' ? 'goal_short_valve' :
      mod.objective === 'vent' ? 'goal_short_vent' : 'goal_short_crate';
    return t(key) + ' ' + done + '/' + total;
  }

  function objectiveObjects() {
    return app.objects.filter(function (o) {
      return o.type === 'resident' || o.type === 'crate' || o.type === 'valve' || o.type === 'vent';
    });
  }
  function objectiveTotal() { return objectiveObjects().length; }
  function objectiveDoneCount() {
    var n = 0;
    var list = objectiveObjects();
    for (var i = 0; i < list.length; i++) if (list[i].done) n++;
    return n;
  }
  function objectivesDone() {
    var list = objectiveObjects();
    for (var i = 0; i < list.length; i++) if (!list[i].done) return false;
    return list.length > 0;
  }

  function stateOfPlayer() {
    if (!app.room || !app.player) return { key: 'state_warm', icon: 'flame', color: COL.flame };
    var tx = Math.floor((app.player.x + 4) / TS);
    var ty = Math.floor((app.player.y + 10) / TS);
    var tile = app.room.tiles[ty] && app.room.tiles[ty][tx];
    if (tile === C.T.WATER) return { key: 'state_wet', icon: 'drop', color: COL.water };
    if (tile === C.T.TOXIC) return { key: 'state_toxic', icon: 'spore', color: COL.toxic };
    if (tile === C.T.EMBER) return { key: 'state_danger', icon: 'crack', color: COL.ember };
    if (app.run && app.run.heatOn) return { key: 'state_warm', icon: 'flame', color: COL.flame };
    return { key: 'state_safe', icon: 'shield', color: COL.teal };
  }

  function relayCost() { return C.relayCost(app.run); }

  function relayShortcut() {
    if (!app.run || app.screen !== 'game' || app.paused) return;
    var r = C.toggleRelay(app.run);
    if (r.ok) {
      toast(t('relay_switched') + ' - ' + (app.run.heatOn ? t('relay_here') : t('relay_next')));
      sfx('relay');
      spawnBurst(app.player.x + 4, app.player.y + 6, app.run.heatOn ? COL.flame : COL.teal, 7);
      checkpointNow();
    } else {
      toast(t('relay_no_heat'));
      sfx('sealed');
    }
  }

  function checkpointNow() {
    if (!app.run || app.demo) return;
    if (app.screen === 'game' && app.room) {
      app.checkpoint = C.makeCheckpoint(app.run, {
        screen: 'game', px: app.player.x, py: app.player.y, roomTime: app.roomTime,
        objects: snapshotObjects(), tiles: app.room.tiles.map(function (row) { return row.slice(); })
      }, Date.now());
    } else if (app.screen === 'contract') {
      app.checkpoint = C.makeCheckpoint(app.run, { screen: 'contract' }, Date.now());
    } else return;
    persist();
  }

  function snapshotObjects() {
    return app.objects.map(function (o) {
      return { type: o.type, x: o.x, y: o.y, done: !!o.done, progress: o.progress || 0, sealed: !!o.sealed };
    });
  }

  function applyObjectState(saved) {
    if (!saved || !saved.length) return;
    var map = {};
    app.objects.forEach(function (o) { map[o.type + ':' + o.x + ':' + o.y] = o; });
    saved.forEach(function (s) {
      var o = map[s.type + ':' + s.x + ':' + s.y];
      if (!o) return;
      o.done = !!s.done;
      o.progress = s.progress || 0;
      o.sealed = !!s.sealed;
      if (o.type === 'vent' && o.done) app.room.tiles[o.y][o.x] = C.T.FLOOR;
    });
  }

  function applyTiles(saved) {
    if (!Array.isArray(saved) || saved.length !== ROWS) return;
    for (var y = 0; y < ROWS; y++) {
      if (!Array.isArray(saved[y]) || saved[y].length !== COLS) return;
      for (var x = 0; x < COLS; x++) {
        var v = saved[y][x];
        if (typeof v !== 'number' || v < 0 || v > 7) return;
      }
    }
    for (var yy = 0; yy < ROWS; yy++) {
      for (var xx = 0; xx < COLS; xx++) app.room.tiles[yy][xx] = saved[yy][xx];
    }
  }

  function enterStage(run, extra) {
    extra = extra || {};
    app.run = run;
    var room = C.currentRoom(run);
    var v = room ? C.validateRoom(room) : null;
    if (!room || !v || !v.ok) {
      finishRun('lost', 'collapse');
      return;
    }
    app.room = room;
    applyTiles(extra.tiles);
    app.objects = room.objects.map(function (o) {
      var c = {};
      for (var k in o) c[k] = o[k];
      c.done = !!o.done;
      c.progress = o.progress || 0;
      c.sealed = !!o.sealed;
      return c;
    });
    applyObjectState(extra.objects);
    app.player = {
      x: room.entrance.x * TS + 2, y: room.entrance.y * TS,
      facing: 'down', anim: 0, invuln: 0, wet: false
    };
    if (extra.px != null && extra.py != null) {
      if (canStand(extra.px, extra.py)) { app.player.x = extra.px; app.player.y = extra.py; }
    }
    app.roomTime = extra.roomTime || 0;
    app.clouds = [];
    app.rockfall = [];
    app.particles = [];
    app.action = null;
    app.actionHeld = false;
    app.rockTimer = 1.5;
    app.sporeTimer = 0.8;
    app.ambientTimer = 0;
    app.saveTimer = 0;
    app.shake = 0;
    app.dangerWarned = false;
    app.o2Warned = false;
    app.objAnnounced = false;
    app.hazardRng = C.createRng(C.mix32((run.seed >>> 0) ^ Math.imul(run.stage + 1, 0xA11CE) ^ 0xBEEF));
    buildRoomCanvas();
    setScreen('game');
    app.intro = extra.intro === false ? 0 : 2.0;
    checkpointNow();
  }

  function applyContractAndGo(id) {
    C.applyContract(app.run, id);
    sfx('ok');
    enterStage(app.run, {});
  }

  function transitionRoom() {
    if (!app.run) return;
    C.completeStage(app.run);
    sfx('ok');
    if (app.run.stage >= 3) {
      finishRun('won', '');
      return;
    }
    setScreen('contract');
    app.checkpoint = C.makeCheckpoint(app.run, { screen: 'contract' }, Date.now());
    persist();
  }

  function finishRun(outcome, reason) {
    if (!app.run || app.screen === 'result') return;
    var prevBest = app.meta.best && app.meta.best[0] ? app.meta.best[0].score : 0;
    var res = C.finishRun(app.meta, app.run, outcome, reason, Date.now());
    app.meta = res.meta;
    app.result = {
      outcome: outcome, reason: reason, rewards: res.rewards, unlocked: res.unlocked,
      best: res.best, isNewBest: res.best.score > prevBest,
      run: JSON.parse(JSON.stringify(app.run))
    };
    app.checkpoint = null;
    persist();
    setScreen('result');
    sfx(outcome === 'won' ? 'win' : 'lose');
    if (outcome === 'won') app.fade = 0.35;
  }

  function startRun(seed, sectorIndex) {
    var run = C.makeRun(seed, sectorIndex, { team: app.meta.team, modifier: app.modifier });
    app.runSeed = seed;
    enterStage(run, {});
  }

  function continueRun() {
    var r = C.restoreCheckpoint(app.checkpoint);
    if (!r) {
      app.checkpoint = null;
      persist();
      toast(t('save_corrupt'));
      return;
    }
    if (r.extra.screen === 'contract') {
      app.run = r.run;
      setScreen('contract');
    } else {
      enterStage(r.run, r.extra);
    }
    sfx('click');
  }

  // ---------- run update ----------

  function canStand(px, py) {
    var x0 = px + 1, y0 = py + 4, x1 = px + 7, y1 = py + 11;
    var pts = [[x0, y0], [x1, y0], [x0, y1], [x1, y1], [(x0 + x1) / 2, y1]];
    for (var i = 0; i < pts.length; i++) {
      var cx = Math.floor(pts[i][0] / TS);
      var cy = Math.floor(pts[i][1] / TS);
      if (cx < 0 || cy < 0 || cx >= COLS || cy >= ROWS) return false;
      if (C.SOLID[app.room.tiles[cy][cx]]) return false;
    }
    return true;
  }

  function movePlayer(dt) {
    var ix = 0, iy = 0;
    if (app.keys['a'] || app.keys['arrowleft']) ix -= 1;
    if (app.keys['d'] || app.keys['arrowright']) ix += 1;
    if (app.keys['w'] || app.keys['arrowup']) iy -= 1;
    if (app.keys['s'] || app.keys['arrowdown']) iy += 1;
    if (app.stick && app.stick.active) { ix += app.stick.dx; iy += app.stick.dy; }
    var len = Math.hypot(ix, iy);
    if (len > 1) { ix /= len; iy /= len; }
    if (Math.abs(ix) > Math.abs(iy)) app.player.facing = ix > 0 ? 'right' : 'left';
    else if (Math.abs(iy) > 0.1) app.player.facing = iy > 0 ? 'down' : 'up';
    var tx = Math.floor((app.player.x + 4) / TS);
    var ty = Math.floor((app.player.y + 10) / TS);
    var tile = app.room.tiles[ty] ? app.room.tiles[ty][tx] : C.T.WALL;
    var mul = 1;
    if (tile === C.T.WATER) mul = app.modifier === 'damp' ? 0.42 : 0.56;
    var sp = 58 * mul;
    var vx = ix * sp, vy = iy * sp;
    if (vx) {
      var nx = clamp(app.player.x + vx * dt, 0, W - 8);
      if (canStand(nx, app.player.y)) app.player.x = nx;
    }
    if (vy) {
      var ny = clamp(app.player.y + vy * dt, 0, PLAY_H - 12);
      if (canStand(app.player.x, ny)) app.player.y = ny;
    }
    if (ix || iy) app.player.anim += dt * (tile === C.T.WATER ? 4 : 8);
    app.player.wet = tile === C.T.WATER;
  }

  function playerCenter() {
    return { x: app.player.x + 4, y: app.player.y + 6 };
  }

  function objectCenter(o) {
    return { x: o.x * TS + 6, y: o.y * TS + 6 };
  }

  function findTarget() {
    var pc = playerCenter();
    var best = null;
    var bestD = 19;
    for (var i = 0; i < app.objects.length; i++) {
      var o = app.objects[i];
      if (o.done && o.type !== 'relay') continue;
      var oc = objectCenter(o);
      var d = Math.hypot(oc.x - pc.x, oc.y - pc.y);
      if (d < bestD) { bestD = d; best = { kind: 'object', obj: o, key: 'o:' + o.type + ':' + o.x + ':' + o.y }; }
    }
    var px = Math.floor(pc.x / TS), py = Math.floor(pc.y / TS);
    var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (var di = 0; di < dirs.length; di++) {
      var nx = px + dirs[di][0], ny = py + dirs[di][1];
      if (ny < 0 || ny >= ROWS || nx < 0 || nx >= COLS) continue;
      if (app.room.tiles[ny][nx] === C.T.RUBBLE) {
        var cx = nx * TS + 6, cy = ny * TS + 6;
        var dd = Math.hypot(cx - pc.x, cy - pc.y);
        if (dd < bestD) { bestD = dd; best = { kind: 'rubble', x: nx, y: ny, key: 'r:' + nx + ':' + ny }; }
      }
    }
    var ex = app.room.exit.x * TS + 6;
    var ey = app.room.exit.y * TS + 6;
    if (!best && Math.hypot(ex - pc.x, ey - pc.y) < 17) {
      best = { kind: 'exit', key: 'exit' };
    }
    return best;
  }

  function targetAction(target) {
    if (!target) return null;
    if (target.kind === 'exit') {
      return { kind: 'exit', label: objectivesDone() ? t('descend') : t('exit_locked'), instant: true, blocked: !objectivesDone() };
    }
    if (target.kind === 'rubble') {
      var pry = app.meta.unlocks.pry;
      return { kind: 'rubble', label: t('clear'), hold: true, duration: pry ? 0.05 : 0.9, x: target.x, y: target.y };
    }
    var o = target.obj;
    if (o.type === 'relay') return { kind: 'relay', label: t('relay') + ' (' + relayCost() + ')', instant: true };
    if (o.type === 'tool') return { kind: 'loot', obj: o, label: t('take'), instant: true };
    if (o.type === 'medkit') return { kind: 'loot', obj: o, label: t('take'), instant: true };
    if (o.type === 'blueprint') return { kind: 'loot', obj: o, label: t('take'), instant: true };
    if (o.type === 'resident') return { kind: 'resident', obj: o, label: t('rescue'), hold: true, duration: 1.6 };
    if (o.type === 'crate') return { kind: 'crate', obj: o, label: t('salvage_action'), hold: true, duration: 1.1 };
    if (o.type === 'vent') {
      if (app.run.tools < 1) return { kind: 'vent', obj: o, label: t('seal'), hold: true, duration: 1.8, blocked: true, reason: 'need_tool' };
      return { kind: 'vent', obj: o, label: t('seal'), hold: true, duration: 1.8 };
    }
    if (o.type === 'valve') {
      if (app.run.heatOn) return { kind: 'valve', obj: o, label: t('thaw'), hold: true, duration: 8, heat: true };
      if (app.run.tools < 2) return { kind: 'valve', obj: o, label: t('force'), hold: true, duration: 2.4, blocked: true, reason: 'need_tool' };
      return { kind: 'valve', obj: o, label: t('force'), hold: true, duration: 2.4, force: true };
    }
    return null;
  }

  function actionPress() {
    var target = findTarget();
    var a = targetAction(target);
    if (!a) return;
    if (a.blocked) {
      toast(t(a.reason || 'exit_locked'));
      sfx('sealed');
      app.actionHeld = false;
      return;
    }
    if (a.instant) { doInstant(a); app.actionHeld = false; return; }
    if (!app.action || app.action.key !== target.key) {
      app.action = {
        key: target.key, target: target, kind: a.kind, obj: a.obj, x: a.x, y: a.y,
        label: a.label, duration: a.duration, t: a.obj && a.obj.progress ? a.obj.progress : 0,
        force: a.force
      };
    }
  }

  function doInstant(a) {
    if (a.kind === 'relay') { relayShortcut(); return; }
    if (a.kind === 'exit') {
      if (!objectivesDone()) { toast(t('exit_locked')); sfx('sealed'); return; }
      transitionRoom();
      return;
    }
    if (a.kind === 'loot') { collectLoot(a.obj); return; }
  }

  function collectLoot(o) {
    if (o.done) return;
    o.done = true;
    if (o.type === 'tool') {
      app.run.tools = Math.min(5, app.run.tools + 1);
      toast(t('tool_pickup'));
    } else if (o.type === 'medkit') {
      app.run.hp = Math.min(app.run.maxHp, app.run.hp + 1);
      toast(t('medkit'));
    } else if (o.type === 'blueprint') {
      app.run.blueprints += 1;
      toast(t('blueprint_pickup'));
    }
    sfx('pickup');
    spawnBurst(o.x * TS + 6, o.y * TS + 6, COL.cream, 8);
    checkpointNow();
  }

  function updateAction(dt) {
    if (!app.actionHeld) {
      if (app.action && app.action.kind === 'valve' && app.action.obj) app.action.obj.progress = app.action.t;
      app.action = null;
      return;
    }
    if (!app.action) {
      actionPress();
      if (!app.action) return;
    }
    var target = findTarget();
    if (!target || target.key !== app.action.key) {
      app.action = null;
      return;
    }
    var speed = 1;
    if (!app.action.heat) speed = app.run.heatOn ? 1.8 : 0.7;
    app.action.t += dt * speed;
    if (app.action.obj && app.action.kind === 'valve') app.action.obj.progress = app.action.t;
    if (app.action.t >= app.action.duration) completeAction(app.action);
  }

  function completeAction(a) {
    var o = a.obj;
    if (a.kind === 'rubble') {
      if (app.room.tiles[a.y][a.x] === C.T.RUBBLE) {
        app.room.tiles[a.y][a.x] = C.T.FLOOR;
        buildRoomCanvas();
        toast(t('rubble_cleared'));
        sfx('ok');
        spawnBurst(a.x * TS + 6, a.y * TS + 6, COL.sand, 8);
      }
    } else if (a.kind === 'resident' && o) {
      o.done = true; app.run.rescued += 1; toast(t('resident_saved')); sfx('pickup');
      spawnBurst(o.x * TS + 6, o.y * TS + 6, COL.teal, 8);
    } else if (a.kind === 'crate' && o) {
      o.done = true;
      if (o.loot === 'blueprint') { app.run.blueprints += 1; toast(t('blueprint_pickup')); }
      else { app.run.tools = Math.min(5, app.run.tools + 1); toast(t('tool_pickup')); }
      sfx('pickup');
      spawnBurst(o.x * TS + 6, o.y * TS + 6, COL.flame, 8);
    } else if (a.kind === 'vent' && o) {
      o.done = true; app.run.blueprints += 1;
      app.room.tiles[o.y][o.x] = C.T.FLOOR;
      buildRoomCanvas();
      toast(t('vent_sealed')); sfx('ok');
      spawnBurst(o.x * TS + 6, o.y * TS + 6, COL.toxic, 10);
    } else if (a.kind === 'valve' && o) {
      if (a.force) app.run.tools = Math.max(0, app.run.tools - 2);
      o.done = true; app.run.relays += 1;
      toast(t('valve_open')); sfx('ok');
      spawnBurst(o.x * TS + 6, o.y * TS + 6, COL.flame, 10);
    }
    app.action = null;
    checkpointNow();
  }

  function hurt(amount, reason) {
    if (app.player.invuln > 0) return;
    app.player.invuln = 1.0;
    app.run.hp = Math.max(0, app.run.hp - amount);
    app.shake = app.settings.motion ? 0.18 : 0;
    sfx('hurt');
    spawnBurst(app.player.x + 4, app.player.y + 6, COL.ember, 10);
    if (app.run.hp <= 0) {
      finishRun('lost', reason || 'hurt');
    }
  }

  function updateGame(dt) {
    var run = app.run;
    if (!run) return;
    if (app.intro > 0) {
      app.intro -= dt;
      return;
    }
    run.time += dt;
    app.roomTime += dt;
    app.player.invuln = Math.max(0, app.player.invuln - dt);
    app.shake = Math.max(0, app.shake - dt);
    app.player.anim += dt * 0.2;

    var o2drain = 0.25 * (run.heatOn ? 1 : 1.55);
    run.o2 = Math.max(0, run.o2 - o2drain * dt);
    if (run.heatOn) {
      run.heat = Math.max(0, run.heat - 0.5 * dt);
      if (run.heat <= 0) {
        run.heatOn = false;
        toast(t('heat_empty'));
      }
    }
    var riskRate = 0.22 + run.dangerBoost * 0.04;
    if (run.modifier === 'calm') riskRate *= 0.9;
    run.risk = Math.min(100, run.risk + riskRate * dt);
    if (run.risk >= 100) { finishRun('lost', 'collapse'); return; }

    if (run.o2 <= 0) {
      run.hp = Math.max(0, run.hp - 0.45 * dt);
      if (run.hp <= 0) { finishRun('lost', 'air'); return; }
      if (!app.o2Warned) { app.o2Warned = true; toast(t('o2_low')); }
    } else if (run.o2 < 20 && !app.o2Warned) {
      app.o2Warned = true; toast(t('o2_low'));
    }
    if (run.risk > 80 && !app.dangerWarned) { app.dangerWarned = true; toast(t('risk_high')); }

    movePlayer(dt);
    updateAction(dt);
    updateHazards(dt);
    updateParticles(dt);

    if (objectivesDone() && !app.objAnnounced) {
      app.objAnnounced = true;
      run.risk = Math.min(100, run.risk + 8);
      toast(t('exit_open'));
      sfx('ok');
      checkpointNow();
    }

    app.saveTimer += dt;
    if (app.saveTimer > 8) {
      app.saveTimer = 0;
      checkpointNow();
    }
  }

  function updateHazards(dt) {
    var run = app.run;
    var room = app.room;
    var pc = playerCenter();
    var px = Math.floor(pc.x / TS), py = Math.floor(pc.y / TS);
    var tile = room.tiles[py] ? room.tiles[py][px] : C.T.WALL;

    if (tile === C.T.TOXIC) {
      if (app.player.invuln <= 0) hurt(0.5, 'air');
    }
    if (tile === C.T.EMBER) {
      var h = (C.hashStr(px + ',' + py) % 100) / 100;
      var phase = (app.roomTime * 0.7 + h * 3) % 3;
      if (phase > 1.55 && phase < 2.05) hurt(1, 'hurt');
    }

    if (C.MODULES[room.module].hazard === 'rock') {
      app.rockTimer -= dt;
      if (app.rockTimer <= 0) {
        app.rockTimer = (3.4 / (1 + run.dangerBoost * 0.15)) + app.hazardRng.next() * 1.4;
        for (var i = 0; i < 2; i++) {
          var ox = clamp(px + app.hazardRng.int(7) - 3, 1, COLS - 2);
          var oy = clamp(py + app.hazardRng.int(7) - 3, 1, ROWS - 2);
          if (C.SOLID[room.tiles[oy][ox]]) continue;
          app.rockfall.push({ x: ox, y: oy, t: 0, dur: 0.9, hit: false });
        }
      }
    }
    for (var r = app.rockfall.length - 1; r >= 0; r--) {
      var rf = app.rockfall[r];
      rf.t += dt;
      if (!rf.hit && rf.t >= rf.dur) {
        rf.hit = true;
        var dx = (rf.x * TS + 6) - pc.x;
        var dy = (rf.y * TS + 6) - pc.y;
        if (Math.hypot(dx, dy) < 9) hurt(1, 'hurt');
        spawnBurst(rf.x * TS + 6, rf.y * TS + 6, COL.sand, 9);
        app.shake = app.settings.motion ? 0.14 : 0;
      }
      if (rf.t > rf.dur + 0.5) app.rockfall.splice(r, 1);
    }

    var sporeRate = app.modifier === 'spore' ? 1.25 : 1.8;
    app.sporeTimer -= dt;
    if (run.heatOn && app.sporeTimer <= 0) {
      app.sporeTimer = sporeRate + app.hazardRng.next() * 0.8;
      var vents = app.objects.filter(function (o) { return o.type === 'vent' && !o.done; });
      if (vents.length && app.clouds.length < 14) {
        var v = vents[app.hazardRng.int(vents.length)];
        app.clouds.push({
          x: v.x * TS + 6, y: v.y * TS + 6,
          vx: (app.hazardRng.next() - 0.5) * 8, vy: (app.hazardRng.next() - 0.5) * 8,
          life: 9, r: 4 + app.hazardRng.next() * 2
        });
      }
    }
    for (var ci = app.clouds.length - 1; ci >= 0; ci--) {
      var cl = app.clouds[ci];
      cl.life -= dt * (run.heatOn ? 1 : 1.8);
      var ax = pc.x - cl.x, ay = pc.y - cl.y;
      var ad = Math.hypot(ax, ay) || 1;
      cl.vx += (ax / ad) * 6 * dt;
      cl.vy += (ay / ad) * 6 * dt;
      var sp = Math.hypot(cl.vx, cl.vy);
      if (sp > 14) { cl.vx = cl.vx / sp * 14; cl.vy = cl.vy / sp * 14; }
      var nx = cl.x + cl.vx * dt, ny = cl.y + cl.vy * dt;
      if (nx > 4 && nx < W - 4 && ny > 4 && ny < PLAY_H - 4 && !C.SOLID[room.tiles[Math.floor(ny / TS)][Math.floor(nx / TS)]]) {
        cl.x = nx; cl.y = ny;
      } else { cl.vx *= -0.6; cl.vy *= -0.6; }
      if (Math.hypot(cl.x - pc.x, cl.y - pc.y) < cl.r + 3) hurt(0.5, 'air');
      if (cl.life <= 0) app.clouds.splice(ci, 1);
    }
  }

  function spawnBurst(x, y, color, n) {
    if (!app.settings.motion) n = Math.ceil(n / 2);
    for (var i = 0; i < n; i++) {
      if (app.particles.length > 120) break;
      var a = Math.random() * Math.PI * 2;
      var s = 10 + Math.random() * 34;
      app.particles.push({
        x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 8,
        life: 0.4 + Math.random() * 0.5, max: 0.9, color: color, size: Math.random() < 0.3 ? 2 : 1
      });
    }
  }

  function updateParticles(dt) {
    app.ambientTimer -= dt;
    if (app.ambientTimer <= 0) {
      app.ambientTimer = 0.22;
      if (app.settings.motion && app.particles.length < 100) {
        app.particles.push({
          x: Math.random() * W, y: PLAY_H - 4, vx: (Math.random() - 0.5) * 4, vy: -6 - Math.random() * 10,
          life: 2.2, max: 2.2, color: app.run.heatOn ? COL.flame : COL.teal, size: 1
        });
      }
    }
    for (var i = app.particles.length - 1; i >= 0; i--) {
      var p = app.particles[i];
      p.life -= dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vy += 30 * dt;
      if (p.life <= 0) app.particles.splice(i, 1);
    }
  }

  // ---------- room static render ----------

  function buildRoomCanvas() {
    var rc = document.createElement('canvas');
    rc.width = W; rc.height = PLAY_H;
    var g = rc.getContext('2d');
    g.imageSmoothingEnabled = false;
    var room = app.room;
    app.waterTiles = []; app.toxicTiles = []; app.emberTiles = []; app.padTiles = [];
    for (var y = 0; y < ROWS; y++) {
      for (var x = 0; x < COLS; x++) {
        var tx = x * TS, ty = y * TS;
        var tile = room.tiles[y][x];
        var hh = h2(x, y);
        if (tile === C.T.WALL) {
          g.fillStyle = COL.deep; g.fillRect(tx, ty, TS, TS);
          g.fillStyle = COL.wood; g.fillRect(tx, ty, TS, 2);
          g.fillStyle = COL.wood;
          if (hh % 2 === 0) g.fillRect(tx + 2, ty + 4, 5, 1);
          if (hh % 3 === 0) g.fillRect(tx + 7, ty + 7, 3, 1);
          g.fillStyle = COL.clay;
          if (hh % 4 === 0) g.fillRect(tx + 1, ty + 9, 4, 1);
          if (hh % 5 === 0) g.fillRect(tx + 3, ty + 6, 1, 3);
          if (y + 1 < ROWS && room.tiles[y + 1][x] !== C.T.WALL) {
            g.fillStyle = COL.wood; g.fillRect(tx, ty + TS - 1, TS, 1);
            g.fillStyle = COL.sand; g.fillRect(tx + 2, ty + TS - 2, 4, 1);
          }
          if (x === 0 || x === COLS - 1) {
            g.fillStyle = COL.wood; g.fillRect(tx, ty, TS, 1);
          }
        } else if (tile === C.T.WATER) {
          g.fillStyle = COL.water; g.fillRect(tx, ty, TS, TS);
          g.fillStyle = COL.deep; g.fillRect(tx, ty, TS, 2);
          g.fillStyle = COL.bone; g.globalAlpha = 0.18;
          g.fillRect(tx + 2, ty + 5, 5, 1); g.fillRect(tx + 6, ty + 8, 4, 1);
          g.globalAlpha = 1;
          app.waterTiles.push({ x: x, y: y });
        } else if (tile === C.T.TOXIC) {
          g.fillStyle = COL.deep; g.fillRect(tx, ty, TS, TS);
          g.fillStyle = COL.toxic; g.fillRect(tx + 1, ty + 1, TS - 2, TS - 2);
          g.fillStyle = COL.wood; g.fillRect(tx + 3, ty + 3, 2, 1); g.fillRect(tx + 7, ty + 6, 3, 1);
          app.toxicTiles.push({ x: x, y: y });
        } else if (tile === C.T.EMBER) {
          g.fillStyle = COL.wood; g.fillRect(tx, ty, TS, TS);
          g.fillStyle = COL.deep; g.fillRect(tx + 2, ty + 2, TS - 4, TS - 4);
          g.fillStyle = COL.ember; g.fillRect(tx + 3, ty + 4, 2, 2); g.fillRect(tx + 7, ty + 7, 2, 1);
          app.emberTiles.push({ x: x, y: y });
        } else if (tile === C.T.RUBBLE) {
          g.fillStyle = COL.wood; g.fillRect(tx, ty, TS, TS);
          g.fillStyle = COL.clay; g.fillRect(tx + 1, ty + 3, 6, 6);
          g.fillStyle = COL.sand; g.fillRect(tx + 2, ty + 3, 4, 2);
          g.fillStyle = COL.deep; g.fillRect(tx + 8, ty + 2, 3, 4);
          g.fillStyle = COL.sand; g.fillRect(tx + 8, ty + 2, 2, 1);
        } else if (tile === C.T.PAD) {
          g.fillStyle = COL.wood; g.fillRect(tx, ty, TS, TS);
          g.fillStyle = COL.deep; g.fillRect(tx + 2, ty + 2, TS - 4, TS - 4);
          g.fillStyle = COL.flame; g.fillRect(tx + 4, ty + 4, 4, 4);
          g.fillStyle = COL.ember; g.fillRect(tx + 5, ty + 5, 2, 2);
          app.padTiles.push({ x: x, y: y });
        } else if (tile === C.T.VENT) {
          g.fillStyle = COL.deep; g.fillRect(tx, ty, TS, TS);
          g.fillStyle = COL.toxic; g.fillRect(tx + 1, ty + 4, TS - 2, 7);
          g.fillStyle = COL.wood; g.fillRect(tx + 3, ty + 2, 6, 3);
          g.fillStyle = COL.ink; g.fillRect(tx + 5, ty + 5, 2, 2);
        } else {
          g.fillStyle = COL.clay; g.fillRect(tx, ty, TS, TS);
          g.fillStyle = COL.wood;
          g.globalAlpha = 0.55;
          g.fillRect(tx + 2 + (hh % 5), ty + 3 + (hh % 6), 2, 1);
          g.fillRect(tx + 7 - (hh % 3), ty + 8 - (hh % 4), 1, 1);
          g.globalAlpha = 0.35;
          g.fillRect(tx, ty + 6, TS, 1);
          g.globalAlpha = 1;
          if (hh % 4 === 0) {
            g.fillStyle = COL.sand; g.globalAlpha = 0.28;
            g.fillRect(tx + 3, ty + 1 + (hh % 4), 1, 1);
            g.globalAlpha = 1;
          }
          g.fillStyle = COL.wood; g.globalAlpha = 0.5;
          g.fillRect(tx, ty + 11, TS, 1);
          g.globalAlpha = 1;
        }
      }
    }
    // entrance and exit doors on border walls
    var ent = room.entrance;
    g.fillStyle = COL.clay; g.fillRect(0, ent.y * TS, TS, TS);
    g.fillStyle = COL.teal; g.fillRect(2, ent.y * TS + 3, 8, 6);
    g.fillStyle = COL.deep; g.fillRect(4, ent.y * TS + 4, 4, 4);
    var ex = room.exit;
    g.fillStyle = COL.clay; g.fillRect(W - TS, ex.y * TS, TS, TS);
    g.fillStyle = COL.flame; g.fillRect(W - 10, ex.y * TS + 2, 8, 8);
    g.fillStyle = COL.deep; g.fillRect(W - 8, ex.y * TS + 4, 4, 4);
    g.fillStyle = COL.ember; g.fillRect(W - 7, ex.y * TS + 5, 2, 2);
    app.roomCanvas = rc;
  }

  // ---------- rendering ----------

  function drawGameWorld() {
    var sx = 0, sy = 0;
    if (app.shake > 0 && app.settings.motion) {
      sx = Math.round((Math.random() * 2 - 1) * 2);
      sy = Math.round((Math.random() * 2 - 1) * 2);
    }
    ctx.save();
    ctx.translate(sx, sy);
    ctx.fillStyle = COL.ink;
    ctx.fillRect(0, PLAY_Y, W, PLAY_H);
    ctx.drawImage(app.roomCanvas, 0, PLAY_Y);
    drawDynamicTiles();
    drawObjects();
    drawClouds();
    drawRockfall();
    drawPlayer();
    drawParticles();
    ctx.restore();
  }

  function drawDynamicTiles() {
    var time = app.roomTime;
    var i, p, tx, ty;
    for (i = 0; i < app.waterTiles.length; i++) {
      p = app.waterTiles[i]; tx = p.x * TS; ty = p.y * TS + PLAY_Y;
      ctx.fillStyle = COL.bone; ctx.globalAlpha = 0.25;
      var off = Math.round(Math.sin(time * 2 + p.x) * 1.5);
      ctx.fillRect(tx + 2, ty + 5 + off, 6, 1);
      ctx.fillRect(tx + 6, ty + 9 - off, 4, 1);
      ctx.globalAlpha = 1;
    }
    for (i = 0; i < app.toxicTiles.length; i++) {
      p = app.toxicTiles[i]; tx = p.x * TS; ty = p.y * TS + PLAY_Y;
      var ph = (time * 0.8 + (p.x + p.y) * 0.37) % 2;
      if (ph < 0.3) {
        ctx.fillStyle = COL.bone; ctx.globalAlpha = 0.5;
        ctx.fillRect(tx + 3 + Math.round(Math.sin(time + p.x) * 2), ty + 4 + Math.round(ph * 8), 1, 1);
        ctx.globalAlpha = 1;
      }
    }
    for (i = 0; i < app.emberTiles.length; i++) {
      p = app.emberTiles[i]; tx = p.x * TS; ty = p.y * TS + PLAY_Y;
      var hh = (C.hashStr(p.x + ',' + p.y) % 100) / 100;
      var phase = (time * 0.7 + hh * 3) % 3;
      var big = phase > 1.55 && phase < 2.05;
      ctx.fillStyle = big ? COL.flame : COL.ember;
      ctx.fillRect(tx + 4, ty + 5, 4, big ? 7 : 4);
      ctx.fillStyle = big ? COL.cream : COL.flame;
      ctx.fillRect(tx + 5, ty + 7, 2, big ? 4 : 2);
    }
    for (i = 0; i < app.padTiles.length; i++) {
      p = app.padTiles[i]; tx = p.x * TS; ty = p.y * TS + PLAY_Y;
      var pulse = (Math.sin(time * 3) + 1) / 2;
      ctx.fillStyle = objectivesDone() ? COL.flame : COL.clay;
      ctx.globalAlpha = 0.35 + pulse * 0.35;
      ctx.fillRect(tx + 3, ty + 3, 6, 6);
      ctx.globalAlpha = 1;
    }
  }

  function drawObjects() {
    for (var i = 0; i < app.objects.length; i++) {
      var o = app.objects[i];
      var x = o.x * TS, y = o.y * TS + PLAY_Y;
      if (o.type === 'relay') {
        ctx.fillStyle = COL.clay; ctx.fillRect(x + 3, y + 2, 6, 8);
        ctx.fillStyle = app.run.heatOn ? COL.flame : COL.teal;
        ctx.fillRect(x + 4, y + 3, 4, 3);
        ctx.fillStyle = COL.sand; ctx.fillRect(x + 5, y + 7, 2, 4);
        ctx.fillStyle = COL.deep; ctx.fillRect(x + 4, y + 10, 4, 1);
      } else if (o.type === 'resident') {
        if (!o.done) {
          ctx.fillStyle = COL.ink; ctx.fillRect(x + 2, y + 2, 8, 10);
          ctx.fillStyle = COL.bone; ctx.fillRect(x + 4, y + 2, 4, 3);
          ctx.fillStyle = COL.ember; ctx.fillRect(x + 3, y + 5, 6, 4);
          ctx.fillStyle = COL.cream; ctx.fillRect(x + 4, y + 5, 2, 1);
          ctx.fillStyle = COL.flame; ctx.fillRect(x + 8, y + 1, 1, 3);
        }
      } else if (o.type === 'crate') {
        if (!o.done) {
          ctx.fillStyle = COL.clay; ctx.fillRect(x + 2, y + 3, 8, 8);
          ctx.fillStyle = COL.sand; ctx.fillRect(x + 2, y + 3, 8, 2);
          ctx.fillStyle = COL.deep; ctx.fillRect(x + 5, y + 5, 1, 6);
        } else {
          ctx.fillStyle = COL.wood; ctx.fillRect(x + 2, y + 8, 8, 3);
        }
      } else if (o.type === 'valve') {
        ctx.fillStyle = o.done ? COL.flame : COL.sand;
        ctx.fillRect(x + 2, y + 2, 8, 2); ctx.fillRect(x + 2, y + 8, 8, 2);
        ctx.fillRect(x + 2, y + 2, 2, 8); ctx.fillRect(x + 8, y + 2, 2, 8);
        ctx.fillStyle = COL.deep; ctx.fillRect(x + 4, y + 4, 4, 4);
        if (!o.done && !app.run.heatOn) {
          ctx.fillStyle = COL.bone; ctx.fillRect(x + 1, y + 1, 2, 1); ctx.fillRect(x + 9, y + 10, 2, 1);
        }
      } else if (o.type === 'vent') {
        if (!o.done) {
          ctx.fillStyle = COL.toxic; ctx.fillRect(x + 2, y + 7, 8, 4);
          ctx.fillStyle = COL.deep; ctx.fillRect(x + 4, y + 4, 4, 4);
          var ph = (Math.sin(app.roomTime * 3 + o.x) + 1) / 2;
          ctx.fillStyle = app.run.heatOn ? COL.toxic : COL.wood;
          ctx.globalAlpha = 0.5 + ph * 0.5;
          ctx.fillRect(x + 5, y + 2 - Math.round(ph * 2), 2, 2);
          ctx.globalAlpha = 1;
        } else {
          ctx.fillStyle = COL.wood; ctx.fillRect(x + 3, y + 6, 6, 4);
          ctx.fillStyle = COL.cream; ctx.fillRect(x + 5, y + 7, 2, 2);
        }
      } else if (o.type === 'tool') {
        if (!o.done) {
          ctx.fillStyle = COL.clay; ctx.fillRect(x + 4, y + 3, 4, 7);
          ctx.fillStyle = COL.flame; ctx.fillRect(x + 5, y + 2, 2, 2);
          ctx.fillStyle = COL.cream; ctx.fillRect(x + 5, y + 5, 2, 3);
        }
      } else if (o.type === 'medkit') {
        if (!o.done) {
          ctx.fillStyle = COL.cream; ctx.fillRect(x + 3, y + 4, 6, 5);
          ctx.fillStyle = COL.ember; ctx.fillRect(x + 5, y + 5, 2, 3); ctx.fillRect(x + 4, y + 6, 4, 1);
        }
      } else if (o.type === 'blueprint') {
        if (!o.done) {
          ctx.fillStyle = COL.cream; ctx.fillRect(x + 3, y + 3, 6, 6);
          ctx.fillStyle = COL.teal; ctx.fillRect(x + 4, y + 4, 4, 1); ctx.fillRect(x + 4, y + 6, 3, 1);
        }
      }
    }
    var target = findTarget();
    if (target && target.kind === 'object' && target.obj.type !== 'relay') {
      var tc = objectCenter(target.obj);
      var pulse = (Math.sin(app.time * 5) + 1) / 2;
      ctx.fillStyle = COL.flame;
      ctx.globalAlpha = 0.45 + pulse * 0.4;
      var cxx = tc.x - 7, cyy = tc.y - 7 + PLAY_Y;
      ctx.fillRect(cxx, cyy, 3, 1); ctx.fillRect(cxx, cyy, 1, 3);
      ctx.fillRect(cxx + 11, cyy, 3, 1); ctx.fillRect(cxx + 13, cyy, 1, 3);
      ctx.globalAlpha = 1;
    }
  }

  function drawPlayer() {
    var p = app.player;
    if (!p) return;
    var x = Math.round(p.x), y = Math.round(p.y) + PLAY_Y;
    if (p.invuln > 0 && Math.floor(p.invuln * 20) % 2 === 0) return;
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = COL.ink;
    ctx.fillRect(x + 1, y + 11, 6, 2);
    ctx.globalAlpha = 1;
    ctx.fillStyle = COL.flame;
    ctx.globalAlpha = 0.5;
    for (var ra = 0; ra < 16; ra++) {
      var ang = ra / 16 * Math.PI * 2;
      ctx.fillRect(Math.round(x + 4 + Math.cos(ang) * 7), Math.round(y + 11 + Math.sin(ang) * 2), 1, 1);
    }
    ctx.globalAlpha = 1;
    if (app.run.heatOn) {
      ctx.globalAlpha = 0.10;
      ctx.fillStyle = COL.flame;
      ctx.fillRect(x - 7, y - 3, 22, 18);
      ctx.globalAlpha = 1;
    }
    var walk = Math.floor(p.anim) % 2;
    var coat = app.run.team === 'menders' ? COL.bone : COL.teal;
    var leg = COL.deep;
    ctx.fillStyle = leg;
    if (walk) { ctx.fillRect(x + 1, y + 9, 2, 3); ctx.fillRect(x + 5, y + 9, 2, 3); }
    else { ctx.fillRect(x + 2, y + 9, 2, 3); ctx.fillRect(x + 4, y + 9, 2, 3); }
    ctx.fillStyle = coat;
    ctx.fillRect(x + 1, y + 4, 6, 5);
    ctx.fillStyle = COL.clay;
    ctx.fillRect(x + 1, y + 8, 6, 1);
    ctx.fillStyle = COL.ember;
    ctx.fillRect(x + 1, y + 4, 2, 2);
    ctx.fillStyle = COL.sand;
    ctx.fillRect(x + 2, y + 1, 4, 4);
    ctx.fillStyle = app.run.team === 'menders' ? COL.cream : COL.flame;
    ctx.fillRect(x + 1, y, 6, 2);
    ctx.fillRect(x + 7, y + 1, 1, 1);
    ctx.fillStyle = COL.ink;
    if (p.facing === 'left') { ctx.fillRect(x + 2, y + 3, 1, 1); ctx.fillRect(x + 1, y + 1, 1, 1); }
    else if (p.facing === 'right') { ctx.fillRect(x + 5, y + 3, 1, 1); ctx.fillRect(x + 6, y + 1, 1, 1); }
    else if (p.facing === 'up') { ctx.fillRect(x + 3, y + 2, 1, 1); }
    else { ctx.fillRect(x + 2, y + 3, 1, 1); ctx.fillRect(x + 5, y + 3, 1, 1); }
    if (p.wet) {
      ctx.fillStyle = COL.water;
      ctx.fillRect(x + 2, y - 5, 4, 1); ctx.fillRect(x + 3, y - 6, 2, 1);
    }
  }

  function drawClouds() {
    for (var i = 0; i < app.clouds.length; i++) {
      var c = app.clouds[i];
      var x = Math.round(c.x), y = Math.round(c.y) + PLAY_Y;
      var r = c.r;
      ctx.globalAlpha = 0.72;
      ctx.fillStyle = COL.toxic;
      ctx.fillRect(x - r, y - 3, r * 2, 6);
      ctx.fillRect(x - 3, y - r, 6, r * 2);
      ctx.fillStyle = COL.bone;
      ctx.globalAlpha = 0.18;
      ctx.fillRect(x - 2, y - 2, 3, 2);
      ctx.globalAlpha = 1;
    }
  }

  function drawRockfall() {
    for (var i = 0; i < app.rockfall.length; i++) {
      var r = app.rockfall[i];
      var x = r.x * TS + 6, y = r.y * TS + 6 + PLAY_Y;
      if (r.t < r.dur) {
        var f = r.t / r.dur;
        ctx.fillStyle = COL.ink;
        ctx.globalAlpha = 0.25 + f * 0.4;
        ctx.fillRect(x - 2, y - 1, 5, 3);
        ctx.fillStyle = COL.clay;
        ctx.globalAlpha = 0.4 + f * 0.5;
        ctx.fillRect(x - 1, y - 1, 3, 2);
        ctx.globalAlpha = 1;
      } else {
        ctx.fillStyle = COL.sand;
        ctx.globalAlpha = Math.max(0, 1 - (r.t - r.dur) / 0.5);
        ctx.fillRect(x - 4, y - 2, 8, 4);
        ctx.globalAlpha = 1;
      }
    }
  }

  function drawParticles() {
    for (var i = 0; i < app.particles.length; i++) {
      var p = app.particles[i];
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life / p.max));
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x), Math.round(p.y) + PLAY_Y, p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }

  function drawHUD() {
    ctx.fillStyle = COL.deep; ctx.fillRect(0, 0, W, PLAY_Y);
    ctx.fillStyle = COL.wood; ctx.fillRect(0, PLAY_Y - 1, W, 1);
    var st = stateOfPlayer();
    if (app.touchMode) {
      drawIcon(st.icon, 5, 1, 2, st.color);
      txt(goalShortText(), 23, 0, COL.cream, 2);
      txt(t('room_of', { n: app.run.stage + 1 }), W - 6, 4, COL.sand, 1, 'right');
      txt(t(st.key), 6, 15, st.color, 1);
      txt(t('risk_short') + ' ' + Math.round(app.run.risk) + '%', W - 6, 15, app.run.risk > 70 ? COL.ember : COL.sand, 1, 'right');
    } else {
      drawIcon(st.icon, 5, 4, 1, st.color);
      txt(goalText(), 16, 4, COL.cream, 1);
      txt(t('room_of', { n: app.run.stage + 1 }), W - 6, 4, COL.sand, 1, 'right');
      drawIcon('dot', 5, 13, 1, st.color);
      var relayTxt = (app.run.heatOn ? t('relay_here') : t('relay_next')) + ' - Q';
      txt(t(st.key) + '  -  ' + relayTxt, 16, 13, st.color, 1);
      txt(t('risk_short') + ' ' + Math.round(app.run.risk) + '%', W - 6, 13, app.run.risk > 70 ? COL.ember : COL.sand, 1, 'right');
    }

    ctx.fillStyle = COL.deep; ctx.fillRect(0, BOT_Y, W, H - BOT_Y);
    ctx.fillStyle = COL.wood; ctx.fillRect(0, BOT_Y, W, 1);
    var i;
    if (app.touchMode) {
      txt('HP', 6, 191, COL.sand, 1);
      for (i = 0; i < app.run.maxHp; i++) {
        var mfull = app.run.hp >= i + 1;
        var mhalf = !mfull && app.run.hp >= i + 0.5;
        drawIcon('heart', 6 + i * 8, 199, 1, mfull ? COL.ember : (mhalf ? COL.clay : COL.wood));
      }
      txt('O2', 56, 191, COL.sand, 1);
      txt(String(Math.round(app.run.o2)), 56, 199, COL.cream, 2);
      bar(56, 214, 50, 2, app.run.o2 / (app.run.o2Max || 100), app.run.o2 < 25 ? COL.ember : COL.water);
      txt(t('heat'), 112, 191, COL.sand, 1);
      txt(String(Math.round(app.run.heat)), 112, 199, COL.cream, 2);
      bar(112, 214, 62, 2, app.run.heat / app.run.heatMax, app.run.heatOn ? COL.flame : COL.teal);
      txt(t('tools'), 182, 191, COL.sand, 1);
      drawIcon('wrench', 182, 200, 1, COL.sand);
      txt('x' + app.run.tools, 191, 199, COL.cream, 2);
      drawIcon('crack', 230, 199, 1, app.run.risk > 70 ? COL.ember : COL.sand);
      txt(Math.round(app.run.risk) + '%', 239, 199, app.run.risk > 70 ? COL.ember : COL.cream, 2);
      bar(230, 214, 46, 2, app.run.risk / 100, app.run.risk > 70 ? COL.ember : COL.sand);
      drawHUDButtons(280, 193, 56, 18);
    } else {
      txt('HP', 5, 194, COL.sand, 1);
      for (i = 0; i < app.run.maxHp; i++) {
        var dfull = app.run.hp >= i + 1;
        var dhalf = !dfull && app.run.hp >= i + 0.5;
        drawIcon('heart', 5 + i * 8, 202, 1, dfull ? COL.ember : (dhalf ? COL.clay : COL.wood));
      }
      txt('O2 ' + Math.round(app.run.o2), 50, 194, COL.bone, 1);
      bar(50, 203, 52, 4, app.run.o2 / (app.run.o2Max || 100), app.run.o2 < 25 ? COL.ember : COL.water);
      txt(t('heat') + ' ' + Math.round(app.run.heat), 108, 194, COL.bone, 1);
      bar(108, 203, 60, 4, app.run.heat / app.run.heatMax, app.run.heatOn ? COL.flame : COL.teal);
      txt(t('tools'), 170, 194, COL.bone, 1);
      drawIcon('wrench', 170, 202, 1, COL.sand);
      txt('x' + app.run.tools, 179, 203, COL.bone, 1);
      txt(t('risk_short') + ' ' + Math.round(app.run.risk) + '%', 214, 194, COL.bone, 1);
      bar(214, 203, 50, 4, app.run.risk / 100, app.run.risk > 70 ? COL.ember : COL.sand);
      drawHUDButtons(270, 193, 66, 18);
    }
  }

  function drawHUDButtons(rx, ry, rw, rh) {
    ctx.fillStyle = app.run.heatOn ? COL.wood : COL.deep;
    ctx.fillRect(rx, ry, rw, rh);
    ctx.fillStyle = app.run.heatOn ? COL.flame : COL.teal;
    ctx.fillRect(rx, ry, rw, 1); ctx.fillRect(rx, ry + rh - 1, rw, 1);
    ctx.fillRect(rx, ry, 1, rh); ctx.fillRect(rx + rw - 1, ry, 1, rh);
    drawIcon('relay', rx + 3, ry + 6, 1, app.run.heatOn ? COL.flame : COL.teal);
    txt('Q ' + (app.run.heatOn ? t('relay_on_short') : t('relay_off_short')), rx + 14, ry + 6, COL.bone, 1);
    addHit(rx, ry, rw, rh, relayShortcut);
    var px2 = 342;
    ctx.fillStyle = COL.deep; ctx.fillRect(px2, ry, 36, rh);
    ctx.fillStyle = COL.clay; ctx.fillRect(px2, ry, 36, 1); ctx.fillRect(px2, ry + rh - 1, 36, 1);
    drawIcon('pause', px2 + 6, ry + 6, 1, COL.bone);
    addHit(px2, ry, 36, rh, function () { togglePause(); });
  }

  function drawTouchControls() {
    if (!app.touchMode || app.intro > 0) return;
    var cx = 42, cy = 146;
    ctx.globalAlpha = 0.34;
    ctx.strokeStyle = COL.bone;
    for (var a = 0; a < 24; a++) {
      var ang = a / 24 * Math.PI * 2;
      ctx.fillStyle = COL.bone;
      ctx.fillRect(Math.round(cx + Math.cos(ang) * 24), Math.round(cy + Math.sin(ang) * 24), 1, 1);
    }
    ctx.globalAlpha = 1;
    var dx = app.stick && app.stick.active ? app.stick.dx : 0;
    var dy = app.stick && app.stick.active ? app.stick.dy : 0;
    ctx.fillStyle = COL.clay;
    ctx.fillRect(Math.round(cx + dx * 14) - 4, Math.round(cy + dy * 14) - 4, 8, 8);
    ctx.fillStyle = COL.sand;
    ctx.fillRect(Math.round(cx + dx * 14) - 3, Math.round(cy + dy * 14) - 3, 6, 6);

    var bx = 340, by = 144;
    ctx.fillStyle = app.actionHeld ? COL.wood : COL.deep;
    ctx.globalAlpha = 0.85;
    ctx.fillRect(bx - 22, by - 22, 44, 44);
    ctx.globalAlpha = 1;
    ctx.fillStyle = app.actionHeld ? COL.flame : COL.clay;
    ctx.fillRect(bx - 22, by - 22, 44, 1); ctx.fillRect(bx - 22, by + 21, 44, 1);
    ctx.fillRect(bx - 22, by - 22, 1, 44); ctx.fillRect(bx + 21, by - 22, 1, 44);
    drawIcon('wrench', bx - 3, by - 5, 2, app.actionHeld ? COL.ink : COL.bone);
  }

  function drawPrompt() {
    if (app.intro > 0 || app.paused) return;
    var target = app.action ? { key: app.action.key } : findTarget();
    if (!target) return;
    var a = app.action ? { label: app.action.label, hold: true } : targetAction(target);
    if (!a) return;
    var clean = app.touchMode ? a.label.replace(/\s*\(.*\)\s*/, '') : a.label;
    var label;
    if (app.action) label = (app.touchMode ? t('hold_touch') : t('hold_e')) + ': ' + clean;
    else if (a.blocked) label = t(a.reason || 'exit_locked');
    else if (a.instant) label = (app.touchMode ? t('press_touch') : t('press_e')) + ': ' + clean;
    else label = (app.touchMode ? t('hold_touch') : t('hold_e')) + ': ' + clean;
    var ps = app.touchMode ? 2 : 1;
    if (app.touchMode && F.measure(label, ps) > 320) ps = 1;
    var w = Math.min(app.touchMode ? 332 : 300, F.measure(label, ps) + 14);
    var cx = app.touchMode ? 168 : W / 2;
    var x = clamp(Math.round(cx - w / 2), 3, W - w - 3);
    var y = app.touchMode ? 168 : 170;
    var h = app.touchMode ? 20 : 16;
    ctx.fillStyle = COL.deep; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = a.blocked ? COL.ember : COL.flame;
    ctx.fillRect(x, y, w, 1); ctx.fillRect(x, y + h - 1, w, 1);
    ctx.fillRect(x, y, 1, h); ctx.fillRect(x + w - 1, y, 1, h);
    txt(label, x + 7, y + Math.floor((h - 7 * ps) / 2), a.blocked ? COL.ember : COL.cream, ps);
    if (app.action) {
      var frac = clamp(app.action.t / app.action.duration, 0, 1);
      ctx.fillStyle = COL.ink; ctx.fillRect(x + 4, y + h - 3, w - 8, 2);
      ctx.fillStyle = COL.flame; ctx.fillRect(x + 4, y + h - 3, Math.round((w - 8) * frac), 2);
    }
  }

  function drawIntro() {
    if (app.touchMode) { drawIntroMobile(); return; }
    if (app.intro <= 0 || app.paused) return;
    ctx.fillStyle = COL.ink; ctx.globalAlpha = 0.62; ctx.fillRect(0, PLAY_Y, W, PLAY_H); ctx.globalAlpha = 1;
    var w = 280, x = (W - w) / 2, y = 46, h = 106;
    panel(x, y, w, h, COL.deep, COL.flame);
    txt(t('intro_room', { sector: currentSectorLetter(app.run.sector), n: app.run.stage + 1 }), W / 2, y + 9, COL.flame, 1, 'center');
    var goal = t(C.MODULES[app.room.module].nameKey);
    txt(goal, W / 2, y + 22, COL.cream, 2, 'center');
    txt(goalText(), W / 2, y + 42, COL.bone, 1, 'center');
    var flavorText = app.run.stage === 0 ? t('intro_story') : t(C.MODULES[app.room.module].descKey);
    var fl = wrapLines(flavorText, w - 24, 1);
    for (var i = 0; i < fl.length; i++) txt(fl[i], W / 2, y + (app.touchMode ? 57 : 54) + i * 8, COL.sand, 1, 'center');
    txt(t('intro_heat'), W / 2, y + (app.touchMode ? 80 : 78), COL.sand, app.touchMode ? 2 : 1, 'center');
    var pulse = Math.floor(app.time * 2) % 2;
    if (pulse) txt(t('intro_start'), W / 2, y + (app.touchMode ? 96 : 92), COL.clay, 1, 'center');
  }

  function drawIntroMobile() {
    if (app.intro <= 0 || app.paused) return;
    ctx.fillStyle = COL.ink; ctx.globalAlpha = 0.62; ctx.fillRect(0, PLAY_Y, W, PLAY_H); ctx.globalAlpha = 1;
    var x = 8, y = 30, w = 368, h = 136;
    panel(x, y, w, h, COL.deep, COL.flame);
    txt(t('intro_room', { sector: currentSectorLetter(app.run.sector), n: app.run.stage + 1 }), W / 2, y + 8, COL.flame, 1, 'center');
    txt(t(C.MODULES[app.room.module].nameKey), W / 2, y + 20, COL.cream, 2, 'center');
    txt(goalShortText(), W / 2, y + 42, COL.bone, 2, 'center');
    var flavorText = app.run.stage === 0 ? t('intro_story_short') : t(C.MODULES[app.room.module].descKey);
    var fl = wrapLines(flavorText, w - 24, 2);
    for (var i = 0; i < fl.length && i < 2; i++) txt(fl[i], W / 2, y + 60 + i * 16, COL.sand, 2, 'center');
    txt(t('intro_heat'), W / 2, y + 98, COL.sand, 2, 'center');
    var pulse = Math.floor(app.time * 2) % 2;
    if (pulse) txt(t('intro_start'), W / 2, y + 116, COL.clay, 1, 'center');
  }

  function drawGame() {
    if (!app.room) return;
    drawGameWorld();
    drawHUD();
    drawTouchControls();
    drawPrompt();
    drawIntro();
  }

  // ---------- screens ----------

  function drawAtlasBg() {
    ctx.fillStyle = COL.ink; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = COL.wood; ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.bezierCurveTo(80, 40, 60, 120, 140, 216);
    ctx.moveTo(384, 0); ctx.bezierCurveTo(300, 50, 340, 120, 250, 216);
    ctx.stroke();
    ctx.strokeStyle = COL.clay; ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(10, 0); ctx.bezierCurveTo(90, 40, 70, 120, 150, 216);
    ctx.moveTo(374, 0); ctx.bezierCurveTo(294, 50, 330, 120, 240, 216);
    ctx.stroke();
    // city silhouette
    var bases = [[6, 176, 20, 40], [30, 168, 16, 48], [50, 180, 24, 36], [78, 170, 14, 46], [96, 182, 26, 34], [300, 174, 18, 42], [322, 166, 22, 50], [348, 180, 24, 36]];
    for (var i = 0; i < bases.length; i++) {
      var b = bases[i];
      ctx.fillStyle = COL.deep; ctx.fillRect(b[0], b[1], b[2], b[3]);
      ctx.fillStyle = COL.wood; ctx.fillRect(b[0], b[1], b[2], 1);
      for (var wy = b[1] + 6; wy < b[1] + b[3] - 2; wy += 8) {
        for (var wx = b[0] + 4; wx < b[0] + b[2] - 2; wx += 7) {
          var lit = (h2(wx, wy) + Math.floor(app.time * 0.4)) % 5 !== 0;
          ctx.fillStyle = lit ? COL.flame : COL.wood;
          ctx.fillRect(wx, wy, 2, 2);
        }
      }
    }
    ctx.fillStyle = COL.wood; ctx.fillRect(0, 190, W, 1);
  }

  function drawAtlas() {
    if (app.touchMode) { drawAtlasMobile(); return; }
    drawAtlasBg();
    txt(t('title'), 10, 5, COL.flame, 2);
    txt(t('tagline'), 10, 21, COL.sand, 1);
    txt(t('version') + ' / LOCAL', W - 8, 8, COL.clay, 1, 'right');

    panel(8, 30, 176, 154);
    txt(t('atlas_title'), 14, 35, COL.flame, 1);
    ctx.fillStyle = COL.wood; ctx.fillRect(14, 45, 164, 1);
    drawIcon('heart', 14, 50, 1, COL.ember);
    txt(t('survivors'), 24, 50, COL.bone, 1);
    txt(String(app.meta.survivors), 176, 50, COL.cream, 1, 'right');
    drawIcon('blueprint', 14, 62, 1, COL.teal);
    txt(t('blueprints'), 24, 62, COL.bone, 1);
    txt(String(app.meta.blueprints), 176, 62, COL.cream, 1, 'right');
    drawIcon('relay', 14, 74, 1, COL.flame);
    txt(t('relays'), 24, 74, COL.bone, 1);
    txt(String(app.meta.relays), 176, 74, COL.cream, 1, 'right');
    txt(t('best_score'), 14, 88, COL.sand, 1);
    txt(String(app.meta.best && app.meta.best[0] ? app.meta.best[0].score : 0), 176, 88, COL.flame, 1, 'right');
    txt(t('runs'), 14, 100, COL.sand, 1);
    txt(String(app.meta.runs), 176, 100, COL.cream, 1, 'right');
    ctx.fillStyle = COL.wood; ctx.fillRect(14, 110, 164, 1);
    txt(t('unlocks'), 14, 114, COL.clay, 1);
    drawUnlockRow(124, 'menders', app.meta.unlocks.menders, app.meta.survivors, 3, t('need_survivors'));
    drawUnlockRow(136, 'pry', app.meta.unlocks.pry, app.meta.blueprints, 2, t('need_blueprints'));
    drawUnlockRow(148, 'survey', app.meta.unlocks.survey, app.meta.relays, 3, t('need_relays'));

    var x = 192, w = 184;
    addButton(x, 32, w, 26, t('new_expedition'), function () { sfx('click'); app.resetArmed = false; setScreen('sectors'); }, { primary: true });
    if (app.checkpoint) {
      addButton(x, 62, w, 24, t('continue_run'), function () { sfx('click'); app.resetArmed = false; continueRun(); }, { primary: true });
    } else {
      drawDisabled(x, 62, w, 24, t('continue_run'));
    }
    var teamLabel = t('team') + ': ' + t('team_' + (app.meta.team || 'engineer'));
    if (!app.meta.unlocks.menders) teamLabel += ' [' + t('locked') + ']';
    addButton(x, 90, w, 20, teamLabel, function () {
      if (app.meta.unlocks.menders) {
        app.meta.team = app.meta.team === 'menders' ? 'engineer' : 'menders';
        persist(); sfx('click');
      } else { toast(t('unlock_hint', { need: t('need_survivors') })); sfx('sealed'); }
    }, { scale: 1 });
    addButton(x, 114, 84, 20, t('language') + ' ' + app.lang.toUpperCase(), function () {
      app.lang = app.lang === 'ru' ? 'en' : 'ru';
      app.settings.lang = app.lang;
      document.documentElement.lang = app.lang;
      persist(); sfx('click');
    }, { scale: 1 });
    addButton(x + 92, 114, 92, 20, t('sound') + ' ' + (app.settings.sound ? t('on') : t('off')), function () {
      app.settings.sound = !app.settings.sound;
      if (!app.settings.sound && actx) actx.suspend();
      persist(); sfx('click');
    }, { scale: 1 });
    addButton(x, 138, 84, 20, t('motion') + ' ' + (app.settings.motion ? t('on') : t('off')), function () {
      app.settings.motion = !app.settings.motion;
      persist(); sfx('click');
    }, { scale: 1 });
    addButton(x + 92, 138, 92, 20, t('how_to'), function () { sfx('click'); openHelp(); }, { scale: 1 });
    addButton(x, 162, w, 18, app.resetArmed ? t('reset_short') : t('reset'), function () {
      if (!app.resetArmed) {
        app.resetArmed = true;
        toast(t('reset_confirm'));
        sfx('sealed');
      } else {
        app.meta = C.defaultMeta();
        app.checkpoint = null;
        app.resetArmed = false;
        persist(); sfx('lose');
        toast(t('save_ok'));
      }
    }, { scale: 1 });

    var mod = C.MODIFIERS[app.modifier] || C.MODIFIERS.none;
    ctx.fillStyle = COL.ink; ctx.globalAlpha = 0.84; ctx.fillRect(0, 186, W, 30); ctx.globalAlpha = 1;
    ctx.fillStyle = COL.wood; ctx.fillRect(0, 186, W, 1);
    txt(t('daily_seed', { seed: app.daySeed }), 10, 190, COL.sand, 1);
    txt(t('weekly_mod') + ': ' + t(mod.nameKey), 150, 190, COL.flame, 1);
    txt(t('sector_seed', { seed: app.daySeed % 10000 }), W - 8, 190, COL.clay, 1, 'right');
    txt(t(mod.descKey), 10, 200, COL.clay, 1);
    txt(t('version') + ' / LOCAL', W - 8, 200, COL.clay, 1, 'right');
    addHit(12, 84, 164, 14, function () { sfx('click'); setScreen('records'); });
    addButton(14, 158, 164, 18, t('records'), function () { sfx('click'); setScreen('records'); }, { scale: 1 });
  }

  function drawAtlasMobile() {
    drawAtlasBg();
    var mod = C.MODIFIERS[app.modifier] || C.MODIFIERS.none;
    txt(t('title'), 8, 3, COL.flame, 2);
    txt(t('best_score') + ' ' + (app.meta.best && app.meta.best[0] ? app.meta.best[0].score : 0), W - 8, 5, COL.flame, 1, 'right');
    txt(t('daily_seed', { seed: app.daySeed }), 8, 20, COL.sand, 1);
    txt(t('weekly_mod') + ': ' + t(mod.nameKey), W - 8, 20, COL.flame, 1, 'right');

    panel(8, 30, 368, 36);
    var stats = [
      ['heart', t('survivors'), app.meta.survivors, COL.ember],
      ['blueprint', t('blueprints'), app.meta.blueprints, COL.teal],
      ['relay', t('relays'), app.meta.relays, COL.flame]
    ];
    for (var i = 0; i < stats.length; i++) {
      var sx = 12 + i * 120;
      drawIcon(stats[i][0], sx, 36, 1, stats[i][3]);
      txt(stats[i][1], sx + 10, 36, COL.bone, 1);
      txt(String(stats[i][2]), sx + 10, 44, COL.cream, 2);
    }

    panel(8, 70, 368, 38);
    txt(t('unlocks'), 12, 74, COL.clay, 1);
    var unlocks = [
      ['menders', app.meta.unlocks.menders, app.meta.survivors, 3],
      ['pry', app.meta.unlocks.pry, app.meta.blueprints, 2],
      ['survey', app.meta.unlocks.survey, app.meta.relays, 3]
    ];
    for (var u = 0; u < unlocks.length; u++) {
      var ux = 12 + u * 120;
      drawIcon(unlocks[u][1] ? 'check' : 'lock', ux, 84, 1, unlocks[u][1] ? COL.teal : COL.clay);
      txt(t('unlock_' + unlocks[u][0]), ux + 10, 84, unlocks[u][1] ? COL.teal : COL.bone, 2);
      txt(unlocks[u][1] ? t('unlocked') : (Math.min(unlocks[u][2], unlocks[u][3]) + '/' + unlocks[u][3]), ux + 10, 99, unlocks[u][1] ? COL.teal : COL.clay, 1);
    }

    addButton(8, 112, 368, 26, t('new_expedition'), function () { sfx('click'); app.resetArmed = false; setScreen('sectors'); }, { primary: true });
    if (app.checkpoint) {
      addButton(8, 142, 368, 24, t('continue_run'), function () { sfx('click'); app.resetArmed = false; continueRun(); }, { primary: true });
    } else {
      drawDisabled(8, 142, 368, 24, t('continue_run'));
    }
    var teamLabel = t('team') + ': ' + t('team_' + (app.meta.team || 'engineer'));
    if (!app.meta.unlocks.menders) teamLabel += ' [' + t('locked') + ']';
    addButton(8, 170, 368, 18, teamLabel, function () {
      if (app.meta.unlocks.menders) {
        app.meta.team = app.meta.team === 'menders' ? 'engineer' : 'menders';
        persist(); sfx('click');
      } else { toast(t('unlock_hint', { need: t('need_survivors') })); sfx('sealed'); }
    }, { scale: 1 });
    addButton(8, 192, 86, 18, t('language') + ' ' + app.lang.toUpperCase(), function () {
      app.lang = app.lang === 'ru' ? 'en' : 'ru';
      app.settings.lang = app.lang;
      document.documentElement.lang = app.lang;
      persist(); sfx('click');
    }, { scale: 1 });
    addButton(102, 192, 86, 18, t('sound') + ' ' + (app.settings.sound ? t('on') : t('off')), function () {
      app.settings.sound = !app.settings.sound;
      if (!app.settings.sound && actx) actx.suspend();
      persist(); sfx('click');
    }, { scale: 1 });
    addButton(196, 192, 86, 18, t('motion') + ' ' + (app.settings.motion ? t('on') : t('off')), function () {
      app.settings.motion = !app.settings.motion;
      persist(); sfx('click');
    }, { scale: 1 });
    addButton(290, 192, 86, 18, t('help'), function () { sfx('click'); openHelp(); }, { scale: 1 });
    addHit(250, 0, 126, 13, function () { sfx('click'); setScreen('records'); });
  }

  function drawUnlockRow(y, key, unlocked, have, need, needLabel) {
    drawIcon(unlocked ? 'check' : 'lock', 14, y, 1, unlocked ? COL.teal : COL.clay);
    txt(t('unlock_' + key), 24, y, unlocked ? COL.teal : COL.bone, 1);
    if (unlocked) txt(t('unlocked'), 176, y, COL.teal, 1, 'right');
    else txt(Math.min(have, need) + '/' + need, 176, y, COL.clay, 1, 'right');
  }

  function drawDisabled(x, y, w, h, label) {
    ctx.fillStyle = COL.deep; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = COL.wood; ctx.fillRect(x, y, w, 1); ctx.fillRect(x, y + h - 1, w, 1);
    ctx.fillRect(x, y, 1, h); ctx.fillRect(x + w - 1, y, 1, h);
    txt(label, x + w / 2, y + Math.floor((h - 7) / 2), COL.clay, 1, 'center');
  }

  function drawRecords() {
    if (app.touchMode) { drawRecordsMobile(); return; }
    drawAtlasBg();
    ctx.globalAlpha = 0.78; ctx.fillStyle = COL.ink; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
    txt(t('records'), W / 2, 6, COL.flame, 2, 'center');
    panel(16, 28, 352, 144);
    if (!app.meta.best || !app.meta.best.length) {
      txt(t('no_records'), W / 2, 90, COL.clay, 1, 'center');
    } else {
      txt('#', 24, 34, COL.clay, 1);
      txt(t('result_score'), 40, 34, COL.clay, 1);
      txt(t('result_outcome'), 116, 34, COL.clay, 1);
      txt(t('seed_short'), 210, 34, COL.clay, 1);
      txt(t('result_survivors'), 320, 34, COL.clay, 1);
      for (var i = 0; i < app.meta.best.length && i < 5; i++) {
        var b = app.meta.best[i];
        var ry = 48 + i * 22;
        txt(String(i + 1), 24, ry + 3, COL.sand, 1);
        txt(String(b.score), 40, ry, COL.cream, 2);
        txt(b.outcome === 'won' ? t('outcome_won') : t('outcome_lost'), 116, ry + 3, b.outcome === 'won' ? COL.teal : COL.ember, 1);
        txt(currentSectorLetter(b.sector || 0) + '  ' + b.seed, 210, ry + 3, COL.bone, 1);
        txt(String(b.survivors || 0), 330, ry + 3, COL.sand, 1);
      }
    }
    addButton(132, 178, 120, 22, t('back_atlas'), function () { sfx('click'); setScreen('atlas'); }, { scale: 2 });
  }

  function drawRecordsMobile() {
    drawAtlasBg();
    ctx.globalAlpha = 0.78; ctx.fillStyle = COL.ink; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
    txt(t('records'), W / 2, 5, COL.flame, 2, 'center');
    panel(8, 28, 368, 140);
    if (!app.meta.best || !app.meta.best.length) {
      txt(t('no_records'), W / 2, 90, COL.clay, 2, 'center');
    } else {
      txt('#', 14, 34, COL.clay, 1);
      txt(t('result_score'), 32, 34, COL.clay, 1);
      txt(t('result_outcome'), 110, 34, COL.clay, 1);
      txt(t('seed_short'), 196, 34, COL.clay, 1);
      for (var i = 0; i < app.meta.best.length && i < 5; i++) {
        var b = app.meta.best[i];
        var ry = 48 + i * 22;
        txt(String(i + 1), 14, ry + 3, COL.sand, 1);
        txt(String(b.score), 32, ry, COL.cream, 2);
        txt(b.outcome === 'won' ? t('outcome_won') : t('outcome_lost'), 110, ry + 2, b.outcome === 'won' ? COL.teal : COL.ember, 2);
        txt(currentSectorLetter(b.sector || 0) + ' ' + b.seed, 196, ry + 3, COL.bone, 1);
        txt(String(b.survivors || 0), 344, ry + 3, COL.sand, 1);
      }
    }
    addButton(132, 176, 120, 24, t('back_atlas'), function () { sfx('click'); setScreen('atlas'); }, { scale: 2 });
  }

  function drawSectors() {
    if (app.touchMode) { drawSectorsMobile(); return; }
    drawAtlasBg();
    ctx.globalAlpha = 0.55; ctx.fillStyle = COL.ink; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
    txt(t('sector_select'), W / 2, 8, COL.flame, 2, 'center');
    txt(t('sector_select_sub'), W / 2, 25, COL.sand, 1, 'center');
    for (var i = 0; i < 3; i++) {
      var x = 12 + i * 122, y = 38, w = 116, h = 128;
      var sec = sectorFor(app.daySeed, i);
      var focus = app.ui.focus === i;
      panel(x, y, w, h, focus ? COL.wood : COL.deep, focus ? COL.flame : COL.clay);
      if (focus) drawFocus(x, y, w, h);
      txt(currentSectorLetter(i), x + 7, y + 5, COL.flame, 2);
      txt(t(sec.nameKey), x + 7, y + 22, COL.cream, 1);
      for (var r = 0; r < 3; r++) {
        var id = sec.stageIds[r];
        var mod = C.MODULES[id];
        var ry = y + 38 + r * 13;
        drawHazardIcon(mod.hazard, x + 5, ry, 1);
        var nm = id === 'flood' ? t('mod_flood_short') : t(mod.nameKey);
        txt(truncate(nm, 16), x + 14, ry, COL.bone, 1);
      }
      var threat = C.sectorThreat(app.daySeed, i);
      var thKey = threat <= 6 ? 'threat_low' : (threat <= 8 ? 'threat_mid' : 'threat_high');
      txt(t('risk') + ': ' + t(thKey), x + 7, y + 84, threat >= 8 ? COL.ember : COL.sand, 1);
      if (app.meta.unlocks.survey) {
        var haz = {};
        for (var s = 0; s < sec.stageIds.length; s++) {
          var hz = C.MODULES[sec.stageIds[s]].hazard;
          haz[hz] = (haz[hz] || 0) + 1;
        }
        var parts = [];
        for (var hk in haz) parts.push(t('hazard_' + hk) + ' ' + haz[hk]);
        var lines = wrapLines(t('survey_hint', { hazards: parts.join(' ') }), w - 14, 1);
        for (var li = 0; li < lines.length && li < 3; li++) txt(lines[li], x + 7, y + 96 + li * 8, COL.teal, 1);
      } else {
        txt(t('survey_unknown'), x + 7, y + 96, COL.clay, 1);
      }
      txt(t('sector_seed', { seed: sec.stageSeeds[0] % 10000 }), x + 7, y + 118, COL.clay, 1);
      (function (idx) {
        addHit(x, y, w, h, function () { sfx('click'); startRun(app.daySeed, idx); });
      })(i);
    }
    ctx.fillStyle = COL.ink; ctx.globalAlpha = 0.84; ctx.fillRect(0, 168, W, 30); ctx.globalAlpha = 1;
    ctx.fillStyle = COL.wood; ctx.fillRect(0, 168, W, 1);
    addButton(12, 174, 88, 22, t('back_atlas'), function () { sfx('click'); setScreen('atlas'); }, { scale: 1 });
    txt(t('select_hint'), W - 12, 181, COL.clay, 1, 'right');
  }

  function drawSectorsMobile() {
    drawAtlasBg();
    ctx.globalAlpha = 0.55; ctx.fillStyle = COL.ink; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
    txt(t('sector_select'), W / 2, 4, COL.flame, 2, 'center');
    txt(t('sector_select_sub'), W / 2, 21, COL.sand, 1, 'center');
    for (var i = 0; i < 3; i++) {
      var x = 8, y = 30 + i * 46, w = 368, h = 42;
      var sec = sectorFor(app.daySeed, i);
      var focus = app.ui.focus === i;
      panel(x, y, w, h, focus ? COL.wood : COL.deep, focus ? COL.flame : COL.clay);
      if (focus) drawFocus(x, y, w, h);
      txt(currentSectorLetter(i), x + 7, y + 9, COL.flame, 2);
      txt(t(sec.nameKey), x + 26, y + 4, COL.cream, 2);
      var names = sec.stageIds.map(function (id) {
        var nm = id === 'flood' ? t('mod_flood_short') : t(C.MODULES[id].nameKey);
        return truncate(nm, 16);
      });
      txt(names.join(' • '), x + 26, y + 22, COL.bone, 1);
      var threat = C.sectorThreat(app.daySeed, i);
      var thKey = threat <= 6 ? 'threat_low' : (threat <= 8 ? 'threat_mid' : 'threat_high');
      txt(t('risk') + ': ' + t(thKey) + ' • ' + t('sector_seed', { seed: sec.stageSeeds[0] % 10000 }), x + 26, y + 31, threat >= 8 ? COL.ember : COL.sand, 1);
      (function (idx) {
        addHit(x, y, w, h, function () { sfx('click'); startRun(app.daySeed, idx); });
      })(i);
    }
    ctx.fillStyle = COL.ink; ctx.globalAlpha = 0.84; ctx.fillRect(0, 168, W, 32); ctx.globalAlpha = 1;
    ctx.fillStyle = COL.wood; ctx.fillRect(0, 168, W, 1);
    addButton(8, 176, 120, 24, t('back_atlas'), function () { sfx('click'); setScreen('atlas'); }, { scale: 2 });
    txt(t('select_hint'), W - 8, 185, COL.clay, 1, 'right');
  }

  function drawHazardIcon(hazard, x, y, s) {
    var map = { rock: 'crack', water: 'drop', spore: 'spore', ember: 'flame' };
    var colors = { rock: COL.ember, water: COL.water, spore: COL.toxic, ember: COL.flame };
    drawIcon(map[hazard] || 'dot', x, y, s, colors[hazard] || COL.bone);
  }

  function drawContract() {
    if (app.touchMode) { drawContractMobile(); return; }
    drawAtlasBg();
    ctx.globalAlpha = 0.7; ctx.fillStyle = COL.ink; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
    txt(t('contract_title'), W / 2, 8, COL.flame, 2, 'center');
    txt(t('contract_sub'), W / 2, 25, COL.bone, 1, 'center');
    var cards = [
      { id: 'shelter', icon: 'shield', color: COL.teal, x: 28 },
      { id: 'salvage', icon: 'wrench', color: COL.flame, x: 200 }
    ];
    for (var i = 0; i < cards.length; i++) {
      var c = cards[i], x = c.x, y = 42, w = 156, h = 122;
      var focus = app.ui.focus === i;
      panel(x, y, w, h, focus ? COL.wood : COL.deep, focus ? COL.flame : COL.clay);
      if (focus) drawFocus(x, y, w, h);
      drawIcon(c.icon, x + w / 2 - 7, y + 8, 2, c.color);
      txt(t('contract_' + c.id), x + w / 2, y + 28, COL.cream, 2, 'center');
      var lines = wrapLines(t('contract_' + c.id + '_desc'), w - 20, 1);
      for (var li = 0; li < lines.length; li++) txt(lines[li], x + w / 2, y + 50 + li * 9, COL.bone, 1, 'center');
      ctx.fillStyle = focus ? COL.flame : COL.clay;
      ctx.fillRect(x + 16, y + h - 18, w - 32, 1);
      txt(t('contract_choose'), x + w / 2, y + h - 13, focus ? COL.flame : COL.clay, 1, 'center');
      (function (id) {
        addHit(x, y, w, h, function () { applyContractAndGo(id); });
      })(c.id);
    }
    ctx.fillStyle = COL.ink; ctx.globalAlpha = 0.84; ctx.fillRect(0, 166, W, 34); ctx.globalAlpha = 1;
    ctx.fillStyle = COL.wood; ctx.fillRect(0, 166, W, 1);
    var sy = 178;
    drawIcon('heart', 18, sy, 1, COL.ember);
    txt(String(Math.round(app.run.hp)) + '/' + app.run.maxHp, 28, sy, COL.bone, 1);
    drawIcon('tank', 64, sy, 1, COL.water);
    txt(String(Math.round(app.run.o2)), 74, sy, COL.bone, 1);
    drawIcon('flame', 104, sy, 1, COL.flame);
    txt(String(Math.round(app.run.heat)), 114, sy, COL.bone, 1);
    drawIcon('wrench', 144, sy, 1, COL.sand);
    txt(String(app.run.tools), 154, sy, COL.bone, 1);
    drawIcon('crack', 180, sy, 1, COL.ember);
    txt(t('risk_short') + ' ' + Math.round(app.run.risk) + '%', 190, sy, COL.bone, 1);
  }

  function drawContractMobile() {
    drawAtlasBg();
    ctx.globalAlpha = 0.7; ctx.fillStyle = COL.ink; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
    txt(t('contract_title'), W / 2, 4, COL.flame, 2, 'center');
    txt(t('contract_sub'), W / 2, 21, COL.bone, 1, 'center');
    var cards = [
      { id: 'shelter', icon: 'shield', color: COL.teal, y: 30 },
      { id: 'salvage', icon: 'wrench', color: COL.flame, y: 110 }
    ];
    for (var i = 0; i < cards.length; i++) {
      var c = cards[i], x = 8, y = c.y, w = 368, h = 76;
      var focus = app.ui.focus === i;
      panel(x, y, w, h, focus ? COL.wood : COL.deep, focus ? COL.flame : COL.clay);
      if (focus) drawFocus(x, y, w, h);
      drawIcon(c.icon, x + 10, y + 8, 2, c.color);
      txt(t('contract_' + c.id), x + 30, y + 8, COL.cream, 2);
      txt(t('eff_' + c.id + '_1'), x + 12, y + 30, COL.bone, 2);
      txt(t('eff_' + c.id + '_2'), x + 12, y + 44, COL.bone, 2);
      txt(t('contract_choose'), x + w / 2, y + 61, focus ? COL.flame : COL.clay, 2, 'center');
      (function (id) {
        addHit(x, y, w, h, function () { applyContractAndGo(id); });
      })(c.id);
    }
    ctx.fillStyle = COL.ink; ctx.globalAlpha = 0.84; ctx.fillRect(0, 190, W, 26); ctx.globalAlpha = 1;
    ctx.fillStyle = COL.wood; ctx.fillRect(0, 190, W, 1);
    var sy = 199;
    drawIcon('heart', 12, sy, 1, COL.ember);
    txt(String(Math.round(app.run.hp)) + '/' + app.run.maxHp, 22, sy, COL.bone, 1);
    drawIcon('tank', 70, sy, 1, COL.water);
    txt(String(Math.round(app.run.o2)), 80, sy, COL.bone, 1);
    drawIcon('flame', 116, sy, 1, COL.flame);
    txt(String(Math.round(app.run.heat)), 126, sy, COL.bone, 1);
    drawIcon('wrench', 166, sy, 1, COL.sand);
    txt(String(app.run.tools), 176, sy, COL.bone, 1);
    drawIcon('crack', 204, sy, 1, COL.ember);
    txt(t('risk_short') + ' ' + Math.round(app.run.risk) + '%', 214, sy, COL.bone, 1);
  }

  function drawResult() {
    if (app.touchMode) { drawResultMobile(); return; }
    var res = app.result;
    if (!res) return;
    drawAtlasBg();
    ctx.globalAlpha = 0.72; ctx.fillStyle = COL.ink; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
    var win = res.outcome === 'won';
    var x = 30, y = 16, w = 324, h = 186;
    panel(x, y, w, h, COL.deep, win ? COL.flame : COL.ember);
    txt(win ? t('win_title') : t('loss_title'), W / 2, y + 10, win ? COL.flame : COL.ember, 3, 'center');
    var sub = win ? t('win_sub') : t(res.reason ? 'loss_' + res.reason : 'loss_sub');
    txt(sub, W / 2, y + 38, COL.bone, 1, 'center');
    ctx.fillStyle = COL.wood; ctx.fillRect(x + 12, y + 50, w - 24, 1);

    var rows = [
      [t('result_rooms'), String(res.run.rooms) + '/3'],
      [t('result_survivors'), String(res.rewards.survivors)],
      [t('result_blueprints'), String(res.rewards.blueprints)],
      [t('result_relays'), String(res.rewards.relays)]
    ];
    for (var i = 0; i < rows.length; i++) {
      var ry = y + 58 + i * 11;
      txt(rows[i][0], x + 16, ry, COL.bone, 1);
      txt(rows[i][1], x + 150, ry, COL.cream, 1, 'right');
    }
    txt(t('result_score'), x + 176, y + 58, COL.sand, 1);
    txt(String(res.rewards.score), x + 176, y + 70, COL.flame, 2);
    if (res.isNewBest) txt(t('score_new'), x + 176, y + 88, COL.flame, 1);

    txt(t('result_meta'), x + 16, y + 112, COL.clay, 1);
    txt(t('survivors') + ' ' + app.meta.survivors + '   ' + t('blueprints') + ' ' + app.meta.blueprints + '   ' + t('relays') + ' ' + app.meta.relays, x + 16, y + 123, COL.bone, 1);
    if (!win) {
      var note = wrapLines(t('result_lost_note'), w - 32, 1);
      for (var n = 0; n < note.length; n++) txt(note[n], x + 16, y + 134 + n * 8, COL.clay, 1);
    }
    if (res.unlocked && res.unlocked.length) {
      var ux = x + 16;
      var uy = win ? y + 138 : y + 160;
      txt(t('result_new_short'), ux, uy, COL.teal, 1);
      var names = res.unlocked.map(function (k) {
        return k === 'menders' ? t('unlock_menders') : (k === 'pry' ? t('unlock_pry') : t('unlock_survey'));
      });
      txt(names.join(' / '), ux + 44, uy, COL.cream, 1);
    }
    var by = y + h - 26;
    addButton(x + 12, by, 140, 20, t('result_atlas'), function () { sfx('click'); setScreen('atlas'); }, { scale: 1 });
    addButton(x + 172, by, 140, 20, t('result_retry'), function () {
      sfx('click');
      var seed = C.mix32((res.run.seed >>> 0) + 0x9E3779B1);
      startRun(seed, res.run.sector);
    }, { scale: 1 });
  }

  function drawResultMobile() {
    var res = app.result;
    if (!res) return;
    drawAtlasBg();
    ctx.globalAlpha = 0.72; ctx.fillStyle = COL.ink; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
    var win = res.outcome === 'won';
    var x = 8, y = 8, w = 368, h = 200;
    panel(x, y, w, h, COL.deep, win ? COL.flame : COL.ember);
    txt(win ? t('win_title') : t('loss_title'), W / 2, y + 8, win ? COL.flame : COL.ember, 2, 'center');
    var sub = win ? t('win_sub') : t(res.reason ? 'loss_' + res.reason : 'loss_sub');
    txt(sub, W / 2, y + 24, COL.bone, 1, 'center');
    ctx.fillStyle = COL.wood; ctx.fillRect(x + 10, y + 34, w - 20, 1);
    txt(t('result_score'), x + 12, y + 40, COL.sand, 1);
    txt(String(res.rewards.score), x + 12, y + 48, COL.flame, 2);
    if (res.isNewBest) txt(t('score_new'), x + 80, y + 52, COL.flame, 1);

    txt(t('result_rooms'), x + 12, y + 68, COL.bone, 1);
    txt(String(res.run.rooms) + '/3', x + 92, y + 66, COL.cream, 2);
    txt(t('result_survivors'), x + 196, y + 68, COL.bone, 1);
    txt(String(res.rewards.survivors), x + 280, y + 66, COL.cream, 2);
    txt(t('result_blueprints'), x + 12, y + 86, COL.bone, 1);
    txt(String(res.rewards.blueprints), x + 110, y + 84, COL.cream, 2);
    txt(t('result_relays'), x + 196, y + 86, COL.bone, 1);
    txt(String(res.rewards.relays), x + 250, y + 84, COL.cream, 2);

    txt(t('result_meta'), x + 12, y + 104, COL.clay, 1);
    txt(t('survivors') + ' ' + app.meta.survivors + '  ' + t('blueprints') + ' ' + app.meta.blueprints + '  ' + t('relays') + ' ' + app.meta.relays, x + 12, y + 113, COL.bone, 1);
    if (res.unlocked && res.unlocked.length) {
      var names = res.unlocked.map(function (k) {
        return k === 'menders' ? t('unlock_menders') : (k === 'pry' ? t('unlock_pry') : t('unlock_survey'));
      });
      txt(t('result_new_short'), x + 12, y + 126, COL.teal, 2);
      txt(names.join(' / '), x + 84, y + 126, COL.cream, 2);
    }
    if (!win) {
      var note = wrapLines(t('result_lost_note'), w - 24, 1);
      for (var n = 0; n < note.length; n++) txt(note[n], x + 12, y + 142 + n * 8, COL.clay, 1);
    }
    addButton(x + 10, y + 164, 170, 26, t('result_atlas'), function () { sfx('click'); setScreen('atlas'); }, { scale: 2 });
    addButton(x + 188, y + 164, 170, 26, t('result_retry'), function () {
      sfx('click');
      var seed = C.mix32((res.run.seed >>> 0) + 0x9E3779B1);
      startRun(seed, res.run.sector);
    }, { scale: 2 });
  }

  // ---------- overlays ----------

  function drawPause() {
    ctx.fillStyle = COL.ink; ctx.globalAlpha = 0.78; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
    var x = 76, y = 44, w = 232, h = 138;
    panel(x, y, w, h, COL.deep, COL.flame);
    txt(t('paused'), W / 2, y + 10, COL.flame, 2, 'center');
    var bs = app.touchMode ? 2 : 1;
    addButton(x + 16, y + 32, w - 32, 22, t('resume'), function () { togglePause(); }, { scale: bs });
    addButton(x + 16, y + 58, w - 32, 22, t('how_to'), function () { sfx('click'); openHelp(); }, { scale: bs });
    addButton(x + 16, y + 84, w - 32, 22, app.abandonArmed ? t('confirm_abandon') : t('abandon'), function () {
      if (!app.abandonArmed) {
        app.abandonArmed = true;
        toast(t('confirm_abandon'));
        sfx('sealed');
      } else {
        finishRun('lost', 'abandon');
      }
    }, { scale: bs });
    txt('P / ESC', W / 2, y + h - 12, COL.clay, 1, 'center');
  }

  function drawHelp() {
    if (app.touchMode) { drawHelpMobile(); return; }
    ctx.fillStyle = COL.ink; ctx.globalAlpha = 0.85; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
    var x = 16, y = 10, w = 352, h = 196;
    panel(x, y, w, h, COL.deep, COL.flame);
    txt(t('how_to'), W / 2, y + 8, COL.flame, 2, 'center');
    var ly = y + 28;
    var lines = [t('controls_move'), t('controls_act'), t('controls_relay'), t('controls_pause'), t('controls_touch')];
    for (var i = 0; i < lines.length; i++) {
      txt(lines[i], x + 12, ly + i * 9, COL.bone, 1);
    }
    ly += lines.length * 9 + 8;
    ctx.fillStyle = COL.wood; ctx.fillRect(x + 12, ly, w - 24, 1); ly += 6;
    var heat = wrapLines(t('heat_help'), w - 24, 1);
    for (var hh = 0; hh < heat.length; hh++) txt(heat[hh], x + 12, ly + hh * 8, COL.sand, 1);
    ly += heat.length * 8 + 4;
    var icons = wrapLines(t('icons_help'), w - 24, 1);
    for (var ic = 0; ic < icons.length; ic++) txt(icons[ic], x + 12, ly + ic * 8, COL.bone, 1);
    ly += icons.length * 8 + 8;
    var legend = [
      ['flame', 'state_warm', COL.flame], ['drop', 'state_wet', COL.water],
      ['spore', 'state_toxic', COL.toxic], ['crack', 'state_danger', COL.ember]
    ];
    for (var l = 0; l < legend.length; l++) {
      var lx = x + 14 + l * 82;
      drawIcon(legend[l][0], lx, ly, 1, legend[l][2]);
      txt(t(legend[l][1]), lx + 10, ly, COL.bone, 1);
    }
    ly += 12;
    var h1 = wrapLines(t('help_1'), w - 24, 1);
    for (var h1i = 0; h1i < h1.length; h1i++) txt(h1[h1i], x + 12, ly + h1i * 8, COL.clay, 1);
    var h2 = wrapLines(t('help_2'), w - 24, 1);
    for (var h2i = 0; h2i < h2.length; h2i++) txt(h2[h2i], x + 12, ly + 11 + h2i * 8, COL.clay, 1);
    var by = y + h - 28;
    addButton(W / 2 - 60, by, 120, 20, t('close'), function () { closeHelp(); }, { scale: app.touchMode ? 2 : 1 });
  }

  function drawHelpMobile() {
    ctx.fillStyle = COL.ink; ctx.globalAlpha = 0.85; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
    var x = 8, y = 8, w = 368, h = 200;
    panel(x, y, w, h, COL.deep, COL.flame);
    txt(t('how_to'), W / 2, y + 8, COL.flame, 2, 'center');
    var lines = [t('controls_move'), t('controls_act'), t('controls_relay_pause'), t('controls_touch_short')];
    for (var i = 0; i < lines.length; i++) txt(lines[i], x + 12, y + 30 + i * 15, COL.bone, 2);
    var ly = y + 30 + lines.length * 15 + 4;
    ctx.fillStyle = COL.wood; ctx.fillRect(x + 12, ly, w - 24, 1); ly += 6;
    var heat = wrapLines(t('heat_help'), w - 24, 2);
    for (var hh = 0; hh < heat.length && hh < 4; hh++) txt(heat[hh], x + 12, ly + hh * 15, COL.sand, 2);
    ly += Math.min(heat.length, 4) * 15 + 4;
    var legend = [
      ['flame', 'state_warm', COL.flame], ['drop', 'state_wet', COL.water],
      ['spore', 'state_toxic', COL.toxic], ['crack', 'state_danger', COL.ember]
    ];
    for (var l = 0; l < legend.length; l++) {
      var lx = x + 14 + l * 88;
      drawIcon(legend[l][0], lx, ly, 1, legend[l][2]);
      txt(t(legend[l][1]), lx + 10, ly, COL.bone, 1);
    }
    var by = y + h - 28;
    addButton(W / 2 - 70, by, 140, 22, t('close'), function () { closeHelp(); }, { scale: 2 });
  }

  // ---------- render loop ----------

  function drawBaseScreen() {
    if (app.screen === 'atlas') drawAtlas();
    else if (app.screen === 'sectors') drawSectors();
    else if (app.screen === 'game') drawGame();
    else if (app.screen === 'contract') drawContract();
    else if (app.screen === 'result') drawResult();
    else if (app.screen === 'records') drawRecords();
    else drawAtlas();
  }

  function render() {
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = COL.ink;
    ctx.fillRect(0, 0, W, H);
    app.ui.buttons = [];

    if (app.help) {
      drawBaseScreen();
      app.ui.buttons = [];
      app.ui.focus = 0;
      drawHelp();
    } else if (app.paused && app.screen === 'game') {
      drawGame();
      app.ui.buttons = [];
      app.ui.focus = 0;
      drawPause();
    } else {
      drawBaseScreen();
    }

    if (app.ui.focus >= app.ui.buttons.length) app.ui.focus = Math.max(0, app.ui.buttons.length - 1);

    if (app.toastT > 0) {
      var a = Math.min(1, app.toastT / 0.35);
      var w = Math.min(W - 16, F.measure(app.toastText, 1) + 14);
      var tx = Math.round((W - w) / 2);
      ctx.globalAlpha = a;
      panel(tx, 26, w, 15, COL.deep, COL.clay);
      txt(app.toastText, W / 2, 30, COL.cream, 1, 'center');
      ctx.globalAlpha = 1;
    }

    if (app.fade > 0) {
      ctx.fillStyle = COL.ink;
      ctx.globalAlpha = Math.min(0.85, app.fade / 0.22);
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }
  }

  function tick(dt) {
    app.time += dt;
    app.screenTime += dt;
    if (app.toastT > 0) app.toastT -= dt;
    if (app.fade > 0) app.fade = Math.max(0, app.fade - dt);
    if (app.help) return;
    if (app.screen === 'game' && !app.paused) updateGame(dt);
  }

  var last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    var dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    tick(dt);
    render();
  }

  // ---------- input ----------

  function pointerPos(e) {
    var r = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - r.left) * (W / r.width),
      y: (e.clientY - r.top) * (H / r.height)
    };
  }

  function hitButton(p) {
    for (var i = app.ui.buttons.length - 1; i >= 0; i--) {
      var b = app.ui.buttons[i];
      if (p.x >= b.x && p.x < b.x + b.w && p.y >= b.y && p.y < b.y + b.h) return b;
    }
    return null;
  }

  function onPointerDown(e) {
    e.preventDefault();
    ensureAudio();
    var p = pointerPos(e);
    var b = hitButton(p);
    if (b) {
      app.ui.focus = b.idx;
      sfx('click');
      b.action();
      return;
    }
    if (app.help || app.paused || app.screen !== 'game') return;
    if (app.intro > 0) { app.intro = 0; return; }
    if (app.touchMode) {
      if (p.x < W * 0.5 && p.y > PLAY_Y + 30) {
        app.stick = { active: true, dx: 0, dy: 0 };
        app.pointers[e.pointerId] = 'stick';
      } else {
        app.actionHeld = true;
        app.pointers[e.pointerId] = 'action';
      }
    }
  }

  function onPointerMove(e) {
    var p = pointerPos(e);
    var role = app.pointers[e.pointerId];
    if (role === 'stick') {
      var dx = clamp((p.x - 42) / 24, -1, 1);
      var dy = clamp((p.y - 146) / 24, -1, 1);
      var len = Math.hypot(dx, dy);
      if (len > 1) { dx /= len; dy /= len; }
      app.stick.dx = dx; app.stick.dy = dy;
      return;
    }
    if (!app.touchMode) {
      var b = hitButton(p);
      if (b) app.ui.focus = b.idx;
    }
  }

  function onPointerUp(e) {
    var role = app.pointers[e.pointerId];
    if (role === 'stick') {
      app.stick = { active: false, dx: 0, dy: 0 };
      delete app.pointers[e.pointerId];
    } else if (role === 'action') {
      app.actionHeld = false;
      delete app.pointers[e.pointerId];
    }
  }

  window.addEventListener('keydown', function (e) {
    ensureAudio();
    var k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'tab'].indexOf(k) >= 0) e.preventDefault();
    if (e.repeat) return;
    app.keys[k] = true;
    if (app.help) {
      if (k === 'escape' || k === 'e' || k === 'enter' || k === ' ') closeHelp();
      return;
    }
    if (app.screen === 'game') {
      if (app.paused) {
        if (k === 'escape' || k === 'p') { togglePause(); return; }
        if (k === 'tab' || k === 'arrowdown' || k === 'arrowright') { moveFocus(1); return; }
        if (k === 'arrowup' || k === 'arrowleft') { moveFocus(-1); return; }
        if (k === 'enter' || k === ' ') { activateFocus(); return; }
        return;
      }
      if (app.intro > 0) { app.intro = 0; return; }
      if (k === 'escape' || k === 'p') { togglePause(); return; }
      if (k === 'q') { relayShortcut(); return; }
      if (k === 'e' || k === ' ') { app.actionHeld = true; actionPress(); return; }
      return;
    }
    if (k === 'tab' || k === 'arrowdown' || k === 'arrowright') { moveFocus(1); return; }
    if (k === 'arrowup' || k === 'arrowleft') { moveFocus(-1); return; }
    if (k === 'enter' || k === ' ') { activateFocus(); return; }
    if (k === 'escape') {
      if (app.screen === 'sectors') setScreen('atlas');
      else if (app.screen === 'result') { sfx('click'); setScreen('atlas'); }
      else if (app.screen === 'records') { sfx('click'); setScreen('atlas'); }
      return;
    }
    if (app.screen === 'sectors' && (k === '1' || k === '2' || k === '3')) {
      startRun(app.daySeed, parseInt(k, 10) - 1);
    }
  });

  window.addEventListener('keyup', function (e) {
    var k = e.key.toLowerCase();
    delete app.keys[k];
    if (k === 'e' || k === ' ') app.actionHeld = false;
  });

  window.addEventListener('blur', function () {
    app.keys = {};
    app.pointers = {};
    app.actionHeld = false;
    app.stick = { active: false, dx: 0, dy: 0 };
  });

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  function moveFocus(d) {
    if (!app.ui.buttons.length) return;
    app.ui.focus = (app.ui.focus + d + app.ui.buttons.length) % app.ui.buttons.length;
    sfx('click');
  }

  function activateFocus() {
    var b = app.ui.buttons[app.ui.focus];
    if (b) { sfx('click'); b.action(); }
  }

  function togglePause() {
    if (app.screen !== 'game' || app.intro > 0) return;
    app.paused = !app.paused;
    if (app.paused) {
      app.ui.buttons = [];
      app.ui.focus = 0;
      app.abandonArmed = false;
      checkpointNow();
      if (actx) actx.suspend();
    } else {
      app.ui.buttons = [];
      app.ui.focus = 0;
      if (actx) actx.resume();
    }
    sfx('click');
  }

  function openHelp() {
    app.help = true;
    app.ui.buttons = [];
    app.ui.focus = 0;
  }
  function closeHelp() {
    app.help = false;
    app.ui.buttons = [];
    app.ui.focus = 0;
    sfx('click');
  }

  // ---------- self test and demo ----------

  function checkStringGlyphs(dict, label) {
    var bad = [];
    for (var key in dict) {
      var s = String(dict[key]).toUpperCase().replace(/[\u00ab\u00bb"]/g, '"').replace(/[\u2014\u2013]/g, '-').replace(/\{[a-z0-9_]+\}/gi, '');
      for (var i = 0; i < s.length; i++) {
        var ch = s[i];
        if (ch === '\n' || ch === ' ') continue;
        if (!F.glyphs[ch] && bad.indexOf(ch) < 0) bad.push(ch);
      }
    }
    if (bad.length) return label + ' missing glyphs: ' + bad.join('');
    return null;
  }

  function runSelfTest() {
    var errs = [];
    function check(cond, msg) { if (!cond) errs.push(msg); }
    try {
      var fv = F.validate();
      check(fv.length === 0, 'font data: ' + fv.join(','));
      var g1 = checkStringGlyphs(I.ru, 'ru');
      var g2 = checkStringGlyphs(I.en, 'en');
      if (g1) errs.push(g1);
      if (g2) errs.push(g2);
      var rk, ek;
      for (rk in I.ru) if (!(rk in I.en)) errs.push('i18n missing en:' + rk);
      for (ek in I.en) if (!(ek in I.ru)) errs.push('i18n missing ru:' + ek);

      var a = C.generateRoom(123456, 1, C.RULES_VERSION, 'flood');
      var b = C.generateRoom(123456, 1, C.RULES_VERSION, 'flood');
      check(C.roomHash(a) === C.roomHash(b), 'determinism');
      var c = C.generateRoom(654321, 1, C.RULES_VERSION, 'flood');
      check(C.roomHash(a) !== C.roomHash(c), 'seed variation');

      var roomsOk = 0;
      for (var mi = 0; mi < C.MODULE_IDS.length; mi++) {
        for (var si = 0; si < 12; si++) {
          var rm = C.generateRoom(si * 977 + 5, si % 3, C.RULES_VERSION, C.MODULE_IDS[mi]);
          var vv = C.validateRoom(rm);
          if (vv.ok && vv.routeLen > 0) roomsOk++;
          else errs.push('room ' + C.MODULE_IDS[mi] + ' seed ' + si + ': ' + vv.errors.join(','));
        }
      }
      check(roomsOk === 60, 'room validation ' + roomsOk + '/60');

      var sr = C.scriptedRun(20261126, 0);
      check(sr.outcome === 'won' && sr.route.length === 3, 'scripted run');
      var cprun = C.makeRun(20261126, 0, {});
      cprun.stage = 1; cprun.hp = 3; cprun.heat = 21; cprun.tools = 3;
      var cp = C.makeCheckpoint(cprun, { px: 5 }, 1);
      var rr = C.restoreCheckpoint(JSON.parse(JSON.stringify(cp)));
      check(rr && C.roomHash(C.currentRoom(rr.run)) === C.roomHash(C.currentRoom(cprun)), 'checkpoint');

      var meta = C.defaultMeta();
      var win = C.finishRun(meta, sr.run, 'won', '', 1);
      check(win.meta.runs === 1 && win.meta.wins === 1, 'win save');
      var loss = C.finishRun(win.meta, C.scriptedLoss(1, 0), 'lost', 'collapse', 2);
      check(loss.meta.losses === 1, 'loss save');
      check(meta.runs === 0, 'meta immutability');

      check(C.relayCost(C.makeRun(1, 0, { modifier: 'ember' })) === 2, 'ember relay cost');
      check(C.generateSector(1, 0).stageIds.join() === 'cavein,flood,spores', 'authored sector');
    } catch (e) {
      errs.push('exception ' + (e && e.message ? e.message : String(e)));
    }
    if (errs.length) {
      console.error('SELFTEST FAIL: ' + errs.join(' | '));
      document.title = 'SELFTEST FAIL';
      app.selftest = 'fail';
    } else {
      console.log('SELFTEST OK');
      document.title = 'SELFTEST OK';
      app.selftest = 'ok';
    }
  }

  function setupDemo(params) {
    var seed = params.get('seed') ? (parseInt(params.get('seed'), 10) >>> 0) : app.daySeed;
    app.daySeed = seed;
    var screen = params.get('screen');
    if (!screen) { setScreen('atlas'); return; }
    if (screen === 'atlas') { setScreen('atlas'); return; }
    if (screen === 'help') { setScreen('atlas'); openHelp(); return; }
    if (screen === 'sectors') { setScreen('sectors'); return; }
    if (screen === 'records') {
      if (!app.meta.best.length) {
        app.meta.best = [
          { score: 370, outcome: 'won', seed: 20261126, sector: 0, rooms: 3, survivors: 2 },
          { score: 240, outcome: 'lost', seed: 20261125, sector: 1, rooms: 2, survivors: 2 },
          { score: 120, outcome: 'lost', seed: 20261124, sector: 2, rooms: 1, survivors: 1 }
        ];
      }
      setScreen('records');
      return;
    }
    if (screen === 'game') {
      startRun(seed, 0);
      app.intro = params.get('intro') === '1' ? 2.0 : 0;
      app.run.hp = 4; app.run.o2 = 72; app.run.heat = 37; app.run.tools = 2;
      app.run.risk = 46; app.run.time = 96; app.roomTime = 44;
      var first = app.objects.filter(function (o) { return o.type === 'resident'; })[0];
      if (first) first.done = true;
      var target = app.objects.filter(function (o) { return o.type === 'resident' && !o.done; })[0] ||
        app.objects.filter(function (o) { return o.type === 'crate'; })[0] ||
        app.objects.filter(function (o) { return o.type === 'valve'; })[0] ||
        app.objects.filter(function (o) { return o.type === 'vent'; })[0];
      if (target) {
        var spots = [[-1, 0], [1, 0], [0, -1], [0, 1]];
        for (var i = 0; i < spots.length; i++) {
          var px = target.x * TS + 6 - 4 + spots[i][0] * TS;
          var py = target.y * TS + 6 - 6 + spots[i][1] * TS;
          if (canStand(px, py)) { app.player.x = px; app.player.y = py; break; }
        }
      }
      app.fade = 0;
      return;
    }
    if (screen === 'pause') {
      startRun(seed, 0);
      app.intro = 0;
      app.paused = true;
      app.fade = 0;
      return;
    }
    if (screen === 'contract') {
      app.run = C.makeRun(seed, 0, { team: app.meta.team, modifier: app.modifier });
      app.run.stage = 1; app.run.rooms = 1;
      app.run.hp = 4; app.run.o2 = 62; app.run.heat = 27; app.run.tools = 3; app.run.risk = 38;
      setScreen('contract');
      return;
    }
    if (screen === 'result') {
      var sr = C.scriptedRun(seed, 0);
      var run = sr.run;
      var outcome = params.get('outcome') === 'loss' ? 'lost' : 'won';
      if (outcome === 'lost') {
        run.hp = 0; run.rescued = 4; run.blueprints = 1; run.relays = 1; run.rooms = 2; run.time = 310;
      }
      app.run = run;
      var prev = app.meta.best && app.meta.best[0] ? app.meta.best[0].score : 0;
      var res = C.finishRun(app.meta, run, outcome, 'collapse', Date.now());
      app.meta = res.meta;
      app.result = {
        outcome: outcome, reason: 'collapse', rewards: res.rewards, unlocked: res.unlocked,
        best: res.best, isNewBest: res.best.score > prev, run: JSON.parse(JSON.stringify(run))
      };
      setScreen('result');
      return;
    }
    setScreen('atlas');
  }

  function resize() {
    var vw = window.innerWidth;
    var vh = window.innerHeight;
    var chrome = 70;
    var s = Math.floor(Math.min(vw / W, (vh - chrome) / H));
    if (s < 1) s = 1;
    canvas.style.width = (W * s) + 'px';
    canvas.style.height = (H * s) + 'px';
    app.touchMode = (navigator.maxTouchPoints > 0) || ('ontouchstart' in window) || vw < 720;
  }

  function init() {
    app = {
      meta: C.defaultMeta(),
      settings: C.defaultSettings(),
      checkpoint: null,
      screen: 'atlas',
      screenTime: 0,
      time: 0,
      lang: 'ru',
      daySeed: dailySeed(),
      modifier: weeklyModifier(),
      ui: { buttons: [], focus: 0 },
      keys: {},
      pointers: {},
      stick: { active: false, dx: 0, dy: 0 },
      actionHeld: false,
      action: null,
      toastText: '',
      toastT: 0,
      fade: 0,
      intro: 0,
      paused: false,
      help: false,
      demo: false,
      run: null,
      room: null,
      objects: [],
      clouds: [],
      rockfall: [],
      particles: [],
      player: null,
      resetArmed: false,
      abandonArmed: false,
      saveTimer: 0,
      roomTime: 0,
      shake: 0,
      touchMode: false
    };

    var store = loadStore();
    app.meta = store.meta;
    app.settings = store.settings;
    app.checkpoint = store.checkpoint;
    if (app.checkpoint && !C.restoreCheckpoint(app.checkpoint)) app.checkpoint = null;

    var params = new URLSearchParams(location.search);
    app.demo = params.has('screen') || params.has('selftest') || params.has('demo');
    if (params.get('lang') === 'en' || params.get('lang') === 'ru') app.settings.lang = params.get('lang');
    if (params.get('modifier') && C.MODIFIERS[params.get('modifier')]) app.modifier = params.get('modifier');
    app.lang = app.settings.lang;
    document.documentElement.lang = app.lang;

    if (store.status === 'new' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      app.settings.motion = false;
    }
    if (store.status === 'corrupt') {
      setTimeout(function () { toast(t('save_corrupt')); }, 300);
    }

    canvas.width = W;
    canvas.height = H;
    ctx.imageSmoothingEnabled = false;
    resize();
    window.addEventListener('resize', resize);

    if (params.has('selftest')) runSelfTest();
    setupDemo(params);

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        if (app.screen === 'game' && !app.demo) checkpointNow();
        if (actx) actx.suspend();
      }
    });
    window.addEventListener('pagehide', function () {
      if (app.screen === 'game' || app.screen === 'contract') checkpointNow();
    });
    window.addEventListener('error', function () {
      // let page-check capture it; no silent recovery
    });

    window.__embershift = {
      get app() { return app; },
      state: function () {
        return {
          screen: app.screen, demo: app.demo, paused: app.paused, help: app.help,
          player: app.player ? { x: app.player.x, y: app.player.y } : null,
          run: app.run ? JSON.parse(JSON.stringify(app.run)) : null,
          checkpoint: !!app.checkpoint,
          roomHash: app.room ? C.roomHash(app.room) : 0,
          objects: app.objects.map(function (o) { return { type: o.type, x: o.x, y: o.y, done: !!o.done }; }),
          touchMode: app.touchMode
        };
      },
      start: function (seed, sector) { startRun(seed === undefined ? app.daySeed : seed, sector || 0); },
      continueRun: continueRun,
      finish: finishRun,
      save: checkpointNow,
      persist: persist,
      currentRoom: function () { return app.run ? C.currentRoom(app.run) : null; },
      roomHash: C.roomHash,
      teleport: function (x, y) { if (app.player) { app.player.x = x; app.player.y = y; } },
      setLanguage: function (lang) { app.lang = lang; app.settings.lang = lang; document.documentElement.lang = lang; }
    };

    requestAnimationFrame(frame);
  }

  init();
})();
