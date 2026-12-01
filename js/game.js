// TowerDefends — simulatie. De host (of solo-speler) draait de echte simulatie,
// clients krijgen snapshots en tekenen alleen.
(function (root) {
  const TD = root.TD;
  const C = TD.CELL;
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const r2 = (v) => Math.round(v * 100) / 100;
  const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

  class Game {
    constructor(cfg) {
      this.cfg = cfg;
      this.modeId = cfg.mode;
      this.mode = TD.MODES[cfg.mode];
      this.time = 0;
      this.wave = 0;
      this.phase = 'prep';
      this.timer = 30;
      this.lives = 20;
      this.towers = [];
      this.creeps = [];
      this.heroes = [];
      this.queue = [];
      this.fxRender = [];
      this.fxOut = [];
      this.nextId = 1;
      this.gridVer = 0;
      this.over = false;
      this.win = null;
      this.msg = '';
      this.waveElem = null;
      this.tide = '';
      this.tideT = 0;
      this.botT = 25;
      this.players = cfg.players.map((p, i) => ({
        id: p.id, name: p.name || 'Speler ' + (i + 1), hero: TD.HEROES[p.hero] ? p.hero : 'ridder',
        color: TD.PLAYER_COLORS[i % TD.PLAYER_COLORS.length],
        gold: this.mode.startGold, ready: false, picks: this.mode.elements ? 1 : 0, elems: {},
        gemsLeft: 0, chance: 0, income: this.mode.lanes ? 10 : 0, lane: i, lives: 20, out: false,
      }));
      this.buildMap();
      this.players.forEach((p) => this.spawnHero(p));
      if (this.mode.gems) this.beginGems();
    }

    // ---------- kaart & routes ----------
    buildMap() {
      const m = this.mode;
      this.fixed = false;
      if (m.lanes) {
        const N = Math.max(1, this.players.length), lw = 11, rows = 17;
        this.cols = N * lw + (N - 1);
        this.rows = rows;
        this.grid = new Uint8Array(this.cols * this.rows);
        this.routes = [];
        this.laneRange = [];
        for (let i = 0; i < N; i++) {
          const off = i * (lw + 1);
          this.routes.push([[off + 5, 0], [off + 5, rows - 1]]);
          this.laneRange.push([off, off + lw - 1]);
          if (i < N - 1) for (let y = 0; y < rows; y++) this.grid[y * this.cols + off + lw] = C.VOID;
        }
        this.mapName = 'Arena';
      } else {
        const mapId = m.maps.includes(this.cfg.map) ? this.cfg.map : m.maps[0];
        const mp = TD.MAPS[mapId];
        this.mapName = mp.name;
        this.cols = mp.cols;
        this.rows = mp.rows;
        this.grid = new Uint8Array(this.cols * this.rows);
        if (mp.path) {
          this.fixed = true;
          for (let k = 0; k < mp.path.length - 1; k++) {
            let [x0, y0] = mp.path[k];
            const [x1, y1] = mp.path[k + 1];
            const sx = Math.sign(x1 - x0), sy = Math.sign(y1 - y0);
            this.grid[y0 * this.cols + x0] = C.PATH;
            while (x0 !== x1 || y0 !== y1) { x0 += sx; y0 += sy; this.grid[y0 * this.cols + x0] = C.PATH; }
          }
          this.routes = [[mp.path[0].slice(), mp.path[mp.path.length - 1].slice()]];
        } else {
          this.routes = [mp.route.map((p) => p.slice())];
          (mp.rocks || []).forEach(([x, y]) => { this.grid[y * this.cols + x] = C.ROCK; });
        }
      }
      this.reserved = new Set();
      this.routes.forEach((r) => r.forEach(([x, y]) => this.reserved.add(y * this.cols + x)));
      this.towerAt = new Int32Array(this.cols * this.rows);
      this.flows = this.computeFlows(-1);
    }

    isWalk(i, extra) {
      const g = this.grid[i];
      if (g === C.ROCK || g === C.VOID) return false;
      if (this.towerAt[i] || i === extra) return false;
      if (!this.mode.maze && g !== C.PATH) return false;
      return true;
    }

    bfs(target, extra) {
      const n = this.cols * this.rows, cols = this.cols, rows = this.rows;
      const d = new Float32Array(n).fill(Infinity);
      const q = new Int32Array(n);
      let h = 0, t = 0;
      d[target] = 0; q[t++] = target;
      while (h < t) {
        const c = q[h++], cx = c % cols, cy = (c / cols) | 0;
        for (const [dx, dy] of DIRS) {
          const nx = cx + dx, ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
          const ni = ny * cols + nx;
          if (d[ni] !== Infinity || !this.isWalk(ni, extra)) continue;
          d[ni] = d[c] + 1; q[t++] = ni;
        }
      }
      return d;
    }

    computeFlows(extra) {
      return this.routes.map((r) => r.map((p, k) => (k === 0 ? null : this.bfs(p[1] * this.cols + p[0], extra))));
    }

    routeOk(flows) {
      for (let l = 0; l < this.routes.length; l++) {
        const r = this.routes[l];
        for (let k = 1; k < r.length; k++) {
          const s = r[k - 1][1] * this.cols + r[k - 1][0];
          if (!isFinite(flows[l][k][s])) return false;
        }
      }
      for (const c of this.creeps) {
        if (c.dead || c.flying) continue;
        const f = flows[c.lane][c.wp];
        if (!f) continue;
        const cell = c.next >= 0 ? c.next : c.cell;
        if (!isFinite(f[cell])) return false;
      }
      return true;
    }

    // ---------- spelers & helden ----------
    player(id) { return this.players.find((p) => p.id === id); }
    active() { return this.players.filter((p) => !p.out); }

    spawnPoint(p) {
      if (this.mode.lanes) {
        const r = this.laneRange[p.lane] || this.laneRange[0];
        return [(r[0] + r[1]) / 2 + 0.5, this.rows * 0.6];
      }
      const g = this.routes[0][this.routes[0].length - 1];
      // tussen midden en doel in
      return [(this.cols / 2 + g[0] + 0.5) / 2, (this.rows / 2 + g[1] + 0.5) / 2];
    }

    spawnHero(p) {
      const H = TD.HEROES[p.hero];
      const [sx, sy] = this.spawnPoint(p);
      this.heroes.push({ pid: p.id, type: p.hero, x: sx, y: sy, tx: sx, ty: sy, lvl: 1, xp: 0, hp: H.hp, maxHp: H.hp,
        cd: 0, acd: 5, dead: false, rt: 0, ang: 0 });
    }

    heroStats(h) {
      const H = TD.HEROES[h.type];
      const m = 1 + 0.15 * (h.lvl - 1);
      return { dmg: H.dmg * m, maxHp: Math.round(H.hp * (1 + 0.12 * (h.lvl - 1))), range: H.range, rate: H.rate, splash: H.splash || 0 };
    }

    removePlayer(id) {
      const p = this.player(id);
      if (!p) return;
      p.out = true;
      this.heroes = this.heroes.filter((h) => h.pid !== id);
      this.msg = p.name + ' heeft het spel verlaten';
      if (this.mode.lanes) this.checkLaneWin();
    }

    // ---------- acties van spelers ----------
    act(pid, a) {
      const p = this.player(pid);
      if (!p) return 'Onbekende speler';
      if (this.over) return 'Het spel is voorbij';
      if (p.out && a.k !== 'hero') return 'Je bent uitgeschakeld';
      switch (a.k) {
        case 'build': return this.build(p, a.kind, a.x | 0, a.y | 0);
        case 'upgrade': return this.upgrade(p, a.id);
        case 'sell': return this.sell(p, a.id);
        case 'ready': p.ready = true; return null;
        case 'hero': return this.heroMove(p, +a.x, +a.y);
        case 'ability': return this.ability(p);
        case 'pick': return this.pickElem(p, a.e);
        case 'gem': return this.placeGem(p, a.x | 0, a.y | 0);
        case 'keep': return this.keepGem(p, a.id, !!a.combine);
        case 'merge': return this.mergeGem(p, a.id);
        case 'chance': return this.buyChance(p);
        case 'send': return this.send(p, a.id);
      }
      return 'Onbekende actie';
    }

    canPlace(p, x, y) {
      if (x < 0 || y < 0 || x >= this.cols || y >= this.rows) return 'Buiten het speelveld';
      const i = y * this.cols + x;
      if (this.grid[i] !== C.GRASS) return 'Hier kun je niet bouwen';
      if (this.towerAt[i]) return 'Daar staat al iets';
      if (this.reserved.has(i)) return 'Start, finish of checkpoint';
      if (this.mode.lanes) {
        const r = this.laneRange[p.lane];
        if (x < r[0] || x > r[1]) return 'Dat is niet jouw baan';
      }
      this._flows = null;
      if (this.mode.maze) {
        for (const c of this.creeps) if (!c.dead && !c.flying && (c.cell === i || c.next === i)) return 'Er loopt een vijand';
        const fl = this.computeFlows(i);
        if (!this.routeOk(fl)) return 'Je mag de route niet afsluiten!';
        this._flows = fl;
      }
      return null;
    }

    addTower(p, kind, x, y, lvl, extra) {
      const i = y * this.cols + x;
      const t = Object.assign({ id: this.nextId++, kind, x, y, lvl, owner: p.id, cd: 0.3, ang: -Math.PI / 2, spent: 0, boostT: 0, buff: 0, pending: false }, extra || {});
      this.towers.push(t);
      this.towerAt[i] = t.id;
      if (this._flows) this.flows = this._flows; else if (this.mode.maze) this.flows = this.computeFlows(-1);
      this._flows = null;
      this.gridVer++;
      return t;
    }

    removeTower(t, toRock) {
      const i = t.y * this.cols + t.x;
      this.towerAt[i] = 0;
      if (toRock) this.grid[i] = C.ROCK;
      this.towers = this.towers.filter((o) => o !== t);
      if (this.mode.maze) this.flows = this.computeFlows(-1);
      this.gridVer++;
    }

    hasElems(p, def, lvl) {
      if (!def.elems) return null;
      for (const e of def.elems) if ((p.elems[e] || 0) < lvl) return 'Je hebt ' + lvl + '× ' + TD.ELEM_INFO[e].name + ' nodig';
      return null;
    }

    build(p, kind, x, y) {
      if (this.mode.gems) return 'In Gem TD plaats je edelstenen';
      if (!TD.towersForMode(this.modeId).includes(kind)) return 'Deze toren hoort niet bij deze modus';
      const def = TD.TOWERS[kind], st = def.levels[0];
      const e = this.hasElems(p, def, 1); if (e) return e;
      if (p.gold < st.cost) return 'Niet genoeg goud';
      const err = this.canPlace(p, x, y); if (err) return err;
      p.gold -= st.cost;
      this.addTower(p, kind, x, y, 1, { spent: st.cost });
      this.fx({ k: 'snd', s: 'build' });
      return null;
    }

    upgrade(p, id) {
      const t = this.towers.find((o) => o.id === id);
      if (!t) return 'Toren niet gevonden';
      if (t.owner !== p.id) return 'Dit is niet jouw toren';
      const def = TD.TOWERS[t.kind];
      if (def.gem) return 'Edelstenen verbeter je door te combineren';
      if (t.lvl >= def.levels.length) return 'Maximaal niveau';
      const e = this.hasElems(p, def, t.lvl + 1); if (e) return e;
      const st = def.levels[t.lvl];
      if (p.gold < st.cost) return 'Niet genoeg goud';
      p.gold -= st.cost; t.spent += st.cost; t.lvl++;
      this.fx({ k: 'up', x: t.x + 0.5, y: t.y + 0.5 });
      this.fx({ k: 'snd', s: 'up' });
      return null;
    }

    sell(p, id) {
      const t = this.towers.find((o) => o.id === id);
      if (!t) return 'Toren niet gevonden';
      if (t.owner !== p.id) return 'Dit is niet jouw toren';
      if (TD.TOWERS[t.kind].gem) return 'Edelstenen kun je niet verkopen';
      p.gold += Math.floor(t.spent * 0.7);
      this.removeTower(t);
      this.fx({ k: 'snd', s: 'sell' });
      return null;
    }

    heroMove(p, x, y) {
      const h = this.heroes.find((o) => o.pid === p.id);
      if (!h) return 'Geen held';
      h.tx = Math.max(0.3, Math.min(this.cols - 0.3, x));
      h.ty = Math.max(0.3, Math.min(this.rows - 0.3, y));
      return null;
    }

    ability(p) {
      const h = this.heroes.find((o) => o.pid === p.id);
      if (!h) return 'Geen held';
      if (h.dead) return 'Je held is uitgeschakeld';
      if (h.acd > 0) return 'Vaardigheid laadt nog (' + Math.ceil(h.acd) + ' s)';
      const H = TD.HEROES[h.type], st = this.heroStats(h);
      const live = this.creeps.filter((c) => !c.dead);
      if (h.type === 'ingenieur') {
        let n = 0;
        this.towers.forEach((t) => { if (dist(t.x + 0.5, t.y + 0.5, h.x, h.y) <= 3.5) { t.boostT = 6; n++; } });
        if (!n) return 'Geen torens in de buurt';
        this.fx({ k: 'boom', x: r2(h.x), y: r2(h.y), r: 3.5, c: '#ffd23f' });
      } else if (h.type === 'ridder') {
        const near = live.filter((c) => dist(c.x, c.y, h.x, h.y) <= 1.8);
        if (!near.length) return 'Geen vijanden in de buurt';
        near.forEach((c) => { c.stunT = Math.max(c.stunT, 2); this.damage(c, st.dmg * 3, false); });
        this.fx({ k: 'boom', x: r2(h.x), y: r2(h.y), r: 1.8, c: '#cfe3ff' });
      } else {
        const range = h.type === 'boog' ? 5 : 6;
        const near = live.filter((c) => dist(c.x, c.y, h.x, h.y) <= range);
        if (!near.length) return 'Geen vijanden binnen bereik';
        near.sort((a, b) => b.hp - a.hp);
        const tgt = near[0];
        const rad = 1.5, mul = h.type === 'boog' ? 4 : 4, main = h.type === 'magier' ? 10 : 0;
        if (main) this.damage(tgt, st.dmg * main, true);
        live.forEach((c) => { if (!c.dead && dist(c.x, c.y, tgt.x, tgt.y) <= rad) this.damage(c, st.dmg * mul, h.type === 'magier'); });
        this.fx({ k: 'boom', x: r2(tgt.x), y: r2(tgt.y), r: rad, c: h.type === 'boog' ? '#c8ff7a' : '#ff8a3d' });
      }
      h.acd = H.ability.cd;
      this.fx({ k: 'snd', s: 'ability' });
      return null;
    }

    pickElem(p, e) {
      if (!this.mode.elements) return 'Geen elementen in deze modus';
      if (!TD.ELEM_INFO[e]) return 'Onbekend element';
      if (p.picks <= 0) return 'Je hebt geen elementkeuze over';
      p.elems[e] = (p.elems[e] || 0) + 1;
      p.picks--;
      this.fx({ k: 'snd', s: 'up' });
      return null;
    }

    // ---------- Gem TD ----------
    beginGems() {
      this.phase = 'gems';
      this.active().forEach((p) => { p.gemsLeft = 5; p.ready = false; });
    }

    rollQuality(c) {
      const r = Math.random();
      const p5 = 0.01 * c, p4 = 0.03 + 0.04 * c, p3 = 0.12 + 0.06 * c, p2 = 0.35 + 0.03 * c;
      if (r < p5) return 5;
      if (r < p5 + p4) return 4;
      if (r < p5 + p4 + p3) return 3;
      if (r < p5 + p4 + p3 + p2) return 2;
      return 1;
    }

    placeGem(p, x, y) {
      if (!this.mode.gems) return 'Geen Gem TD';
      if (this.phase !== 'gems' || p.gemsLeft <= 0) return 'Je kunt nu geen edelsteen plaatsen';
      const err = this.canPlace(p, x, y); if (err) return err;
      const g = TD.GEM_TYPES[(Math.random() * TD.GEM_TYPES.length) | 0];
      this.addTower(p, 'g_' + g, x, y, this.rollQuality(p.chance), { pending: true });
      p.gemsLeft--;
      this.fx({ k: 'snd', s: 'build' });
      return null;
    }

    keepGem(p, id, combine) {
      if (this.phase !== 'gems') return 'Niet in de edelsteen-fase';
      if (p.gemsLeft > 0) return 'Plaats eerst al je 5 edelstenen';
      const t = this.towers.find((o) => o.id === id && o.pending && o.owner === p.id);
      if (!t) return 'Kies een van je nieuwe edelstenen';
      let lvl = t.lvl;
      if (combine) {
        const same = this.towers.filter((o) => o !== t && o.pending && o.owner === p.id && o.kind === t.kind && o.lvl === t.lvl).length;
        if (!same) return 'Geen dubbele edelsteen om mee te combineren';
        lvl = Math.min(5, lvl + (same >= 3 ? 2 : 1));
      }
      this.towers.filter((o) => o !== t && o.pending && o.owner === p.id).forEach((o) => this.removeTower(o, true));
      t.pending = false; t.lvl = lvl;
      p.ready = true;
      this.fx({ k: 'up', x: t.x + 0.5, y: t.y + 0.5 });
      this.fx({ k: 'snd', s: 'up' });
      return null;
    }

    mergeGem(p, id) {
      const t = this.towers.find((o) => o.id === id && !o.pending && o.owner === p.id);
      if (!t || !TD.TOWERS[t.kind].gem) return 'Kies een edelsteen';
      if (t.lvl >= 5) return 'Al perfect';
      const o = this.towers.find((u) => u !== t && !u.pending && u.owner === p.id && u.kind === t.kind && u.lvl === t.lvl);
      if (!o) return 'Je hebt geen tweede ' + TD.TOWERS[t.kind].name + ' van dezelfde kwaliteit';
      this.removeTower(o, true);
      t.lvl++;
      this.fx({ k: 'up', x: t.x + 0.5, y: t.y + 0.5 });
      this.fx({ k: 'snd', s: 'up' });
      return null;
    }

    buyChance(p) {
      if (!this.mode.gems) return 'Geen Gem TD';
      if (p.chance >= TD.GEM_CHANCE_COST.length) return 'Maximale kans';
      const cost = TD.GEM_CHANCE_COST[p.chance];
      if (p.gold < cost) return 'Niet genoeg goud';
      p.gold -= cost; p.chance++;
      return null;
    }

    // ---------- Line Wars ----------
    send(p, id) {
      if (!this.mode.lanes) return 'Alleen in Line Wars';
      const s = TD.SENDS.find((o) => o.id === id);
      if (!s) return 'Onbekend';
      const act = this.active();
      if (act.length < 2) return 'Geen tegenstander (solo: de computer stuurt naar jou)';
      if (p.gold < s.cost) return 'Niet genoeg goud';
      const idx = act.indexOf(p);
      const target = act[(idx + 1) % act.length];
      p.gold -= s.cost; p.income += s.income;
      this.queueSend(s, target.lane, p.id);
      this.fx({ k: 'snd', s: 'send' });
      this.msg = p.name + ' stuurt ' + s.name + ' naar ' + target.name;
      return null;
    }

    queueSend(s, lane, from) {
      const hp = TD.waveDef(Math.max(1, this.wave), 1, this.modeId).hp * 1.1;
      for (let i = 0; i < s.count; i++) this.queue.push({ t: this.time + 0.4 + i * 0.4, type: s.type, lane, hp, elem: null, sent: true, from });
      this.queue.sort((a, b) => a.t - b.t);
    }

    checkLaneWin() {
      const act = this.active();
      if (this.players.length > 1 && act.length <= 1) {
        this.over = true;
        this.win = act[0] ? act[0].id : null;
        this.msg = act[0] ? act[0].name + ' wint!' : 'Niemand wint';
      }
    }

    // ---------- golven ----------
    startWave() {
      this.wave++;
      this.phase = 'wave';
      this.players.forEach((p) => { p.ready = false; });
      const act = this.active();
      const def = TD.waveDef(this.wave, this.mode.lanes ? 1 : act.length, this.modeId);
      this.waveElem = def.elem;
      const lanes = this.mode.lanes ? act.map((p) => p.lane) : [0];
      lanes.forEach((lane) => {
        let tt = this.time + 0.5;
        def.list.forEach((g) => {
          for (let i = 0; i < g.count; i++) {
            this.queue.push({ t: tt, type: g.type, lane, hp: def.hp, elem: def.elem });
            tt += g.type === 'zwerm' ? 0.35 : g.type === 'baas' ? 1.6 : 0.75;
          }
        });
      });
      this.queue.sort((a, b) => a.t - b.t);
      this.msg = 'Golf ' + this.wave + (def.elem ? ' — ' + TD.ELEM_INFO[def.elem].name : '') + (this.wave % 10 === 0 ? ' — BAAS!' : '');
      this.fx({ k: 'snd', s: 'wave' });
    }

    endWave() {
      const bonus = 20 + this.wave * 2;
      this.active().forEach((p) => {
        let inc = bonus + p.income;
        this.towers.forEach((t) => { if (t.owner === p.id) { const st = this.stats(t); if (st.income) inc += st.income; } });
        p.gold += inc;
        if (this.mode.elements && this.wave % 3 === 0) p.picks++;
      });
      if (!this.mode.lanes && this.wave >= TD.MAX_WAVES) {
        this.over = true; this.win = true; this.msg = 'Gewonnen! Alle ' + TD.MAX_WAVES + ' golven verslagen';
        return;
      }
      this.msg = 'Golf ' + this.wave + ' voltooid! +' + bonus + ' goud';
      if (this.mode.gems) this.beginGems();
      else { this.phase = 'prep'; this.timer = 15; }
    }

    spawnCreep(q) {
      const ct = TD.CREEPS[q.type];
      const r = this.routes[q.lane];
      if (!r) return;
      const [sx, sy] = r[0];
      const hp = q.hp * ct.hp;
      this.creeps.push({
        id: this.nextId++, type: q.type, lane: q.lane, x: sx + 0.5, y: sy + 0.5, cell: sy * this.cols + sx, next: -1, wp: 1,
        hp, maxHp: hp, speed: ct.speed * (0.95 + Math.random() * 0.1), armor: ct.armor || 0, flying: !!ct.flying,
        bounty: ct.bounty * (3 + this.wave * 0.25) * (q.sent ? 0.5 : 1), elem: q.elem, slowF: 0, slowT: 0, poison: 0, poisonT: 0, stunT: 0,
        blocked: false, prog: 0, ang: 0, dead: false,
      });
    }

    // ---------- update ----------
    update(dt) {
      if (this.over) return;
      this.time += dt;
      const act = this.active();
      if (this.phase === 'prep') {
        this.timer -= dt;
        if (this.timer <= 0 || (act.length && act.every((p) => p.ready))) this.startWave();
      } else if (this.phase === 'gems') {
        if (act.length && act.every((p) => p.ready)) this.startWave();
      } else if (this.phase === 'wave') {
        if (!this.queue.some((q) => !q.sent) && !this.creeps.some((c) => !c.dead)) this.endWave();
      }
      while (this.queue.length && this.queue[0].t <= this.time) this.spawnCreep(this.queue.shift());

      if (this.mode.tides) {
        this.tideT = (this.tideT + dt) % 30;
        this.tide = this.tideT < 7 ? 'eb' : this.tideT >= 18 && this.tideT < 25 ? 'vloed' : '';
      }
      if (this.mode.lanes && this.players.length === 1 && this.wave >= 1) {
        this.botT -= dt;
        if (this.botT <= 0) {
          const opts = TD.SENDS.filter((s) => s.cost <= 60 + this.wave * 25);
          const s = opts[(Math.random() * opts.length) | 0];
          this.queueSend(s, 0, 'bot');
          this.msg = 'De computer stuurt ' + s.name + ' naar je toe!';
          this.botT = Math.max(8, 22 - this.wave * 0.4);
        }
      }

      this.updateHeroes(dt);
      this.updateCreeps(dt);
      this.updateTowers(dt);
      this.creeps = this.creeps.filter((c) => !c.dead);
    }

    updateHeroes(dt) {
      for (const c of this.creeps) c.blocked = false;
      for (const h of this.heroes) {
        const H = TD.HEROES[h.type], st = this.heroStats(h);
        h.maxHp = st.maxHp;
        if (h.dead) {
          h.rt -= dt;
          if (h.rt <= 0) {
            const p = this.player(h.pid);
            const [sx, sy] = this.spawnPoint(p);
            h.dead = false; h.hp = h.maxHp; h.x = h.tx = sx; h.y = h.ty = sy;
          }
          continue;
        }
        h.acd = Math.max(0, h.acd - dt);
        h.cd -= dt;
        h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.01 * dt); // langzaam herstel
        const d = dist(h.x, h.y, h.tx, h.ty);
        if (d > 0.05) {
          const s = Math.min(d, H.speed * dt);
          h.x += ((h.tx - h.x) / d) * s; h.y += ((h.ty - h.y) / d) * s;
          h.ang = Math.atan2(h.ty - h.y, h.tx - h.x);
        }
        // vijanden tegenhouden
        let blocked = 0;
        for (const c of this.creeps) {
          if (c.dead || c.flying || blocked >= H.block) continue;
          if (dist(c.x, c.y, h.x, h.y) < 0.6) {
            c.blocked = true; blocked++;
            h.hp -= (4 + this.wave * 1.2) * (TD.CREEPS[c.type].boss ? 4 : 1) * dt;
          }
        }
        if (h.hp <= 0) {
          h.dead = true; h.rt = 12; h.hp = 0;
          this.fx({ k: 'boom', x: r2(h.x), y: r2(h.y), r: 1, c: '#ff4040' });
          this.msg = this.player(h.pid).name + "'s held is uitgeschakeld!";
          continue;
        }
        if (h.cd <= 0) {
          let best = null, bd = 1e9;
          for (const c of this.creeps) {
            if (c.dead || (h.type === 'ridder' && c.flying)) continue;
            const dd = dist(c.x, c.y, h.x, h.y);
            if (dd <= st.range && dd < bd) { bd = dd; best = c; }
          }
          if (best) {
            h.ang = Math.atan2(best.y - h.y, best.x - h.x);
            const victims = st.splash ? this.creeps.filter((c) => !c.dead && dist(c.x, c.y, best.x, best.y) <= st.splash) : [best];
            victims.forEach((c) => this.damage(c, st.dmg, h.type === 'magier'));
            this.fx({ k: 'shot', x1: r2(h.x), y1: r2(h.y), x2: r2(best.x), y2: r2(best.y), s: h.type === 'ridder' ? 'slash' : h.type === 'boog' ? 'arrow' : h.type === 'magier' ? 'ball' : 'bolt', c: h.type === 'magier' ? '#ff8a3d' : '#ffffff' });
            if (st.splash) this.fx({ k: 'boom', x: r2(best.x), y: r2(best.y), r: st.splash, c: '#ff8a3d' });
            h.cd = 1 / st.rate;
          }
        }
      }
    }

    updateCreeps(dt) {
      const vloed = this.tide === 'vloed' ? 1.35 : 1;
      for (const c of this.creeps) {
        if (c.dead) continue;
        if (c.poisonT > 0) { c.poisonT -= dt; this.damage(c, c.poison * dt, true); if (c.dead) continue; } else c.poison = 0;
        if (c.slowT > 0) c.slowT -= dt;
        if (c.stunT > 0) { c.stunT -= dt; continue; }
        if (c.blocked) continue;
        const sp = c.speed * (c.slowT > 0 ? 1 - c.slowF : 1) * vloed;
        this.moveCreep(c, sp * dt);
      }
    }

    moveCreep(c, step) {
      const r = this.routes[c.lane], cols = this.cols;
      if (c.flying) {
        let rem = step;
        while (rem > 1e-6) {
          const p = r[c.wp], tx = p[0] + 0.5, ty = p[1] + 0.5;
          const dx = tx - c.x, dy = ty - c.y, d = Math.hypot(dx, dy);
          if (d > 0) c.ang = Math.atan2(dy, dx);
          if (d <= rem) {
            c.x = tx; c.y = ty; rem -= d; c.wp++;
            if (c.wp >= r.length) { this.leak(c); return; }
          } else { c.x += (dx / d) * rem; c.y += (dy / d) * rem; rem = 0; }
        }
        const p = r[c.wp];
        c.prog = c.wp * 1000 - dist(c.x, c.y, p[0] + 0.5, p[1] + 0.5);
        return;
      }
      let rem = step, guard = 0;
      while (rem > 1e-6 && guard++ < 10) {
        if (c.next < 0) {
          const tgt = r[c.wp], tc = tgt[1] * cols + tgt[0];
          if (c.cell === tc) {
            c.wp++;
            if (c.wp >= r.length) { this.leak(c); return; }
            continue;
          }
          const f = this.flows[c.lane][c.wp];
          const cx = c.cell % cols, cy = (c.cell / cols) | 0;
          let best = -1, bd = f[c.cell];
          for (const [dx, dy] of DIRS) {
            const nx = cx + dx, ny = cy + dy;
            if (nx < 0 || ny < 0 || nx >= cols || ny >= this.rows) continue;
            const ni = ny * cols + nx;
            if (f[ni] < bd) { bd = f[ni]; best = ni; }
          }
          if (best < 0) break;
          c.next = best;
        }
        const tx = (c.next % cols) + 0.5, ty = ((c.next / cols) | 0) + 0.5;
        const dx = tx - c.x, dy = ty - c.y, d = Math.hypot(dx, dy);
        if (d > 0) c.ang = Math.atan2(dy, dx);
        if (d <= rem) { c.x = tx; c.y = ty; rem -= d; c.cell = c.next; c.next = -1; }
        else { c.x += (dx / d) * rem; c.y += (dy / d) * rem; rem = 0; }
      }
      const f = this.flows[c.lane][c.wp];
      const cd = c.next >= 0 ? f[c.next] + dist(c.x, c.y, (c.next % cols) + 0.5, ((c.next / cols) | 0) + 0.5) : f[c.cell];
      c.prog = c.wp * 1000 - cd;
    }

    leak(c) {
      c.dead = true;
      const n = TD.CREEPS[c.type].leak || 1;
      this.fx({ k: 'snd', s: 'leak' });
      if (this.mode.lanes) {
        const p = this.players.find((o) => o.lane === c.lane);
        if (!p || p.out) return;
        p.lives -= n;
        if (p.lives <= 0) {
          p.lives = 0; p.out = true;
          this.creeps.forEach((o) => { if (o.lane === c.lane) o.dead = true; });
          this.msg = p.name + ' is uitgeschakeld!';
          if (this.players.length === 1) { this.over = true; this.win = false; this.msg = 'Je baan is overspoeld! Golf ' + this.wave; }
          else this.checkLaneWin();
        }
      } else {
        this.lives -= n;
        if (this.lives <= 0) { this.lives = 0; this.over = true; this.win = false; this.msg = 'Verloren bij golf ' + this.wave; }
      }
    }

    stats(t) { return TD.TOWERS[t.kind].levels[t.lvl - 1]; }

    elemMul(kind, elem) {
      if (!elem) return 1;
      const def = TD.TOWERS[kind];
      if (!def.elems) return 1;
      let m = 0;
      def.elems.forEach((e) => { m += TD.ELEM_STRONG[e] === elem ? 1.5 : e === elem ? 0.6 : 1; });
      return m / def.elems.length;
    }

    updateTowers(dt) {
      for (const t of this.towers) t.buff = 0;
      for (const a of this.towers) {
        if (a.pending) continue;
        const st = this.stats(a);
        if (!st.aura) continue;
        for (const t of this.towers) if (t !== a && dist(t.x, t.y, a.x, a.y) <= st.auraRange) t.buff += st.aura;
      }
      for (const h of this.heroes) {
        const H = TD.HEROES[h.type];
        if (h.dead || !H.towerAura) continue;
        for (const t of this.towers) if (dist(t.x + 0.5, t.y + 0.5, h.x, h.y) <= 2.5) t.buff += H.towerAura;
      }
      const eb = this.tide === 'eb' ? 0.3 : 0;
      for (const t of this.towers) {
        t.boostT = Math.max(0, t.boostT - dt);
        if (t.pending) continue;
        const st = this.stats(t);
        if (st.wall || !st.dmg) continue;
        t.cd -= dt;
        if (t.cd > 0) continue;
        const cx = t.x + 0.5, cy = t.y + 0.5;
        const cand = [];
        for (const c of this.creeps) {
          if (c.dead || (st.ground && c.flying)) continue;
          if (dist(c.x, c.y, cx, cy) <= st.range) cand.push(c);
        }
        if (!cand.length) { t.cd = 0; continue; }
        const rateMul = 1 + Math.min(1.5, t.buff) + (t.boostT > 0 ? 0.6 : 0) + eb;
        if (st.selfAoe) {
          cand.forEach((c) => this.hit(t, st, c, true));
          this.fx({ k: 'boom', x: cx, y: cy, r: st.range, c: TD.TOWERS[t.kind].color });
        } else {
          cand.sort((a, b) => b.prog - a.prog);
          const n = Math.min(cand.length, st.multi || 1);
          for (let i = 0; i < n; i++) this.hit(t, st, cand[i]);
          t.ang = Math.atan2(cand[0].y - cy, cand[0].x - cx);
        }
        t.cd = 1 / (st.rate * rateMul);
      }
    }

    hit(t, st, c, direct) {
      if (c.dead) return;
      const def = TD.TOWERS[t.kind];
      let dmg = st.dmg * this.elemMul(t.kind, c.elem);
      if (st.airMult && c.flying) dmg *= st.airMult;
      let crit = false;
      if (st.crit && Math.random() < st.crit) { dmg *= st.critMult || 2; crit = true; }
      const cx = t.x + 0.5, cy = t.y + 0.5;
      const victims = st.splash && !direct
        ? this.creeps.filter((v) => !v.dead && !(st.ground && v.flying) && dist(v.x, v.y, c.x, c.y) <= st.splash)
        : [c];
      const tx = c.x, ty = c.y;
      for (const v of victims) {
        if (st.slow) { if (st.slow >= v.slowF || v.slowT <= 0) v.slowF = st.slow; v.slowT = Math.max(v.slowT, st.slowDur || 1); }
        if (st.poison) { v.poison = Math.max(v.poison, st.poison); v.poisonT = st.poisonDur || 3; }
        if (st.stun && Math.random() < (st.stunChance || 1)) v.stunT = Math.max(v.stunT, st.stun);
        this.damage(v, dmg, st.pierce);
      }
      if (!direct) {
        this.fx({ k: 'shot', x1: cx, y1: cy, x2: r2(tx), y2: r2(ty), s: def.top || 'ball', c: def.color, c2: def.color2 || null });
        if (st.splash) this.fx({ k: 'boom', x: r2(tx), y: r2(ty), r: st.splash, c: def.color });
      }
      if (crit) this.fx({ k: 'txt', x: r2(tx), y: r2(ty), s: 'KRIT!', c: '#ffef5a' });
      if (st.chain) {
        let prev = { x: tx, y: ty }, d = dmg;
        const hitIds = new Set([c.id]);
        const pts = [[r2(tx), r2(ty)]];
        for (let k = 0; k < st.chain; k++) {
          let best = null, bd = 1.8;
          for (const o of this.creeps) {
            if (o.dead || hitIds.has(o.id)) continue;
            const dd = dist(o.x, o.y, prev.x, prev.y);
            if (dd < bd) { bd = dd; best = o; }
          }
          if (!best) break;
          d *= 0.75; hitIds.add(best.id);
          pts.push([r2(best.x), r2(best.y)]);
          prev = { x: best.x, y: best.y };
          this.damage(best, d, st.pierce);
        }
        if (pts.length > 1) this.fx({ k: 'chain', pts, c: def.color2 || '#fff59a' });
      }
      if (Math.random() < 0.35) this.fx({ k: 'snd', s: 'shot_' + (def.top || 'ball') });
    }

    damage(c, amt, pierce) {
      if (c.dead) return;
      c.hp -= amt * (pierce ? 1 : 1 - c.armor);
      if (c.hp <= 0) this.kill(c);
    }

    kill(c) {
      c.dead = true;
      if (this.mode.lanes) {
        const p = this.players.find((o) => o.lane === c.lane);
        if (p) p.gold += c.bounty;
      } else {
        const act = this.active();
        const share = c.bounty * (0.6 + 0.4 / Math.max(1, act.length));
        act.forEach((p) => { p.gold += share; });
      }
      for (const h of this.heroes) {
        if (h.dead || dist(h.x, h.y, c.x, c.y) > 4) continue;
        h.xp += 2 + c.bounty;
        while (h.lvl < TD.HERO_MAX_LVL && h.xp >= h.lvl * 40) {
          h.xp -= h.lvl * 40; h.lvl++;
          const st = this.heroStats(h);
          h.maxHp = st.maxHp; h.hp = st.maxHp;
          this.fx({ k: 'txt', x: r2(h.x), y: r2(h.y - 0.6), s: 'NIVEAU ' + h.lvl + '!', c: '#7dffb0' });
        }
      }
      this.fx({ k: 'die', x: r2(c.x), y: r2(c.y), t: c.type });
    }

    fx(o) {
      this.fxRender.push(o);
      if (this.netFx) this.fxOut.push(o);
    }

    // ---------- netwerk ----------
    snapshot(full) {
      const s = {
        tm: r2(this.time), w: this.wave, ph: this.phase, ti: r2(this.timer), lv: this.lives, td: this.tide, ov: this.over, wn: this.win,
        ms: this.msg, we: this.waveElem, gv: this.gridVer,
        pl: this.players.map((p) => ({ id: p.id, name: p.name, hero: p.hero, color: p.color, gold: Math.floor(p.gold), ready: p.ready, picks: p.picks,
          elems: p.elems, gemsLeft: p.gemsLeft, chance: p.chance, income: p.income, lane: p.lane, lives: p.lives, out: p.out })),
        tw: this.towers.map((t) => [t.id, t.kind, t.x, t.y, t.lvl, t.owner, r2(t.ang), t.pending ? 1 : 0, t.boostT > 0 ? 1 : 0, t.spent]),
        cr: this.creeps.map((c) => [c.id, c.type, r2(c.x), r2(c.y), r2(c.hp / c.maxHp), (c.slowT > 0 ? 1 : 0) | (c.poisonT > 0 ? 2 : 0) | (c.stunT > 0 ? 4 : 0), c.elem || 0, r2(c.ang)]),
        he: this.heroes.map((h) => [h.pid, h.type, r2(h.x), r2(h.y), r2(h.hp / h.maxHp), h.lvl, Math.floor(h.xp), h.dead ? 1 : 0, Math.ceil(h.acd), r2(h.tx), r2(h.ty), r2(h.ang), Math.ceil(h.rt)]),
        fx: this.fxOut.splice(0),
      };
      if (full || this.gridVer !== this._sentGv) { s.g = Array.from(this.grid); this._sentGv = this.gridVer; }
      return s;
    }

    applySnapshot(s) {
      this.time = s.tm; this.wave = s.w; this.phase = s.ph; this.timer = s.ti; this.lives = s.lv; this.tide = s.td;
      this.over = s.ov; this.win = s.wn; this.msg = s.ms; this.waveElem = s.we;
      this.players = s.pl;
      if (s.g) this.grid = Uint8Array.from(s.g);
      this.towerAt.fill(0);
      this.towers = s.tw.map((a) => {
        const t = { id: a[0], kind: a[1], x: a[2], y: a[3], lvl: a[4], owner: a[5], ang: a[6], pending: !!a[7], boostT: a[8] ? 1 : 0, spent: a[9] };
        this.towerAt[t.y * this.cols + t.x] = t.id;
        return t;
      });
      const old = new Map(this.creeps.map((c) => [c.id, c]));
      this.creeps = s.cr.map((a) => {
        let c = old.get(a[0]);
        if (!c) c = { id: a[0], rx: a[2], ry: a[3] };
        c.type = a[1]; c.x = a[2]; c.y = a[3]; c.hpf = a[4]; c.fl = a[5]; c.elem = a[6] || null; c.ang = a[7];
        c.flying = !!TD.CREEPS[c.type].flying;
        return c;
      });
      const oh = new Map(this.heroes.map((h) => [h.pid, h]));
      this.heroes = s.he.map((a) => {
        let h = oh.get(a[0]);
        if (!h) h = { pid: a[0], rx: a[2], ry: a[3] };
        h.type = a[1]; h.x = a[2]; h.y = a[3]; h.hpf = a[4]; h.lvl = a[5]; h.xp = a[6]; h.dead = !!a[7]; h.acd = a[8]; h.tx = a[9]; h.ty = a[10]; h.ang = a[11]; h.rt = a[12];
        return h;
      });
      if (s.fx && s.fx.length) this.fxRender.push(...s.fx);
    }
  }

  TD.Game = Game;
})(typeof window !== 'undefined' ? window : globalThis);
