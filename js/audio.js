// TowerDefends — eenvoudige synth-geluidjes + optionele muziek (music/theme.mp3)
(function (root) {
  let ac = null, master = null, music = null;
  const last = {};
  const SFX = {
    build: [[440, 0.05, 'square'], [660, 0.06, 'square']],
    up: [[523, 0.06, 'triangle'], [659, 0.06, 'triangle'], [784, 0.1, 'triangle']],
    sell: [[600, 0.05, 'sine'], [400, 0.08, 'sine']],
    wave: [[220, 0.12, 'sawtooth'], [330, 0.18, 'sawtooth']],
    leak: [[180, 0.2, 'sawtooth'], [120, 0.25, 'sawtooth']],
    ability: [[300, 0.06, 'square'], [600, 0.06, 'square'], [900, 0.12, 'square']],
    send: [[250, 0.08, 'triangle'], [180, 0.12, 'triangle']],
    shot_bow: [[1200, 0.02, 'triangle']],
    shot_turret: [[900, 0.03, 'square']],
    shot_cannon: [[90, 0.12, 'sawtooth']],
    shot_orb: [[700, 0.05, 'sine'], [1000, 0.04, 'sine']],
    shot_crystal: [[1500, 0.04, 'sine']],
    shot_gem: [[1300, 0.03, 'sine']],
    shot_coral: [[500, 0.03, 'triangle']],
    shot_tentacles: [[160, 0.06, 'square']],
    shot_vortex: [[120, 0.2, 'sine']],
    shot_ball: [[800, 0.03, 'sine']],
  };
  const Audio2 = {
    muted: localStorage.getItem('td_muted') === '1',
    init() {
      if (ac) return;
      try {
        ac = new (window.AudioContext || window.webkitAudioContext)();
        master = ac.createGain(); master.gain.value = 0.12; master.connect(ac.destination);
      } catch (e) { ac = null; }
      if (!music) {
        music = new Audio('music/theme.mp3');
        music.loop = true; music.volume = 0.35;
        music.addEventListener('error', () => { music = null; });
      }
      this.applyMute();
    },
    applyMute() {
      if (master) master.gain.value = this.muted ? 0 : 0.12;
      if (music) { if (this.muted) music.pause(); else music.play().catch(() => {}); }
    },
    toggle() { this.muted = !this.muted; localStorage.setItem('td_muted', this.muted ? '1' : '0'); this.init(); this.applyMute(); return this.muted; },
    play(name) {
      if (!ac || this.muted) return;
      const seq = SFX[name] || SFX.shot_ball;
      const now = ac.currentTime;
      if (last[name] && now - last[name] < 0.06) return;
      last[name] = now;
      let t = now;
      seq.forEach(([f, d, type]) => {
        const o = ac.createOscillator(), g = ac.createGain();
        o.type = type; o.frequency.setValueAtTime(f, t);
        if (type === 'sawtooth') o.frequency.exponentialRampToValueAtTime(Math.max(40, f * 0.6), t + d);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(1, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
        o.connect(g); g.connect(master); o.start(t); o.stop(t + d + 0.02);
        t += d * 0.8;
      });
    },
  };
  root.Sound = Audio2;
})(window);
