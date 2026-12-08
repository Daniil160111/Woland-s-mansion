// Фон/sounds.js
// ============================================================================
// ЗВУКОВОЙ ДВИЖОК Woland's Mansion
// ----------------------------------------------------------------------------
// • AudioContext создаётся в suspended (требование браузеров до user gesture).
//   В play() вызывается ctx.resume() если state !== 'running' — звук пойдёт.
// • Громкость: шина = 0.8 × volumeToLinear(ползунок). Треки играют с volume=1.0.
//   Итог при 100% ползунке: 0.8 × 1.0 = 0.8 (-1.9 dB) — нормально слышно.
// • Нормализация по dBFS: эффекты → полоса -14 ±5%, музыка → gain=1 (шина).
// • Логи: ТОЛЬКО ошибки. Никакого спама.
// Публичный API: window.SoundsEngine
// ============================================================================
class SoundEngine {
  constructor() {
    this.ctx = null;
    this.masterMusic = null;
    this.masterEffects = null;
    this.limiter = null;
    this.loadedBuffers = {};
    this.activeSounds = new Set();
    this.currentMusicTrack = null;
    this.audioMode = 'stereo';
    this.volumes = { music: 0.8, effects: 0.8 };
    this.dolbyIntensity = 100;
    this.convolver = null;
    this.reverbGain = null;
    this._verticalImpulse = null;
    this._dolbyGraphs = new Set();
    this.normGain = {};
    this.normMeta = {};
    this.NORM_TARGET_DB = -14;
    this.NORM_BAND = 0.05;
    this.NORM_MAX_GAIN = 8;
    this.NORM_MIN_GAIN = 0.2;
    this.LEVEL_MIN = 6.0;
    this.LEVEL_CLAMP = [0.5, 2.0];
    this._chains = new WeakMap();
  }

  // ---------------------------------------------------------------- лог: только ошибки
  _err(action, message, code, error) {
    try { if (window.WLogs) WLogs.error('sounds', action, message, code, error); } catch (e) {}
  }

