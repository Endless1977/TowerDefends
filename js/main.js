// TowerDefends — menu, lobby, besturing, tekenen en UI
(function () {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const S = {
    name: localStorage.getItem('td_name') || '',
    hero: localStorage.getItem('td_hero') || 'ridder',
    mode: localStorage.getItem('td_mode') || 'klassiek',
    map: localStorage.getItem('td_map') || '',
  };
  if (!TD.MODES[S.mode]) S.mode = 'klassiek';
  if (!TD.HEROES[S.hero]) S.hero = 'ridder';

  let role = 'menu';      // menu | lobby-host | lobby-client | solo | host | client
  let game = null, myId = 'host', lobby = [], speed = 1, paused = false, overShown = false;
  let sel = { tower: null, hero: false, build: null };
  let hover = null;
  let fxList = [];
  const fireMap = new Map();

  // ---------- toast ----------
  function toast(msg, err) {
    if (!msg) return;
    const el = $('#toast');
    el.textContent = msg; el.className = 'show' + (err ? ' err' : '');
    clearTimeout(toast._t); toast._t = setTimeout(() => { el.className = ''; }, 2000);
  }

  // =====================================================================
  // MENU
  // =====================================================================
  function playerName() { return ($('#inName').value || '').trim() || 'Speler'; }

  function renderModes() {
    $('#modes').innerHTML = Object.keys(TD.MODES).map((k) => {
      const m = TD.MODES[k];
      return '<div class="mode-card' + (k === S.mode ? ' sel' : '') + '" data-m="' + k + '"><span class="ic">' + m.icon + '</span><b>' + m.name + '</b><small>zoals ' + m.sub + '</small><p>' + m.desc + '</p></div>';
    }).join('');
    const m = TD.MODES[S.mode];
    const maps = m.lanes ? [['lanes', 'Arena (1 baan per speler)']] : m.maps.map((id) => [id, TD.MAPS[id].name + (TD.MAPS[id].path ? ' — vast pad' : ' — doolhof')]);
    if (!maps.some(([id]) => id === S.map)) S.map = maps[0][0];
    $('#selMap').innerHTML = maps.map(([id, n]) => '<option value="' + id + '"' + (id === S.map ? ' selected' : '') + '>' + n + '</option>').join('');
    $('#modeInfo').textContent = m.lanes ? 'Versus: speel met 2–4 spelers. Solo stuurt de computer vijanden naar jou.' : 'Coöp: 1–4 spelers verdedigen samen. ' + TD.MAX_WAVES + ' golven.';
    const client = role === 'lobby-client';
    $('#modes').style.pointerEvents = client ? 'none' : '';
    $('#selMap').disabled = client;
  }
  $('#modes').addEventListener('click', (ev) => {
    const el = ev.target.closest('.mode-card'); if (!el) return;
    S.mode = el.dataset.m; localStorage.setItem('td_mode', S.mode);
    renderModes();
    if (role === 'lobby-host') broadcastLobby();
  });
  $('#selMap').addEventListener('change', () => { S.map = $('#selMap').value; localStorage.setItem('td_map', S.map); if (role === 'lobby-host') broadcastLobby(); });

  function renderHeroes() {
    $('#heroes').innerHTML = Object.keys(TD.HEROES).map((k) => {
      const h = TD.HEROES[k];
      return '<div class="hero-card' + (k === S.hero ? ' sel' : '') + '" data-h="' + k + '"><canvas width="180" height="180" data-k="h_' + k + '"></canvas><b>' + h.icon + ' ' + h.name + '</b><small>' + h.desc + '</small><small>✦ ' + h.ability.name + ': ' + h.ability.desc + '</small></div>';
    }).join('');
  }
  $('#heroes').addEventListener('click', (ev) => {
    const el = ev.target.closest('.hero-card'); if (!el) return;
    S.hero = el.dataset.h; localStorage.setItem('td_hero', S.hero);
    renderHeroes();
    if (role === 'lobby-client') Net.send({ t: 'hero', hero: S.hero });
    if (role === 'lobby-host') { const me = lobby.find((p) => p.id === 'host'); if (me) me.hero = S.hero; broadcastLobby(); }
  });

  $('#inName').value = S.name;
  $('#inName').addEventListener('change', () => { S.name = playerName(); localStorage.setItem('td_name', S.name); });
  function muteLabel() { const m = Sound.muted; $('#bMute').textContent = m ? '🔇 Geluid uit' : '🔊 Geluid aan'; $('#bMute2').textContent = m ? '🔇' : '🔊'; }
  $('#bMute').onclick = $('#bMute2').onclick = () => { Sound.toggle(); muteLabel(); };
  muteLabel();

  // ---------- solo ----------
  $('#bSolo').onclick = () => {
    Sound.init();
    startGame({ mode: S.mode, map: S.map, players: [{ id: 'host', name: playerName(), hero: S.hero }] }, 'solo');
  };

  // ---------- host ----------
  $('#bHost').onclick = () => {
    if (typeof Peer === 'undefined') return toast('PeerJS kon niet laden (geen internet?)', true);
    Sound.init();
    const code = Net.makeCode();
    $('#lobbyNote').textContent = 'Verbinden…';
    Net.host(code, (err) => {
      if (err) { toast('Hosten mislukt: ' + (err.type || err.message), true); leaveLobby(); return; }
      role = 'lobby-host';
      lobby = [{ id: 'host', name: playerName(), hero: S.hero }];
      $('#lobbyCode').textContent = code;
      $('#lobby').classList.remove('hidden');
      $('#bStart').classList.remove('hidden');
      $('#lobbyNote').textContent = 'Wacht op spelers (max 4) of start meteen.';
      renderLobby(); renderModes();
    });
    Net.onMsg = hostMsg;
    Net.onLeave = (id) => {
      const p = lobby.find((o) => o.id === id);
      lobby = lobby.filter((o) => o.id !== id);
      if (game && role === 'host') game.removePlayer(id);
      if (p) toast(p.name + ' is weg');
      if (role === 'lobby-host') broadcastLobby();
    };
  };
  function hostMsg(conn, d) {
    if (!d || !d.t) return;
    if (d.t === 'hello') {
      if (role !== 'lobby-host' || lobby.length >= 4) { Net.sendTo(conn, { t: 'full' }); return; }
      lobby.push({ id: conn.peer, name: String(d.name || 'Speler').slice(0, 16), hero: TD.HEROES[d.hero] ? d.hero : 'ridder' });
      toast(d.name + ' doet mee!');
      broadcastLobby();
    } else if (d.t === 'hero') {
      const p = lobby.find((o) => o.id === conn.peer); if (p && TD.HEROES[d.hero]) { p.hero = d.hero; broadcastLobby(); }
    } else if (d.t === 'act' && game && role === 'host') {
      const err = game.act(conn.peer, d.a || {});
      if (err) Net.sendTo(conn, { t: 'err', m: err });
    }
  }
  function broadcastLobby() {
    Net.broadcast({ t: 'lobby', players: lobby, mode: S.mode, map: S.map });
    renderLobby();
  }
  function renderLobby() {
    $('#lobbyPlayers').innerHTML = lobby.map((p, i) => '<span class="pchip"><span class="dot" style="background:' + TD.PLAYER_COLORS[i] + '"></span>' + esc(p.name) + ' · ' + TD.HEROES[p.hero].icon + (p.id === 'host' ? ' (host)' : '') + '</span>').join('');
  }
  $('#bStart').onclick = () => {
    const cfg = { mode: S.mode, map: S.map, players: lobby.slice() };
    Net.broadcast({ t: 'start', cfg });
    startGame(cfg, 'host');
  };
  $('#bCopy').onclick = () => { navigator.clipboard && navigator.clipboard.writeText($('#lobbyCode').textContent); toast('Code gekopieerd'); };

  // ---------- join ----------
  $('#bJoin').onclick = () => {
    const code = $('#inCode').value.trim().toUpperCase();
    if (code.length < 4) return toast('Vul de code van de host in', true);
    if (typeof Peer === 'undefined') return toast('PeerJS kon niet laden (geen internet?)', true);
    Sound.init();
    $('#lobby').classList.remove('hidden');
    $('#bStart').classList.add('hidden');
    $('#lobbyCode').textContent = code;
    $('#lobbyNote').textContent = 'Verbinden met host…';
    Net.onMsg = clientMsg;
    Net.onHostLost = () => { toast('Verbinding met de host is verbroken', true); backToMenu(); };
    Net.join(code, (err) => {
      if (err) { toast('Meedoen mislukt: ' + (err.type || err.message || err), true); leaveLobby(); return; }
      role = 'lobby-client';
      $('#lobbyNote').textContent = 'Verbonden! Wacht tot de host start.';
      Net.send({ t: 'hello', name: playerName(), hero: S.hero });
      renderModes();
    });
  };
  function clientMsg(conn, d) {
    if (!d || !d.t) return;
    if (d.t === 'lobby') {
      lobby = d.players; S.mode = d.mode; S.map = d.map;
      renderLobby(); renderModes();
    } else if (d.t === 'start') {
      startGame(d.cfg, 'client');
    } else if (d.t === 'snap') {
      if (game && role === 'client') game.applySnapshot(d.s);
    } else if (d.t === 'err') {
      toast(d.m, true);
    } else if (d.t === 'full') {
      toast('Dit spel is vol of al begonnen', true); leaveLobby();
    }
  }
  function leaveLobby() {
    Net.close(); role = 'menu'; lobby = [];
    $('#lobby').classList.add('hidden'); renderModes();
  }
  $('#bLeave').onclick = leaveLobby;

  // =====================================================================
  // SPEL STARTEN / STOPPEN
  // =====================================================================
  function startGame(cfg, r) {
    role = r;
    myId = r === 'client' ? Net.myId() : 'host';
    game = new TD.Game(cfg);
    if (r === 'host') { game.netFx = true; Net.broadcast({ t: 'snap', s: game.snapshot(true) }); }
    sel = { tower: null, hero: false, build: null };
    fxList = []; fireMap.clear(); speed = 1; paused = false; overShown = false;
    $('#menu').classList.add('hidden');
    $('#overlay').classList.add('hidden');
    $('#game').classList.remove('hidden');
    $('#bSpeed').classList.toggle('hidden', r !== 'solo');
    $('#bPause').classList.toggle('hidden', r !== 'solo');
    $('#bSpeed').textContent = '1×'; $('#bPause').textContent = '⏸';
    bgKey = '';
    sideSig = '';
    const m = game.mode;
    $('#tMode').textContent = m.icon + ' ' + m.name;
  }

  function backToMenu() {
    Net.close();
    game = null; role = 'menu'; lobby = [];
    $('#game').classList.add('hidden');
    $('#overlay').classList.add('hidden');
    $('#menu').classList.remove('hidden');
    $('#lobby').classList.add('hidden');
    renderModes(); renderHeroes();
  }
  $('#bMenu').onclick = () => {
    if (game && !game.over && !confirm('Spel verlaten?')) return;
    backToMenu();
  };
  $('#bSpeed').onclick = () => { speed = speed === 1 ? 2 : speed === 2 ? 3 : 1; $('#bSpeed').textContent = speed + '×'; };
  $('#bPause').onclick = () => { paused = !paused; $('#bPause').textContent = paused ? '▶' : '⏸'; };

  // ---------- acties ----------
  function me() { return game && game.players.find((p) => p.id === myId); }
  function myHero() { return game && game.heroes.find((h) => h.pid === myId); }
  function act(a) {
    if (!game) return;
    if (role === 'client') { Net.send({ t: 'act', a }); return; }
    const err = game.act(myId, a);
    if (err) toast(err, true);
    return err;
  }

  // =====================================================================
  // TEKENEN
  // =====================================================================
  const cv = $('#cv'), ctx = cv.getContext('2d');
  const bg = document.createElement('canvas'), bgx = bg.getContext('2d');
  let W = 0, H = 0, dpr = 1, cell = 32, ox = 0, oy = 0, bgKey = '';

  const THEMES = {
    gras: { a: '#2f5a2a', b: '#34622e', path: '#b8955a', edge: '#8a6d3e', rock: '#5d636e', out: '#13210f' },
    mystiek: { a: '#262238', b: '#2a253e', path: '#4e4370', edge: '#3a3258', rock: '#4b4560', out: '#0e0c18' },
    zee: { a: '#d6c08a', b: '#dcc793', path: '#c9b27a', edge: '#a8925c', rock: '#7a6650', out: '#14507a' },
    grot: { a: '#2a2e35', b: '#2e333b', path: '#3b4049', edge: '#24282e', rock: '#565c68', out: '#0b0d10' },
    arena: { a: '#1f2633', b: '#222a38', path: '#2c3546', edge: '#1a202b', rock: '#4a5263', out: '#07090d' },
  };

  function layout() {
    const r = $('#field').getBoundingClientRect();
    const d = window.devicePixelRatio || 1;
    if (r.width !== W || r.height !== H || d !== dpr) {
      W = r.width; H = r.height; dpr = d;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    }
    cell = Math.max(8, Math.floor(Math.min(W / game.cols, H / game.rows)));
    ox = Math.floor((W - cell * game.cols) / 2);
    oy = Math.floor((H - cell * game.rows) / 2);
  }

  function hash(x, y) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }

  function drawBg() {
    const th = THEMES[game.mode.theme] || THEMES.gras;
    bg.width = cv.width; bg.height = cv.height;
    const b = bgx;
    b.setTransform(dpr, 0, 0, dpr, 0, 0);
    b.fillStyle = th.out; b.fillRect(0, 0, W, H);
    if (game.mode.theme === 'zee') { // golven buiten het veld
      b.strokeStyle = 'rgba(255,255,255,.08)'; b.lineWidth = 2;
      for (let y = 10; y < H; y += 18) { b.beginPath(); for (let x = 0; x <= W; x += 12) b.lineTo(x, y + Math.sin(x * 0.05 + y) * 3); b.stroke(); }
    }
    b.translate(ox, oy);
    const C = TD.CELL, cols = game.cols;
    for (let y = 0; y < game.rows; y++) for (let x = 0; x < cols; x++) {
      const g = game.grid[y * cols + x], px = x * cell, py = y * cell, n = hash(x, y);
      if (g === C.VOID) {
        b.fillStyle = '#05070a'; b.fillRect(px, py, cell, cell);
        b.save(); b.beginPath(); b.rect(px, py, cell, cell); b.clip();
        b.strokeStyle = 'rgba(255,210,63,.15)'; b.lineWidth = 2;
        for (let k = -cell; k < cell; k += 8) { b.beginPath(); b.moveTo(px + k, py); b.lineTo(px + k + cell, py + cell); b.stroke(); }
        b.restore();
        continue;
      }
      b.fillStyle = (x + y) % 2 ? th.a : th.b; b.fillRect(px, py, cell, cell);
      b.fillStyle = 'rgba(255,255,255,' + (n * 0.035) + ')'; b.fillRect(px, py, cell, cell);
      if (game.mode.theme === 'gras' && n > 0.6) { b.fillStyle = 'rgba(160,220,120,.25)'; b.fillRect(px + n * cell * 0.7, py + (1 - n) * cell * 0.7, 2, 4); }
      if (g === C.PATH) {
        b.fillStyle = th.path; b.fillRect(px, py, cell, cell);
        b.fillStyle = 'rgba(0,0,0,' + (n * 0.08) + ')'; b.fillRect(px + n * cell * 0.5, py + n * cell * 0.3, cell * 0.2, cell * 0.15);
        b.strokeStyle = th.edge; b.lineWidth = 2;
        const isP = (xx, yy) => xx >= 0 && yy >= 0 && xx < cols && yy < game.rows && game.grid[yy * cols + xx] === C.PATH;
        b.beginPath();
        if (!isP(x, y - 1)) { b.moveTo(px, py + 1); b.lineTo(px + cell, py + 1); }
        if (!isP(x, y + 1)) { b.moveTo(px, py + cell - 1); b.lineTo(px + cell, py + cell - 1); }
        if (!isP(x - 1, y)) { b.moveTo(px + 1, py); b.lineTo(px + 1, py + cell); }
        if (!isP(x + 1, y)) { b.moveTo(px + cell - 1, py); b.lineTo(px + cell - 1, py + cell); }
        b.stroke();
      }
      if (g === C.ROCK) {
        const cx = px + cell / 2, cy = py + cell / 2, r = cell * 0.42;
        b.fillStyle = 'rgba(0,0,0,.3)'; b.beginPath(); b.ellipse(cx, cy + r * 0.5, r, r * 0.4, 0, 0, Math.PI * 2); b.fill();
        b.fillStyle = th.rock; b.beginPath();
        for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2, rr = r * (0.75 + hash(x + i, y) * 0.3); b[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.85); }
        b.closePath(); b.fill();
        b.fillStyle = 'rgba(255,255,255,.12)'; b.beginPath(); b.ellipse(cx - r * 0.2, cy - r * 0.25, r * 0.35, r * 0.2, -0.4, 0, Math.PI * 2); b.fill();
      }
    }
    if (game.mode.maze) {
      b.strokeStyle = 'rgba(255,255,255,.04)'; b.lineWidth = 1;
      for (let x = 0; x <= cols; x++) { b.beginPath(); b.moveTo(x * cell + 0.5, 0); b.lineTo(x * cell + 0.5, game.rows * cell); b.stroke(); }
      for (let y = 0; y <= game.rows; y++) { b.beginPath(); b.moveTo(0, y * cell + 0.5); b.lineTo(cols * cell, y * cell + 0.5); b.stroke(); }
    }
    if (game.mode.lanes) {
      game.laneRange.forEach((r, i) => {
        const p = game.players.find((o) => o.lane === i);
        b.fillStyle = (p ? p.color : '#888') + '14';
        b.fillRect(r[0] * cell, 0, (r[1] - r[0] + 1) * cell, game.rows * cell);
      });
    }
    b.setTransform(1, 0, 0, 1, 0, 0);
  }

  function drawMarkers(t) {
    game.routes.forEach((r, li) => {
      r.forEach(([x, y], k) => {
        const cx = (x + 0.5) * cell, cy = (y + 0.5) * cell;
        if (k === 0) { // portaal
          ctx.save(); ctx.translate(cx, cy);
          for (let i = 0; i < 3; i++) {
            ctx.strokeStyle = 'rgba(200,80,255,' + (0.7 - i * 0.2) + ')'; ctx.lineWidth = 3;
            ctx.beginPath(); ctx.arc(0, 0, cell * (0.25 + i * 0.1), t * (2 + i) + i, t * (2 + i) + i + Math.PI * 1.3); ctx.stroke();
          }
          ctx.fillStyle = 'rgba(120,20,180,.6)'; ctx.beginPath(); ctx.arc(0, 0, cell * 0.2, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        } else if (k === r.length - 1) { // doel: kristal
          ctx.save(); ctx.translate(cx, cy);
          const g = ctx.createRadialGradient(0, 0, 0, 0, 0, cell * 0.6); g.addColorStop(0, 'rgba(90,200,255,.5)'); g.addColorStop(1, 'rgba(90,200,255,0)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, cell * 0.6, 0, Math.PI * 2); ctx.fill();
          ctx.translate(0, Math.sin(t * 2) * cell * 0.05);
          ctx.fillStyle = '#7fd8ff'; ctx.strokeStyle = '#e8fbff'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(0, -cell * 0.38); ctx.lineTo(cell * 0.2, 0); ctx.lineTo(0, cell * 0.32); ctx.lineTo(-cell * 0.2, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.restore();
        } else { // checkpoint
          ctx.fillStyle = 'rgba(255,210,63,.25)'; ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(cx, cy, cell * 0.38, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#ffd23f'; ctx.font = 'bold ' + Math.round(cell * 0.4) + 'px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(String(k), cx, cy + 1);
        }
      });
    });
    if (game.mode.lanes) {
      ctx.font = 'bold ' + Math.max(11, Math.round(cell * 0.4)) + 'px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      game.laneRange.forEach((r, i) => {
        const p = game.players.find((o) => o.lane === i);
        if (!p) return;
        ctx.fillStyle = p.out ? 'rgba(255,90,90,.8)' : p.color;
        ctx.fillText(p.name + (p.out ? ' ✖' : ' ❤' + p.lives), ((r[0] + r[1] + 1) / 2) * cell, game.rows * cell * 0.5);
      });
    }
  }

  function quickValid(x, y) {
    if (x < 0 || y < 0 || x >= game.cols || y >= game.rows) return false;
    const i = y * game.cols + x;
    if (game.grid[i] !== TD.CELL.GRASS || game.towerAt[i] || game.reserved.has(i)) return false;
    if (game.mode.lanes) { const p = me(); const r = game.laneRange[p ? p.lane : 0]; if (x < r[0] || x > r[1]) return false; }
    return true;
  }

  function cflags(c) { return c.fl !== undefined ? c.fl : (c.slowT > 0 ? 1 : 0) | (c.poisonT > 0 ? 2 : 0) | (c.stunT > 0 ? 4 : 0); }
  function chp(c) { return c.hpf !== undefined ? c.hpf : c.hp / c.maxHp; }
  function hhp(h) { return h.hpf !== undefined ? h.hpf : h.hp / h.maxHp; }

  function bar(x, y, w, f, col) {
    ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x - w / 2 - 1, y - 1, w + 2, 5);
    ctx.fillStyle = col || (f > 0.5 ? '#5be37a' : f > 0.25 ? '#ffd23f' : '#ff5a5a');
    ctx.fillRect(x - w / 2, y, w * Math.max(0, f), 3);
  }

  function render(t, dt) {
    layout();
    const key = W + 'x' + H + ':' + dpr + ':' + game.gridVer + ':' + game.players.map((p) => p.out).join();
    if (key !== bgKey) { drawBg(); bgKey = key; }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(bg, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.save();
    ctx.translate(ox, oy);
    ctx.beginPath(); ctx.rect(0, 0, game.cols * cell, game.rows * cell); ctx.clip();

    drawMarkers(t);

    // getij
    if (game.tide) {
      ctx.fillStyle = game.tide === 'vloed' ? 'rgba(30,110,200,' + (0.18 + Math.sin(t * 2) * 0.05) + ')' : 'rgba(255,240,180,.08)';
      ctx.fillRect(0, 0, game.cols * cell, game.rows * cell);
    }

    // geselecteerde toren: bereik
    const st = sel.tower && game.towers.find((o) => o.id === sel.tower);
    if (st) {
      const s = TD.TOWERS[st.kind].levels[st.lvl - 1];
      ring((st.x + 0.5) * cell, (st.y + 0.5) * cell, (s.auraRange || s.range || 0) * cell, s.aura ? '#9ff3e6' : '#ffffff');
    }

    // torens
    const owners = game.players.length > 1;
    for (const tw of game.towers) {
      const cx = (tw.x + 0.5) * cell, cy = (tw.y + 0.5) * cell;
      const fired = fireMap.get(tw.id);
      Looks.draw(ctx, tw.kind, tw.lvl, cx, cy, cell, { t, ang: tw.ang, fire: fired !== undefined ? t - fired : 9 });
      if (tw.pending) {
        ctx.strokeStyle = 'rgba(255,255,255,' + (0.5 + Math.sin(t * 6) * 0.4) + ')'; ctx.lineWidth = 2; ctx.setLineDash([4, 3]);
        ctx.strokeRect(tw.x * cell + 2, tw.y * cell + 2, cell - 4, cell - 4); ctx.setLineDash([]);
      }
      if (tw.boostT) { ctx.strokeStyle = 'rgba(255,210,63,.8)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, cell * 0.5, t * 5, t * 5 + 2); ctx.stroke(); }
      if (owners && !TD.TOWERS[tw.kind].levels[0].wall) {
        const p = game.players.find((o) => o.id === tw.owner);
        if (p) { ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(tw.x * cell + cell * 0.14, tw.y * cell + cell * 0.14, Math.max(2, cell * 0.07), 0, Math.PI * 2); ctx.fill(); }
      }
      if (TD.TOWERS[tw.kind].gem && cell >= 26) {
        ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.font = 'bold ' + Math.round(cell * 0.24) + 'px system-ui'; ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
        ctx.fillText('★'.repeat(tw.lvl).slice(0, 5), tw.x * cell + cell - 2, tw.y * cell + cell);
        ctx.fillStyle = '#ffe066'; ctx.fillText('★'.repeat(tw.lvl), tw.x * cell + cell - 3, tw.y * cell + cell - 1);
      }
    }
    if (st) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.strokeRect(st.x * cell + 1, st.y * cell + 1, cell - 2, cell - 2); }

    // spook-toren
    const p = me();
    if (hover && (sel.build || (game.mode.gems && game.phase === 'gems' && p && p.gemsLeft > 0))) {
      const ok = quickValid(hover.x, hover.y);
      const cx = (hover.x + 0.5) * cell, cy = (hover.y + 0.5) * cell;
      ctx.globalAlpha = 0.55;
      if (sel.build) {
        Looks.draw(ctx, sel.build, 1, cx, cy, cell, { t });
        const s = TD.TOWERS[sel.build].levels[0];
        ring(cx, cy, (s.auraRange || s.range || 0) * cell, ok ? '#ffffff' : '#ff5a5a');
      } else {
        ctx.fillStyle = '#fff'; ctx.font = Math.round(cell * 0.6) + 'px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('💎', cx, cy);
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = ok ? 'rgba(91,227,122,.25)' : 'rgba(255,90,90,.3)';
      ctx.fillRect(hover.x * cell, hover.y * cell, cell, cell);
    }

    // vijanden (grond)
    const k = Math.min(1, dt * 12);
    for (const c of game.creeps) {
      if (c.rx !== undefined) {
        if (Math.abs(c.x - c.rx) + Math.abs(c.y - c.ry) > 2) { c.rx = c.x; c.ry = c.y; }
        c.rx += (c.x - c.rx) * k; c.ry += (c.y - c.ry) * k;
      }
    }
    const drawCreep = (c) => {
      const x = (c.rx !== undefined ? c.rx : c.x) * cell, y = (c.ry !== undefined ? c.ry : c.y) * cell;
      const ct = TD.CREEPS[c.type], sz = cell * (ct.size || 1), fl = cflags(c);
      if (c.elem && TD.ELEM_INFO[c.elem]) { ctx.strokeStyle = TD.ELEM_INFO[c.elem].color; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, y + sz * 0.3, sz * 0.3, sz * 0.1, 0, 0, Math.PI * 2); ctx.stroke(); }
      Looks.draw(ctx, 'c_' + c.type, 1, x, y - (c.flying ? cell * 0.15 : 0), sz, { t: t + c.id, ang: c.ang });
      if (fl & 1) { ctx.fillStyle = 'rgba(120,200,255,.3)'; ctx.beginPath(); ctx.arc(x, y, sz * 0.32, 0, Math.PI * 2); ctx.fill(); }
      if (fl & 2) { ctx.fillStyle = 'rgba(80,255,80,.8)'; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(x + Math.sin(t * 3 + i * 2 + c.id) * sz * 0.2, y - sz * 0.1 - ((t * 0.8 + i / 3) % 1) * sz * 0.3, 2, 0, Math.PI * 2); ctx.fill(); } }
      if (fl & 4) { ctx.fillStyle = '#ffe066'; ctx.font = Math.round(sz * 0.3) + 'px system-ui'; ctx.textAlign = 'center'; ctx.fillText('✦', x + Math.cos(t * 6) * sz * 0.2, y - sz * 0.35); }
      bar(x, y - sz * 0.45 - (c.flying ? cell * 0.15 : 0), Math.max(14, sz * 0.6), chp(c));
    };
    game.creeps.forEach((c) => { if (!c.flying) drawCreep(c); });

    // helden
    for (const h of game.heroes) {
      if (h.rx !== undefined) { h.rx += (h.x - h.rx) * k; h.ry += (h.y - h.ry) * k; }
      const x = (h.rx !== undefined ? h.rx : h.x) * cell, y = (h.ry !== undefined ? h.ry : h.y) * cell;
      const pl = game.players.find((o) => o.id === h.pid);
      const mine = h.pid === myId;
      if (h.dead) {
        ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.font = Math.round(cell * 0.5) + 'px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('🪦', x, y);
        ctx.font = 'bold 11px system-ui'; ctx.fillText(Math.ceil(h.rt || 0) + 's', x, y + cell * 0.4);
        continue;
      }
      if (mine && (Math.abs(h.tx - h.x) + Math.abs(h.ty - h.y) > 0.15)) {
        ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.setLineDash([3, 4]); ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(h.tx * cell, h.ty * cell); ctx.stroke(); ctx.setLineDash([]);
        ctx.strokeStyle = pl ? pl.color : '#fff'; ctx.beginPath(); ctx.arc(h.tx * cell, h.ty * cell, cell * 0.15, 0, Math.PI * 2); ctx.stroke();
      }
      if (mine && sel.hero) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, y + cell * 0.38, cell * 0.38, cell * 0.13, 0, 0, Math.PI * 2); ctx.stroke(); }
      if (pl) { ctx.fillStyle = pl.color; ctx.beginPath(); ctx.ellipse(x, y + cell * 0.38, cell * 0.3, cell * 0.1, 0, 0, Math.PI * 2); ctx.globalAlpha = 0.5; ctx.fill(); ctx.globalAlpha = 1; }
      const fired = fireMap.get('h' + h.pid);
      Looks.draw(ctx, 'h_' + h.type, h.lvl, x, y, cell * 1.15, { t, ang: h.ang, moving: Math.abs(h.tx - h.x) + Math.abs(h.ty - h.y) > 0.1, fire: fired !== undefined ? t - fired : 9 });
      bar(x, y - cell * 0.62, cell * 0.7, hhp(h), '#5be37a');
      ctx.fillStyle = '#fff'; ctx.font = 'bold ' + Math.max(9, Math.round(cell * 0.24)) + 'px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
      ctx.fillText((pl ? pl.name : '') + ' ' + h.lvl, x, y - cell * 0.64);
    }
    game.creeps.forEach((c) => { if (c.flying) drawCreep(c); });

    drawFx(t, dt);
    ctx.restore();
  }

  function ring(x, y, r, col) {
    if (r <= 0) return;
    ctx.fillStyle = col + '14'; ctx.strokeStyle = col + '99'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }

  // ---------- effecten ----------
  function takeFx(t) {
    if (!game.fxRender.length) return;
    for (const f of game.fxRender.splice(0)) {
      if (f.k === 'snd') { Sound.play(f.s); continue; }
      f.born = t;
      if (f.k === 'shot') {
        const id = game.towerAt[Math.floor(f.y1) * game.cols + Math.floor(f.x1)];
        if (id && Math.abs(f.x1 % 1 - 0.5) < 0.01 && Math.abs(f.y1 % 1 - 0.5) < 0.01) fireMap.set(id, t);
        else { const h = game.heroes.find((o) => Math.abs(o.x - f.x1) < 0.6 && Math.abs(o.y - f.y1) < 0.6); if (h) fireMap.set('h' + h.pid, t); }
      }
      if (f.k === 'die') {
        const col = (Looks.get('c_' + f.t, 1).color) || '#fff';
        f.parts = Array.from({ length: 8 }, () => ({ a: Math.random() * Math.PI * 2, s: 0.5 + Math.random() * 1.2, c: col }));
      }
      fxList.push(f);
    }
    if (fxList.length > 500) fxList.splice(0, fxList.length - 500);
  }

  const DUR = { shot: 0.16, boom: 0.35, chain: 0.22, txt: 1.0, die: 0.45, up: 0.7 };
  function drawFx(t) {
    fxList = fxList.filter((f) => t - f.born < (DUR[f.k] || 0.3));
    for (const f of fxList) {
      const a = (t - f.born) / (DUR[f.k] || 0.3);
      if (f.k === 'shot') {
        const x = (f.x1 + (f.x2 - f.x1) * Math.min(1, a * 1.3)) * cell, y = (f.y1 + (f.y2 - f.y1) * Math.min(1, a * 1.3)) * cell;
        ctx.strokeStyle = f.c; ctx.fillStyle = f.c;
        if (f.s === 'bow' || f.s === 'arrow' || f.s === 'turret') {
          const ang = Math.atan2(f.y2 - f.y1, f.x2 - f.x1);
          ctx.lineWidth = 2; ctx.strokeStyle = f.s === 'turret' ? '#fff3c0' : '#e8d8a8';
          ctx.beginPath(); ctx.moveTo(x - Math.cos(ang) * cell * 0.25, y - Math.sin(ang) * cell * 0.25); ctx.lineTo(x, y); ctx.stroke();
        } else if (f.s === 'bolt' || f.s === 'spire') {
          ctx.lineWidth = 2; ctx.globalAlpha = 1 - a;
          ctx.beginPath(); ctx.moveTo(f.x1 * cell, f.y1 * cell);
          for (let i = 1; i < 5; i++) { const q = i / 5; ctx.lineTo((f.x1 + (f.x2 - f.x1) * q) * cell + (Math.random() - 0.5) * cell * 0.3, (f.y1 + (f.y2 - f.y1) * q) * cell + (Math.random() - 0.5) * cell * 0.3); }
          ctx.lineTo(f.x2 * cell, f.y2 * cell); ctx.stroke(); ctx.globalAlpha = 1;
        } else if (f.s === 'slash') {
          ctx.strokeStyle = 'rgba(255,255,255,' + (1 - a) + ')'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(f.x2 * cell, f.y2 * cell, cell * 0.3, a * 4, a * 4 + 1.5); ctx.stroke();
        } else if (f.s === 'tentacles') {
          ctx.lineWidth = 4; ctx.strokeStyle = f.c; ctx.globalAlpha = 1 - a;
          ctx.beginPath(); ctx.moveTo(f.x1 * cell, f.y1 * cell); ctx.quadraticCurveTo((f.x1 + f.x2) / 2 * cell + 10, (f.y1 + f.y2) / 2 * cell - 10, f.x2 * cell, f.y2 * cell); ctx.stroke(); ctx.globalAlpha = 1;
        } else {
          const r = f.s === 'cannon' ? cell * 0.12 : cell * 0.09;
          if (f.c2) { ctx.fillStyle = f.c2; ctx.beginPath(); ctx.arc(x, y, r * 1.5, 0, Math.PI * 2); ctx.globalAlpha = 0.4; ctx.fill(); ctx.globalAlpha = 1; ctx.fillStyle = f.c; }
          ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.arc(x, y, r * 0.45, 0, Math.PI * 2); ctx.fill();
        }
      } else if (f.k === 'boom') {
        ctx.strokeStyle = f.c; ctx.lineWidth = 3 * (1 - a) + 1; ctx.globalAlpha = 1 - a;
        ctx.beginPath(); ctx.arc(f.x * cell, f.y * cell, f.r * cell * (0.4 + a * 0.6), 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = f.c; ctx.globalAlpha = (1 - a) * 0.25; ctx.fill(); ctx.globalAlpha = 1;
      } else if (f.k === 'chain') {
        ctx.strokeStyle = f.c; ctx.lineWidth = 2.5; ctx.globalAlpha = 1 - a;
        ctx.beginPath();
        f.pts.forEach(([x, y], i) => { if (!i) ctx.moveTo(x * cell, y * cell); else { const [px, py] = f.pts[i - 1]; ctx.lineTo(((px + x) / 2) * cell + (Math.random() - 0.5) * cell * 0.4, ((py + y) / 2) * cell + (Math.random() - 0.5) * cell * 0.4); ctx.lineTo(x * cell, y * cell); } });
        ctx.stroke(); ctx.globalAlpha = 1;
      } else if (f.k === 'txt') {
        ctx.globalAlpha = 1 - a; ctx.fillStyle = f.c; ctx.font = 'bold ' + Math.round(cell * 0.35) + 'px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.lineWidth = 3;
        ctx.strokeText(f.s, f.x * cell, (f.y - a * 0.8) * cell); ctx.fillText(f.s, f.x * cell, (f.y - a * 0.8) * cell); ctx.globalAlpha = 1;
      } else if (f.k === 'die') {
        ctx.globalAlpha = 1 - a;
        f.parts.forEach((p) => { ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc((f.x + Math.cos(p.a) * p.s * a * 0.6) * cell, (f.y + Math.sin(p.a) * p.s * a * 0.6) * cell, cell * 0.06 * (1 - a) + 1, 0, Math.PI * 2); ctx.fill(); });
        ctx.globalAlpha = 1;
      } else if (f.k === 'up') {
        ctx.strokeStyle = '#ffe066'; ctx.globalAlpha = 1 - a; ctx.lineWidth = 2;
        for (let i = 0; i < 6; i++) { const an = (i / 6) * Math.PI * 2 + a * 2; ctx.beginPath(); ctx.moveTo(f.x * cell + Math.cos(an) * cell * 0.2, f.y * cell + Math.sin(an) * cell * 0.2 - a * cell * 0.5); ctx.lineTo(f.x * cell + Math.cos(an) * cell * (0.3 + a * 0.4), f.y * cell + Math.sin(an) * cell * (0.3 + a * 0.4) - a * cell * 0.5); ctx.stroke(); }
        ctx.globalAlpha = 1;
      }
    }
  }

  // =====================================================================
  // INVOER
  // =====================================================================
  function toWorld(ev) {
    const r = cv.getBoundingClientRect();
    const x = (ev.clientX - r.left - ox) / cell, y = (ev.clientY - r.top - oy) / cell;
    return { x, y, cx: Math.floor(x), cy: Math.floor(y) };
  }
  cv.addEventListener('pointermove', (ev) => { if (!game) return; const w = toWorld(ev); hover = { x: w.cx, y: w.cy }; });
  cv.addEventListener('pointerleave', () => { hover = null; });
  cv.addEventListener('contextmenu', (ev) => ev.preventDefault());
  cv.addEventListener('pointerdown', (ev) => {
    if (!game || game.over) return;
    Sound.init();
    const w = toWorld(ev);
    hover = { x: w.cx, y: w.cy };
    const p = me();
    if (ev.button === 2) { act({ k: 'hero', x: w.x, y: w.y }); return; }
    const inField = w.cx >= 0 && w.cy >= 0 && w.cx < game.cols && w.cy < game.rows;
    if (!inField) return;
    const tid = game.towerAt[w.cy * game.cols + w.cx];
    if (sel.build) {
      if (tid) { sel.build = null; sel.tower = tid; sideSig = ''; return; }
      act({ k: 'build', kind: sel.build, x: w.cx, y: w.cy });
      return;
    }
    if (game.mode.gems && game.phase === 'gems' && p && p.gemsLeft > 0 && !tid) { act({ k: 'gem', x: w.cx, y: w.cy }); return; }
    const h = myHero();
    if (h && !h.dead && Math.hypot(h.x - w.x, h.y - w.y) < 0.6) { sel.hero = !sel.hero; sel.tower = null; sideSig = ''; return; }
    if (sel.hero && !tid) { act({ k: 'hero', x: w.x, y: w.y }); sel.hero = false; sideSig = ''; return; }
    sel.tower = tid || null; sel.hero = false; sideSig = '';
  });

  window.addEventListener('keydown', (ev) => {
    if (!game || ev.target.tagName === 'INPUT') return;
    const k = ev.key.toLowerCase();
    if (k === 'escape') { sel = { tower: null, hero: false, build: null }; sideSig = ''; }
    else if (k === ' ') { ev.preventDefault(); act({ k: 'ready' }); }
    else if (k === 'q') act({ k: 'ability' });
    else if (k === 'u' && sel.tower) act({ k: 'upgrade', id: sel.tower });
    else if ((k === 's' || k === 'delete') && sel.tower) { act({ k: 'sell', id: sel.tower }); sel.tower = null; sideSig = ''; }
    else if (k === 'h') { sel.hero = !sel.hero; sideSig = ''; }
    else if (k === 'p' && role === 'solo') $('#bPause').click();
    else if (k === 'f' && role === 'solo') $('#bSpeed').click();
    else if (/^[1-9]$/.test(k)) {
      const kind = buildList[+k - 1];
      if (kind) { sel.build = sel.build === kind ? null : kind; sel.tower = null; sideSig = ''; }
    }
  });

  // =====================================================================
  // ZIJPANEEL
  // =====================================================================
  let sideSig = '', buildList = [];
  function availableBuilds(p) {
    const m = game.mode;
    if (m.gems) return [];
    if (m.elements) {
      const out = ['el_basis'];
      TD.ELEMS.forEach((e) => out.push('e_' + e));
      Object.keys(TD.TOWERS).forEach((k) => { if (k.startsWith('d_') && TD.TOWERS[k].elems.every((e) => (p.elems[e] || 0) >= 1)) out.push(k); });
      return out;
    }
    return m.towers.slice();
  }
  function statLine(s) {
    const out = [];
    if (s.dmg) out.push(['Schade', s.dmg]);
    if (s.rate) out.push(['Snelheid', s.rate + '/s']);
    if (s.range && !s.wall) out.push(['Bereik', s.range]);
    if (s.splash) out.push(['Gebied', s.splash]);
    if (s.slow) out.push(['Vertraging', Math.round(s.slow * 100) + '% (' + s.slowDur + 's)']);
    if (s.poison) out.push(['Vergif', s.poison + '/s']);
    if (s.chain) out.push(['Overspringen', s.chain + '×']);
    if (s.multi) out.push(['Doelen', s.multi]);
    if (s.crit) out.push(['Kritiek', Math.round(s.crit * 100) + '% ×' + s.critMult]);
    if (s.stun) out.push(['Verdoven', s.stun + 's' + (s.stunChance < 1 ? ' (' + Math.round(s.stunChance * 100) + '%)' : '')]);
    if (s.pierce) out.push(['Pantser', 'negeert']);
    if (s.ground) out.push(['Doel', 'alleen grond']);
    if (s.airMult) out.push(['Vliegers', '×' + s.airMult]);
    if (s.aura) out.push(['Aura', '+' + Math.round(s.aura * 100) + '% snelheid']);
    if (s.income) out.push(['Inkomen', '+' + s.income + ' per golf']);
    if (s.wall && !s.aura && !s.income) out.push(['Functie', 'muur']);
    return '<div class="stats">' + out.map(([a, b]) => '<span>' + a + '</span><span>' + b + '</span>').join('') + '</div>';
  }

  function sideHtml() {
    const p = me(); if (!p) return '<div class="sec">Toeschouwer</div>';
    const m = game.mode;
    let h = '';
    // golf-knop
    if (game.phase === 'prep') {
      h += '<button class="primary" data-act="ready" style="width:100%;padding:10px">' + (p.ready ? '✔ Wachten op anderen…' : '▶ Start golf ' + (game.wave + 1) + ' nu') + ' (' + Math.ceil(game.timer) + 's) <kbd>spatie</kbd></button>';
    }
    // spelers
    if (game.players.length > 1) {
      h += '<div class="sec"><h3>Spelers</h3><div class="plist">' + game.players.map((o) => '<div class="p"><span><span class="dot" style="background:' + o.color + '"></span>' + esc(o.name) + (o.id === myId ? ' (jij)' : '') + '</span><span>' +
        (o.out ? '✖' : (m.lanes ? '❤' + o.lives + ' ' : '') + '💰' + Math.floor(o.gold) + (o.ready ? ' ✔' : '')) + '</span></div>').join('') + '</div></div>';
    }
    // Gem TD
    if (m.gems) {
      h += '<div class="sec"><h3>💎 Edelstenen</h3>';
      if (game.phase === 'gems') {
        if (p.gemsLeft > 0) h += '<p>Klik op het veld om een edelsteen te plaatsen. Nog <b>' + p.gemsLeft + '</b> te gaan.</p>';
        else if (!p.ready) h += '<p><b>Kies welke steen je houdt.</b> Klik op een knipperende steen. De rest wordt rots.</p>';
        else h += '<p class="dim">Klaar! Wachten op andere spelers…</p>';
      } else h += '<p class="dim">Golf bezig. Na de golf plaats je weer 5 stenen.</p>';
      const nxt = TD.GEM_CHANCE_COST[p.chance];
      h += '<div class="btnrow"><button data-act="chance"' + (nxt === undefined ? ' disabled' : '') + '>🍀 Kans ' + p.chance + '/5' + (nxt !== undefined ? ' → ' + nxt + 'g' : ' (max)') + '</button></div>';
      h += '<p class="dim" style="font-size:12px;margin:6px 0 0">Hogere kans = vaker betere kwaliteit. Twee gelijke stenen (soort + kwaliteit) kun je samenvoegen tot een betere.</p></div>';
    }
    // Element TD
    if (m.elements) {
      h += '<div class="sec"><h3>Elementen</h3><div class="row" style="gap:6px;margin-bottom:6px">' +
        (TD.ELEMS.filter((e) => p.elems[e]).map((e) => '<span class="pchip" style="border-color:' + TD.ELEM_INFO[e].color + '">' + TD.ELEM_INFO[e].icon + ' ' + p.elems[e] + '</span>').join('') || '<span class="dim">nog geen</span>') + '</div>';
      if (game.waveElem || game.phase === 'prep') {
        const next = TD.waveDef(game.phase === 'prep' ? game.wave + 1 : game.wave, 1, 'element').elem;
        const strong = Object.keys(TD.ELEM_STRONG).find((k) => TD.ELEM_STRONG[k] === next);
        h += '<p style="font-size:13px;margin:4px 0">' + (game.phase === 'prep' ? 'Volgende' : 'Deze') + ' golf: ' + TD.ELEM_INFO[next].icon + ' <b>' + TD.ELEM_INFO[next].name + '</b> — zwak tegen ' + TD.ELEM_INFO[strong].icon + ' ' + TD.ELEM_INFO[strong].name + '</p>';
      }
      if (p.picks > 0) {
        h += '<p><b>Kies een element (' + p.picks + ')</b></p><div class="elems">' + TD.ELEMS.map((e) => '<button data-act="pick" data-e="' + e + '" style="border-color:' + TD.ELEM_INFO[e].color + '">' + TD.ELEM_INFO[e].icon + ' ' + TD.ELEM_INFO[e].name + '</button>').join('') + '</div>';
      } else h += '<p class="dim" style="font-size:12px;margin:0">Elke 3 golven krijg je een nieuw element. Twee verschillende = duo-torens.</p>';
      h += '</div>';
    }
    // bouwen
    buildList = availableBuilds(p);
    if (buildList.length) {
      h += '<div class="sec"><h3>Bouwen</h3><div class="builds">' + buildList.map((k, i) => {
        const d = TD.TOWERS[k], c = d.levels[0].cost;
        const lock = d.elems && d.elems.some((e) => !(p.elems[e] >= 1));
        return '<button class="bbtn' + (sel.build === k ? ' sel' : '') + (lock || p.gold < c ? ' lock' : '') + '" data-act="bsel" data-kind="' + k + '" title="' + esc(d.name + ' — ' + d.desc) + '">' +
          (i < 9 ? '<span class="hk">' + (i + 1) + '</span>' : '') + '<canvas width="92" height="92" data-icon="' + k + '" data-lvl="1"></canvas>' + esc(/^(e_|d_|el_)/.test(k) ? d.name.replace(/toren$/, '') : d.name) + '<span class="c">' + c + '</span></button>';
      }).join('') + '</div>';
      if (sel.build) { const d = TD.TOWERS[sel.build]; h += '<p style="font-size:12px;margin:8px 0 0"><b>' + esc(d.name) + '</b> — ' + esc(d.desc) + '</p>' + statLine(d.levels[0]); }
      h += '</div>';
    }
    // selectie
    const t = sel.tower && game.towers.find((o) => o.id === sel.tower);
    if (t) {
      const d = TD.TOWERS[t.kind], s = d.levels[t.lvl - 1], nx = d.levels[t.lvl];
      const mine = t.owner === p.id;
      const owner = game.players.find((o) => o.id === t.owner);
      h += '<div class="sec"><div class="info-head"><canvas width="128" height="128" data-icon="' + t.kind + '" data-lvl="' + t.lvl + '"></canvas><div><b>' + esc(d.name) + '</b><br><span class="dim">' +
        (d.gem ? TD.GEM_QUAL[t.lvl - 1] : 'Niveau ' + t.lvl + '/' + d.levels.length) + '</span>' + (owner && game.players.length > 1 ? '<br><span class="dim">van ' + esc(owner.name) + '</span>' : '') + '</div></div>' + statLine(s);
      if (mine) {
        if (t.pending) {
          const same = game.towers.filter((o) => o !== t && o.pending && o.owner === p.id && o.kind === t.kind && o.lvl === t.lvl).length;
          h += '<div class="btnrow"><button class="primary" data-act="keep"' + (p.gemsLeft > 0 ? ' disabled' : '') + '>✔ Houden</button>' +
            (same ? '<button data-act="combine"' + (p.gemsLeft > 0 ? ' disabled' : '') + '>✨ Combineer (+' + (same >= 3 ? 2 : 1) + ')</button>' : '') + '</div>';
          if (p.gemsLeft > 0) h += '<p class="dim" style="font-size:12px">Plaats eerst al je stenen.</p>';
        } else if (d.gem) {
          const twin = game.towers.some((o) => o !== t && !o.pending && o.owner === p.id && o.kind === t.kind && o.lvl === t.lvl);
          h += '<div class="btnrow"><button data-act="merge"' + (twin && t.lvl < 5 ? '' : ' disabled') + '>✨ Samenvoegen met tweede ' + esc(d.name) + '</button></div>';
        } else {
          let req = '';
          if (nx && d.elems) req = d.elems.filter((e) => (p.elems[e] || 0) < t.lvl + 1).map((e) => TD.ELEM_INFO[e].icon).join('');
          h += '<div class="btnrow">' + (nx ? '<button class="primary" data-act="upgrade"' + (p.gold < nx.cost || req ? ' disabled' : '') + '>⬆ Upgrade ' + nx.cost + (req ? ' (nodig: ' + req + ')' : '') + ' <kbd>U</kbd></button>' : '<button disabled>Max niveau</button>') +
            '<button class="danger" data-act="sell">Verkoop ' + Math.floor(t.spent * 0.7) + '</button></div>';
          if (nx) h += '<p class="dim" style="font-size:12px;margin:6px 0 0">Volgend niveau:</p>' + statLine(nx);
        }
      }
      h += '</div>';
    }
    // held
    const hero = myHero();
    if (hero) {
      const H = TD.HEROES[hero.type];
      const hp = hhp(hero);
      h += '<div class="sec"><h3>Held</h3><div class="info-head"><canvas width="128" height="128" data-icon="h_' + hero.type + '" data-lvl="' + hero.lvl + '"></canvas><div><b>' + H.icon + ' ' + H.name + '</b> niv ' + hero.lvl +
        '<div class="hero-bar" style="width:150px"><div style="width:' + Math.round(hp * 100) + '%;background:#5be37a"></div></div>' +
        '<div class="hero-bar" style="width:150px;height:5px"><div style="width:' + (hero.lvl >= TD.HERO_MAX_LVL ? 100 : Math.round((hero.xp / (hero.lvl * 40)) * 100)) + '%;background:#7dc4ff"></div></div>' +
        (hero.dead ? '<span class="dim">Uitgeschakeld… terug over ' + Math.ceil(hero.rt || 0) + 's</span>' : '') + '</div></div>' +
        '<div class="btnrow" style="margin-top:6px"><button data-act="ability"' + (hero.dead || hero.acd > 0 ? ' disabled' : '') + ' title="' + esc(H.ability.desc) + '">✦ ' + H.ability.name + (hero.acd > 0 ? ' (' + Math.ceil(hero.acd) + 's)' : '') + ' <kbd>Q</kbd></button>' +
        '<button data-act="herosel"' + (sel.hero ? ' class="primary"' : '') + '>🚶 Verplaats <kbd>H</kbd></button></div>' +
        '<p class="dim" style="font-size:12px;margin:6px 0 0">Rechtsklik op het veld = held lopen. ' + H.desc + '</p></div>';
    }
    // Line Wars
    if (m.lanes) {
      h += '<div class="sec"><h3>⚔️ Stuur vijanden</h3><p style="font-size:13px;margin:0 0 6px">Inkomen per golf: <b class="gold">+' + p.income + '</b></p><div class="elems">' +
        TD.SENDS.map((s) => '<button data-act="send" data-id="' + s.id + '"' + (p.gold < s.cost || game.players.length < 2 ? ' disabled' : '') + ' title="+' + s.income + ' inkomen">' + s.name + '<br><span class="gold">' + s.cost + '</span> <span class="dim">+' + s.income + '</span></button>').join('') + '</div>' +
        (game.players.length < 2 ? '<p class="dim" style="font-size:12px">Solo: de computer stuurt vijanden naar jou. Overleef zo lang mogelijk!</p>' : '') + '</div>';
    }
    h += '<div class="sec helpkeys"><kbd>1-9</kbd> toren kiezen · klik = bouwen · <kbd>Esc</kbd> stoppen · <kbd>U</kbd> upgrade · <kbd>S</kbd> verkopen · rechtsklik = held lopen · <kbd>Q</kbd> vaardigheid' + (role === 'solo' ? ' · <kbd>P</kbd> pauze · <kbd>F</kbd> snelheid' : '') +
      '<br><a href="editor.html" target="_blank">🎨 Upgrade-studio openen</a> (nieuw tabblad — je ziet veranderingen hier meteen)</div>';
    return h;
  }

  function sideSignature() {
    const p = me(), hero = myHero();
    const t = sel.tower && game.towers.find((o) => o.id === sel.tower);
    return JSON.stringify([
      p && [Math.floor(p.gold), p.ready, p.picks, p.elems, p.gemsLeft, p.chance, p.income, p.lives, p.out],
      game.phase, game.wave, game.phase === 'prep' ? Math.ceil(game.timer) : 0, game.waveElem,
      game.players.map((o) => [o.ready, Math.floor(o.gold / 10), o.out, o.lives]),
      sel, t && [t.lvl, t.pending, t.kind], t && game.towers.filter((o) => o.owner === t.owner && o.kind === t.kind).map((o) => o.lvl + (o.pending ? 'p' : '')).join(),
      hero && [hero.lvl, Math.round(hhp(hero) * 20), Math.floor(hero.xp / 5), hero.dead, Math.ceil(hero.acd || 0), Math.ceil(hero.rt || 0)],
    ]);
  }

  function updateSide() {
    const sig = sideSignature();
    if (sig === sideSig) return;
    sideSig = sig;
    const side = $('#side');
    const scroll = side.scrollTop;
    side.innerHTML = sideHtml();
    side.scrollTop = scroll;
    side.querySelectorAll('canvas[data-icon]').forEach((c) => Looks.icon(c, c.dataset.icon, +c.dataset.lvl));
  }

  $('#side').addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-act]'); if (!b || b.disabled) return;
    const a = b.dataset.act;
    Sound.init();
    if (a === 'bsel') { const k = b.dataset.kind; sel.build = sel.build === k ? null : k; sel.tower = null; sel.hero = false; }
    else if (a === 'ready') act({ k: 'ready' });
    else if (a === 'upgrade') act({ k: 'upgrade', id: sel.tower });
    else if (a === 'sell') { act({ k: 'sell', id: sel.tower }); sel.tower = null; }
    else if (a === 'keep') act({ k: 'keep', id: sel.tower, combine: false });
    else if (a === 'combine') act({ k: 'keep', id: sel.tower, combine: true });
    else if (a === 'merge') act({ k: 'merge', id: sel.tower });
    else if (a === 'pick') act({ k: 'pick', e: b.dataset.e });
    else if (a === 'chance') act({ k: 'chance' });
    else if (a === 'send') act({ k: 'send', id: b.dataset.id });
    else if (a === 'ability') act({ k: 'ability' });
    else if (a === 'herosel') { sel.hero = !sel.hero; sel.build = null; }
    sideSig = '';
  });

  function updateTop() {
    const p = me();
    $('#tWave').textContent = '🌊 Golf ' + game.wave + (game.mode.lanes ? '' : '/' + TD.MAX_WAVES);
    $('#tLives').textContent = '❤ ' + (game.mode.lanes ? (p ? p.lives : 0) : game.lives);
    $('#tGold').textContent = '💰 ' + (p ? Math.floor(p.gold) : 0);
    let ph = '';
    if (game.phase === 'prep') ph = '⏳ ' + Math.ceil(game.timer) + 's';
    else if (game.phase === 'gems') ph = '💎 Stenen plaatsen';
    else ph = '⚔ ' + game.creeps.length + ' vijanden';
    if (game.tide) ph += game.tide === 'vloed' ? ' · 🌊 VLOED' : ' · 🏖 EB';
    if (game.waveElem && game.phase === 'wave') ph += ' · ' + TD.ELEM_INFO[game.waveElem].icon;
    if (paused) ph = '⏸ PAUZE';
    $('#tPhase').textContent = ph;
    $('#tMsg').textContent = game.msg || '';
  }

  function checkOver() {
    if (!game.over || overShown) return;
    overShown = true;
    let title, sub;
    if (game.mode.lanes && game.players.length > 1) {
      const w = game.players.find((o) => o.id === game.win);
      title = game.win === myId ? '🏆 Jij wint!' : '💀 ' + (w ? esc(w.name) + ' wint' : 'Afgelopen');
      sub = 'Na ' + game.wave + ' golven';
    } else if (game.win) { title = '🏆 Gewonnen!'; sub = 'Alle ' + TD.MAX_WAVES + ' golven verslagen in ' + game.mode.name; }
    else { title = '💀 Verloren'; sub = 'Je haalde golf ' + game.wave + ' in ' + game.mode.name; }
    const canRestart = role === 'solo' || role === 'host';
    $('#overlayCard').innerHTML = '<h1>' + title + '</h1><p>' + sub + '</p><div class="row" style="justify-content:center">' +
      (canRestart ? '<button class="primary" id="bAgain">↻ Nog een keer</button>' : '<span class="dim">Wacht op de host…</span>') + '<button id="bOverMenu">Menu</button></div>';
    $('#overlay').classList.remove('hidden');
    if (canRestart) $('#bAgain').onclick = () => {
      const players = role === 'host' ? game.cfg.players.filter((o) => o.id === 'host' || Net.connById(o.id)) : game.cfg.players;
      const cfg = { mode: game.cfg.mode, map: game.cfg.map, players };
      if (role === 'host') Net.broadcast({ t: 'start', cfg });
      startGame(cfg, role);
    };
    $('#bOverMenu').onclick = backToMenu;
    Sound.play(game.win === true || game.win === myId ? 'up' : 'leak');
  }

  // =====================================================================
  // HOOFDLUS
  // =====================================================================
  let last = performance.now(), snapT = 0, sideT = 0, menuT = 0;
  function loop(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    const t = now / 1000;
    if (game) {
      if ((role === 'solo' || role === 'host') && !paused) {
        let rem = Math.min(0.05, dt) * speed;
        while (rem > 1e-6) { const s = Math.min(rem, 1 / 30); game.update(s); rem -= s; }
        if (role === 'host') { snapT += dt; if (snapT >= 0.1) { snapT = 0; Net.broadcast({ t: 'snap', s: game.snapshot() }); } }
      }
      takeFx(t);
      render(t, dt);
      sideT += dt;
      if (sideT > 0.2) { sideT = 0; updateSide(); updateTop(); }
      checkOver();
    } else if (!$('#menu').classList.contains('hidden')) {
      menuT += dt;
      if (menuT > 0.05) {
        menuT = 0;
        document.querySelectorAll('#heroes canvas').forEach((c) => {
          const ctx2 = c.getContext('2d'); ctx2.clearRect(0, 0, c.width, c.height);
          Looks.draw(ctx2, c.dataset.k, 7, c.width / 2, c.height * 0.58, c.width * 0.8, { t, ang: 0, moving: c.closest('.sel') !== null });
        });
      }
    }
    requestAnimationFrame(loop);
  }

  Looks.load();
  Looks.loadFile().then(() => { renderModes(); renderHeroes(); });
  renderModes(); renderHeroes();
  requestAnimationFrame(loop);
  window.addEventListener('storage', (e) => { if (e.key && e.key.startsWith('towerdefends_looks')) { Looks.load(); sideSig = ''; } });
})();
