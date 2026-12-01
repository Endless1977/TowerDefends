// TowerDefends — uiterlijk van torens, helden en vijanden.
// Elk "ding" heeft per niveau een look-object. De standaard wordt hier gegenereerd;
// aanpassingen uit looks.json (repo) en uit de Upgrade-studio (localStorage) gaan eroverheen.
(function (root) {
  const TD = root.TD;
  const STORAGE = 'towerdefends_looks_v1';

  // ---------- kleurhulpjes ----------
  function hex2rgb(h) {
    h = (h || '#888888').replace('#', '');
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    const n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgb2hex(r, g, b) { return '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join(''); }
  function shade(h, amt) { // amt -1..1
    const [r, g, b] = hex2rgb(h);
    const t = amt < 0 ? 0 : 255, p = Math.abs(amt);
    return rgb2hex(r + (t - r) * p, g + (t - g) * p, b + (t - b) * p);
  }
  function rgba(h, a) { const [r, g, b] = hex2rgb(h); return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')'; }

  // ---------- schema's (gebruikt door de Upgrade-studio) ----------
  const SCHEMA = {
    tower: [
      { k: 'base', label: 'Voet', type: 'select', opts: ['circle', 'square', 'hex', 'oct', 'diamond', 'star', 'none'] },
      { k: 'baseColor', label: 'Kleur voet', type: 'color' },
      { k: 'trim', label: 'Rand', type: 'color' },
      { k: 'top', label: 'Bovenkant', type: 'select', opts: ['turret', 'cannon', 'bow', 'orb', 'crystal', 'gem', 'mine', 'spire', 'vortex', 'tentacles', 'coral', 'dish', 'none'] },
      { k: 'topColor', label: 'Kleur boven', type: 'color' },
      { k: 'accent', label: 'Accent', type: 'color' },
      { k: 'barrels', label: 'Lopen / delen', type: 'range', min: 0, max: 5, step: 1 },
      { k: 'scale', label: 'Grootte', type: 'range', min: 0.5, max: 1.4, step: 0.02 },
      { k: 'spikes', label: 'Pinnen', type: 'range', min: 0, max: 12, step: 1 },
      { k: 'rings', label: 'Ringen', type: 'range', min: 0, max: 3, step: 1 },
      { k: 'glow', label: 'Gloed', type: 'color' },
      { k: 'glowSize', label: 'Gloed sterkte', type: 'range', min: 0, max: 1, step: 0.05 },
      { k: 'anim', label: 'Animatie', type: 'select', opts: ['none', 'spin', 'pulse', 'bob'] },
      { k: 'emblem', label: 'Embleem (tekst/emoji)', type: 'text' },
      { k: 'img', label: 'Eigen afbeelding (PNG)', type: 'image' },
    ],
    hero: [
      { k: 'body', label: 'Lichaam / harnas', type: 'color' },
      { k: 'skin', label: 'Huid', type: 'color' },
      { k: 'head', label: 'Hoofddeksel', type: 'select', opts: ['helm', 'hood', 'hat', 'crown', 'cap', 'horns', 'bare'] },
      { k: 'headColor', label: 'Kleur hoofd', type: 'color' },
      { k: 'weapon', label: 'Wapen', type: 'select', opts: ['sword', 'axe', 'spear', 'hammer', 'bow', 'staff', 'wrench', 'none'] },
      { k: 'weaponColor', label: 'Kleur wapen', type: 'color' },
      { k: 'cape', label: 'Cape', type: 'color' },
      { k: 'capeOn', label: 'Cape aan', type: 'check' },
      { k: 'shield', label: 'Schild', type: 'check' },
      { k: 'shieldColor', label: 'Kleur schild', type: 'color' },
      { k: 'scale', label: 'Grootte', type: 'range', min: 0.6, max: 1.5, step: 0.02 },
      { k: 'aura', label: 'Aura-ringen', type: 'range', min: 0, max: 3, step: 1 },
      { k: 'glow', label: 'Gloed', type: 'color' },
      { k: 'glowSize', label: 'Gloed sterkte', type: 'range', min: 0, max: 1, step: 0.05 },
      { k: 'emblem', label: 'Embleem op borst', type: 'text' },
      { k: 'img', label: 'Eigen afbeelding (PNG)', type: 'image' },
    ],
    creep: [
      { k: 'shape', label: 'Vorm', type: 'select', opts: ['blob', 'bug', 'orb', 'spiky', 'ship', 'golem', 'bat', 'slime'] },
      { k: 'color', label: 'Kleur', type: 'color' },
      { k: 'accent', label: 'Accent', type: 'color' },
      { k: 'eyes', label: 'Ogen', type: 'range', min: 0, max: 4, step: 1 },
      { k: 'scale', label: 'Grootte', type: 'range', min: 0.4, max: 1.6, step: 0.02 },
      { k: 'glow', label: 'Gloed', type: 'color' },
      { k: 'glowSize', label: 'Gloed sterkte', type: 'range', min: 0, max: 1, step: 0.05 },
      { k: 'img', label: 'Eigen afbeelding (PNG)', type: 'image' },
    ],
  };

  // ---------- standaard looks ----------
  const BARREL_TOPS = { turret: 1, cannon: 1, bow: 1, crystal: 3, tentacles: 3, coral: 3 };
  function towerDefault(key, lvl) {
    const d = TD.TOWERS[key];
    const n = d.levels.length, f = n > 1 ? (lvl - 1) / (n - 1) : 0;
    const top = d.top || 'turret';
    const isGem = !!d.gem, isWall = key === 't_wal';
    const baseShapes = ['circle', 'hex', 'oct', 'star'];
    let barrels = BARREL_TOPS[top] ? Math.min(5, BARREL_TOPS[top] + (top === 'turret' || top === 'cannon' || top === 'bow' ? Math.min(2, lvl - 1) : lvl - 1)) : 0;
    if (key === 'k_pijl') barrels = lvl >= 4 ? 2 : 1;
    return {
      kind: 'tower',
      base: d.base || (isWall ? 'square' : baseShapes[Math.min(baseShapes.length - 1, lvl - 1)]),
      baseColor: isWall ? '#b39b62' : shade(d.color, -0.6),
      trim: isWall ? '#7a6537' : shade(d.color, lvl >= 3 ? 0.1 : -0.25),
      top: isWall ? 'none' : top,
      topColor: d.color,
      accent: d.color2 || shade(d.color, 0.5),
      barrels,
      scale: isGem ? 0.62 + 0.09 * (lvl - 1) : isWall ? 0.95 : 0.8 + 0.16 * f,
      spikes: isWall ? 0 : lvl >= 3 ? 4 + (lvl - 3) * 4 : 0,
      rings: isWall ? 0 : Math.min(3, Math.floor(f * 3)),
      glow: d.color2 || d.color,
      glowSize: isWall ? 0 : Math.min(1, f * 0.8 + (isGem ? 0.15 : 0)),
      anim: top === 'vortex' || top === 'spire' ? 'spin' : top === 'orb' || top === 'gem' ? 'pulse' : 'none',
      emblem: '',
      img: null,
    };
  }

  const HERO_BASE = {
    ridder: { body: '#8fa3bb', skin: '#f2c9a0', head: 'helm', headColor: '#b7c6d8', weapon: 'sword', weaponColor: '#e3e9f2', cape: '#c0392b', capeOn: true, shield: true, shieldColor: '#2d5fa8' },
    boog: { body: '#4e7a3a', skin: '#e8bd94', head: 'hood', headColor: '#2f5a24', weapon: 'bow', weaponColor: '#9a6a3a', cape: '#3b5d2a', capeOn: true, shield: false, shieldColor: '#5a4a2a' },
    magier: { body: '#5b3a9e', skin: '#f0c8a8', head: 'hat', headColor: '#3e2475', weapon: 'staff', weaponColor: '#c99a5a', cape: '#2a1a55', capeOn: true, shield: false, shieldColor: '#5b3a9e' },
    ingenieur: { body: '#d9822b', skin: '#d9a77c', head: 'cap', headColor: '#ffd23f', weapon: 'wrench', weaponColor: '#c9d2dc', cape: '#5a5a66', capeOn: false, shield: false, shieldColor: '#777777' },
  };
  function heroDefault(type, tier) {
    const b = HERO_BASE[type] || HERO_BASE.ridder;
    const L = Object.assign({ kind: 'hero', scale: 0.95 + tier * 0.06, aura: tier - 1, glow: '#ffe27a', glowSize: (tier - 1) * 0.35, emblem: '', img: null }, b);
    if (tier >= 2) { L.capeOn = true; L.weaponColor = shade(b.weaponColor, 0.25); }
    if (tier >= 3) { L.head = type === 'magier' ? 'hat' : 'crown'; L.headColor = type === 'magier' ? '#1c0f40' : '#ffd23f'; L.body = shade(b.body, 0.15); }
    return L;
  }

  const CREEP_BASE = {
    normaal: { shape: 'blob', color: '#6bbf59', accent: '#2e5e24', eyes: 2, scale: 0.55 },
    snel: { shape: 'bug', color: '#f2c94c', accent: '#7a5b00', eyes: 2, scale: 0.48 },
    pantser: { shape: 'golem', color: '#8b939e', accent: '#4a5059', eyes: 1, scale: 0.6 },
    zwerm: { shape: 'bug', color: '#c084fc', accent: '#5b2a8a', eyes: 2, scale: 0.36 },
    vlieger: { shape: 'bat', color: '#e05a5a', accent: '#6a1f1f', eyes: 2, scale: 0.55 },
    baas: { shape: 'spiky', color: '#8e1b2e', accent: '#ffcf3f', eyes: 3, scale: 0.95 },
  };
  function creepDefault(type) {
    return Object.assign({ kind: 'creep', glow: '#ffffff', glowSize: type === 'baas' ? 0.5 : 0, img: null }, CREEP_BASE[type] || CREEP_BASE.normaal);
  }

  // ---------- entiteiten-lijst ----------
  function entities() {
    const list = [];
    const grp = (g, keys) => keys.forEach((k) => {
      const d = TD.TOWERS[k];
      list.push({ key: k, kind: 'tower', group: g, name: d.name, icon: d.icon,
        levels: d.gem ? TD.GEM_QUAL.slice() : d.levels.map((_, i) => 'Niveau ' + (i + 1)) });
    });
    const keys = Object.keys(TD.TOWERS);
    grp('Klassiek', keys.filter((k) => k.startsWith('k_')));
    grp('Tidal TD', keys.filter((k) => k.startsWith('t_')));
    grp('Element TD', keys.filter((k) => k === 'el_basis' || k.startsWith('e_')));
    grp('Element duo', keys.filter((k) => k.startsWith('d_')));
    grp('Gem TD', keys.filter((k) => k.startsWith('g_')));
    Object.keys(TD.HEROES).forEach((h) => list.push({ key: 'h_' + h, kind: 'hero', group: 'Helden', name: TD.HEROES[h].name, icon: TD.HEROES[h].icon, levels: ['Niveau 1-3', 'Niveau 4-6', 'Niveau 7-10'] }));
    Object.keys(TD.CREEPS).forEach((c) => list.push({ key: 'c_' + c, kind: 'creep', group: 'Vijanden', name: TD.CREEPS[c].name, icon: '👾', levels: ['Standaard'] }));
    return list;
  }

  function defaultLook(key, lvl) {
    if (key.startsWith('h_')) return heroDefault(key.slice(2), lvl);
    if (key.startsWith('c_')) return creepDefault(key.slice(2));
    if (TD.TOWERS[key]) return towerDefault(key, lvl);
    return creepDefault('normaal');
  }

  const Looks = {
    SCHEMA, shade, rgba,
    overrides: {},
    fileOverrides: {},
    entities,
    defaultLook,
    heroTier(lvl) { return lvl <= 3 ? 1 : lvl <= 6 ? 2 : 3; },
    load() {
      try { this.overrides = JSON.parse(localStorage.getItem(STORAGE) || '{}') || {}; } catch (e) { this.overrides = {}; }
    },
    save() {
      try { localStorage.setItem(STORAGE, JSON.stringify(this.overrides)); return true; } catch (e) { return false; }
    },
    async loadFile(url) {
      try {
        const r = await fetch(url || 'looks.json', { cache: 'no-cache' });
        if (r.ok) this.fileOverrides = await r.json();
      } catch (e) { /* geen looks.json: prima */ }
    },
    get(key, lvl) {
      lvl = lvl || 1;
      const f = this.fileOverrides[key] && this.fileOverrides[key][lvl];
      const o = this.overrides[key] && this.overrides[key][lvl];
      return Object.assign(defaultLook(key, lvl), f || {}, o || {});
    },
    set(key, lvl, look) {
      (this.overrides[key] = this.overrides[key] || {})[lvl] = look;
      return this.save();
    },
    reset(key, lvl) {
      if (!this.overrides[key]) return;
      if (lvl) delete this.overrides[key][lvl]; else delete this.overrides[key];
      this.save();
    },
    exportAll() {
      const out = JSON.parse(JSON.stringify(this.fileOverrides));
      Object.keys(this.overrides).forEach((k) => { out[k] = Object.assign(out[k] || {}, this.overrides[k]); });
      return out;
    },
    isCustom(key) { return !!((this.overrides[key] && Object.keys(this.overrides[key]).length) || this.fileOverrides[key]); },
  };

  // ---------- afbeeldingen ----------
  const imgCache = new Map();
  function getImg(src) {
    let im = imgCache.get(src);
    if (!im) { im = new Image(); im.src = src; imgCache.set(src, im); }
    return im.complete && im.naturalWidth ? im : null;
  }

  // ---------- tekenen ----------
  function poly(ctx, n, r, rot) {
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const a = rot + (i / n) * Math.PI * 2;
      ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
  }
  function star(ctx, n, r1, r2, rot) {
    ctx.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const a = rot + (i / (n * 2)) * Math.PI * 2, r = i % 2 ? r2 : r1;
      ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function glowDisc(ctx, color, r, a) {
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, rgba(color, a)); g.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
  }

  function drawTower(ctx, L, x, y, s, o) {
    const S = s * L.scale, t = o.t || 0;
    const pulse = L.anim === 'pulse' ? 1 + Math.sin(t * 4) * 0.06 : 1;
    const bob = L.anim === 'bob' ? Math.sin(t * 3) * S * 0.04 : 0;
    ctx.save();
    ctx.translate(x, y);
    if (L.glowSize > 0) glowDisc(ctx, L.glow, S * (0.55 + L.glowSize * 0.55), 0.25 + L.glowSize * 0.35 + Math.sin(t * 3) * 0.05);
    for (let i = 0; i < (L.rings | 0); i++) {
      ctx.strokeStyle = rgba(L.accent, 0.5 - i * 0.12);
      ctx.lineWidth = Math.max(1, S * 0.025);
      ctx.beginPath(); ctx.arc(0, 0, S * (0.5 + i * 0.07), t * (i % 2 ? -0.8 : 0.8), t * (i % 2 ? -0.8 : 0.8) + Math.PI * 1.6); ctx.stroke();
    }
    const im = L.img && getImg(L.img);
    if (im) {
      const w = S * 1.0, h = w * (im.naturalHeight / im.naturalWidth);
      ctx.drawImage(im, -w / 2, -h / 2 + bob, w, h);
      ctx.restore();
      return;
    }
    // pinnen
    if (L.spikes > 0) {
      ctx.fillStyle = L.trim;
      star(ctx, L.spikes | 0, S * 0.56, S * 0.4, t * (L.anim === 'spin' ? 0.3 : 0));
      ctx.fill();
    }
    // voet
    const R = S * 0.44;
    ctx.fillStyle = L.baseColor; ctx.strokeStyle = L.trim; ctx.lineWidth = Math.max(1, S * 0.06);
    switch (L.base) {
      case 'square': roundRect(ctx, -R, -R, R * 2, R * 2, R * 0.2); break;
      case 'hex': poly(ctx, 6, R * 1.05, Math.PI / 6); break;
      case 'oct': poly(ctx, 8, R * 1.05, Math.PI / 8); break;
      case 'diamond': poly(ctx, 4, R * 1.1, 0); break;
      case 'star': star(ctx, 6, R * 1.12, R * 0.82, 0); break;
      case 'none': ctx.beginPath(); break;
      default: ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2);
    }
    if (L.base !== 'none') {
      ctx.fill(); ctx.stroke();
      // binnenrand
      ctx.strokeStyle = rgba('#ffffff', 0.08); ctx.lineWidth = Math.max(1, S * 0.03);
      ctx.beginPath(); ctx.arc(0, 0, R * 0.72, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.translate(0, bob);
    const ang = o.ang !== undefined ? o.ang : -Math.PI / 2;
    const kick = o.fire ? Math.max(0, 1 - o.fire * 8) * S * 0.08 : 0;
    drawTop(ctx, L, S * pulse, t, ang, kick);
    if (L.emblem) {
      ctx.font = 'bold ' + Math.round(S * 0.3) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff'; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = S * 0.04;
      ctx.strokeText(L.emblem, 0, S * 0.02); ctx.fillText(L.emblem, 0, S * 0.02);
    }
    ctx.restore();
  }

  function drawTop(ctx, L, S, t, ang, kick) {
    const n = Math.max(0, L.barrels | 0);
    const lw = Math.max(1, S * 0.035);
    ctx.lineJoin = 'round';
    switch (L.top) {
      case 'turret':
      case 'cannon': {
        const big = L.top === 'cannon';
        ctx.save(); ctx.rotate(ang);
        const bw = S * (big ? 0.15 : 0.085), bl = S * (big ? 0.38 : 0.44);
        for (let i = 0; i < Math.max(1, n); i++) {
          const off = (i - (Math.max(1, n) - 1) / 2) * bw * 1.25;
          ctx.fillStyle = L.accent; ctx.strokeStyle = shade(L.accent, -0.5); ctx.lineWidth = lw;
          roundRect(ctx, S * 0.05 - kick, off - bw / 2, bl, bw, bw * 0.3); ctx.fill(); ctx.stroke();
          if (big) { ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(S * 0.05 + bl - kick, off, bw * 0.32, 0, Math.PI * 2); ctx.fill(); }
        }
        ctx.fillStyle = L.topColor; ctx.strokeStyle = shade(L.topColor, -0.5);
        ctx.beginPath(); ctx.arc(0, 0, S * (big ? 0.26 : 0.22), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = rgba('#ffffff', 0.25); ctx.beginPath(); ctx.arc(-S * 0.06, -S * 0.06, S * 0.08, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        break;
      }
      case 'bow': {
        ctx.save(); ctx.rotate(ang);
        ctx.fillStyle = L.topColor; ctx.strokeStyle = shade(L.topColor, -0.5); ctx.lineWidth = lw;
        ctx.beginPath(); ctx.arc(0, 0, S * 0.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        const k = Math.max(1, n);
        for (let i = 0; i < k; i++) {
          const off = (i - (k - 1) / 2) * S * 0.16;
          ctx.strokeStyle = L.accent; ctx.lineWidth = S * 0.05;
          ctx.beginPath(); ctx.arc(S * 0.02 + off * 0.2, off, S * 0.28, -1.1, 1.1); ctx.stroke();
          ctx.strokeStyle = '#eee'; ctx.lineWidth = Math.max(1, S * 0.015);
          const bx = S * 0.02 + Math.cos(1.1) * S * 0.28, by = Math.sin(1.1) * S * 0.28;
          ctx.beginPath(); ctx.moveTo(bx, off - by); ctx.lineTo(-kick * 2, off); ctx.lineTo(bx, off + by); ctx.stroke();
          ctx.strokeStyle = '#d9c08a'; ctx.lineWidth = Math.max(1, S * 0.03);
          ctx.beginPath(); ctx.moveTo(-kick * 2, off); ctx.lineTo(S * 0.42, off); ctx.stroke();
          ctx.fillStyle = '#ddd'; ctx.beginPath(); ctx.moveTo(S * 0.48, off); ctx.lineTo(S * 0.4, off - S * 0.04); ctx.lineTo(S * 0.4, off + S * 0.04); ctx.fill();
        }
        ctx.restore();
        break;
      }
      case 'orb': {
        ctx.fillStyle = shade(L.topColor, -0.55);
        poly(ctx, 4, S * 0.26, Math.PI / 4); ctx.fill();
        glowDisc(ctx, L.accent, S * 0.42, 0.45);
        const g = ctx.createRadialGradient(-S * 0.06, -S * 0.08, S * 0.02, 0, 0, S * 0.24);
        g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, L.topColor); g.addColorStop(1, shade(L.accent, -0.3));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, S * 0.22, 0, Math.PI * 2); ctx.fill();
        for (let i = 0; i < n; i++) {
          const a = t * 2 + (i / Math.max(1, n)) * Math.PI * 2;
          ctx.fillStyle = L.accent; ctx.beginPath(); ctx.arc(Math.cos(a) * S * 0.34, Math.sin(a) * S * 0.34, S * 0.05, 0, Math.PI * 2); ctx.fill();
        }
        break;
      }
      case 'crystal': {
        const k = Math.max(1, n);
        for (let i = 0; i < k; i++) {
          const a = -Math.PI / 2 + (i - (k - 1) / 2) * 0.55;
          const h = S * (i === Math.floor(k / 2) ? 0.5 : 0.38);
          ctx.save(); ctx.rotate(a + Math.PI / 2);
          ctx.fillStyle = i % 2 ? L.topColor : shade(L.topColor, 0.35);
          ctx.strokeStyle = shade(L.topColor, -0.4); ctx.lineWidth = lw;
          ctx.beginPath(); ctx.moveTo(0, -h); ctx.lineTo(S * 0.09, -h * 0.35); ctx.lineTo(0, S * 0.08); ctx.lineTo(-S * 0.09, -h * 0.35); ctx.closePath();
          ctx.fill(); ctx.stroke(); ctx.restore();
        }
        break;
      }
      case 'gem': {
        const r = S * 0.3;
        const g = ctx.createLinearGradient(-r, -r, r, r);
        g.addColorStop(0, shade(L.topColor, 0.6)); g.addColorStop(0.5, L.topColor); g.addColorStop(1, shade(L.topColor, -0.45));
        ctx.fillStyle = g; ctx.strokeStyle = shade(L.topColor, -0.6); ctx.lineWidth = lw;
        poly(ctx, 8, r, Math.PI / 8); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = rgba('#ffffff', 0.45); ctx.lineWidth = Math.max(1, S * 0.02);
        poly(ctx, 8, r * 0.55, Math.PI / 8); ctx.stroke();
        for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + (i / 8) * Math.PI * 2; ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55); ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); ctx.stroke(); }
        const sp = (Math.sin(t * 2.5) + 1) / 2;
        ctx.fillStyle = rgba('#ffffff', 0.4 + sp * 0.5);
        ctx.save(); ctx.translate(-r * 0.32, -r * 0.32); star(ctx, 4, S * 0.08 * (0.6 + sp * 0.4), S * 0.02, 0); ctx.fill(); ctx.restore();
        break;
      }
      case 'mine': {
        ctx.fillStyle = shade(L.topColor, -0.45); ctx.strokeStyle = shade(L.topColor, -0.7); ctx.lineWidth = lw;
        ctx.beginPath(); ctx.moveTo(-S * 0.28, S * 0.2); ctx.lineTo(-S * 0.28, -S * 0.05); ctx.arc(0, -S * 0.05, S * 0.28, Math.PI, 0); ctx.lineTo(S * 0.28, S * 0.2); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#120c05'; ctx.beginPath(); ctx.moveTo(-S * 0.13, S * 0.2); ctx.lineTo(-S * 0.13, 0); ctx.arc(0, 0, S * 0.13, Math.PI, 0); ctx.lineTo(S * 0.13, S * 0.2); ctx.fill();
        const k = Math.max(2, n + 2);
        for (let i = 0; i < k; i++) {
          const a = t * 1.5 + i * 2.1;
          ctx.fillStyle = i % 2 ? L.topColor : L.accent;
          ctx.beginPath(); ctx.arc(Math.cos(a) * S * 0.3, S * 0.27 + Math.sin(a * 1.3) * S * 0.03, S * 0.06, 0, Math.PI * 2); ctx.fill();
        }
        break;
      }
      case 'spire': {
        ctx.fillStyle = L.topColor; ctx.strokeStyle = shade(L.topColor, -0.5); ctx.lineWidth = lw;
        ctx.beginPath(); ctx.moveTo(-S * 0.2, S * 0.25); ctx.lineTo(-S * 0.1, -S * 0.3); ctx.lineTo(S * 0.1, -S * 0.3); ctx.lineTo(S * 0.2, S * 0.25); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = L.accent;
        for (let i = 0; i < 2; i++) { const yy = -S * 0.12 + i * S * 0.2; ctx.fillRect(-S * (0.13 + i * 0.03), yy, S * (0.26 + i * 0.06), S * 0.07); }
        ctx.save(); ctx.translate(0, -S * 0.33); ctx.rotate(t * 1.5);
        const g = ctx.createLinearGradient(0, 0, S * 0.9, 0); g.addColorStop(0, rgba(L.glow, 0.7)); g.addColorStop(1, rgba(L.glow, 0));
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(S * 0.9, -S * 0.14); ctx.lineTo(S * 0.9, S * 0.14); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, S * 0.07, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        break;
      }
      case 'vortex': {
        ctx.save(); ctx.rotate(t * 3);
        const k = Math.max(2, n || 3);
        for (let i = 0; i < k; i++) {
          ctx.rotate((Math.PI * 2) / k);
          ctx.strokeStyle = i % 2 ? L.topColor : L.accent; ctx.lineWidth = S * 0.06; ctx.lineCap = 'round';
          ctx.beginPath();
          for (let j = 0; j <= 12; j++) { const a = j * 0.35, r = S * 0.05 + j * S * 0.026; ctx[j ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
          ctx.stroke();
        }
        ctx.restore();
        ctx.fillStyle = shade(L.topColor, -0.5); ctx.beginPath(); ctx.arc(0, 0, S * 0.07, 0, Math.PI * 2); ctx.fill();
        break;
      }
      case 'tentacles': {
        const k = Math.max(1, n);
        ctx.lineCap = 'round';
        for (let i = 0; i < k; i++) {
          const a = (i / k) * Math.PI * 2 + ang;
          ctx.strokeStyle = L.accent; ctx.lineWidth = S * 0.08;
          ctx.beginPath(); ctx.moveTo(0, 0);
          for (let j = 1; j <= 6; j++) {
            const r = j * S * 0.07, w = Math.sin(t * 4 + j * 0.9 + i) * S * 0.06;
            ctx.lineTo(Math.cos(a) * r - Math.sin(a) * w, Math.sin(a) * r + Math.cos(a) * w);
          }
          ctx.stroke();
        }
        ctx.fillStyle = L.topColor; ctx.strokeStyle = shade(L.topColor, -0.5); ctx.lineWidth = lw;
        ctx.beginPath(); ctx.ellipse(0, 0, S * 0.22, S * 0.19, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fff'; [-1, 1].forEach((sd) => { ctx.beginPath(); ctx.arc(sd * S * 0.08, -S * 0.03, S * 0.045, 0, Math.PI * 2); ctx.fill(); });
        ctx.fillStyle = '#000'; [-1, 1].forEach((sd) => { ctx.beginPath(); ctx.arc(sd * S * 0.08 + Math.cos(ang) * S * 0.015, -S * 0.03 + Math.sin(ang) * S * 0.015, S * 0.022, 0, Math.PI * 2); ctx.fill(); });
        break;
      }
      case 'coral': {
        const k = Math.max(1, n);
        ctx.lineCap = 'round';
        for (let i = 0; i < k; i++) {
          const a = -Math.PI / 2 + (i - (k - 1) / 2) * 0.6;
          const sway = Math.sin(t * 2 + i) * 0.08;
          ctx.strokeStyle = i % 2 ? L.accent : L.topColor; ctx.lineWidth = S * 0.07;
          const ex = Math.cos(a + sway) * S * 0.36, ey = Math.sin(a + sway) * S * 0.36 + S * 0.1;
          ctx.beginPath(); ctx.moveTo(0, S * 0.12); ctx.lineTo(ex, ey); ctx.stroke();
          ctx.lineWidth = S * 0.045;
          ctx.beginPath(); ctx.moveTo(ex * 0.6, ey * 0.6 + S * 0.04); ctx.lineTo(ex * 0.6 + S * 0.1, ey * 0.6 - S * 0.1); ctx.stroke();
          ctx.fillStyle = shade(L.accent, 0.4); ctx.beginPath(); ctx.arc(ex, ey, S * 0.05, 0, Math.PI * 2); ctx.fill();
        }
        break;
      }
      case 'dish': {
        ctx.save(); ctx.rotate(ang);
        ctx.fillStyle = L.topColor; ctx.strokeStyle = shade(L.topColor, -0.5); ctx.lineWidth = lw;
        ctx.beginPath(); ctx.ellipse(S * 0.05, 0, S * 0.12, S * 0.3, 0, -Math.PI / 2, Math.PI / 2); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = L.accent; ctx.lineWidth = S * 0.03; ctx.beginPath(); ctx.moveTo(S * 0.05, 0); ctx.lineTo(S * 0.35, 0); ctx.stroke();
        ctx.fillStyle = L.accent; ctx.beginPath(); ctx.arc(S * 0.36, 0, S * 0.05, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        break;
      }
      default: break;
    }
  }

  function drawHero(ctx, L, x, y, s, o) {
    const S = s * L.scale, t = o.t || 0;
    const moving = o.moving ? 1 : 0;
    const bob = Math.sin(t * (moving ? 12 : 3)) * S * (moving ? 0.035 : 0.015);
    const face = o.ang !== undefined && Math.cos(o.ang) < 0 ? -1 : 1;
    const swing = o.fire ? Math.max(0, 1 - o.fire * 5) : 0;
    ctx.save();
    ctx.translate(x, y);
    // schaduw
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(0, S * 0.36, S * 0.26, S * 0.08, 0, 0, Math.PI * 2); ctx.fill();
    if (L.glowSize > 0) glowDisc(ctx, L.glow, S * (0.5 + L.glowSize * 0.4), 0.2 + L.glowSize * 0.3);
    for (let i = 0; i < (L.aura | 0); i++) {
      ctx.strokeStyle = rgba(L.glow, 0.55 - i * 0.15); ctx.lineWidth = Math.max(1, S * 0.025);
      ctx.beginPath(); ctx.ellipse(0, S * 0.34, S * (0.32 + i * 0.09), S * (0.1 + i * 0.03), 0, t * 2 + i, t * 2 + i + Math.PI * 1.5); ctx.stroke();
    }
    const im = L.img && getImg(L.img);
    if (im) {
      const w = S * 0.95, h = w * (im.naturalHeight / im.naturalWidth);
      ctx.save(); ctx.scale(face, 1); ctx.drawImage(im, -w / 2, S * 0.38 - h + bob, w, h); ctx.restore();
      ctx.restore();
      return;
    }
    ctx.translate(0, bob);
    ctx.scale(face, 1);
    const lw = Math.max(1, S * 0.03);
    // cape
    if (L.capeOn) {
      ctx.fillStyle = L.cape; ctx.strokeStyle = shade(L.cape, -0.5); ctx.lineWidth = lw;
      const fl = Math.sin(t * 6) * S * 0.03 * (moving + 0.3);
      ctx.beginPath(); ctx.moveTo(-S * 0.12, -S * 0.08); ctx.lineTo(-S * 0.26 + fl, S * 0.3); ctx.lineTo(S * 0.06, S * 0.3); ctx.lineTo(S * 0.1, -S * 0.08); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    // benen
    const step = moving ? Math.sin(t * 12) * S * 0.05 : 0;
    ctx.fillStyle = shade(L.body, -0.45);
    roundRect(ctx, -S * 0.1 + step, S * 0.14, S * 0.08, S * 0.2, S * 0.03); ctx.fill();
    roundRect(ctx, S * 0.02 - step, S * 0.14, S * 0.08, S * 0.2, S * 0.03); ctx.fill();
    // lijf
    ctx.fillStyle = L.body; ctx.strokeStyle = shade(L.body, -0.5); ctx.lineWidth = lw;
    roundRect(ctx, -S * 0.15, -S * 0.1, S * 0.3, S * 0.3, S * 0.08); ctx.fill(); ctx.stroke();
    ctx.fillStyle = shade(L.body, 0.25); ctx.fillRect(-S * 0.15, S * 0.08, S * 0.3, S * 0.035);
    if (L.emblem) {
      ctx.font = 'bold ' + Math.round(S * 0.13) + 'px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff'; ctx.fillText(L.emblem, 0, S * 0.02);
    }
    // wapen (achterarm)
    drawWeapon(ctx, L, S, swing, t);
    // hoofd
    ctx.fillStyle = L.skin; ctx.strokeStyle = shade(L.skin, -0.45); ctx.lineWidth = lw;
    ctx.beginPath(); ctx.arc(0, -S * 0.22, S * 0.13, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#1b1b22'; ctx.beginPath(); ctx.arc(S * 0.05, -S * 0.23, S * 0.022, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(-S * 0.02, -S * 0.23, S * 0.022, 0, Math.PI * 2); ctx.fill();
    drawHead(ctx, L, S, t);
    // schild
    if (L.shield) {
      ctx.fillStyle = L.shieldColor; ctx.strokeStyle = shade(L.shieldColor, 0.5); ctx.lineWidth = lw * 1.4;
      ctx.beginPath(); ctx.moveTo(S * 0.06, -S * 0.04); ctx.lineTo(S * 0.26, -S * 0.04); ctx.lineTo(S * 0.26, S * 0.1); ctx.quadraticCurveTo(S * 0.16, S * 0.26, S * 0.16, S * 0.26); ctx.quadraticCurveTo(S * 0.06, S * 0.16, S * 0.06, S * 0.1); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = shade(L.shieldColor, 0.5); ctx.beginPath(); ctx.moveTo(S * 0.16, -S * 0.02); ctx.lineTo(S * 0.16, S * 0.2); ctx.moveTo(S * 0.08, S * 0.06); ctx.lineTo(S * 0.24, S * 0.06); ctx.stroke();
    }
    ctx.restore();
  }

  function drawHead(ctx, L, S, t) {
    const c = L.headColor, d = shade(c, -0.45), lw = Math.max(1, S * 0.03);
    ctx.fillStyle = c; ctx.strokeStyle = d; ctx.lineWidth = lw;
    switch (L.head) {
      case 'helm':
        ctx.beginPath(); ctx.arc(0, -S * 0.24, S * 0.145, Math.PI, 0); ctx.lineTo(S * 0.145, -S * 0.19); ctx.lineTo(-S * 0.145, -S * 0.19); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = d; ctx.fillRect(-S * 0.01, -S * 0.36, S * 0.02, S * 0.1);
        ctx.fillStyle = '#c0392b'; ctx.beginPath(); ctx.moveTo(0, -S * 0.39); ctx.quadraticCurveTo(-S * 0.18, -S * 0.42, -S * 0.2, -S * 0.3); ctx.quadraticCurveTo(-S * 0.08, -S * 0.36, 0, -S * 0.36); ctx.fill();
        break;
      case 'hood':
        ctx.beginPath(); ctx.moveTo(-S * 0.17, -S * 0.12); ctx.quadraticCurveTo(-S * 0.18, -S * 0.42, S * 0.02, -S * 0.42); ctx.quadraticCurveTo(S * 0.2, -S * 0.38, S * 0.16, -S * 0.16); ctx.lineTo(S * 0.1, -S * 0.2); ctx.quadraticCurveTo(S * 0.1, -S * 0.34, 0, -S * 0.34); ctx.quadraticCurveTo(-S * 0.1, -S * 0.32, -S * 0.1, -S * 0.15); ctx.closePath(); ctx.fill(); ctx.stroke();
        break;
      case 'hat':
        ctx.beginPath(); ctx.ellipse(0, -S * 0.3, S * 0.22, S * 0.05, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-S * 0.12, -S * 0.31); ctx.lineTo(S * 0.06 + Math.sin(t * 2) * S * 0.02, -S * 0.62); ctx.lineTo(S * 0.12, -S * 0.31); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ffe066';
        ctx.save(); ctx.translate(-S * 0.01, -S * 0.42); star(ctx, 5, S * 0.04, S * 0.017, -Math.PI / 2); ctx.fill(); ctx.restore();
        break;
      case 'crown':
        ctx.beginPath(); ctx.moveTo(-S * 0.13, -S * 0.3); ctx.lineTo(-S * 0.13, -S * 0.42); ctx.lineTo(-S * 0.065, -S * 0.35); ctx.lineTo(0, -S * 0.45); ctx.lineTo(S * 0.065, -S * 0.35); ctx.lineTo(S * 0.13, -S * 0.42); ctx.lineTo(S * 0.13, -S * 0.3); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#e0245e'; ctx.beginPath(); ctx.arc(0, -S * 0.34, S * 0.025, 0, Math.PI * 2); ctx.fill();
        break;
      case 'cap':
        ctx.beginPath(); ctx.arc(0, -S * 0.26, S * 0.135, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillRect(0, -S * 0.27, S * 0.2, S * 0.035);
        ctx.fillStyle = '#7fdcff'; ctx.strokeStyle = '#333';
        ctx.beginPath(); ctx.arc(S * 0.04, -S * 0.3, S * 0.035, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc(-S * 0.04, -S * 0.3, S * 0.035, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        break;
      case 'horns':
        ctx.beginPath(); ctx.arc(0, -S * 0.25, S * 0.14, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#efe6d0';
        [-1, 1].forEach((sd) => { ctx.beginPath(); ctx.moveTo(sd * S * 0.11, -S * 0.3); ctx.quadraticCurveTo(sd * S * 0.3, -S * 0.36, sd * S * 0.22, -S * 0.52); ctx.quadraticCurveTo(sd * S * 0.2, -S * 0.38, sd * S * 0.06, -S * 0.36); ctx.fill(); });
        break;
      default: break;
    }
  }

  function drawWeapon(ctx, L, S, swing, t) {
    if (L.weapon === 'none') return;
    const c = L.weaponColor, lw = Math.max(1, S * 0.03);
    ctx.save();
    ctx.translate(-S * 0.17, S * 0.02);
    ctx.rotate(-0.5 + swing * 1.6);
    ctx.strokeStyle = shade(c, -0.55); ctx.lineWidth = lw; ctx.fillStyle = c;
    switch (L.weapon) {
      case 'sword':
        ctx.fillStyle = '#6b4a2a'; ctx.fillRect(-S * 0.02, -S * 0.02, S * 0.04, S * 0.1);
        ctx.fillStyle = '#d4a017'; ctx.fillRect(-S * 0.07, -S * 0.04, S * 0.14, S * 0.03);
        ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(-S * 0.025, -S * 0.04); ctx.lineTo(-S * 0.025, -S * 0.36); ctx.lineTo(0, -S * 0.42); ctx.lineTo(S * 0.025, -S * 0.36); ctx.lineTo(S * 0.025, -S * 0.04); ctx.closePath(); ctx.fill(); ctx.stroke();
        break;
      case 'axe':
        ctx.fillStyle = '#6b4a2a'; ctx.fillRect(-S * 0.02, -S * 0.36, S * 0.04, S * 0.44);
        ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(S * 0.02, -S * 0.34); ctx.quadraticCurveTo(S * 0.2, -S * 0.36, S * 0.16, -S * 0.2); ctx.lineTo(S * 0.02, -S * 0.24); ctx.closePath(); ctx.fill(); ctx.stroke();
        break;
      case 'spear':
        ctx.fillStyle = '#6b4a2a'; ctx.fillRect(-S * 0.015, -S * 0.46, S * 0.03, S * 0.56);
        ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(0, -S * 0.58); ctx.lineTo(S * 0.05, -S * 0.46); ctx.lineTo(-S * 0.05, -S * 0.46); ctx.closePath(); ctx.fill(); ctx.stroke();
        break;
      case 'hammer':
        ctx.fillStyle = '#6b4a2a'; ctx.fillRect(-S * 0.02, -S * 0.32, S * 0.04, S * 0.4);
        ctx.fillStyle = c; roundRect(ctx, -S * 0.1, -S * 0.42, S * 0.2, S * 0.11, S * 0.02); ctx.fill(); ctx.stroke();
        break;
      case 'bow':
        ctx.rotate(0.5 - swing * 1.6);
        ctx.strokeStyle = c; ctx.lineWidth = S * 0.04;
        ctx.beginPath(); ctx.arc(S * 0.02, -S * 0.08, S * 0.24, -Math.PI / 2 - 1, -Math.PI / 2 + 1); ctx.stroke();
        ctx.strokeStyle = '#eee'; ctx.lineWidth = Math.max(1, S * 0.012);
        ctx.beginPath(); ctx.moveTo(S * 0.02 + Math.cos(-Math.PI / 2 - 1) * S * 0.24, -S * 0.08 + Math.sin(-Math.PI / 2 - 1) * S * 0.24);
        ctx.lineTo(S * 0.02 + Math.cos(-Math.PI / 2 + 1) * S * 0.24, -S * 0.08 + Math.sin(-Math.PI / 2 + 1) * S * 0.24); ctx.stroke();
        break;
      case 'staff':
        ctx.fillStyle = c; ctx.fillRect(-S * 0.02, -S * 0.5, S * 0.04, S * 0.6);
        ctx.save(); ctx.translate(0, -S * 0.54);
        glowDisc(ctx, '#b48cff', S * 0.14, 0.7 + Math.sin(t * 5) * 0.2);
        ctx.fillStyle = '#e6d8ff'; ctx.beginPath(); ctx.arc(0, 0, S * 0.055, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        break;
      case 'wrench':
        ctx.fillStyle = c; roundRect(ctx, -S * 0.025, -S * 0.3, S * 0.05, S * 0.38, S * 0.02); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, -S * 0.33, S * 0.07, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#222'; ctx.fillRect(-S * 0.02, -S * 0.42, S * 0.04, S * 0.08);
        break;
      default: break;
    }
    ctx.restore();
  }

  function drawCreep(ctx, L, x, y, s, o) {
    const S = s * L.scale, t = o.t || 0, ang = o.ang || 0;
    ctx.save();
    ctx.translate(x, y);
    if (L.glowSize > 0) glowDisc(ctx, L.glow, S * (0.5 + L.glowSize * 0.5), 0.2 + L.glowSize * 0.35);
    if (!(L.shape === 'bat' || L.shape === 'ship')) { ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(0, S * 0.32, S * 0.3, S * 0.09, 0, 0, Math.PI * 2); ctx.fill(); }
    const im = L.img && getImg(L.img);
    if (im) {
      const w = S, h = w * (im.naturalHeight / im.naturalWidth);
      ctx.save(); if (Math.cos(ang) < 0) ctx.scale(-1, 1); ctx.drawImage(im, -w / 2, -h / 2, w, h); ctx.restore();
      ctx.restore(); return;
    }
    const c = L.color, a = L.accent, lw = Math.max(1, S * 0.04);
    ctx.fillStyle = c; ctx.strokeStyle = a; ctx.lineWidth = lw;
    let eyeY = -S * 0.05, eyeSp = S * 0.11, eyeR = S * 0.07;
    switch (L.shape) {
      case 'blob': {
        const w = 1 + Math.sin(t * 8) * 0.06;
        ctx.beginPath(); ctx.ellipse(0, 0, S * 0.35 * w, S * 0.32 / w, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        break;
      }
      case 'slime': {
        const w = 1 + Math.sin(t * 6) * 0.1;
        ctx.beginPath(); ctx.moveTo(-S * 0.38 * w, S * 0.22); ctx.quadraticCurveTo(-S * 0.38, -S * 0.36 / w, 0, -S * 0.36 / w); ctx.quadraticCurveTo(S * 0.38, -S * 0.36 / w, S * 0.38 * w, S * 0.22); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = rgba('#ffffff', 0.35); ctx.beginPath(); ctx.ellipse(-S * 0.12, -S * 0.18, S * 0.08, S * 0.05, -0.5, 0, Math.PI * 2); ctx.fill();
        break;
      }
      case 'orb': {
        const g = ctx.createRadialGradient(-S * 0.1, -S * 0.1, S * 0.02, 0, 0, S * 0.34);
        g.addColorStop(0, shade(c, 0.6)); g.addColorStop(1, c);
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, S * 0.32, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        break;
      }
      case 'spiky': {
        ctx.save(); ctx.rotate(t * 0.8);
        ctx.fillStyle = a; star(ctx, 10, S * 0.48, S * 0.34, 0); ctx.fill();
        ctx.restore();
        ctx.fillStyle = c; ctx.strokeStyle = shade(c, -0.5); ctx.beginPath(); ctx.arc(0, 0, S * 0.36, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#2a0a0f'; ctx.beginPath(); ctx.arc(0, S * 0.14, S * 0.14, 0, Math.PI); ctx.fill();
        ctx.fillStyle = '#fff'; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(-S * 0.11 + i * S * 0.075, S * 0.14); ctx.lineTo(-S * 0.08 + i * S * 0.075, S * 0.21); ctx.lineTo(-S * 0.05 + i * S * 0.075, S * 0.14); ctx.fill(); }
        eyeY = -S * 0.08; eyeSp = S * 0.12; eyeR = S * 0.065;
        break;
      }
      case 'golem': {
        ctx.fillStyle = shade(c, -0.25);
        roundRect(ctx, -S * 0.42, -S * 0.12, S * 0.14, S * 0.3, S * 0.05); ctx.fill();
        roundRect(ctx, S * 0.28, -S * 0.12, S * 0.14, S * 0.3, S * 0.05); ctx.fill();
        ctx.fillStyle = c; roundRect(ctx, -S * 0.3, -S * 0.32, S * 0.6, S * 0.6, S * 0.1); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = shade(c, -0.35); ctx.beginPath(); ctx.moveTo(-S * 0.15, -S * 0.3); ctx.lineTo(-S * 0.05, -S * 0.1); ctx.lineTo(-S * 0.18, S * 0.1); ctx.stroke();
        eyeR = S * 0.06; eyeY = -S * 0.12;
        break;
      }
      case 'bug': {
        ctx.save(); ctx.rotate(ang);
        ctx.strokeStyle = a; ctx.lineWidth = Math.max(1, S * 0.04);
        for (let i = -1; i <= 1; i++) for (const sd of [-1, 1]) {
          const wig = Math.sin(t * 20 + i + sd) * S * 0.05;
          ctx.beginPath(); ctx.moveTo(i * S * 0.12, 0); ctx.lineTo(i * S * 0.14 + wig, sd * S * 0.32); ctx.stroke();
        }
        ctx.fillStyle = c; ctx.strokeStyle = a;
        ctx.beginPath(); ctx.ellipse(-S * 0.08, 0, S * 0.24, S * 0.18, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc(S * 0.2, 0, S * 0.13, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.restore();
        ctx.save(); ctx.rotate(ang); ctx.translate(S * 0.22, 0); ctx.rotate(-ang);
        eyeY = 0; eyeSp = S * 0.06; eyeR = S * 0.045;
        drawEyes(ctx, L.eyes, eyeY, eyeSp, eyeR);
        ctx.restore(); ctx.restore(); return;
      }
      case 'bat': {
        const flap = Math.sin(t * 14) * 0.5;
        ctx.fillStyle = a;
        for (const sd of [-1, 1]) {
          ctx.save(); ctx.scale(sd, 1); ctx.rotate(flap * 0.6);
          ctx.beginPath(); ctx.moveTo(S * 0.1, -S * 0.05); ctx.quadraticCurveTo(S * 0.35, -S * 0.4, S * 0.55, -S * 0.1);
          ctx.quadraticCurveTo(S * 0.45, -S * 0.02, S * 0.42, S * 0.1); ctx.quadraticCurveTo(S * 0.3, 0, S * 0.25, S * 0.1); ctx.quadraticCurveTo(S * 0.18, 0, S * 0.1, S * 0.08); ctx.closePath(); ctx.fill();
          ctx.restore();
        }
        ctx.fillStyle = c; ctx.strokeStyle = shade(c, -0.5);
        ctx.beginPath(); ctx.ellipse(0, 0, S * 0.18, S * 0.2, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-S * 0.12, -S * 0.12); ctx.lineTo(-S * 0.09, -S * 0.28); ctx.lineTo(-S * 0.03, -S * 0.16); ctx.moveTo(S * 0.12, -S * 0.12); ctx.lineTo(S * 0.09, -S * 0.28); ctx.lineTo(S * 0.03, -S * 0.16); ctx.fill();
        eyeSp = S * 0.07; eyeR = S * 0.045;
        break;
      }
      case 'ship': {
        ctx.save(); ctx.rotate(ang);
        ctx.beginPath(); ctx.moveTo(S * 0.4, 0); ctx.lineTo(-S * 0.3, -S * 0.3); ctx.lineTo(-S * 0.15, 0); ctx.lineTo(-S * 0.3, S * 0.3); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = rgba(a, 0.8 + Math.sin(t * 20) * 0.2); ctx.beginPath(); ctx.moveTo(-S * 0.17, -S * 0.08); ctx.lineTo(-S * 0.42 - Math.random() * S * 0.08, 0); ctx.lineTo(-S * 0.17, S * 0.08); ctx.fill();
        ctx.fillStyle = '#9fe8ff'; ctx.beginPath(); ctx.ellipse(S * 0.1, 0, S * 0.1, S * 0.06, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore(); ctx.restore(); return;
      }
      default:
        ctx.beginPath(); ctx.arc(0, 0, S * 0.32, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    drawEyes(ctx, L.eyes, eyeY, eyeSp, eyeR);
    ctx.restore();
  }

  function drawEyes(ctx, n, y, sp, r) {
    n = n | 0;
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * sp * (n > 2 ? 0.9 : 1.6);
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(x + r * 0.25, y + r * 0.1, r * 0.5, 0, Math.PI * 2); ctx.fill();
    }
  }

  Looks.draw = function (ctx, key, lvl, x, y, s, o) {
    o = o || {};
    if (key.startsWith('h_')) lvl = this.heroTier(lvl || 1);
    const L = o.look || this.get(key, lvl);
    if (L.kind === 'hero') return drawHero(ctx, L, x, y, s, o);
    if (L.kind === 'creep') return drawCreep(ctx, L, x, y, s, o);
    return drawTower(ctx, L, x, y, s, o);
  };

  // klein plaatje op een canvas-element (voor knoppen)
  Looks.icon = function (canvas, key, lvl, t) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    const big = key.startsWith('h_') ? 1.05 : key.startsWith('c_') ? 1.5 : 1;
    this.draw(ctx, key, lvl, w / 2, h / 2 + (key.startsWith('h_') ? h * 0.08 : 0), Math.min(w, h) * 0.95 * big, { t: t || 0 });
  };

  root.Looks = Looks;
})(typeof window !== 'undefined' ? window : globalThis);
