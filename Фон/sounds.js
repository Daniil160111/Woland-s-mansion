// Фон/sounds.js
// ============================================================================
// Woland's Mansion — звуковой движок «Realitic Atmosphere». ПОЛНАЯ ВЕРСИЯ.
// ----------------------------------------------------------------------------
// ГЛАВНОЕ ИСПРАВЛЕНИЕ (баг «всегда dolby»):
//   Режим звука ТЕПЕРЬ — мастер-сцена, а не пер-сорс маршрутизация.
//   На каждой шине (music / effects) параллельно живут три цепочки:
//     MONO     (L+R → оба канала, −3 дБ),
//     STEREO   (напрямую),
//     SURROUND (Mid/Side + width + перекрёстные задержки + sub только у effects).
//   setAudioMode() кроссфейдит гейны цепочек за 80 мс → переключение
//   МГНОВЕННО меняет всё, что уже играет (музыка в т.ч.).
//   Пер-сорс опция `dolby` игнорируется (legacy), `modeOverride` создаёт
//   личную цепочку источника (только для демо-звука режима в настройках).
// ----------------------------------------------------------------------------
// API (совместимо со всеми текущими вызовами):
//   SoundsEngine.init()                     → создаёт ctx и граф
//   SoundsEngine.ctx                        → AudioContext
//   SoundsEngine.loadedBuffers[id]          → AudioBuffer
//   SoundsEngine.normGain[id]               → нормализация (по умолч. 1)
//   SoundsEngine.volumes = {music, effects}
//   SoundsEngine.masterMusic / masterEffects→ GainNode шин
//   SoundsEngine.activeSounds               → Set живых источников
//   SoundsEngine._chains                    → WeakMap(src → {type,id,...})
//   SoundsEngine.currentMusicTrack          → строка (ведут menu/index)
//   play(id, opts) → AudioBufferSourceNode | null
//     opts: type('music'|'effects'), volume, loop, loopStart, loopEndOffset,
//           offset, pan, panSweep, channelGains[gl,gr], reverb, tailFade,
//           cutTo, modeOverride('mono'|'stereo'|'surround')
//   stop(src), stopAll()
//   setMasterVolume(bus, v), setAudioMode(mode), setDolbyIntensity(0..100)
// ============================================================================

const MODES = ['mono', 'stereo', 'surround'];
const norm = m => (m === 'dolby' ? 'surround' : (MODES.includes(m) ? m : 'stereo'));

class Sounds {
  constructor() {
    this.ctx = null;
    this.loadedBuffers = {};
    this.normGain = {};
    this.volumes = { music: 0.8, effects: 0.8 };
    this.activeSounds = new Set();
    this._chains = new WeakMap();
    this.currentMusicTrack = null;
    this.mode = 'stereo';
    this.dolby = 100;
    this.masterMusic = null;
    this.masterEffects = null;
    this._built = false;
  }

  // ---------- инициализация ----------
  init() {
    if (this._built) { this._resume(); return this.ctx; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try { this.ctx = new AC({ latencyHint: 'interactive' }); }
    catch (e) { try { this.ctx = new AC(); } catch (e2) { return null; } }
    const ctx = this.ctx;

    // мастер-выход + общий реверб
    this.masterOut = ctx.createGain();
    this.masterOut.gain.value = 1;
    this.masterOut.connect(ctx.destination);
    this._buildReverb();

    // шины
    this.masterMusic = ctx.createGain();
    this.masterMusic.gain.value = this.volumes.music;
    this.masterEffects = ctx.createGain();
    this.masterEffects.gain.value = this.volumes.effects;

    // цепочки режимов на каждую шину (sub — только у эффектов)
    this._chainsMusic = this._makeChains(this.masterMusic, { sub: false });
    this._chainsFx = this._makeChains(this.masterEffects, { sub: true });

    this._built = true;
    this.setDolbyIntensity(this.dolby);
    this.setAudioMode(this.mode, true);
    this._log('init', 'звуковой движок собран (mono/stereo/surround мастер-сцена)', ['init()', '_makeChains()']);
    this._resume();
    return this.ctx;
  }
  _resume() { try { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); } catch (e) {} }

