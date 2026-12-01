// TowerDefends — Upgrade-studio
(function () {
  const $ = (s) => document.querySelector(s);
  const ENTS = Looks.entities();
  let cur = ENTS[0], lvl = 1, t0 = performance.now();

  function toast(msg, err) {
    const el = $('#toast');
    el.textContent = msg; el.className = 'show' + (err ? ' err' : '');
    clearTimeout(toast._t); toast._t = setTimeout(() => { el.className = ''; }, 1800);
  }

  // ---------- lijst ----------
  function renderList() {
    const q = $('#search').value.trim().toLowerCase();
    let html = '', group = '';
    ENTS.forEach((e, i) => {
      if (q && !(e.name.toLowerCase().includes(q) || e.group.toLowerCase().includes(q))) return;
      if (e.group !== group) { group = e.group; html += '<h4>' + group + '</h4>'; }
      html += '<div class="ent' + (e === cur ? ' sel' : '') + '" data-i="' + i + '"><canvas width="72" height="72" data-k="' + e.key + '"></canvas><span>' + e.name + '</span>' + (Looks.isCustom(e.key) ? '<span class="cust">● eigen</span>' : '') + '</div>';
    });
    $('#entList').innerHTML = html;
    $('#entList').querySelectorAll('canvas').forEach((c) => Looks.icon(c, c.dataset.k, maxLvl(c.dataset.k)));
  }
  function maxLvl(key) { const e = ENTS.find((o) => o.key === key); return e ? e.levels.length : 1; }
  $('#entList').addEventListener('click', (ev) => {
    const el = ev.target.closest('.ent'); if (!el) return;
    cur = ENTS[+el.dataset.i]; lvl = 1;
    renderList(); renderLevels(); renderProps();
  });
  $('#search').addEventListener('input', renderList);

  // ---------- niveaus ----------
  function renderLevels() {
    $('#levels').innerHTML = cur.levels.map((l, i) => '<div class="lvl' + (i + 1 === lvl ? ' sel' : '') + '" data-l="' + (i + 1) + '"><canvas width="160" height="160"></canvas><span>' + l + '</span></div>').join('');
    paintLevels();
  }
  function paintLevels() {
    $('#levels').querySelectorAll('.lvl').forEach((d) => {
      const l = +d.dataset.l;
      Looks.icon(d.querySelector('canvas'), cur.key, cur.kind === 'hero' ? [1, 4, 7][l - 1] : l, (performance.now() - t0) / 1000);
    });
  }
  $('#levels').addEventListener('click', (ev) => {
    const el = ev.target.closest('.lvl'); if (!el) return;
    lvl = +el.dataset.l; renderLevels(); renderProps();
  });

  // ---------- eigenschappen ----------
  function curLook() { return Looks.get(cur.key, lvl); }
  function save(look) {
    if (!Looks.set(cur.key, lvl, look)) toast('Opslaan mislukt (te grote afbeelding?)', true);
    paintLevels();
    const icon = document.querySelector('.ent.sel canvas'); if (icon) Looks.icon(icon, cur.key, maxLvl(cur.key));
  }

  function statsHtml() {
    if (cur.kind === 'tower') {
      const d = TD.TOWERS[cur.key], s = d.levels[lvl - 1];
      const parts = [];
      if (s.cost) parts.push('Kosten ' + s.cost);
      if (s.dmg) parts.push('Schade ' + s.dmg);
      if (s.rate) parts.push('Snelheid ' + s.rate + '/s');
      if (s.range) parts.push('Bereik ' + s.range);
      return '<p class="dim" style="font-size:13px">' + d.desc + '<br>' + parts.join(' · ') + '</p>';
    }
    if (cur.kind === 'hero') { const h = TD.HEROES[cur.key.slice(2)]; return '<p class="dim" style="font-size:13px">' + h.desc + ' Vaardigheid: ' + h.ability.name + '.</p>'; }
    return '';
  }

  function renderProps() {
    const L = curLook();
    const sch = Looks.SCHEMA[cur.kind];
    let h = '<h2>' + cur.icon + ' ' + cur.name + '</h2><div class="dim" style="margin-bottom:6px">' + cur.levels[lvl - 1] + '</div>' + statsHtml();
    sch.forEach((p) => {
      const v = L[p.k];
      h += '<div class="prop"><label>' + p.label + '</label>';
      if (p.type === 'color') h += '<input type="color" data-k="' + p.k + '" value="' + (v || '#888888') + '"><span></span>';
      else if (p.type === 'range') h += '<input type="range" data-k="' + p.k + '" min="' + p.min + '" max="' + p.max + '" step="' + p.step + '" value="' + v + '"><span class="val">' + (+v).toFixed(p.step < 1 ? 2 : 0) + '</span>';
      else if (p.type === 'select') h += '<select data-k="' + p.k + '">' + p.opts.map((o) => '<option' + (o === v ? ' selected' : '') + '>' + o + '</option>').join('') + '</select><span></span>';
      else if (p.type === 'check') h += '<input type="checkbox" data-k="' + p.k + '"' + (v ? ' checked' : '') + '><span></span>';
      else if (p.type === 'text') h += '<input type="text" maxlength="3" data-k="' + p.k + '" value="' + (v || '') + '"><span></span>';
      else if (p.type === 'image') h += '<div>' + (v ? '<img class="imgprev" src="' + v + '"><br><button data-act="imgdel">Verwijder</button>' : '<button data-act="img">Kies PNG…</button>') + '<input type="file" accept="image/*" class="hidden" id="fImg"></div><span></span>';
      h += '</div>';
    });
    h += '<div class="btnrow" style="margin-top:12px"><button data-act="rand">🎲 Willekeurig</button><button data-act="prev">⬅ Kopie vorig niveau</button></div>';
    h += '<div class="btnrow" style="margin-top:6px"><button data-act="all">Kopieer naar alle niveaus</button><button data-act="reset" class="danger">Standaard</button></div>';
    h += '<p class="dim" style="font-size:12px;margin-top:14px">Wijzigingen worden direct opgeslagen in deze browser en meteen gebruikt in het spel. Wil je ze voor iedereen? Klik <b>Exporteer</b> en zet <code>looks.json</code> in de repo.</p>';
    $('#props').innerHTML = h;
  }

  $('#props').addEventListener('input', (ev) => {
    const el = ev.target, k = el.dataset.k; if (!k) return;
    const sch = Looks.SCHEMA[cur.kind].find((p) => p.k === k);
    const L = curLook();
    if (sch.type === 'range') { L[k] = +el.value; el.nextElementSibling.textContent = (+el.value).toFixed(sch.step < 1 ? 2 : 0); }
    else if (sch.type === 'check') L[k] = el.checked;
    else L[k] = el.value;
    save(L);
  });
  $('#props').addEventListener('click', (ev) => {
    const act = ev.target.dataset.act; if (!act) return;
    const L = curLook();
    if (act === 'img') $('#fImg').click();
    else if (act === 'imgdel') { L.img = null; save(L); renderProps(); }
    else if (act === 'rand') { save(randomize(L)); renderProps(); }
    else if (act === 'prev') {
      if (lvl <= 1) return toast('Dit is al het eerste niveau', true);
      const P = Looks.get(cur.key, lvl - 1);
      if (cur.kind === 'tower') { P.scale = Math.min(1.4, P.scale + 0.05); P.glowSize = Math.min(1, P.glowSize + 0.2); }
      save(P); renderProps(); toast('Gekopieerd van niveau ' + (lvl - 1) + ' (iets groter gemaakt)');
    } else if (act === 'all') {
      cur.levels.forEach((_, i) => Looks.set(cur.key, i + 1, Object.assign({}, L)));
      paintLevels(); toast('Toegepast op alle niveaus');
    } else if (act === 'reset') { Looks.reset(cur.key, lvl); renderProps(); paintLevels(); renderList(); toast('Standaard hersteld'); }
  });
  $('#props').addEventListener('change', (ev) => {
    if (ev.target.id !== 'fImg' || !ev.target.files[0]) return;
    const fr = new FileReader();
    fr.onload = () => {
      const im = new Image();
      im.onload = () => {
        const max = 256, sc = Math.min(1, max / Math.max(im.width, im.height));
        const c = document.createElement('canvas'); c.width = Math.round(im.width * sc); c.height = Math.round(im.height * sc);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        const L = curLook(); L.img = c.toDataURL('image/png'); save(L); renderProps();
      };
      im.src = fr.result;
    };
    fr.readAsDataURL(ev.target.files[0]);
  });

  function randomize(L) {
    const rc = () => '#' + Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, '0');
    Looks.SCHEMA[cur.kind].forEach((p) => {
      if (p.type === 'color') L[p.k] = rc();
      else if (p.type === 'range') L[p.k] = +(p.min + Math.round((Math.random() * (p.max - p.min)) / p.step) * p.step).toFixed(2);
      else if (p.type === 'select' && p.k !== 'top' && p.k !== 'weapon') L[p.k] = p.opts[(Math.random() * p.opts.length) | 0];
      else if (p.type === 'check') L[p.k] = Math.random() < 0.5;
    });
    if (L.scale !== undefined) L.scale = Math.max(cur.kind === 'creep' ? 0.5 : 0.8, L.scale);
    return L;
  }

  // ---------- export / import ----------
  $('#bExport').onclick = () => {
    const blob = new Blob([JSON.stringify(Looks.exportAll(), null, 1)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'looks.json'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  $('#bImport').onclick = () => $('#fImport').click();
  $('#fImport').onchange = (ev) => {
    const f = ev.target.files[0]; if (!f) return;
    f.text().then((txt) => {
      try {
        const j = JSON.parse(txt);
        Object.keys(j).forEach((k) => { Looks.overrides[k] = Object.assign(Looks.overrides[k] || {}, j[k]); });
        Looks.save(); renderList(); renderLevels(); renderProps(); toast('Geïmporteerd');
      } catch (e) { toast('Ongeldig bestand', true); }
    });
  };
  $('#bResetAll').onclick = () => {
    if (!confirm('Alle eigen uiterlijken in deze browser wissen?')) return;
    Looks.overrides = {}; Looks.save(); renderList(); renderLevels(); renderProps(); toast('Alles hersteld');
  };

  // ---------- live voorbeeld ----------
  const cv = $('#preview'), ctx = cv.getContext('2d');
  let fireT = 0, lastFire = 0;
  function frame() {
    const dpr = window.devicePixelRatio || 1;
    const w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const t = (performance.now() - t0) / 1000;
    // vloer
    const tile = 48;
    for (let y = 0; y < h / tile + 1; y++) for (let x = 0; x < w / tile + 1; x++) {
      ctx.fillStyle = (x + y) % 2 ? '#1d2a1f' : '#203024'; ctx.fillRect(x * tile, y * tile, tile, tile);
    }
    const cx = w / 2, cy = h / 2, size = Math.min(w, h) * 0.5;
    // bewegend doel
    const ex = cx + Math.cos(t * 0.7) * size * 0.95, ey = cy + Math.sin(t * 0.7) * size * 0.6;
    const ang = Math.atan2(ey - cy, ex - cx);
    if (t - lastFire > 0.9) { lastFire = t; fireT = 0; }
    fireT += 1 / 60;
    if (cur.kind !== 'creep') {
      Looks.draw(ctx, 'c_normaal', 1, ex, ey, size * 0.4, { t, ang: ang + Math.PI / 2 });
      if (fireT < 0.12) {
        ctx.strokeStyle = 'rgba(255,240,180,' + (1 - fireT * 8) + ')'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(ex, ey); ctx.stroke();
      }
    }
    if (cur.kind === 'hero') {
      Looks.draw(ctx, cur.key, [1, 4, 7][lvl - 1], cx, cy, size, { t, ang, fire: fireT, moving: Math.sin(t * 0.5) > 0.3 });
    } else if (cur.kind === 'creep') {
      const a = t * 0.8;
      Looks.draw(ctx, cur.key, 1, cx + Math.cos(a) * size * 0.3, cy + Math.sin(a) * size * 0.2, size * 0.9, { t, ang: a + Math.PI / 2 });
    } else {
      Looks.draw(ctx, cur.key, lvl, cx, cy, size, { t, ang, fire: fireT });
    }
    ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.font = '13px system-ui'; ctx.textAlign = 'left';
    ctx.fillText(cur.name + ' — ' + cur.levels[lvl - 1], 12, 22);
    if (Math.floor(t * 10) % 3 === 0) paintLevels();
    requestAnimationFrame(frame);
  }

  Looks.load();
  Looks.loadFile().then(() => { renderList(); renderLevels(); renderProps(); requestAnimationFrame(frame); });
})();
