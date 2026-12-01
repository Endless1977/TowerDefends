// TowerDefends — speldata (modi, torens, vijanden, helden, kaarten)
// Alle getallen zijn in "cellen" (1 cel = 1 vakje van het speelveld) en seconden.
(function (root) {
  const TD = (root.TD = root.TD || {});

  TD.VERSION = '1.0.0';
  TD.CELL = { GRASS: 0, PATH: 1, ROCK: 2, VOID: 3 };
  TD.MAX_WAVES = 40;
  TD.PLAYER_COLORS = ['#3fa9ff', '#ff6b4a', '#5be37a', '#ffd23f'];

  // ---------- Elementen (Element TD) ----------
  TD.ELEMS = ['vuur', 'water', 'natuur', 'aarde', 'licht', 'duister'];
  TD.ELEM_INFO = {
    vuur: { name: 'Vuur', color: '#ff5a1f', icon: '🔥' },
    water: { name: 'Water', color: '#2d9cff', icon: '💧' },
    natuur: { name: 'Natuur', color: '#3fcf4a', icon: '🌿' },
    aarde: { name: 'Aarde', color: '#b07a3a', icon: '⛰️' },
    licht: { name: 'Licht', color: '#ffe066', icon: '✨' },
    duister: { name: 'Duister', color: '#9a4dff', icon: '🌑' },
  };
  // toren-element X doet 150% schade tegen golf-element STRONG[X], 60% tegen het eigen element
  TD.ELEM_STRONG = { vuur: 'natuur', natuur: 'water', water: 'vuur', aarde: 'licht', licht: 'duister', duister: 'aarde' };

  // ---------- Torens ----------
  // Statistieken per niveau: cost, dmg, rate (schoten/s), range, splash, slow (0-1), slowDur,
  // poison (schade/s), poisonDur, chain, multi, crit, critMult, stun, stunChance, pierce (negeert pantser),
  // ground (alleen grondvijanden), airMult, aura (+vuursnelheid voor torens in auraRange), income (goud per golf),
  // selfAoe (raakt alles in bereik), wall (valt niet aan)
  TD.TOWERS = {};
  const T = (key, def) => { def.key = key; TD.TOWERS[key] = def; };

  // Klassiek (Kingdom Rush / Bloons)
  T('k_pijl', { name: 'Boogschutters', icon: '🏹', color: '#7fb069', top: 'bow', desc: 'Snel, één doel. Niveau 4 schiet 2 pijlen tegelijk.', levels: [
    { cost: 70, dmg: 9, rate: 1.3, range: 3.2 },
    { cost: 90, dmg: 16, rate: 1.4, range: 3.4 },
    { cost: 150, dmg: 28, rate: 1.6, range: 3.7 },
    { cost: 260, dmg: 46, rate: 1.8, range: 4.0, multi: 2 },
  ] });
  T('k_kanon', { name: 'Kanon', icon: '💣', color: '#8d8d99', top: 'cannon', desc: 'Langzaam, gebiedsschade. Raakt geen vliegers.', levels: [
    { cost: 110, dmg: 20, rate: 0.55, range: 2.8, splash: 1.0, ground: true },
    { cost: 140, dmg: 38, rate: 0.6, range: 2.9, splash: 1.1, ground: true },
    { cost: 220, dmg: 70, rate: 0.65, range: 3.1, splash: 1.25, ground: true },
    { cost: 340, dmg: 130, rate: 0.7, range: 3.3, splash: 1.4, ground: true, stun: 0.4, stunChance: 0.3 },
  ] });
  T('k_magie', { name: 'Magiërstoren', icon: '🔮', color: '#a46cff', top: 'orb', desc: 'Magie negeert pantser. Niveau 4 springt over naar 3 vijanden.', levels: [
    { cost: 100, dmg: 24, rate: 0.8, range: 3.0, pierce: true },
    { cost: 130, dmg: 45, rate: 0.8, range: 3.1, pierce: true },
    { cost: 210, dmg: 80, rate: 0.85, range: 3.3, pierce: true },
    { cost: 320, dmg: 140, rate: 0.9, range: 3.5, pierce: true, chain: 3 },
  ] });
  T('k_vries', { name: 'Vriestoren', icon: '❄️', color: '#7fdcff', top: 'crystal', desc: 'Vertraagt vijanden in een gebied.', levels: [
    { cost: 90, dmg: 4, rate: 1.0, range: 2.6, splash: 0.7, slow: 0.35, slowDur: 1.5 },
    { cost: 110, dmg: 7, rate: 1.0, range: 2.7, splash: 0.8, slow: 0.45, slowDur: 1.6 },
    { cost: 170, dmg: 12, rate: 1.1, range: 2.9, splash: 0.9, slow: 0.55, slowDur: 1.8 },
    { cost: 260, dmg: 20, rate: 1.2, range: 3.1, splash: 1.1, slow: 0.65, slowDur: 2.0 },
  ] });
  T('k_goud', { name: 'Goudmijn', icon: '💰', color: '#ffc83d', top: 'mine', desc: 'Valt niet aan, levert goud op na elke golf.', levels: [
    { cost: 120, income: 25, wall: true, range: 0 },
    { cost: 150, income: 50, wall: true, range: 0 },
    { cost: 220, income: 90, wall: true, range: 0 },
  ] });

  // Tidal TD (doolhof, water)
  T('t_wal', { name: 'Zandwal', icon: '🧱', color: '#d8c28a', top: 'none', base: 'square', desc: 'Goedkope muur om je doolhof te bouwen.', levels: [
    { cost: 5, wall: true, range: 0 },
  ] });
  T('t_harpoen', { name: 'Harpoen', icon: '🔱', color: '#3d8fb0', top: 'turret', desc: 'Sterk enkel schot.', levels: [
    { cost: 60, dmg: 14, rate: 1.0, range: 3.3 },
    { cost: 90, dmg: 30, rate: 1.0, range: 3.4 },
    { cost: 150, dmg: 60, rate: 1.1, range: 3.6 },
    { cost: 250, dmg: 110, rate: 1.2, range: 3.8, multi: 2 },
  ] });
  T('t_koraal', { name: 'Koraalrif', icon: '🪸', color: '#ff7a8a', top: 'coral', desc: 'Vertraagt en prikt in een gebied.', levels: [
    { cost: 80, dmg: 6, rate: 0.8, range: 2.6, splash: 0.8, slow: 0.4, slowDur: 1.5 },
    { cost: 110, dmg: 12, rate: 0.85, range: 2.7, splash: 0.9, slow: 0.5, slowDur: 1.6 },
    { cost: 170, dmg: 22, rate: 0.9, range: 2.9, splash: 1.0, slow: 0.6, slowDur: 1.8 },
  ] });
  T('t_draaikolk', { name: 'Draaikolk', icon: '🌀', color: '#2bd4c4', top: 'vortex', desc: 'Golfslag rond de toren: schade + verdoving.', levels: [
    { cost: 120, dmg: 15, rate: 0.33, range: 2.0, selfAoe: true, stun: 0.6, stunChance: 1 },
    { cost: 160, dmg: 32, rate: 0.36, range: 2.2, selfAoe: true, stun: 0.7, stunChance: 1 },
    { cost: 240, dmg: 65, rate: 0.4, range: 2.4, selfAoe: true, stun: 0.8, stunChance: 1 },
  ] });
  T('t_vuurtoren', { name: 'Vuurtoren', icon: '🗼', color: '#ffe9a8', top: 'spire', desc: 'Versnelt torens in de buurt.', levels: [
    { cost: 100, aura: 0.2, auraRange: 2.2, wall: true, range: 2.2 },
    { cost: 160, aura: 0.3, auraRange: 2.5, wall: true, range: 2.5 },
    { cost: 240, aura: 0.45, auraRange: 2.8, wall: true, range: 2.8 },
  ] });
  T('t_kraken', { name: 'Kraken', icon: '🐙', color: '#c04d8a', top: 'tentacles', desc: 'Grijpt 3 vijanden tegelijk.', levels: [
    { cost: 200, dmg: 30, rate: 1.1, range: 2.8, multi: 3 },
    { cost: 300, dmg: 60, rate: 1.2, range: 3.0, multi: 3 },
    { cost: 450, dmg: 115, rate: 1.3, range: 3.2, multi: 4 },
  ] });

  // Element TD
  T('el_basis', { name: 'Basistoren', icon: '🗿', color: '#b8b8c8', top: 'turret', desc: 'Neutraal, goedkoop. Ook bruikbaar als muur.', levels: [
    { cost: 25, dmg: 6, rate: 1.1, range: 3.0 },
    { cost: 40, dmg: 13, rate: 1.2, range: 3.1 },
  ] });
  const ELEM_BASE = {
    vuur: { dmg: 30, rate: 0.8, range: 3.0, splash: 1.0, desc: 'Gebiedsschade' },
    water: { dmg: 12, rate: 1.0, range: 3.0, splash: 0.9, slow: 0.35, slowDur: 1.5, desc: 'Vertraagt in een gebied' },
    natuur: { dmg: 8, rate: 1.0, range: 3.2, poison: 12, poisonDur: 4, desc: 'Vergif over tijd' },
    aarde: { dmg: 70, rate: 0.45, range: 2.8, stun: 0.5, stunChance: 0.2, desc: 'Zware klap, kan verdoven' },
    licht: { dmg: 16, rate: 1.3, range: 3.2, chain: 3, desc: 'Bliksem springt over' },
    duister: { dmg: 45, rate: 0.6, range: 4.0, crit: 0.25, critMult: 3, desc: 'Lange afstand, kritieke treffers' },
  };
  const ELEM_COST = [100, 220, 450];
  const LVL_MUL = [1, 2.4, 5.8];
  function scaleStats(b, lvl, costArr) {
    const m = LVL_MUL[lvl];
    const s = Object.assign({}, b);
    delete s.desc;
    s.cost = costArr[lvl];
    s.dmg = Math.round(b.dmg * m);
    s.range = +(b.range + lvl * 0.2).toFixed(2);
    if (s.poison) s.poison = Math.round(b.poison * m);
    if (s.slow) s.slow = Math.min(0.75, +(b.slow + lvl * 0.08).toFixed(2));
    if (s.splash) s.splash = +(b.splash + lvl * 0.15).toFixed(2);
    if (s.chain) s.chain = b.chain + lvl;
    return s;
  }
  TD.ELEMS.forEach((e) => {
    const b = ELEM_BASE[e];
    T('e_' + e, { name: TD.ELEM_INFO[e].name + 'toren', icon: TD.ELEM_INFO[e].icon, color: TD.ELEM_INFO[e].color, top: 'orb', elems: [e], desc: b.desc + '. Vereist ' + TD.ELEM_INFO[e].name + ' (1 per niveau).',
      levels: [0, 1, 2].map((l) => scaleStats(b, l, ELEM_COST)) });
  });
  const DUAL_NAMES = {
    'vuur_water': 'Stoom', 'vuur_natuur': 'Wildvuur', 'vuur_aarde': 'Magma', 'vuur_licht': 'Zonne', 'vuur_duister': 'Hellevuur',
    'water_natuur': 'Moeras', 'water_aarde': 'Modder', 'water_licht': 'Prisma', 'water_duister': 'Diepzee',
    'natuur_aarde': 'Woud', 'natuur_licht': 'Bloesem', 'natuur_duister': 'Gifdoorn',
    'aarde_licht': 'Kristal', 'aarde_duister': 'Obsidiaan', 'licht_duister': 'Schemer',
  };
  const DUAL_COST = [260, 600];
  for (let i = 0; i < TD.ELEMS.length; i++) for (let j = i + 1; j < TD.ELEMS.length; j++) {
    const a = TD.ELEMS[i], b = TD.ELEMS[j];
    const A = ELEM_BASE[a], B = ELEM_BASE[b];
    const base = {
      dmg: Math.round(((A.dmg + B.dmg) / 2) * 1.8),
      rate: +((A.rate + B.rate) / 2).toFixed(2),
      range: Math.max(A.range, B.range),
    };
    ['splash', 'slow', 'slowDur', 'chain', 'crit', 'critMult', 'stun', 'stunChance', 'poisonDur'].forEach((k) => {
      const v = Math.max(A[k] || 0, B[k] || 0); if (v) base[k] = v;
    });
    if (A.poison || B.poison) base.poison = Math.round(((A.poison || 0) + (B.poison || 0)) * 1.6);
    const key = 'd_' + a + '_' + b;
    T(key, { name: DUAL_NAMES[a + '_' + b] + 'toren', icon: TD.ELEM_INFO[a].icon + TD.ELEM_INFO[b].icon, color: TD.ELEM_INFO[a].color, color2: TD.ELEM_INFO[b].color, top: 'orb', elems: [a, b],
      desc: 'Duo-element: ' + A.desc.toLowerCase() + ' + ' + B.desc.toLowerCase() + '. Vereist ' + TD.ELEM_INFO[a].name + ' + ' + TD.ELEM_INFO[b].name + '.',
      levels: [0, 1].map((l) => scaleStats(base, l, DUAL_COST)) });
  }

  // Gem TD — niveau = kwaliteit (1 t/m 5)
  TD.GEM_QUAL = ['Gebarsten', 'Gebrekkig', 'Normaal', 'Smetteloos', 'Perfect'];
  const QMUL = [1, 2.2, 4.6, 9.5, 20];
  const GEMS = {
    robijn: { name: 'Robijn', color: '#ff2d55', dmg: 10, rate: 0.9, range: 2.8, splash: 0.8, desc: 'Gebiedsschade' },
    saffier: { name: 'Saffier', color: '#2d6bff', dmg: 6, rate: 1.0, range: 3.0, slow: 0.3, slowDur: 1.5, desc: 'Vertraagt' },
    smaragd: { name: 'Smaragd', color: '#18c964', dmg: 5, rate: 1.0, range: 3.0, poison: 6, poisonDur: 4, desc: 'Vergif' },
    topaas: { name: 'Topaas', color: '#ffb300', dmg: 6, rate: 1.1, range: 3.0, multi: 3, desc: 'Raakt 3 doelen' },
    amethist: { name: 'Amethist', color: '#b14dff', dmg: 12, rate: 0.9, range: 3.6, airMult: 3, desc: 'Extra sterk tegen vliegers' },
    diamant: { name: 'Diamant', color: '#e8f6ff', dmg: 14, rate: 1.0, range: 3.0, crit: 0.25, critMult: 2.5, ground: true, desc: 'Kritiek, alleen grond' },
    opaal: { name: 'Opaal', color: '#9ff3e6', aura: 0.1, auraRange: 2.0, wall: true, range: 2.0, desc: 'Versnelt torens in de buurt' },
    aquamarijn: { name: 'Aquamarijn', color: '#3ee8ff', dmg: 5, rate: 2.2, range: 2.4, desc: 'Razendsnel' },
  };
  TD.GEM_TYPES = Object.keys(GEMS);
  TD.GEM_TYPES.forEach((g) => {
    const G = GEMS[g];
    T('g_' + g, { name: G.name, icon: '💎', color: G.color, top: 'gem', base: 'diamond', gem: g, desc: G.desc,
      levels: QMUL.map((m, q) => {
        const s = { cost: 0, range: +(G.range + q * 0.15).toFixed(2) };
        if (G.dmg) { s.dmg = Math.round(G.dmg * m); s.rate = G.rate; }
        ['splash', 'multi', 'airMult', 'ground', 'wall', 'critMult', 'slowDur', 'poisonDur'].forEach((k) => { if (G[k] !== undefined) s[k] = G[k]; });
        if (G.splash) s.splash = +(G.splash + q * 0.1).toFixed(2);
        if (G.slow) s.slow = Math.min(0.7, +(G.slow + q * 0.08).toFixed(2));
        if (G.poison) s.poison = Math.round(G.poison * m);
        if (G.crit) s.crit = +(G.crit + q * 0.04).toFixed(2);
        if (G.aura) { s.aura = +(G.aura * (q + 1)).toFixed(2); s.auraRange = +(G.auraRange + q * 0.2).toFixed(2); s.range = s.auraRange; }
        return s;
      }) });
  });
  TD.GEM_CHANCE_COST = [40, 80, 130, 190, 260];

  // ---------- Vijanden ----------
  TD.CREEPS = {
    normaal: { name: 'Kruiper', hp: 1, speed: 1.6, bounty: 1, armor: 0 },
    snel: { name: 'Renner', hp: 0.6, speed: 2.6, bounty: 1, armor: 0 },
    pantser: { name: 'Pantser', hp: 1.5, speed: 1.15, bounty: 2, armor: 0.4 },
    zwerm: { name: 'Zwerm', hp: 0.35, speed: 2.0, bounty: 0.5, armor: 0 },
    vlieger: { name: 'Vlieger', hp: 0.8, speed: 1.7, bounty: 1.5, armor: 0, flying: true },
    baas: { name: 'Baas', hp: 18, speed: 0.9, bounty: 25, armor: 0.25, size: 1.7, boss: true, leak: 5 },
  };

  TD.waveDef = function (n, players, mode) {
    const hp = 18 * Math.pow(1.13, n - 1) * (1 + 0.45 * (Math.max(1, players) - 1));
    const count = 10 + Math.floor(n / 2);
    let list;
    if (n % 10 === 0) list = [{ type: 'baas', count: 1 + Math.floor(n / 20) }, { type: 'normaal', count: 6 }];
    else if (n % 7 === 0) list = [{ type: 'vlieger', count: count }];
    else if (n % 5 === 0) list = [{ type: 'zwerm', count: count * 2 }];
    else if (n % 4 === 0) list = [{ type: 'pantser', count: Math.ceil(count * 0.8) }];
    else if (n % 3 === 0) list = [{ type: 'snel', count: count }];
    else list = [{ type: 'normaal', count: count }];
    const elem = mode === 'element' ? TD.ELEMS[(n - 1) % TD.ELEMS.length] : null;
    return { list, hp, elem };
  };

  // ---------- Helden ----------
  TD.HEROES = {
    ridder: { name: 'Ridder', icon: '🛡️', hp: 320, dmg: 18, rate: 1.0, range: 0.9, speed: 2.4, block: 3,
      ability: { name: 'Schildslag', cd: 20, desc: 'Verdooft alles om je heen 2 s.' }, desc: 'Houdt vijanden tegen (3 tegelijk).' },
    boog: { name: 'Woudloper', icon: '🏹', hp: 170, dmg: 14, rate: 1.5, range: 3.5, speed: 2.8, block: 1,
      ability: { name: 'Pijlenregen', cd: 18, desc: 'Gebiedsschade bij het grootste doel.' }, desc: 'Lange afstand, snel.' },
    magier: { name: 'Magiër', icon: '🧙', hp: 150, dmg: 26, rate: 0.7, range: 3.0, speed: 2.4, block: 1, splash: 0.8,
      ability: { name: 'Meteoor', cd: 25, desc: 'Enorme klap op de sterkste vijand.' }, desc: 'Gebiedsmagie.' },
    ingenieur: { name: 'Ingenieur', icon: '🔧', hp: 210, dmg: 10, rate: 1.2, range: 2.8, speed: 2.5, block: 1, towerAura: 0.15,
      ability: { name: 'Overklokken', cd: 25, desc: 'Torens in de buurt 60% sneller (6 s).' }, desc: 'Torens bij hem schieten 15% sneller.' },
  };
  TD.HERO_MAX_LVL = 10;

  // ---------- Kaarten ----------
  // path = vaste route (alleen langs het pad lopen), route = doolhof-route (spawn, checkpoints, doel)
  TD.MAPS = {
    slinger: { name: 'Slingerpad', cols: 24, rows: 14, path: [[0, 2], [5, 2], [5, 10], [11, 10], [11, 3], [17, 3], [17, 11], [23, 11]] },
    spiraal: { name: 'Spiraal', cols: 24, rows: 14, path: [[0, 12], [20, 12], [20, 2], [3, 2], [3, 8], [14, 8], [14, 5]] },
    veld: { name: 'Open veld', cols: 24, rows: 14, route: [[0, 7], [23, 7]] },
    kruis: { name: 'Checkpoints', cols: 24, rows: 14, route: [[0, 1], [7, 12], [16, 1], [23, 12]] },
    kust: { name: 'Kustlijn', cols: 24, rows: 14, route: [[0, 0], [12, 7], [23, 13]], rocks: [[6, 3], [6, 4], [17, 9], [17, 10], [12, 2], [12, 12]] },
  };

  // ---------- Spelmodi ----------
  TD.MODES = {
    klassiek: { name: 'Klassiek', sub: 'Kingdom Rush / Bloons', icon: '🏰', maze: false, maps: ['slinger', 'spiraal'], theme: 'gras', startGold: 260,
      towers: ['k_pijl', 'k_kanon', 'k_magie', 'k_vries', 'k_goud'],
      desc: 'Vast pad, bouw torens langs de route. Goudmijnen geven extra inkomen.' },
    element: { name: 'Element TD', sub: 'Element TD', icon: '🔥', maze: true, maps: ['veld', 'kruis'], theme: 'mystiek', startGold: 200, elements: true,
      towers: ['el_basis'],
      desc: 'Bouw een doolhof. Kies elke 3 golven een element, combineer twee elementen voor duo-torens. Elke golf heeft een element: speel daarop in!' },
    tidal: { name: 'Tidal TD', sub: 'Tidal TD', icon: '🌊', maze: true, maps: ['veld', 'kust'], theme: 'zee', startGold: 220, tides: true,
      towers: ['t_wal', 't_harpoen', 't_koraal', 't_draaikolk', 't_vuurtoren', 't_kraken'],
      desc: 'Doolhof aan zee. Het getij wisselt: bij eb schieten je torens sneller, bij vloed rennen vijanden harder.' },
    gem: { name: 'Gem TD', sub: 'Gem TD', icon: '💎', maze: true, maps: ['kruis', 'veld'], theme: 'grot', startGold: 0, gems: true,
      towers: [],
      desc: 'Plaats elke ronde 5 willekeurige edelstenen, houd er één. De rest wordt rots (= je doolhof). Combineer dubbele stenen voor betere kwaliteit.' },
    lanes: { name: 'Line Wars', sub: 'Line Tower Wars / Legion', icon: '⚔️', maze: true, maps: ['lanes'], theme: 'arena', startGold: 200, lanes: true,
      towers: ['t_wal', 'k_pijl', 'k_kanon', 'k_magie', 'k_vries'],
      desc: 'Versus! Iedereen een eigen baan. Stuur vijanden naar je tegenstander voor meer inkomen. Laatste die overeind staat wint.' },
  };

  TD.SENDS = [
    { id: 'zwerm', name: '5× Zwerm', type: 'zwerm', count: 5, cost: 30, income: 2 },
    { id: 'snel', name: '3× Renner', type: 'snel', count: 3, cost: 50, income: 3 },
    { id: 'pantser', name: '2× Pantser', type: 'pantser', count: 2, cost: 90, income: 5 },
    { id: 'vlieger', name: '3× Vlieger', type: 'vlieger', count: 3, cost: 120, income: 7 },
    { id: 'baas', name: 'Baas', type: 'baas', count: 1, cost: 400, income: 20 },
  ];

  TD.towersForMode = function (modeId) {
    const m = TD.MODES[modeId];
    if (m.elements) return ['el_basis'].concat(TD.ELEMS.map((e) => 'e_' + e)).concat(Object.keys(TD.TOWERS).filter((k) => k.startsWith('d_')));
    if (m.gems) return TD.GEM_TYPES.map((g) => 'g_' + g);
    return m.towers.slice();
  };
})(typeof window !== 'undefined' ? window : globalThis);