  _buildReverb() {
    const ctx = this.ctx;
    this.reverbIn = ctx.createGain(); this.reverbIn.gain.value = 1;
    const dly = ctx.createDelay(0.5); dly.delayTime.value = 0.11;
    const fb = ctx.createGain(); fb.gain.value = 0.34;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 4200;
    const out = ctx.createGain(); out.gain.value = 0.45;
    this.reverbIn.connect(dly); dly.connect(lp); lp.connect(fb); fb.connect(dly);
    lp.connect(out); out.connect(this.masterOut);
  }

  // ---------- три цепочки режима на шине ----------
  _makeChains(busGain, opts) {
    const ctx = this.ctx;
    const routerIn = ctx.createGain(); routerIn.gain.value = 1;
    busGain.connect(routerIn);
    const out = ctx.createGain(); out.gain.value = 1;
    out.connect(this.masterOut);

    // STEREO: напрямую
    const stGain = ctx.createGain(); stGain.gain.value = 0;
    routerIn.connect(stGain); stGain.connect(out);

    // MONO: (L+R)/√2 → оба канала
    const moGain = ctx.createGain(); moGain.gain.value = 0;
    const sp = ctx.createChannelSplitter(2);
    const mix = ctx.createGain(); mix.gain.value = 0.7071;
    const mg = ctx.createChannelMerger(2);
    routerIn.connect(sp);
    sp.connect(mix, 0); sp.connect(mix, 1);
    mix.connect(mg, 0, 0); mix.connect(mg, 0, 1);
    mg.connect(moGain); moGain.connect(out);

    // SURROUND: Mid/Side + width + перекрёстные задержки (+ sub)
    const suGain = ctx.createGain(); suGain.gain.value = 0;
    const sp2 = ctx.createChannelSplitter(2);
    const mid = ctx.createGain(); mid.gain.value = 0.5;
    const sP = ctx.createGain(); sP.gain.value = 0.5;
    const sN = ctx.createGain(); sN.gain.value = -0.5;
    routerIn.connect(sp2);
    sp2.connect(mid, 0); sp2.connect(mid, 1);
    sp2.connect(sP, 0); sp2.connect(sN, 1);
    const side = ctx.createGain(); side.gain.value = 1;
    sP.connect(side); sN.connect(side);
    const width = ctx.createGain(); width.gain.value = 1;
    side.connect(width);
    const sideInv = ctx.createGain(); sideInv.gain.value = -1;
    width.connect(sideInv);
    const Ls = ctx.createGain(), Rs = ctx.createGain();
    mid.connect(Ls); width.connect(Ls);
    mid.connect(Rs); sideInv.connect(Rs);
    const d1 = ctx.createDelay(0.06); d1.delayTime.value = 0.017;
    const d2 = ctx.createDelay(0.06); d2.delayTime.value = 0.029;
    const d1g = ctx.createGain(); d1g.gain.value = 0;
    const d2g = ctx.createGain(); d2g.gain.value = 0;
    width.connect(d1); d1.connect(d1g); d1g.connect(Rs);
    width.connect(d2); d2.connect(d2g); d2g.connect(Ls);
    let subGain = null;
    if (opts.sub) {
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 95;
      subGain = ctx.createGain(); subGain.gain.value = 0;
      mid.connect(lp); lp.connect(subGain);
      subGain.connect(Ls); subGain.connect(Rs);
    }
    const mg2 = ctx.createChannelMerger(2);
    Ls.connect(mg2, 0, 0); Rs.connect(mg2, 0, 1);
    mg2.connect(suGain); suGain.connect(out);

    return { routerIn, out, g: { mono: moGain, stereo: stGain, surround: suGain }, width, d1g, d2g, subGain };
  }

