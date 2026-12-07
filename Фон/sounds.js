// Фон/sounds.js
// ============================================================================
// ЗВУКОВОЙ ДВИЖОК Woland's Mansion (сервисный блок, не знает о других блоках)
// ----------------------------------------------------------------------------
// • Нормализация громкости по dBFS: эффекты приводятся к полосе -14 dBFS ±5%,
//   длинные треки (>= LEVEL_MIN) сначала выравниваются внутри себя (оконный AGC).
// • МУЗЫКА нормализацию НЕ проходит (gain = 1) — её уровень задаёт шина.
// • Кривая громкости ползунка живёт ТОЛЬКО в шине (Settings.volumeToLinear):
//     0..100%  — линейный уровень устройства (100% = 0 dB, «100% телефона»);
//     101..150% — аппаратное усиление +0.12 dB/% (150% = +6 dB ≈ ×2).
//   Поэтому gainNode.gain.value = volume(художественный) × normGain, а множитель
//   ползунка применяется один раз — в setMasterVolume. Двойного усиления нет.
// • Лимитер (DynamicsCompressor) на мастер-шине защищает от клиппинга при >100%.
// • На каждое действие — свой лог через window.WLogs.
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

    // нормализация
    this.normGain = {};
    this.normMeta = {};
    this.NORM_TARGET_DB = -14;
    this.NORM_BAND = 0.05;
    this.NORM_MAX_GAIN = 8;
    this.NORM_MIN_GAIN = 0.2;
    this.LEVEL_MIN = 6.0;
    this.LEVEL_CLAMP = [0.5, 2.0];

    // учёт цепочек для корректной очистки
    this._chains = new WeakMap();
  }

  // ---------------------------------------------------------------- лог-хелпер
  _log(action, message, code, error, level, data) {
    try {
      if (!window.WLogs) return;
      const fn = level === 'error' ? WLogs.error
               : level === 'warn'  ? WLogs.warn
               : level === 'debug' ? WLogs.debug
               : WLogs.info;
      fn.call(WLogs, 'sounds', action, message, code, error, data);
    } catch (e) {}
  }

  // ---------------------------------------------------------------- init
  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
        this._log('init-resume', 'AudioContext возобновлён', ['ctx.resume()'], null, 'debug');
      }
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) {
      this._log('init-fail', 'Web Audio API недоступен — звук отключён', ['new AudioContext()'], null, 'error');
      if (window.WError) WError.runtime('Web Audio API недоступен');
      return;
    }
    try {
      this.ctx = new AC();
    } catch (e) {
      this._log('init-fail', 'не удалось создать AudioContext', ['new AudioContext()'], e, 'error');
      return;
    }

    // лимитер на мастере — защита от клиппинга при усилении >100%
    try {
      this.limiter = this.ctx.createDynamicsCompressor();
      this.limiter.threshold.value = -1.5;
      this.limiter.knee.value = 0;
      this.limiter.ratio.value = 20;
      this.limiter.attack.value = 0.003;
      this.limiter.release.value = 0.12;
      this.limiter.connect(this.ctx.destination);
      this._log('limiter', 'DynamicsCompressor подключён к master (threshold=-1.5, ratio=20)',
        ['createDynamicsCompressor()', 'limiter.connect(destination)']);
    } catch (e) {
      this.limiter = null;
      this._log('limiter-fail', 'лимитер недоступен — мастер идёт напрямую', ['createDynamicsCompressor()'], e, 'warn');
    }

    this.masterMusic = this.ctx.createGain();
    this.masterEffects = this.ctx.createGain();
    const dest = this.limiter || this.ctx.destination;
    this.masterMusic.connect(dest);
    this.masterEffects.connect(dest);

    // реверберация для эффектов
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

    this.ctx.addEventListener && this.ctx.addEventListener('statechange', () => {
      this._log('statechange', 'AudioContext state = ' + this.ctx.state, ["ctx.addEventListener('statechange')"], null, 'debug');
    });

    this._log('init', 'AudioContext создан, sampleRate=' + rate + ', лимитер=' + (this.limiter ? 'on' : 'off'),
      ['new AudioContext()', 'masterMusic/masterEffects → limiter → destination', 'convolver → reverbGain → masterEffects']);
  }

  // ---------------------------------------------------------------- замер громкости
  _measure(buffer) {
    let sum = 0, count = 0, peak = 0;
    for (let c = 0; c < buffer.numberOfChannels; c++) {
      const d = buffer.getChannelData(c);
      for (let i = 0; i < d.length; i++) {
        const s = d[i];
        sum += s * s;
        const a = s < 0 ? -s : s;
        if (a > peak) peak = a;
      }
      count += d.length;
    }
    const rms = count ? Math.sqrt(sum / count) : 0;
    this._log('measure', 'RMS=' + (20 * Math.log10(rms || 1e-9)).toFixed(1) + ' dBFS, peak=' + peak.toFixed(3) +
      ' (' + buffer.numberOfChannels + 'ch, ' + buffer.length + ' frames)',
      ['for channels: sum += s*s', 'rms = sqrt(sum/count)', 'peak = max|s|'], null, 'debug',
      { rms: rms, peak: peak, dbfs: +(20 * Math.log10(rms || 1e-9)).toFixed(2), channels: buffer.numberOfChannels, frames: buffer.length });
    return { rms: rms, peak: peak };
  }

  // ---------------------------------------------------------------- выравнивание трека
  _levelTrack(buffer) {
    const sr = buffer.sampleRate;
    const nc = buffer.numberOfChannels;
    const win = Math.floor(sr * 0.25);
    const hop = Math.floor(sr * 0.05);
    const frames = Math.max(1, Math.floor(buffer.length / hop));
    const rmsArr = new Float32Array(frames);

    for (let f = 0; f < frames; f++) {
      const st = f * hop;
      const en = Math.min(buffer.length, st + win);
      let sum = 0, cnt = 0;
      for (let c = 0; c < nc; c++) {
        const d = buffer.getChannelData(c);
        for (let i = st; i < en; i++) { sum += d[i] * d[i]; cnt++; }
      }
      rmsArr[f] = cnt ? Math.sqrt(sum / cnt) : 0;
    }

    const active = Array.from(rmsArr).filter(r => r > 0.001).sort((a, b) => a - b);
    if (active.length < 4) {
      this._log('level-skip', 'слишком мало активных окон (' + active.length + ') — выравнивание пропущено',
        ['active = rmsArr.filter(>0.001)'], null, 'debug');
      return false;
    }
    const med = active[Math.floor(active.length / 2)];
    const gains = new Float32Array(frames);
    for (let f = 0; f < frames; f++) {
      const r = rmsArr[f];
      gains[f] = r > 0.0008 ? Math.min(this.LEVEL_CLAMP[1], Math.max(this.LEVEL_CLAMP[0], med / r)) : 1;
    }
    const sm = Math.max(1, Math.round(0.3 * sr / hop));
    const smooth = new Float32Array(frames);
    for (let f = 0; f < frames; f++) {
      let acc = 0, cnt = 0;
      for (let k = Math.max(0, f - sm); k <= Math.min(frames - 1, f + sm); k++) { acc += gains[k]; cnt++; }
      smooth[f] = acc / cnt;
    }
    for (let c = 0; c < nc; c++) {
      const d = buffer.getChannelData(c);
      for (let i = 0; i < d.length; i++) {
        const pos = i / hop;
        const f0 = Math.min(frames - 1, Math.floor(pos));
        const f1 = Math.min(frames - 1, f0 + 1);
        const t = pos - f0;
        d[i] *= smooth[f0] + (smooth[f1] - smooth[f0]) * t;
      }
    }
    this._log('level-track', 'трек выровнен: медиана ' + (20 * Math.log10(med || 1e-9)).toFixed(1) +
      ' dBFS, окон ' + frames + ', clamp ×' + this.LEVEL_CLAMP[0] + '..×' + this.LEVEL_CLAMP[1],
      ['med = median(active)', 'gains[f] = clamp(med/rms, 0.5, 2)', 'smooth window 0.3s', 'd[i] *= interp(gains)']);
    return true;
  }

  // ---------------------------------------------------------------- нормализация
  _normalize(id, buffer, kind) {
    if (kind === 'music') {
      this.normGain[id] = 1;
      this.normMeta[id] = { normalized: false, leveled: false, reason: 'music-bus', dbfs: null, gain: 1 };
      this._log('normalize-skip', id + ': музыка → gain 1 (уровень задаёт шина, не dBFS)',
        ['if (kind === "music") return 1']);
      return 1;
    }

    let leveled = false;
    if (buffer.duration >= this.LEVEL_MIN) leveled = this._levelTrack(buffer);

    const { rms, peak } = this._measure(buffer);
    if (rms < 1e-4 || peak < 1e-4) {
      this.normGain[id] = 1;
      this.normMeta[id] = { normalized: false, leveled: leveled, reason: 'silence', dbfs: null, gain: 1 };
      this._log('normalize-skip', id + ': тишина (rms<1e-4) → gain 1', ['if (rms < 1e-4) return 1'], null, 'warn');
      return 1;
    }

    const target = Math.pow(10, this.NORM_TARGET_DB / 20);
    const lo = target * (1 - this.NORM_BAND);
    const hi = target * (1 + this.NORM_BAND);
    let gain = 1;
    if (rms < lo) gain = lo / rms;
    else if (rms > hi) gain = hi / rms;

    gain = Math.min(gain, this.NORM_MAX_GAIN);
    gain = Math.max(gain, this.NORM_MIN_GAIN);
    const peakGuard = 0.98 / peak;
    if (gain > peakGuard) {
      this._log('normalize-peakguard', id + ': gain ограничен пиком ×' + gain.toFixed(2) + ' → ×' + peakGuard.toFixed(2),
        ['gain = min(gain, 0.98/peak)'], null, 'debug');
      gain = peakGuard;
    }

    const db = 20 * Math.log10(rms);
    this.normGain[id] = gain;
    this.normMeta[id] = {
      normalized: true, leveled: leveled, reason: 'band',
      dbfs: +db.toFixed(1), gain: +gain.toFixed(3),
      bandDb: [+(20 * Math.log10(lo)).toFixed(1), +(20 * Math.log10(hi)).toFixed(1)]
    };
    this._log('normalize', id + ': ' + db.toFixed(1) + ' dBFS → ×' + gain.toFixed(2) +
      ' (полоса ' + (20 * Math.log10(lo)).toFixed(1) + '..' + (20 * Math.log10(hi)).toFixed(1) + ' dBFS' +
      (leveled ? ', выровнен' : '') + ')',
      ['target = 10^(-14/20)', 'lo/hi = target*(1∓0.05)', 'gain = lo/rms | hi/rms', 'clamp(gain, 0.2, 8)']);
    return gain;
  }

  getNormGain(id) { return this.normGain[id] != null ? this.normGain[id] : 1; }
  getNormInfo(id) { return this.normMeta[id] || null; }

  // ---------------------------------------------------------------- загрузка
  async loadSound(id, source, meta) {
    if (!this.ctx) {
      this._log('load-fail', id + ': AudioContext не инициализирован', ['if (!this.ctx) return'], null, 'warn');
      return;
    }
    const kind = (meta && meta.kind) || 'effects';
    const t0 = performance.now();
    try {
      let arrayBuffer;
      if (source instanceof Blob) {
        arrayBuffer = await source.arrayBuffer();
        this._log('load-blob', id + ': декодирование из Blob (' + (source.size || 0) + ' байт)', ['source.arrayBuffer()'], null, 'debug');
      } else {
        const response = await fetch(source);
        if (!response.ok) throw new Error('HTTP ' + response.status);
        arrayBuffer = await response.arrayBuffer();
        this._log('load-fetch', id + ': загружен ' + source + ' (' + arrayBuffer.byteLength + ' байт)',
          ['fetch(source)', 'response.arrayBuffer()'], null, 'debug');
      }
      const buffer = await this.ctx.decodeAudioData(arrayBuffer);
      this.loadedBuffers[id] = buffer;
      this._normalize(id, buffer, kind);
      const dt = Math.round(performance.now() - t0);
      this._log('load-ok', id + ' [' + kind + ']: ' + buffer.duration.toFixed(2) + 'с, ' +
        buffer.numberOfChannels + 'ch, ' + buffer.sampleRate + 'Hz, ' + dt + 'мс',
        ['ctx.decodeAudioData(arrayBuffer)', '_normalize(id, buffer, kind)'], null, 'info', { ms: dt });
    } catch (e) {
      const dt = Math.round(performance.now() - t0);
      this._log('load-fail', id + ': не загружен/не декодирован (' + dt + 'мс)',
        ['fetch(source)', 'ctx.decodeAudioData(arrayBuffer)'], e, 'error');
    }
  }

  // ---------------------------------------------------------------- Dolby Vertical
  _dolbyParams(intensity) {
    const i = intensity / 100;
    return {
      sideGain: 0.2 + i * 0.7, midGain: 0.8 - i * 0.35,
      topShelf: 2 + i * 10, bottomShelf: 1 + i * 7,
      surround: i * 0.4, topDelay: 0.0001 + i * 0.0006,
      bottomDelay: 0.0001, phaseQ: 0.3 + i * 1.2
    };
  }

  _getVerticalImpulse() {
    if (this._verticalImpulse) return this._verticalImpulse;
    const sr = this.ctx.sampleRate;
    const len = Math.floor(sr * 1.2);
    const imp = this.ctx.createBuffer(2, len, sr);
    for (let c = 0; c < 2; c++) {
      const d = imp.getChannelData(c);
      for (let j = 0; j < len; j++) d[j] = (Math.random() * 2 - 1) * Math.exp(-j / (sr * 0.2));
    }
    this._verticalImpulse = imp;
    this._log('impulse', 'импульс Dolby Vertical сгенерирован (' + len + ' frames)', ['createBuffer(2, sr*1.2)', 'exp decay 0.2s']);
    return imp;
  }

  _buildVerticalDolby(input, output) {
    const ctx = this.ctx;
    const p = this._dolbyParams(this.dolbyIntensity);
    const splitter = ctx.createChannelSplitter(2);
    const merger = ctx.createChannelMerger(2);
    const midGain = ctx.createGain(); midGain.gain.value = p.midGain;
    const sideGain = ctx.createGain(); sideGain.gain.value = p.sideGain;
    const inv = ctx.createGain(); inv.gain.value = -1;

    const topShelf = ctx.createBiquadFilter();
    topShelf.type = 'highshelf'; topShelf.frequency.value = 4000; topShelf.gain.value = p.topShelf;
    const bottomShelf = ctx.createBiquadFilter();
    bottomShelf.type = 'lowshelf'; bottomShelf.frequency.value = 250; bottomShelf.gain.value = p.bottomShelf;

    const topDelay = ctx.createDelay(0.01); topDelay.delayTime.value = p.topDelay;
    const bottomDelay = ctx.createDelay(0.01); bottomDelay.delayTime.value = p.bottomDelay;
    const topGain = ctx.createGain();
    const bottomGain = ctx.createGain();

    const surroundSend = ctx.createGain(); surroundSend.gain.value = p.surround;
    const convolver = ctx.createConvolver();
    convolver.buffer = this._getVerticalImpulse();
    convolver.normalize = true;

    const apTop = ctx.createBiquadFilter();
    apTop.type = 'allpass'; apTop.frequency.value = 1200; apTop.Q.value = p.phaseQ;
    const apBot = ctx.createBiquadFilter();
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

    const nodes = [splitter, merger, midGain, sideGain, inv, topShelf, bottomShelf,
                   topDelay, bottomDelay, topGain, bottomGain, surroundSend, convolver, apTop, apBot];

    const graph = {
      apply: (intensity) => {
        const q = this._dolbyParams(intensity);
        const t = ctx.currentTime, tau = 0.03;
        sideGain.gain.setTargetAtTime(q.sideGain, t, tau);
        midGain.gain.setTargetAtTime(q.midGain, t, tau);
        topShelf.gain.setTargetAtTime(q.topShelf, t, tau);
        bottomShelf.gain.setTargetAtTime(q.bottomShelf, t, tau);
        surroundSend.gain.setTargetAtTime(q.surround, t, tau);
        topDelay.delayTime.setTargetAtTime(q.topDelay, t, tau);
        apTop.Q.setTargetAtTime(q.phaseQ, t, tau);
        apBot.Q.setTargetAtTime(q.phaseQ, t, tau);
        this._log('dolby-apply', 'параметры Dolby обновлены (intensity=' + intensity + ')',
          ['sideGain/midGain/shelves/delay/allpass .setTargetAtTime'], null, 'debug');
      },
      destroy: () => {
        nodes.forEach(n => { try { n.disconnect(); } catch (e) {} });
        this._dolbyGraphs.delete(graph);
        this._log('dolby-destroy', 'граф Dolby Vertical разобран (' + nodes.length + ' узлов)',
          ['nodes.forEach(disconnect)', '_dolbyGraphs.delete(graph)'], null, 'debug');
      }
    };
    this._dolbyGraphs.add(graph);
    this._log('dolby-build', 'граф Dolby Vertical собран (mid/side/shelf/delay/allpass/convolver)',
      ['splitter→mid/side', 'side→topShelf→topDelay→topGain', 'mid→bottomShelf→bottomDelay→bottomGain',
       'side→surround→convolver→topGain', 'apTop/apBot→merger→output']);
    return graph;
  }

  _buildMono(input, output) {
    const ctx = this.ctx;
    const splitter = ctx.createChannelSplitter(2);
    const merger = ctx.createChannelMerger(2);
    const mg = ctx.createGain(); mg.gain.value = 0.5;
    input.connect(splitter);
    splitter.connect(mg, 0); splitter.connect(mg, 1);
    mg.connect(merger, 0, 0); mg.connect(merger, 0, 1);
    merger.connect(output);
    const nodes = [splitter, merger, mg];
    this._log('mono-build', 'моно-граф собран (L+R → оба канала ×0.5)',
      ['splitter→mg(0.5)→merger→output']);
    return {
      apply() {},
      destroy: () => { nodes.forEach(n => { try { n.disconnect(); } catch (e) {} }); this._log('mono-destroy', 'моно-граф разобран', ['nodes.forEach(disconnect)'], null, 'debug'); }
    };
  }

  // ---------------------------------------------------------------- воспроизведение
  play(id, options) {
    options = options || {};
    if (!this.ctx || !this.loadedBuffers[id]) {
      this._log('play-miss', id + ': нет контекста или буфера — звук не воспроизведён',
        ['if (!ctx || !loadedBuffers[id]) return null'], null, 'warn');
      return null;
    }

    const {
      loop = false, type = 'effects', volume = 1.0, pan = 0,
      reverb = false, dolby = false, dolbyMode = 'none',
      modeOverride = null, panSweep = false, channelGains = null,
      tailFade = 0, cutTo = 0,
      loopEndOffset = 0, offset = 0
    } = options;

    const buffer = this.loadedBuffers[id];
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    if (loop) {
      source.loop = true;
      source.loopStart = 0;
      source.loopEnd = Math.max(0.1, buffer.duration - loopEndOffset);
    }

    const gainNode = this.ctx.createGain();
    const norm = this.getNormGain(id);
    const val = Math.max(0, volume) * norm;   // ★ множитель ползунка — только в шине ★
    gainNode.gain.value = val;

    const targetBus = type === 'music' ? this.masterMusic : this.masterEffects;
    const chain = [gainNode];
    const t0 = this.ctx.currentTime;

    if (cutTo > 0) {
      try { source.stop(t0 + cutTo); } catch (e) {}
      gainNode.gain.cancelScheduledValues(t0);
      gainNode.gain.setValueAtTime(val, t0);
      gainNode.gain.linearRampToValueAtTime(0.0001, t0 + cutTo);
      this._log('play-cutto', id + ': обрезка до ' + cutTo + 'с с затуханием',
        ['source.stop(t0+cutTo)', 'gain.linearRampToValueAtTime(0.0001, t0+cutTo)'], null, 'debug');
    } else if (tailFade > 0 && !loop && buffer.duration > tailFade) {
      gainNode.gain.setValueAtTime(val, t0 + buffer.duration - tailFade);
      gainNode.gain.linearRampToValueAtTime(0.0001, t0 + buffer.duration);
      this._log('play-tailfade', id + ': хвостовое затухание ' + tailFade + 'с',
        ['gain.setValueAtTime(val, dur-tail)', 'gain.linearRampToValueAtTime(0.0001, dur)'], null, 'debug');
    }

    let endNode = gainNode;
    let panner = null;
    if (panSweep && this.ctx.createStereoPanner) {
      panner = this.ctx.createStereoPanner();
      panner.connect(gainNode);
      endNode = panner;
      chain.push(panner);
      this._log('play-pansweep', id + ': панорама L→R включена', ['createStereoPanner()', 'panner.connect(gainNode)'], null, 'debug');
    }

    let cg = null;
    if (Array.isArray(channelGains) && channelGains.length === 2) {
      const gL = this.ctx.createGain(); gL.gain.value = channelGains[0];
      const gR = this.ctx.createGain(); gR.gain.value = channelGains[1];
      const mg = this.ctx.createChannelMerger(2);
      gL.connect(mg, 0, 0); gR.connect(mg, 0, 1);
      mg.connect(endNode);
      cg = { gL: gL, gR: gR };
      endNode = null;
      chain.push(gL, gR, mg);
      this._log('play-channels', id + ': баланс каналов L=' + channelGains[0] + ' R=' + channelGains[1],
        ['gL/gR gains', 'merger→endNode'], null, 'debug');
    }

    const effectiveMode = modeOverride || (type === 'music' ? this.audioMode : null);
    const modeIsDolby = effectiveMode && ['dolby', 'surround', 'dolby-vertical'].includes(effectiveMode);
    const wantDolby = (type === 'music' && (dolby === true || dolbyMode === 'vertical-dolby' || dolbyMode === 'vertical-stereo' || modeIsDolby))
                   || (type !== 'music' && modeIsDolby);

    let modeGraph = null;
    if (cg) {
      const tmp = this.ctx.createGain();
      if (wantDolby) modeGraph = this._buildVerticalDolby(source, tmp);
      else if (effectiveMode === 'mono') modeGraph = this._buildMono(source, tmp);
      else source.connect(tmp);
      tmp.connect(cg.gL); tmp.connect(cg.gR);
      chain.push(tmp);
    } else if (wantDolby) {
      modeGraph = this._buildVerticalDolby(source, endNode);
    } else if (effectiveMode === 'mono') {
      modeGraph = this._buildMono(source, endNode);
    } else {
      source.connect(endNode);
    }

    if (type === 'effects' && !modeOverride) {
      if (pan !== 0 && this.ctx.createStereoPanner) {
        const sp = this.ctx.createStereoPanner();
        sp.pan.value = Math.max(-1, Math.min(1, pan));
        source.disconnect();
        source.connect(sp); sp.connect(gainNode);
        chain.push(sp);
        this._log('play-pan', id + ': стерео-панорама pan=' + sp.pan.value.toFixed(2),
          ['createStereoPanner()', 'sp.pan.value = clamp(pan)'], null, 'debug');
      }
      gainNode.connect(targetBus);
      if (reverb) {
        const delayNode = this.ctx.createDelay(); delayNode.delayTime.value = 0.28;
        const feedbackGain = this.ctx.createGain(); feedbackGain.gain.value = 0.35;
        const filterNode = this.ctx.createBiquadFilter();
        filterNode.type = 'lowpass'; filterNode.frequency.value = 1200;
        gainNode.connect(delayNode);
        delayNode.connect(filterNode); filterNode.connect(feedbackGain);
        feedbackGain.connect(delayNode); feedbackGain.connect(targetBus);
        chain.push(delayNode, feedbackGain, filterNode);
        this._log('play-reverb', id + ': эхо включено (delay 0.28с, feedback 0.35, lp 1200Hz)',
          ['gain→delay→lp→feedback→delay/bus'], null, 'debug');
      }
    } else {
      gainNode.connect(targetBus);
    }

    if (panSweep && panner) {
      const sweepDur = Math.max(0.2, Math.min(buffer.duration, cutTo || buffer.duration));
      panner.pan.setValueAtTime(-1, t0);
      panner.pan.linearRampToValueAtTime(1, t0 + sweepDur);
      this._log('play-pansweep-ramp', id + ': панорама -1→+1 за ' + sweepDur.toFixed(2) + 'с',
        ['panner.pan.setValueAtTime(-1)', 'panner.pan.linearRampToValueAtTime(1, t0+dur)'], null, 'debug');
    }

    source.start(0, offset);
    this.activeSounds.add(source);
    this._chains.set(source, { chain: chain, graph: modeGraph, id: id, type: type });

    source.onended = () => this._cleanup(source);

    this._log('gain-calc', id + ' [' + type + ']: vol=' + volume.toFixed(3) + ' × norm=' + norm.toFixed(2) +
      ' = ' + val.toFixed(3) + ' | bus(' + type + ')=' + (this.volumes[type] != null ? this.volumes[type].toFixed(3) : '?'),
      ['gainNode.gain.value = volume * getNormGain(id)', 'bus = base * sliderCurve (в setMasterVolume)'],
      null, 'info', { volume: volume, norm: +norm.toFixed(3), gain: +val.toFixed(4), bus: this.volumes[type] });

    this._log('play', id + ' [' + type + '] запущен (offset=' + offset.toFixed(2) + ', loop=' + loop +
      ', mode=' + (effectiveMode || '-') + ', dolby=' + wantDolby + ')',
      ['source.start(0, offset)', 'activeSounds.add(source)']);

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
      this._log('cleanup', rec.id + ': цепочка очищена (' + rec.chain.length + ' узлов' + (rec.graph ? ' + граф' : '') + ')',
        ['activeSounds.delete', 'chain.forEach(disconnect)', 'graph.destroy()'], null, 'debug');
    }
  }

  stop(source) {
    if (!source) return;
    try { source.stop(); } catch (e) {}
    this._cleanup(source);
    this._log('stop', 'звук остановлен вручную', ['source.stop()', '_cleanup(source)'], null, 'debug');
  }

  stopAll() {
    const n = this.activeSounds.size;
    [...this.activeSounds].forEach(s => { try { s.stop(); } catch (e) {} this._cleanup(s); });
    this.activeSounds.clear();
    this._dolbyGraphs.forEach(g => g.destroy());
    this._dolbyGraphs.clear();
    this.currentMusicTrack = null;
    this._log('stop-all', 'остановлено звуков: ' + n + ', графов Dolby: очищены',
      ['activeSounds.forEach(stop)', '_dolbyGraphs.forEach(destroy)', 'currentMusicTrack = null']);
  }

  // ---------------------------------------------------------------- шины громкости
  setMasterVolume(type, value) {
    const v = Math.max(0, Math.min(2, Number(value) || 0));
    this.volumes[type] = v;
    if (!this.ctx) {
      this._log('bus-set-deferred', type + ' = ' + v.toFixed(3) + ' (контекст ещё не создан, применится в init)',
        ['this.volumes[type] = v'], null, 'debug');
      return;
    }
    const bus = type === 'music' ? this.masterMusic : this.masterEffects;
    if (bus && bus.gain) {
      bus.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
      const db = v > 0 ? (20 * Math.log10(v)).toFixed(1) : '-∞';
      this._log('bus-volume', type + ' → ' + v.toFixed(3) + ' (' + db + ' dB относительно базы)',
        ['bus.gain.setTargetAtTime(v, now, 0.05)']);
    }
  }

  setAudioMode(mode) {
    if (mode === 'surround' || mode === 'dolby-vertical') mode = 'dolby';
    const prev = this.audioMode;
    this.audioMode = mode;
    this._log('set-audio-mode', prev + ' → ' + mode, ['this.audioMode = mode']);
  }

  setDolbyIntensity(value) {
    const v = Math.max(0, Math.min(100, Number(value) || 0));
    const prev = this.dolbyIntensity;
    this.dolbyIntensity = v;
    this._dolbyGraphs.forEach(g => g.apply(v));
    if (prev !== v) this._log('dolby-intensity', 'интенсивность Dolby ' + prev + ' → ' + v,
      ['this.dolbyIntensity = v', '_dolbyGraphs.forEach(g => g.apply(v))']);
  }

  // ---------------------------------------------------------------- сервис
  isReady() { return !!this.ctx && this.ctx.state === 'running'; }

  stats() {
    const s = {
      ready: this.isReady(),
      state: this.ctx ? this.ctx.state : 'none',
      sampleRate: this.ctx ? this.ctx.sampleRate : 0,
      volumes: { ...this.volumes },
      audioMode: this.audioMode,
      dolbyIntensity: this.dolbyIntensity,
      buffersLoaded: Object.keys(this.loadedBuffers).length,
      activeSounds: this.activeSounds.size,
      dolbyGraphs: this._dolbyGraphs.size,
      limiter: !!this.limiter
    };
    this._log('stats', 'буферов=' + s.buffersLoaded + ', активных=' + s.activeSounds +
      ', гр.Dolby=' + s.dolbyGraphs + ', music=' + s.volumes.music.toFixed(3) + ', fx=' + s.volumes.effects.toFixed(3),
      ['stats()'], null, 'debug', s);
    return s;
  }

  listNormalized() {
    const out = {};
    for (const id in this.normMeta) out[id] = this.normMeta[id];
    this._log('list-normalized', 'нормализованных записей: ' + Object.keys(out).length, ['for id in normMeta'], null, 'debug');
    return out;
  }
}

window.SoundsEngine = new SoundEngine();