  // ---------------------------------------------------------------- init
  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { this._err('init-fail', 'Web Audio API недоступен', ['new AudioContext()']); return; }
    try {
      this.ctx = new AC();
    } catch (e) {
      this._err('init-fail', 'не удалось создать AudioContext', ['new AudioContext()'], e);
      return;
    }
    try {
      this.limiter = this.ctx.createDynamicsCompressor();
      this.limiter.threshold.value = -1.5;
      this.limiter.knee.value = 0;
      this.limiter.ratio.value = 20;
      this.limiter.attack.value = 0.003;
      this.limiter.release.value = 0.12;
      this.limiter.connect(this.ctx.destination);
    } catch (e) {
      this.limiter = null;
      this._err('limiter-fail', 'лимитер недоступен', ['createDynamicsCompressor()'], e);
    }
    this.masterMusic = this.ctx.createGain();
    this.masterEffects = this.ctx.createGain();
    const dest = this.limiter || this.ctx.destination;
    this.masterMusic.connect(dest);
    this.masterEffects.connect(dest);
    this.convolver = this.ctx.createConvolver();
    this.reverbGain = this.ctx.createGain();
    const rate = this.ctx.sampleRate;
    const length = Math.floor(rate * 2.5);
    const impulse = this.ctx.createBuffer(2, length, rate);
    for (let c = 0; c < 2; c++) {
      const d = impulse.getChannelData(c);
      for (let i = 0; i < length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 2.5);
    }
    this.convolver.buffer = impulse;
    this.convolver.connect(this.reverbGain);
    this.reverbGain.connect(this.masterEffects);
    this.reverbGain.gain.value = 0.3;
    this.setMasterVolume('music', this.volumes.music);
    this.setMasterVolume('effects', this.volumes.effects);
  }

  // ---------------------------------------------------------------- замер
  _measure(buffer) {
    let sum = 0, count = 0, peak = 0;
    for (let c = 0; c < buffer.numberOfChannels; c++) {
      const d = buffer.getChannelData(c);
      for (let i = 0; i < d.length; i++) {
        const s = d[i]; sum += s * s;
        const a = s < 0 ? -s : s; if (a > peak) peak = a;
      }
      count += d.length;
    }
    return { rms: count ? Math.sqrt(sum / count) : 0, peak };
  }

  // ---------------------------------------------------------------- выравнивание трека
  _levelTrack(buffer) {
    const sr = buffer.sampleRate, nc = buffer.numberOfChannels;
    const win = Math.floor(sr * 0.25), hop = Math.floor(sr * 0.05);
    const frames = Math.max(1, Math.floor(buffer.length / hop));
    const rmsArr = new Float32Array(frames);
    for (let f = 0; f < frames; f++) {
      const st = f * hop, en = Math.min(buffer.length, st + win);
      let sum = 0, cnt = 0;
      for (let c = 0; c < nc; c++) { const d = buffer.getChannelData(c); for (let i = st; i < en; i++) { sum += d[i] * d[i]; cnt++; } }
      rmsArr[f] = cnt ? Math.sqrt(sum / cnt) : 0;
    }
    const active = Array.from(rmsArr).filter(r => r > 0.001).sort((a, b) => a - b);
    if (active.length < 4) return false;
    const med = active[Math.floor(active.length / 2)];
    const gains = new Float32Array(frames);
    for (let f = 0; f < frames; f++) { const r = rmsArr[f]; gains[f] = r > 0.0008 ? Math.min(this.LEVEL_CLAMP[1], Math.max(this.LEVEL_CLAMP[0], med / r)) : 1; }
    const sm = Math.max(1, Math.round(0.3 * sr / hop)), smooth = new Float32Array(frames);
    for (let f = 0; f < frames; f++) { let acc = 0, cnt = 0; for (let k = Math.max(0, f - sm); k <= Math.min(frames - 1, f + sm); k++) { acc += gains[k]; cnt++; } smooth[f] = acc / cnt; }
    for (let c = 0; c < nc; c++) {
      const d = buffer.getChannelData(c);
      for (let i = 0; i < d.length; i++) { const pos = i / hop, f0 = Math.min(frames - 1, Math.floor(pos)), f1 = Math.min(frames - 1, f0 + 1), t = pos - f0; d[i] *= smooth[f0] + (smooth[f1] - smooth[f0]) * t; }
    }
    return true;
  }

  // ---------------------------------------------------------------- нормализация
  _normalize(id, buffer, kind) {
    if (kind === 'music') { this.normGain[id] = 1; this.normMeta[id] = { normalized: false, reason: 'music-bus' }; return 1; }
    let leveled = false;
    if (buffer.duration >= this.LEVEL_MIN) leveled = this._levelTrack(buffer);
    const { rms, peak } = this._measure(buffer);
    if (rms < 1e-4 || peak < 1e-4) { this.normGain[id] = 1; this.normMeta[id] = { normalized: false, reason: 'silence' }; return 1; }
    const target = Math.pow(10, this.NORM_TARGET_DB / 20);
    const lo = target * (1 - this.NORM_BAND), hi = target * (1 + this.NORM_BAND);
    let gain = 1;
    if (rms < lo) gain = lo / rms; else if (rms > hi) gain = hi / rms;
    gain = Math.min(gain, this.NORM_MAX_GAIN);
    gain = Math.max(gain, this.NORM_MIN_GAIN);
    gain = Math.min(gain, 0.98 / peak);
    this.normGain[id] = gain;
    this.normMeta[id] = { normalized: true, leveled, dbfs: +(20 * Math.log10(rms)).toFixed(1), gain: +gain.toFixed(3) };
    return gain;
  }

  getNormGain(id) { return this.normGain[id] != null ? this.normGain[id] : 1; }

  // ---------------------------------------------------------------- загрузка
  async loadSound(id, source, meta) {
    if (!this.ctx) { this._err('load-fail', id + ': нет AudioContext', ['if (!this.ctx)']); return; }
    const kind = (meta && meta.kind) || 'effects';
    try {
      let arrayBuffer;
      if (source instanceof Blob) { arrayBuffer = await source.arrayBuffer(); }
      else {
        const response = await fetch(source);
        if (!response.ok) throw new Error('HTTP ' + response.status);
        arrayBuffer = await response.arrayBuffer();
      }
      const buffer = await this.ctx.decodeAudioData(arrayBuffer);
      this.loadedBuffers[id] = buffer;
      this._normalize(id, buffer, kind);
    } catch (e) {
      this._err('load-fail', id + ': не загружен/не декодирован', ['fetch(source)', 'ctx.decodeAudioData(arrayBuffer)'], e);
    }
  }

  // ---------------------------------------------------------------- Dolby Vertical
  _dolbyParams(intensity) {
    const i = intensity / 100;
    return { sideGain: 0.2 + i * 0.7, midGain: 0.8 - i * 0.35, topShelf: 2 + i * 10, bottomShelf: 1 + i * 7, surround: i * 0.4, topDelay: 0.0001 + i * 0.0006, bottomDelay: 0.0001, phaseQ: 0.3 + i * 1.2 };
  }
  _getVerticalImpulse() {
    if (this._verticalImpulse) return this._verticalImpulse;
    const sr = this.ctx.sampleRate, len = Math.floor(sr * 1.2), imp = this.ctx.createBuffer(2, len, sr);
    for (let c = 0; c < 2; c++) { const d = imp.getChannelData(c); for (let j = 0; j < len; j++) d[j] = (Math.random() * 2 - 1) * Math.exp(-j / (sr * 0.2)); }
    this._verticalImpulse = imp; return imp;
  }
  _buildVerticalDolby(input, output) {
    const ctx = this.ctx, p = this._dolbyParams(this.dolbyIntensity);
    const splitter = ctx.createChannelSplitter(2), merger = ctx.createChannelMerger(2);
    const midGain = ctx.createGain(), sideGain = ctx.createGain(), inv = ctx.createGain();
    midGain.gain.value = p.midGain; sideGain.gain.value = p.sideGain; inv.gain.value = -1;
    const topShelf = ctx.createBiquadFilter(), bottomShelf = ctx.createBiquadFilter();
    topShelf.type = 'highshelf'; topShelf.frequency.value = 4000; topShelf.gain.value = p.topShelf;
    bottomShelf.type = 'lowshelf'; bottomShelf.frequency.value = 250; bottomShelf.gain.value = p.bottomShelf;
    const topDelay = ctx.createDelay(0.01), bottomDelay = ctx.createDelay(0.01);
    topDelay.delayTime.value = p.topDelay; bottomDelay.delayTime.value = p.bottomDelay;
    const topGain = ctx.createGain(), bottomGain = ctx.createGain(), surroundSend = ctx.createGain();
    surroundSend.gain.value = p.surround;
    const convolver = ctx.createConvolver(); convolver.buffer = this._getVerticalImpulse(); convolver.normalize = true;
    const apTop = ctx.createBiquadFilter(), apBot = ctx.createBiquadFilter();
    apTop.type = 'allpass'; apTop.frequency.value = 1200; apTop.Q.value = p.phaseQ;
    apBot.type = 'allpass'; apBot.frequency.value = 1200; apBot.Q.value = p.phaseQ;
    input.connect(splitter);
    splitter.connect(midGain, 0); splitter.connect(midGain, 1);
    splitter.connect(sideGain, 0); splitter.connect(inv, 1); inv.connect(sideGain);
    sideGain.connect(topShelf); topShelf.connect(topDelay); topDelay.connect(topGain);
    midGain.connect(bottomShelf); bottomShelf.connect(bottomDelay); bottomDelay.connect(bottomGain);
    sideGain.connect(surroundSend); surroundSend.connect(convolver); convolver.connect(topGain);
    topGain.connect(apTop); apTop.connect(merger, 0, 0);
    bottomGain.connect(apBot); apBot.connect(merger, 0, 1);
    merger.connect(output);
    const nodes = [splitter, merger, midGain, sideGain, inv, topShelf, bottomShelf, topDelay, bottomDelay, topGain, bottomGain, surroundSend, convolver, apTop, apBot];
    const graph = {
      apply: (intensity) => {
        const q = this._dolbyParams(intensity), t = ctx.currentTime, tau = 0.03;
        sideGain.gain.setTargetAtTime(q.sideGain, t, tau); midGain.gain.setTargetAtTime(q.midGain, t, tau);
        topShelf.gain.setTargetAtTime(q.topShelf, t, tau); bottomShelf.gain.setTargetAtTime(q.bottomShelf, t, tau);
        surroundSend.gain.setTargetAtTime(q.surround, t, tau); topDelay.delayTime.setTargetAtTime(q.topDelay, t, tau);
        apTop.Q.setTargetAtTime(q.phaseQ, t, tau); apBot.Q.setTargetAtTime(q.phaseQ, t, tau);
      },
      destroy: () => { nodes.forEach(n => { try { n.disconnect(); } catch (e) {} }); this._dolbyGraphs.delete(graph); }
    };
    this._dolbyGraphs.add(graph);
    return graph;
  }
  _buildMono(input, output) {
    const ctx = this.ctx, splitter = ctx.createChannelSplitter(2), merger = ctx.createChannelMerger(2), mg = ctx.createGain();
    mg.gain.value = 0.5;
    input.connect(splitter); splitter.connect(mg, 0); splitter.connect(mg, 1);
    mg.connect(merger, 0, 0); mg.connect(merger, 0, 1); merger.connect(output);
    const nodes = [splitter, merger, mg];
    return { apply() {}, destroy: () => { nodes.forEach(n => { try { n.disconnect(); } catch (e) {} }); } };
  }

  // ---------------------------------------------------------------- воспроизведение
  play(id, options) {
    options = options || {};
    if (!this.ctx || !this.loadedBuffers[id]) {
      this._err('play-miss', id + ': нет контекста или буфера', ['if (!ctx || !loadedBuffers[id])']);
      return null;
    }

    // ★ КРИТИЧЕСКОЕ: resume если suspended — без этого звука не будет ★
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    const {
      loop = false, type = 'effects', volume = 1.0, pan = 0,
      reverb = false, dolby = false, dolbyMode = 'none',
      modeOverride = null, panSweep = false, channelGains = null,
      tailFade = 0, cutTo = 0, loopEndOffset = 0, offset = 0
    } = options;

    const buffer = this.loadedBuffers[id];
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    if (loop) { source.loop = true; source.loopStart = 0; source.loopEnd = Math.max(0.1, buffer.duration - loopEndOffset); }

    const gainNode = this.ctx.createGain();
    const norm = this.getNormGain(id);
    const val = Math.max(0, volume) * norm;
    gainNode.gain.value = val;

    const targetBus = type === 'music' ? this.masterMusic : this.masterEffects;
    const chain = [gainNode];
    const t0 = this.ctx.currentTime;

    if (cutTo > 0) {
      try { source.stop(t0 + cutTo); } catch (e) {}
      gainNode.gain.cancelScheduledValues(t0);
      gainNode.gain.setValueAtTime(val, t0);
      gainNode.gain.linearRampToValueAtTime(0.0001, t0 + cutTo);
    } else if (tailFade > 0 && !loop && buffer.duration > tailFade) {
      gainNode.gain.setValueAtTime(val, t0 + buffer.duration - tailFade);
      gainNode.gain.linearRampToValueAtTime(0.0001, t0 + buffer.duration);
    }

    let endNode = gainNode, panner = null;
    if (panSweep && this.ctx.createStereoPanner) {
      panner = this.ctx.createStereoPanner(); panner.connect(gainNode); endNode = panner; chain.push(panner);
    }
    let cg = null;
    if (Array.isArray(channelGains) && channelGains.length === 2) {
      const gL = this.ctx.createGain(), gR = this.ctx.createGain(), mg = this.ctx.createChannelMerger(2);
      gL.gain.value = channelGains[0]; gR.gain.value = channelGains[1];
      gL.connect(mg, 0, 0); gR.connect(mg, 0, 1); mg.connect(endNode);
      cg = { gL, gR }; endNode = null; chain.push(gL, gR, mg);
    }

    const effectiveMode = modeOverride || (type === 'music' ? this.audioMode : null);
    const modeIsDolby = effectiveMode && ['dolby', 'surround', 'dolby-vertical'].includes(effectiveMode);
    const wantDolby = (type === 'music' && (dolby === true || dolbyMode === 'vertical-dolby' || dolbyMode === 'vertical-stereo' || modeIsDolby)) || (type !== 'music' && modeIsDolby);

    let modeGraph = null;
    if (cg) {
      const tmp = this.ctx.createGain();
      if (wantDolby) modeGraph = this._buildVerticalDolby(source, tmp);
      else if (effectiveMode === 'mono') modeGraph = this._buildMono(source, tmp);
      else source.connect(tmp);
      tmp.connect(cg.gL); tmp.connect(cg.gR); chain.push(tmp);
    } else if (wantDolby) {
      modeGraph = this._buildVerticalDolby(source, endNode);
    } else if (effectiveMode === 'mono') {
      modeGraph = this._buildMono(source, endNode);
    } else {
      source.connect(endNode);
    }

    if (type === 'effects' && !modeOverride) {
      if (pan !== 0 && this.ctx.createStereoPanner) {
        const sp = this.ctx.createStereoPanner(); sp.pan.value = Math.max(-1, Math.min(1, pan));
        source.disconnect(); source.connect(sp); sp.connect(gainNode); chain.push(sp);
      }
      gainNode.connect(targetBus);
      if (reverb) {
        const delayNode = this.ctx.createDelay(), feedbackGain = this.ctx.createGain(), filterNode = this.ctx.createBiquadFilter();
        delayNode.delayTime.value = 0.28; feedbackGain.gain.value = 0.35;
        filterNode.type = 'lowpass'; filterNode.frequency.value = 1200;
        gainNode.connect(delayNode); delayNode.connect(filterNode); filterNode.connect(feedbackGain);
        feedbackGain.connect(delayNode); feedbackGain.connect(targetBus);
        chain.push(delayNode, feedbackGain, filterNode);
      }
    } else {
      gainNode.connect(targetBus);
    }

    if (panSweep && panner) {
      const sweepDur = Math.max(0.2, Math.min(buffer.duration, cutTo || buffer.duration));
      panner.pan.setValueAtTime(-1, t0);
      panner.pan.linearRampToValueAtTime(1, t0 + sweepDur);
    }

    source.start(0, offset);
    this.activeSounds.add(source);
    this._chains.set(source, { chain, graph: modeGraph, id, type });
    source.onended = () => this._cleanup(source);
    return source;
  }

  _cleanup(source) {
    this.activeSounds.delete(source);
    try { source.disconnect(); } catch (e) {}
    const rec = this._chains.get(source);
    if (rec) {
      rec.chain.forEach(n => { try { n.disconnect(); } catch (e) {} });
      if (rec.graph) rec.graph.destroy();
      this._chains.delete(source);
    }
  }

  stop(source) {
    if (!source) return;
    try { source.stop(); } catch (e) {}
    this._cleanup(source);
  }

  stopAll() {
    [...this.activeSounds].forEach(s => { try { s.stop(); } catch (e) {} this._cleanup(s); });
    this.activeSounds.clear();
    this._dolbyGraphs.forEach(g => g.destroy());
    this._dolbyGraphs.clear();
    this.currentMusicTrack = null;
  }

  // ---------------------------------------------------------------- шины
  setMasterVolume(type, value) {
    const v = Math.max(0, Math.min(2, Number(value) || 0));
    this.volumes[type] = v;
    if (!this.ctx) return;
    const bus = type === 'music' ? this.masterMusic : this.masterEffects;
    if (bus && bus.gain) bus.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
  }

  setAudioMode(mode) {
    if (mode === 'surround' || mode === 'dolby-vertical') mode = 'dolby';
    this.audioMode = mode;
  }

  setDolbyIntensity(value) {
    this.dolbyIntensity = Math.max(0, Math.min(100, Number(value) || 0));
    this._dolbyGraphs.forEach(g => g.apply(this.dolbyIntensity));
  }

  isReady() { return !!this.ctx && this.ctx.state === 'running'; }

  stats() {
    return {
      ready: this.isReady(),
      state: this.ctx ? this.ctx.state : 'none',
      sampleRate: this.ctx ? this.ctx.sampleRate : 0,
      volumes: { ...this.volumes },
      audioMode: this.audioMode,
      buffersLoaded: Object.keys(this.loadedBuffers).length,
      activeSounds: this.activeSounds.size,
      dolbyGraphs: this._dolbyGraphs.size,
      limiter: !!this.limiter
    };
  }
}

window.SoundsEngine = new SoundEngine();