  // ---------- публичные переключатели ----------
  setAudioMode(mode, instant = false) {
    const m = norm(mode);
    this.mode = m;
    if (!this._built) return;
    const t = this.ctx.currentTime;
    const ramp = instant ? 0 : 0.08;
    for (const ch of [this._chainsMusic, this._chainsFx]) {
      for (const key of MODES) {
        const g = ch.g[key].gain;
        const target = key === m ? 1 : 0;
        try {
          g.cancelScheduledValues(t);
          g.setValueAtTime(g.value, t);
          g.linearRampToValueAtTime(target, t + ramp);
        } catch (e) { g.value = target; }
      }
    }
    this._log('mode', 'режим звука: ' + m + ' (кроссфейд цепочек ' + Math.round(ramp * 1000) + ' мс)', ['setAudioMode()', 'chainGain.linearRamp()']);
  }

  setDolbyIntensity(pct) {
    this.dolby = clampNum(pct, 0, 100);
    if (!this._built) return;
    const w = this.dolby / 100;
    const t = this.ctx.currentTime;
    for (const ch of [this._chainsMusic, this._chainsFx]) {
      ramp(ch.width.gain, 1 + 0.8 * w, t, 0.06);
      ramp(ch.d1g.gain, 0.18 * w, t, 0.06);
      ramp(ch.d2g.gain, 0.18 * w, t, 0.06);
      if (ch.subGain) ramp(ch.subGain.gain, 0.30 * w, t, 0.06);   // sub ТОЛЬКО у эффектов
    }
    this._log('dolby', 'интенсивность Dolby = ' + this.dolby, ['setDolbyIntensity()']);
  }

  setMasterVolume(bus, v) {
    this.volumes[bus] = v;
    if (!this._built) return;
    const node = bus === 'music' ? this.masterMusic : this.masterEffects;
    if (node) ramp(node.gain, Math.max(0, v), this.ctx.currentTime, 0.05);
  }
  getMasterVolume(bus) { return this.volumes[bus] ?? 0.8; }

