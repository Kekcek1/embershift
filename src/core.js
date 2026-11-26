/* EMBERSHIFT - deterministic core. No DOM, no Math.random. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ESCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var RULES_VERSION = 1;
  var W = 32;
  var H = 14;
  var T = { FLOOR: 0, WALL: 1, WATER: 2, RUBBLE: 3, TOXIC: 4, EMBER: 5, PAD: 6, VENT: 7 };
  var SOLID = { 1: true, 3: true, 7: true };
  var MAX_OBJECTS = 12;
  var MAX_HAZARD_TILES = 30;
  var MAX_RUBBLE = 14;

  var MODULES = {
    cavein: {
      id: 'cavein', nameKey: 'mod_cavein', tagKey: 'tag_rescue', hazard: 'rock',
      objective: 'rescue', count: 2, terrain: { rubble: 9, water: 0, toxic: 0, ember: 0 },
      risk: 2, descKey: 'mod_cavein_desc'
    },
    flood: {
      id: 'flood', nameKey: 'mod_flood', tagKey: 'tag_valve', hazard: 'water',
      objective: 'valve', count: 1, terrain: { rubble: 2, water: 16, toxic: 0, ember: 0 },
      risk: 2, descKey: 'mod_flood_desc'
    },
    residents: {
      id: 'residents', nameKey: 'mod_residents', tagKey: 'tag_rescue', hazard: 'ember',
      objective: 'rescue', count: 3, terrain: { rubble: 4, water: 0, toxic: 0, ember: 7 },
      risk: 3, descKey: 'mod_residents_desc'
    },
    spores: {
      id: 'spores', nameKey: 'mod_spores', tagKey: 'tag_seal', hazard: 'spore',
      objective: 'vent', count: 2, terrain: { rubble: 0, water: 0, toxic: 12, ember: 0 },
      risk: 3, descKey: 'mod_spores_desc'
    },
    salvage: {
      id: 'salvage', nameKey: 'mod_salvage', tagKey: 'tag_salvage', hazard: 'rock',
      objective: 'crate', count: 3, terrain: { rubble: 8, water: 4, toxic: 0, ember: 0 },
      risk: 3, descKey: 'mod_salvage_desc'
    }
  };

  var MODULE_IDS = ['cavein', 'flood', 'residents', 'spores', 'salvage'];
  var SECTOR_NAMES = ['sector_east', 'sector_shaft', 'sector_market'];
  var CONTRACTS = {
    shelter: { id: 'shelter', nameKey: 'contract_shelter', descKey: 'contract_shelter_desc' },
    salvage: { id: 'salvage', nameKey: 'contract_salvage', descKey: 'contract_salvage_desc' }
  };

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  function mix32(x) {
    x = x >>> 0;
    x = Math.imul(x ^ 0x9e3779b9, 0x85ebca6b);
    x ^= x >>> 13;
    x = Math.imul(x, 0xc2b2ae35);
    x ^= x >>> 16;
    return x >>> 0;
  }

  function hashStr(s) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function mulberry32(a) {
    a = a >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function createRng(seed) {
    var next = mulberry32(seed >>> 0);
    return {
      next: next,
      int: function (n) { return Math.floor(next() * n); },
      range: function (a, b) { return a + Math.floor(next() * (b - a + 1)); },
      chance: function (p) { return next() < p; },
      pick: function (arr) { return arr[Math.floor(next() * arr.length)]; },
      shuffle: function (arr) {
        for (var i = arr.length - 1; i > 0; i--) {
          var j = Math.floor(next() * (i + 1));
          var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
        }
        return arr;
      }
    };
  }

  function key(x, y) { return x + ',' + y; }
  function inBounds(x, y) { return x > 0 && x < W - 1 && y > 0 && y < H - 1; }
  function isSolid(t) { return !!SOLID[t]; }

  function makeGrid() {
    var g = [];
    for (var y = 0; y < H; y++) {
      var row = [];
      for (var x = 0; x < W; x++) row.push(T.WALL);
      g.push(row);
    }
    return g;
  }

  function carveRect(grid, x0, y0, w, h, tile) {
    for (var y = y0; y < y0 + h; y++) {
      for (var x = x0; x < x0 + w; x++) {
        if (x > 0 && x < W - 1 && y > 0 && y < H - 1) grid[y][x] = tile;
      }
    }
  }

  function chamberTiles(grid, ch) {
    var out = [];
    for (var y = ch.y; y < ch.y + ch.h; y++) {
      for (var x = ch.x; x < ch.x + ch.w; x++) {
        if (grid[y][x] === T.FLOOR) out.push({ x: x, y: y });
      }
    }
    return out;
  }

  function manhattan(a, b) { return Math.abs(a.x - b.x) + Math.abs(a.y - b.y); }
  function cheb(a, b) { return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)); }

  function generateRoom(seed, stage, rulesVersion, moduleId) {
    var mod = MODULES[moduleId] || MODULES.cavein;
    var seed32 = seed >>> 0;
    var rng = createRng(mix32(seed32 ^ Math.imul(stage + 1, 0x9E3779B1) ^ Math.imul(rulesVersion, 0x85EBCA6B) ^ hashStr(mod.id)));
    var grid = makeGrid();
    var cy = 6 + rng.int(3);
    var c = cy;
    var centers = [];
    for (var x = 1; x <= W - 2; x++) {
      if (x > 3 && x < W - 4 && rng.chance(0.16)) c = clamp(c + (rng.chance(0.5) ? -1 : 1), 5, 9);
      centers[x] = c;
      for (var dy = -1; dy <= 1; dy++) grid[c + dy][x] = T.FLOOR;
    }

    var chambers = [];
    var bases = [7, 16, 24];
    for (var bi = 0; bi < bases.length; bi++) {
      var cx = bases[bi] + rng.int(3) - 1;
      var cc = centers[clamp(cx, 1, W - 2)];
      var cy2 = clamp(cc + rng.int(3) - 1, 5, 9);
      var w = 5 + rng.int(3);
      var h = 5 + rng.int(3);
      var x0 = clamp(cx - (w >> 1), 1, W - 1 - w);
      var y0 = clamp(cy2 - (h >> 1), 1, H - 1 - h);
      carveRect(grid, x0, y0, w, h, T.FLOOR);
      chambers.push({ x: x0, y: y0, w: w, h: h, cx: cx, cy: cy2 });
    }

    for (var ai = 0; ai < 2; ai++) {
      var ax = 12 + ai * 8 + rng.int(3) - 1;
      var up = rng.chance(0.5);
      var aw = 4 + rng.int(2);
      var ah = 3;
      var ay = up ? 2 + rng.int(2) : 8 + rng.int(2);
      ay = clamp(ay, 1, H - 1 - ah);
      var ax0 = clamp(ax - (aw >> 1), 1, W - 1 - aw);
      carveRect(grid, ax0, ay, aw, ah, T.FLOOR);
      var connX = clamp(ax, 1, W - 2);
      var targetY = centers[connX];
      var edgeY = up ? ay + ah - 1 : ay;
      var y1 = Math.min(edgeY, targetY);
      var y2 = Math.max(edgeY, targetY);
      for (var yy = y1; yy <= y2; yy++) {
        if (yy > 0 && yy < H - 1) grid[yy][connX] = T.FLOOR;
      }
      chambers.push({ x: ax0, y: ay, w: aw, h: ah, cx: ax, cy: ay });
    }

    var entrance = { x: 2, y: centers[2] };
    var exit = { x: W - 3, y: centers[W - 3] };
    grid[entrance.y][entrance.x] = T.FLOOR;
    grid[exit.y][exit.x] = T.PAD;
    if (exit.x - 1 > 0) grid[exit.y][exit.x - 1] = T.FLOOR;

    var objects = [];
    var used = {};
    var relay = null;
    var repairs = 0;

    function freeTiles(ch, minDist, avoidHazard) {
      var list = chamberTiles(grid, ch);
      var out = [];
      for (var i = 0; i < list.length; i++) {
        var p = list[i];
        var k = key(p.x, p.y);
        if (used[k]) continue;
        if (p.x === entrance.x && p.y === entrance.y) continue;
        if (p.x === exit.x && p.y === exit.y) continue;
        if (avoidHazard && (grid[p.y][p.x] === T.WATER || grid[p.y][p.x] === T.TOXIC || grid[p.y][p.x] === T.EMBER)) continue;
        var ok = true;
        var keys = Object.keys(used);
        for (var j = 0; j < keys.length; j++) {
          var parts = keys[j].split(',');
          var q = { x: parseInt(parts[0], 10), y: parseInt(parts[1], 10) };
          if (cheb(p, q) < minDist) { ok = false; break; }
        }
        if (ok) out.push(p);
      }
      return out;
    }

    function addObject(type, ch, minDist, extra) {
      var list = freeTiles(ch, minDist, true);
      if (!list.length) list = freeTiles(ch, 1, false);
      if (!list.length) return null;
      var start = rng.int(Math.min(3, list.length));
      var p = list[start];
      var obj = { type: type, x: p.x, y: p.y };
      if (extra) for (var k in extra) obj[k] = extra[k];
      used[key(p.x, p.y)] = true;
      objects.push(obj);
      if (type === 'vent') grid[p.y][p.x] = T.VENT;
      return obj;
    }

    relay = addObject('relay', chambers[0], 2, null);
    if (!relay) relay = { type: 'relay', x: entrance.x + 2, y: entrance.y };
    used[key(relay.x, relay.y)] = true;

    if (mod.objective === 'valve') {
      addObject('valve', chambers[2], 2, { heatNeeded: 8, progress: 0, forced: false });
    } else if (mod.objective === 'vent') {
      for (var vi = 0; vi < mod.count; vi++) addObject('vent', chambers[vi + 1 >= chambers.length ? chambers.length - 1 : vi + 1], 3, { sealed: false });
    } else if (mod.objective === 'crate') {
      for (var ci = 0; ci < mod.count; ci++) addObject('crate', chambers[ci % chambers.length], 3, { done: false, loot: ci === 1 ? 'blueprint' : 'tool' });
    } else {
      for (var ri = 0; ri < mod.count; ri++) addObject('resident', chambers[(ri + 1) % chambers.length], 3, { done: false });
    }

    var lootTypes = (stage === 1) ? ['tool', 'blueprint'] : ['tool', 'medkit'];
    for (var li = 0; li < lootTypes.length; li++) {
      addObject(lootTypes[li], chambers[(li + 2) % chambers.length], 2, { done: false });
    }

    function canPaint(x, y) {
      if (!inBounds(x, y)) return false;
      if (grid[y][x] !== T.FLOOR) return false;
      if (used[key(x, y)]) return false;
      if (x === entrance.x && y === entrance.y) return false;
      if (x === exit.x && y === exit.y) return false;
      return true;
    }

    function paintBlob(tile, target, radius) {
      var painted = 0;
      var attempts = 0;
      while (painted < target && attempts < 80) {
        attempts++;
        var ch = chambers[rng.int(chambers.length)];
        var cx = ch.x + rng.int(ch.w);
        var cyy = ch.y + rng.int(ch.h);
        if (!canPaint(cx, cyy)) continue;
        for (var yy = cyy - radius; yy <= cyy + radius && painted < target; yy++) {
          for (var xx = cx - radius; xx <= cx + radius && painted < target; xx++) {
            if (Math.abs(xx - cx) + Math.abs(yy - cyy) > radius + 1) continue;
            if (!canPaint(xx, yy)) continue;
            grid[yy][xx] = tile;
            painted++;
          }
        }
      }
    }

    function paintSingles(tile, target) {
      var painted = 0;
      var attempts = 0;
      while (painted < target && attempts < 120) {
        attempts++;
        var ch = chambers[rng.int(chambers.length)];
        var px = ch.x + rng.int(ch.w);
        var py = ch.y + rng.int(ch.h);
        if (!canPaint(px, py)) continue;
        if (manhattan({ x: px, y: py }, entrance) < 3) continue;
        if (manhattan({ x: px, y: py }, exit) < 3) continue;
        grid[py][px] = tile;
        painted++;
      }
    }

    function paintRubble(target) {
      var painted = 0;
      var attempts = 0;
      while (painted < target && attempts < 120) {
        attempts++;
        var ch = chambers[rng.int(chambers.length)];
        var px = ch.x + rng.int(ch.w);
        var py = ch.y + rng.int(ch.h);
        if (!canPaint(px, py)) continue;
        if (manhattan({ x: px, y: py }, entrance) < 4) continue;
        if (manhattan({ x: px, y: py }, exit) < 3) continue;
        grid[py][px] = T.RUBBLE;
        painted++;
        if (rng.chance(0.35)) {
          var nx = px + (rng.chance(0.5) ? 1 : -1);
          if (canPaint(nx, py)) { grid[py][nx] = T.RUBBLE; painted++; }
        }
      }
    }

    if (mod.terrain.water) paintBlob(T.WATER, mod.terrain.water, 1 + rng.int(2));
    if (mod.terrain.toxic) paintBlob(T.TOXIC, mod.terrain.toxic, 1 + rng.int(2));
    if (mod.terrain.ember) paintSingles(T.EMBER, mod.terrain.ember);
    if (mod.terrain.rubble) paintRubble(mod.terrain.rubble);

    function paintPillars(target) {
      var painted = 0;
      var attempts = 0;
      while (painted < target && attempts < 120) {
        attempts++;
        var ch = chambers[rng.int(chambers.length)];
        var px = ch.x + rng.int(ch.w);
        var py = ch.y + rng.int(ch.h);
        if (!canPaint(px, py)) continue;
        if (manhattan({ x: px, y: py }, entrance) < 4) continue;
        if (manhattan({ x: px, y: py }, exit) < 4) continue;
        var near = false;
        for (var ui = 0; ui < objects.length; ui++) {
          if (cheb({ x: px, y: py }, objects[ui]) < 2) { near = true; break; }
        }
        if (near) continue;
        grid[py][px] = T.WALL;
        painted++;
      }
    }
    paintPillars(6 + rng.int(5));

    var room = {
      v: 1, rulesVersion: rulesVersion, seed: seed32, stage: stage, module: mod.id,
      w: W, h: H, tiles: grid, entrance: entrance, exit: exit, relay: relay,
      objects: objects, repairs: repairs, contentVersion: RULES_VERSION
    };

    function bfs(start) {
      var seen = {};
      var q = [{ x: start.x, y: start.y }];
      seen[key(start.x, start.y)] = true;
      for (var qi = 0; qi < q.length; qi++) {
        var p = q[qi];
        var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        for (var d = 0; d < dirs.length; d++) {
          var nx = p.x + dirs[d][0], ny = p.y + dirs[d][1];
          if (!inBounds(nx, ny)) continue;
          if (isSolid(grid[ny][nx])) continue;
          var k = key(nx, ny);
          if (seen[k]) continue;
          seen[k] = true;
          q.push({ x: nx, y: ny });
        }
      }
      return seen;
    }

    function targetReached(seen, tx, ty) {
      if (!isSolid(grid[ty][tx])) return !!seen[key(tx, ty)];
      var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (var d = 0; d < dirs.length; d++) {
        if (seen[key(tx + dirs[d][0], ty + dirs[d][1])]) return true;
      }
      return false;
    }

    function ensure(tx, ty) {
      for (var iter = 0; iter < 30; iter++) {
        var seen = bfs(entrance);
        if (targetReached(seen, tx, ty)) return true;
        var best = null;
        var bestScore = 1e9;
        for (var k in seen) {
          var parts = k.split(',');
          var px = parseInt(parts[0], 10), py = parseInt(parts[1], 10);
          var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
          for (var d = 0; d < dirs.length; d++) {
            var nx = px + dirs[d][0], ny = py + dirs[d][1];
            if (!inBounds(nx, ny)) continue;
            var t = grid[ny][nx];
            if (t !== T.WALL && t !== T.RUBBLE && t !== T.VENT) continue;
            if (nx === tx && ny === ty) continue;
            if (room && room.exit && nx === exit.x && ny === exit.y) continue;
            var score = manhattan({ x: nx, y: ny }, { x: tx, y: ty }) * 10 + (t === T.WALL ? 5 : 0) + ny;
            if (score < bestScore) { bestScore = score; best = { x: nx, y: ny, t: t }; }
          }
        }
        if (!best) return false;
        grid[best.y][best.x] = T.FLOOR;
        repairs++;
      }
      return false;
    }

    ensure(exit.x, exit.y);
    ensure(relay.x, relay.y);
    for (var oi = 0; oi < objects.length; oi++) {
      if (objects[oi].type === 'relay') continue;
      ensure(objects[oi].x, objects[oi].y);
    }
    room.repairs = repairs;

    var validation = validateRoom(room);
    room.validation = { ok: validation.ok, errors: validation.errors, routeLen: validation.routeLen };
    return room;
  }

  function bfsPath(room, start, goal) {
    var grid = room.tiles;
    var q = [{ x: start.x, y: start.y, d: 0 }];
    var seen = {};
    seen[key(start.x, start.y)] = true;
    for (var qi = 0; qi < q.length; qi++) {
      var p = q[qi];
      if (p.x === goal.x && p.y === goal.y && !isSolid(grid[p.y][p.x])) return p.d;
      var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (var d = 0; d < dirs.length; d++) {
        var nx = p.x + dirs[d][0], ny = p.y + dirs[d][1];
        if (!inBounds(nx, ny)) continue;
        if (isSolid(grid[ny][nx])) continue;
        var k = key(nx, ny);
        if (seen[k]) continue;
        seen[k] = true;
        q.push({ x: nx, y: ny, d: p.d + 1 });
      }
    }
    return -1;
  }

  function validateRoom(room) {
    var errors = [];
    var grid = room.tiles;
    if (!grid || grid.length !== H || grid[0].length !== W) errors.push('bad-dimensions');
    var entrance = room.entrance;
    var exit = room.exit;
    if (isSolid(grid[entrance.y][entrance.x])) errors.push('entrance-solid');
    if (grid[exit.y][exit.x] !== T.PAD) errors.push('exit-not-pad');
    var seen = {};
    var q = [{ x: entrance.x, y: entrance.y }];
    seen[key(entrance.x, entrance.y)] = true;
    for (var qi = 0; qi < q.length; qi++) {
      var p = q[qi];
      var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (var d = 0; d < dirs.length; d++) {
        var nx = p.x + dirs[d][0], ny = p.y + dirs[d][1];
        if (!inBounds(nx, ny)) continue;
        if (isSolid(grid[ny][nx])) continue;
        var k = key(nx, ny);
        if (seen[k]) continue;
        seen[k] = true;
        q.push({ x: nx, y: ny });
      }
    }
    function reachable(x, y) {
      if (!isSolid(grid[y][x])) return !!seen[key(x, y)];
      var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (var d = 0; d < dirs.length; d++) if (seen[key(x + dirs[d][0], y + dirs[d][1])]) return true;
      return false;
    }
    if (!seen[key(exit.x, exit.y)]) errors.push('exit-unreachable');
    if (room.relay && !reachable(room.relay.x, room.relay.y)) errors.push('relay-unreachable');
    var objKeys = {};
    var hazardTiles = 0;
    var rubbleTiles = 0;
    for (var y = 1; y < H - 1; y++) {
      for (var x = 1; x < W - 1; x++) {
        var t = grid[y][x];
        if (t === T.WATER || t === T.TOXIC || t === T.EMBER || t === T.RUBBLE || t === T.VENT) hazardTiles++;
        if (t === T.RUBBLE) rubbleTiles++;
      }
    }
    if (hazardTiles > MAX_HAZARD_TILES) errors.push('hazard-budget:' + hazardTiles);
    if (rubbleTiles > MAX_RUBBLE) errors.push('rubble-budget:' + rubbleTiles);
    if (room.objects.length > MAX_OBJECTS) errors.push('object-budget:' + room.objects.length);
    if (grid[entrance.y][entrance.x] === T.WATER || grid[entrance.y][entrance.x] === T.TOXIC) errors.push('entrance-hazard');
    if (grid[exit.y][exit.x] !== T.PAD) errors.push('exit-hazard');
    for (var i = 0; i < room.objects.length; i++) {
      var o = room.objects[i];
      var ok = key(o.x, o.y);
      objKeys[ok] = (objKeys[ok] || 0) + 1;
      if (objKeys[ok] > 1) errors.push('object-overlap:' + ok);
      if (o.x < 1 || o.x >= W - 1 || o.y < 1 || o.y >= H - 1) { errors.push('object-bounds:' + ok); continue; }
      if (o.type === 'relay') continue;
      if (!reachable(o.x, o.y)) errors.push('object-unreachable:' + o.type + ':' + ok);
      var t2 = grid[o.y][o.x];
      if (t2 === T.WATER || t2 === T.TOXIC || t2 === T.EMBER) errors.push('object-on-hazard:' + o.type + ':' + ok);
    }
    if (room.relay) {
      var rk = key(room.relay.x, room.relay.y);
      if ((objKeys[rk] || 0) > 1) errors.push('relay-overlap');
    }
    var routeLen = bfsPath(room, entrance, exit);
    if (routeLen < 0) errors.push('route-empty');
    return { ok: errors.length === 0, errors: errors, routeLen: routeLen };
  }

  function roomHash(room) {
    var h = 2166136261 >>> 0;
    function add(v) { h ^= v; h = Math.imul(h, 16777619); h >>>= 0; }
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) add(room.tiles[y][x] + x * 7 + y * 131);
    for (var i = 0; i < room.objects.length; i++) {
      var o = room.objects[i];
      add(o.x + o.y * 37 + hashStr(o.type));
    }
    add(room.entrance.x + room.entrance.y * 17);
    add(room.exit.x + room.exit.y * 19);
    return h >>> 0;
  }

  function generateSector(seed, index) {
    index = clamp(index | 0, 0, 2);
    var stageIds;
    if (index === 0) {
      stageIds = ['cavein', 'flood', 'spores'];
    } else {
      var rng = createRng(mix32((seed >>> 0) ^ Math.imul(index + 1, 0x9E3779B1)));
      var pool = MODULE_IDS.slice();
      rng.shuffle(pool);
      stageIds = pool.slice(0, 3);
      var fam = {};
      for (var i = 0; i < stageIds.length; i++) fam[MODULES[stageIds[i]].hazard] = true;
      if (Object.keys(fam).length < 2) {
        for (var j = 0; j < MODULE_IDS.length; j++) {
          if (stageIds.indexOf(MODULE_IDS[j]) < 0) { stageIds[2] = MODULE_IDS[j]; break; }
        }
      }
    }
    var stageSeeds = [];
    for (var s = 0; s < 3; s++) {
      stageSeeds.push(mix32((seed >>> 0) ^ Math.imul(index + 1, 0x51ED270B) ^ Math.imul(s + 1, 0x9E3779B1)));
    }
    return {
      index: index,
      nameKey: SECTOR_NAMES[index],
      stageIds: stageIds,
      stageSeeds: stageSeeds,
      hazards: stageIds.map(function (id) { return MODULES[id].hazard; })
    };
  }

  function sectorThreat(seed, index) {
    var sec = generateSector(seed, index);
    var total = 0;
    for (var i = 0; i < sec.stageIds.length; i++) total += MODULES[sec.stageIds[i]].risk;
    return total;
  }

  var MODIFIERS = {
    none: { id: 'none', nameKey: 'week_none', descKey: 'week_none_desc' },
    calm: { id: 'calm', nameKey: 'week_calm', descKey: 'week_calm_desc' },
    damp: { id: 'damp', nameKey: 'week_damp', descKey: 'week_damp_desc' },
    spore: { id: 'spore', nameKey: 'week_spore', descKey: 'week_spore_desc' },
    ember: { id: 'ember', nameKey: 'week_ember', descKey: 'week_ember_desc' }
  };

  function makeRun(seed, sectorIndex, opts) {
    opts = opts || {};
    var sector = generateSector(seed, sectorIndex);
    var team = opts.team === 'menders' ? 'menders' : 'engineer';
    var run = {
      v: 1, seed: seed >>> 0, sector: sector.index, rulesVersion: RULES_VERSION,
      stage: 0, stageIds: sector.stageIds.slice(), stageSeeds: sector.stageSeeds.slice(),
      hp: 5, maxHp: 5, o2: team === 'menders' ? 110 : 100, o2Max: team === 'menders' ? 110 : 100,
      heat: 50, heatMax: 60, tools: team === 'menders' ? 3 : 2,
      risk: 10, heatOn: true, rescued: 0, blueprints: 0, relays: 0, rooms: 0,
      time: 0, contracts: [], dangerBoost: 0, modifier: opts.modifier || 'none',
      team: team, status: 'active'
    };
    return run;
  }

  function currentRoom(run) {
    var stage = clamp(run.stage, 0, 2);
    return generateRoom(run.stageSeeds[stage], stage, run.rulesVersion, run.stageIds[stage]);
  }

  function relayCost(run) {
    return run && run.modifier === 'ember' ? 2 : 4;
  }

  function toggleRelay(run) {
    var cost = relayCost(run);
    if (run.heat < cost) return { ok: false, cost: cost, reason: 'no-heat' };
    run.heat = Math.max(0, run.heat - cost);
    run.heatOn = !run.heatOn;
    return { ok: true, cost: cost, heatOn: run.heatOn };
  }

  function applyContract(run, id) {
    if (id === 'shelter') {
      run.hp = Math.min(run.maxHp, run.hp + 2);
      run.o2 = Math.min(run.o2Max || 100, run.o2 + 15);
      run.heat = Math.min(run.heatMax, run.heat + 8);
      run.risk = Math.max(0, run.risk - 15);
    } else if (id === 'salvage') {
      run.tools = Math.min(5, run.tools + 2);
      run.blueprints += 1;
      run.risk = Math.min(100, run.risk + 15);
      run.dangerBoost += 1;
    }
    run.contracts.push(id);
    return run;
  }

  function completeStage(run) {
    run.rooms += 1;
    run.stage += 1;
    run.risk = Math.min(100, run.risk + 8);
    return run;
  }

  function scoreRun(run, won) {
    var base = run.rescued * 25 + run.blueprints * 40 + run.relays * 30 + run.rooms * 15;
    base += won ? 75 : 0;
    if (won && run.time < 300) base += Math.floor((300 - run.time) / 6);
    return Math.max(0, Math.floor(won ? base : base * 0.5));
  }

  function defaultMeta() {
    return {
      v: 1, survivors: 0, blueprints: 0, relays: 0, runs: 0, wins: 0, losses: 0,
      best: [], unlocks: { menders: false, pry: false, survey: false }, team: 'engineer'
    };
  }

  function defaultSettings() {
    return { lang: 'ru', sound: true, motion: true };
  }

  function finishRun(meta, run, outcome, reason, now) {
    var m = JSON.parse(JSON.stringify(meta || defaultMeta()));
    if (!m.unlocks) m.unlocks = { menders: false, pry: false, survey: false };
    var won = outcome === 'won';
    var rewards = {
      survivors: won ? run.rescued : Math.floor(run.rescued / 2),
      blueprints: won ? run.blueprints : 0,
      relays: won ? run.relays : 0,
      score: scoreRun(run, won)
    };
    m.runs += 1;
    if (won) m.wins += 1; else m.losses += 1;
    m.survivors += rewards.survivors;
    m.blueprints += rewards.blueprints;
    m.relays += rewards.relays;
    var before = { menders: !!m.unlocks.menders, pry: !!m.unlocks.pry, survey: !!m.unlocks.survey };
    if (m.survivors >= 3) m.unlocks.menders = true;
    if (m.blueprints >= 2) m.unlocks.pry = true;
    if (m.relays >= 3) m.unlocks.survey = true;
    var unlocked = [];
    if (!before.menders && m.unlocks.menders) unlocked.push('menders');
    if (!before.pry && m.unlocks.pry) unlocked.push('pry');
    if (!before.survey && m.unlocks.survey) unlocked.push('survey');
    var entry = {
      score: rewards.score, outcome: outcome, seed: run.seed, sector: run.sector,
      rooms: run.rooms, survivors: rewards.survivors, date: now || 0, reason: reason || ''
    };
    m.best.push(entry);
    m.best.sort(function (a, b) { return b.score - a.score || a.seed - b.seed; });
    m.best = m.best.slice(0, 5);
    return { meta: m, rewards: rewards, unlocked: unlocked, best: entry };
  }

  function makeCheckpoint(run, extra, now) {
    return { v: 1, savedAt: now || 0, run: JSON.parse(JSON.stringify(run)), extra: extra || {} };
  }

  function restoreCheckpoint(cp) {
    if (!cp || cp.v !== 1 || !cp.run) return null;
    var run = cp.run;
    if (run.v !== 1 || run.rulesVersion !== RULES_VERSION) return null;
    if (!Array.isArray(run.stageIds) || run.stageIds.length !== 3) return null;
    if (!Array.isArray(run.stageSeeds) || run.stageSeeds.length !== 3) return null;
    if (run.stage < 0 || run.stage > 2) return null;
    for (var i = 0; i < 3; i++) {
      if (!MODULES[run.stageIds[i]]) return null;
    }
    var copy = JSON.parse(JSON.stringify(cp.run));
    return { run: copy, extra: JSON.parse(JSON.stringify(cp.extra || {})) };
  }

  function scriptedRun(seed, sectorIndex) {
    var run = makeRun(seed, sectorIndex == null ? 0 : sectorIndex, {});
    var route = [];
    for (var stage = 0; stage < 3; stage++) {
      var room = currentRoom(run);
      var v = validateRoom(room);
      if (!v.ok) return { outcome: 'blocked', errors: v.errors, stage: stage, route: route };
      route.push({ stage: stage, module: room.module, routeLen: v.routeLen, hash: roomHash(room) });
      if (room.module === 'flood' && !run.heatOn) toggleRelay(run);
      for (var i = 0; i < room.objects.length; i++) {
        var o = room.objects[i];
        if (o.type === 'resident') run.rescued += 1;
        else if (o.type === 'valve') run.relays += 1;
        else if (o.type === 'vent') run.blueprints += 1;
        else if (o.type === 'crate') {
          if (o.loot === 'blueprint') run.blueprints += 1;
          else run.tools = Math.min(5, run.tools + 1);
        } else if (o.type === 'blueprint') run.blueprints += 1;
        else if (o.type === 'tool') run.tools = Math.min(5, run.tools + 1);
      }
      completeStage(run);
      if (stage === 0) applyContract(run, 'shelter');
      if (stage === 1) applyContract(run, 'salvage');
    }
    run.time = 240;
    run.status = 'won';
    return { outcome: 'won', run: run, route: route };
  }

  function scriptedLoss(seed, sectorIndex) {
    var run = makeRun(seed, sectorIndex == null ? 0 : sectorIndex, {});
    run.hp = 0;
    run.status = 'lost';
    return run;
  }

  return {
    RULES_VERSION: RULES_VERSION, W: W, H: H, T: T, SOLID: SOLID,
    MODULES: MODULES, MODULE_IDS: MODULE_IDS, MODIFIERS: MODIFIERS, CONTRACTS: CONTRACTS,
    SECTOR_NAMES: SECTOR_NAMES,
    MAX_OBJECTS: MAX_OBJECTS, MAX_HAZARD_TILES: MAX_HAZARD_TILES, MAX_RUBBLE: MAX_RUBBLE,
    clamp: clamp, mix32: mix32, hashStr: hashStr, mulberry32: mulberry32, createRng: createRng,
    generateRoom: generateRoom, validateRoom: validateRoom, roomHash: roomHash, bfsPath: bfsPath,
    generateSector: generateSector, sectorThreat: sectorThreat,
    makeRun: makeRun, currentRoom: currentRoom, relayCost: relayCost, toggleRelay: toggleRelay,
    applyContract: applyContract, completeStage: completeStage, scoreRun: scoreRun,
    defaultMeta: defaultMeta, defaultSettings: defaultSettings, finishRun: finishRun,
    makeCheckpoint: makeCheckpoint, restoreCheckpoint: restoreCheckpoint,
    scriptedRun: scriptedRun, scriptedLoss: scriptedLoss
  };
});