  // ---------- воспроизведение ----------
  play(id, opts = {}) {
    if (!this._built) this.init();
    const ctx = this.ctx;
    const buf = this.loadedBuffers[id];
    if (!ctx || !buf) return null;
    this._resume();

    const t0 = ctx.currentTime + 0.005;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = !!opts.loop;
    if (src.loop) {
      src.loopStart = opts.loopStart || 0;
      src.loopEnd = Math.max(0.1, buf.duration - (opts.loopEndOffset || 0));
    }

    const vol = (opts.volume ?? 1) * (this.normGain[id] ?? 1);
    const g = ctx.createGain();
    g.gain.value = vol;
    src.connect(g);
    let node = g;

    // pan / panSweep
    if (opts.pan !== undefined || opts.panSweep) {
      const p = ctx.createStereoPanner();
      p.pan.value = opts.pan || 0;
      if (opts.panSweep) {
        const dur = src.loop ? 4 : buf.duration;
        p.pan.setValueAtTime(-0.8, t0);
        p.pan.linearRampToValueAtTime(0.8, t0 + dur * 0.9);
      }
      node.connect(p); node = p;
    }

    // channelGains [gL, gR]
    if (Array.isArray(opts.channelGains)) {
      const sp = ctx.createChannelSplitter(2);
      const gl = ctx.createGain(); gl.gain.value = opts.channelGains[0] ?? 1;
      const gr = ctx.createGain(); gr.gain.value = opts.channelGains[1] ?? 1;
      const mg = ctx.createChannelMerger(2);
      node.connect(sp);
      sp.connect(gl, 0); sp.connect(gr, 1);
      gl.connect(mg, 0, 0); gr.connect(mg, 0, 1);
      node = mg;
    }

    // reverb send
    if (opts.reverb) {
      const send = ctx.createGain(); send.gain.value = 0.35;
      node.connect(send); send.connect(this.reverbIn);
    }

    // tailFade: затухание в конце
    const dur = src.loop ? Infinity : buf.duration;
    if (opts.tailFade && isFinite(dur)) {
      const start = Math.max(t0, t0 + dur - opts.tailFade);
      g.gain.setValueAtTime(vol, start);
      g.gain.linearRampToValueAtTime(0.0001, t0 + dur);
    }

    // маршрутизация: личная цепочка (modeOverride) или общая шина
    let privateChain = null;
    const type = opts.type === 'music' ? 'music' : 'effects';
    const busGain = type === 'music' ? this.masterMusic : this.masterEffects;
    if (opts.modeOverride) {
      privateChain = this._makeChains(node, { sub: type === 'effects' });
      this.setDolbyIntensityPrivate(privateChain, this.dolby);
      privateChain.g[norm(opts.modeOverride)].gain.value = 1;
    } else {
      node.connect(busGain);
    }

    // старт
    const offset = clampNum(opts.offset || 0, 0, Math.max(0, buf.duration - 0.05));
    try { src.start(t0, offset); } catch (e) { return null; }

    // cutTo: обрезать длину
    if (opts.cutTo && isFinite(dur)) {
      const cutAt = t0 + Math.min(opts.cutTo, buf.duration);
      g.gain.setValueAtTime(vol, cutAt - 0.03);
      g.gain.linearRampToValueAtTime(0.0001, cutAt);
      try { src.stop(cutAt + 0.02); } catch (e) {}
    }

    const rec = { type, id, g, node, privateChain, stopped: false };
    this._chains.set(src, rec);
    this.activeSounds.add(src);

    src.addEventListener('ended', () => {
      this.activeSounds.delete(src);
      try { if (privateChain) this._disposeChain(privateChain); } catch (e) {}
      try { g.disconnect(); } catch (e) {}
    });

    if (type === 'music') this._log('play-music', 'старт музыки: ' + id, ['play(id, opts)']);
    return src;
  }

  setDolbyIntensityPrivate(ch, pct) {
    const w = clampNum(pct, 0, 100) / 100;
    ch.width.gain.value = 1 + 0.8 * w;
    ch.d1g.gain.value = 0.18 * w;
    ch.d2g.gain.value = 0.18 * w;
    if (ch.subGain) ch.subGain.gain.value = 0.30 * w;
  }
  _disposeChain(ch) {
    try {
      ch.routerIn.disconnect(); ch.out.disconnect();
      ch.g.mono.disconnect(); ch.g.stereo.disconnect(); ch.g.surround.disconnect();
    } catch (e) {}
  }

  stop(src) {
    if (!src) return;
    const rec = this._chains.get(src);
    const t = this.ctx ? this.ctx.currentTime : 0;
    try {
      if (rec) ramp(rec.g.gain, 0.0001, t, 0.04);
      src.loop = false;
      src.stop(t + 0.06);
    } catch (e) {}
    this.activeSounds.delete(src);
  }

  stopAll() {
    for (const src of [...this.activeSounds]) this.stop(src);
    this.activeSounds.clear();
    this._log('stop-all', 'остановлены все источники', ['stopAll()']);
  }

  // ---------- утилиты ----------
  _log(a, m, c, e, lv) {
    try { if (window.WLogs) window.WLogs[lv === 'error' ? 'error' : 'info']('sounds', a, m, c, e); } catch (x) {}
  }
}

function clampNum(v, a, b) { return Math.max(a, Math.min(b, Number(v) || 0)); }
function ramp(param, to, t, sec) {
  try {
    param.cancelScheduledValues(t);
    param.setValueAtTime(param.value, t);
    param.linearRampToValueAtTime(to, t + sec);
  } catch (e) { param.value = to; }
}

export const SoundsEngine = new Sounds();
window.SoundsEngine = SoundsEngine;
