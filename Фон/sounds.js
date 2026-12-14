// Фон/sounds.js
// Realitic Atmosphere — звуковой движок (сервисный блок).
// Нормализация по флагу normalize: true → RMS к -14 dBFS ±5%, длинные треки AGC;
// false → как есть. Дефолт: effects → true, music → false.
// ★ play() НЕ проверяет ctx.state — если ctx suspended, source.start() ставит
//   звук в очередь и он заиграет после resume() (работает на Android/Desktop).
class SoundEngine {
    constructor() {
        this.ctx = null;
        this.masterMusic = null;
        this.masterEffects = null;
        this.loadedBuffers = {};
        this.activeSounds = new Set();
        this.currentMusicTrack = null;
        this.audioMode = 'stereo';
        this.volumes = { music: 0.32, effects: 0.8 };
        this.dolbyIntensity = 100;
        this._dolbyGraphs = new Set();
        this._chains = new WeakMap();

        this.normGain = {};
        this.normMeta = {};
        this.NORM_TARGET_DB = -14;
        this.NORM_BAND = 0.05;
        this.NORM_MAX_GAIN = 8;
        this.NORM_MIN_GAIN = 0.2;
        this.LEVEL_MIN = 6.0;
        this.LEVEL_CLAMP = [0.5, 2.0];
    }

    _err(action, message, code, error) {
        try { if (window.WLogs) WLogs.error('sounds', action, message, code, error); } catch (e) {}
        try { console.error('[sounds]', action, message, code || '', error || ''); } catch (e) {}
    }

    // ★ СИНХРОННЫЙ вызов внутри жеста ★
    unlock() {
        if (!this.ctx) this._createContext();
        if (this.ctx && this.ctx.state === 'suspended') {
            try { this.ctx.resume().catch(() => {}); } catch (e) {}
        }
    }

    _createContext() {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) { this._err('init-fail', 'Web Audio API недоступен', ['new AudioContext()']); return null; }
        try {
            this.ctx = new AudioContext();
        } catch (e) {
            this._err('init-fail', 'не удалось создать AudioContext', ['new AudioContext()'], e);
            return null;
        }
        this.masterMusic = this.ctx.createGain();
        this.masterEffects = this.ctx.createGain();
        this.masterMusic.connect(this.ctx.destination);
        this.masterEffects.connect(this.ctx.destination);
        this.setMasterVolume('music', this.volumes.music);
        this.setMasterVolume('effects', this.volumes.effects);
        return this.ctx;
    }

    async init() {
        if (this.ctx) {
            if (this.ctx.state === 'suspended') {
                try { await this.ctx.resume(); } catch (e) {}
            }
            return this.ctx;
        }
        this._createContext();
        if (this.ctx && this.ctx.state === 'suspended') {
            try { await this.ctx.resume(); } catch (e) {}
        }
        return this.ctx;
    }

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
        return { rms: count ? Math.sqrt(sum / count) : 0, peak };
    }

    _levelTrack(buffer) {
        const sr = buffer.sampleRate;
        const n = buffer.numberOfChannels;
        const win = Math.floor(sr * 0.25);
        const hop = Math.floor(sr * 0.05);
        const frames = Math.max(1, Math.floor(buffer.length / hop));
        const rmsArr = new Float32Array(frames);
        for (let f = 0; f < frames; f++) {
            const start = f * hop;
            const end = Math.min(buffer.length, start + win);
            let sum = 0, cnt = 0;
            for (let c = 0; c < n; c++) {
                const d = buffer.getChannelData(c);
                for (let i = start; i < end; i++) { sum += d[i] * d[i]; cnt++; }
            }
            rmsArr[f] = cnt ? Math.sqrt(sum / cnt) : 0;
        }
        const active = Array.from(rmsArr).filter(r => r > 0.001).sort((a, b) => a - b);
        if (active.length < 4) return false;
        const med = active[Math.floor(active.length / 2)];
        const gains = new Float32Array(frames);
        for (let f = 0; f < frames; f++) {
            const r = rmsArr[f];
            gains[f] = r > 0.0008
                ? Math.min(this.LEVEL_CLAMP[1], Math.max(this.LEVEL_CLAMP[0], med / r))
                : 1;
        }
        const sm = Math.max(1, Math.round(0.3 * sr / hop));
        const smooth = new Float32Array(frames);
        for (let f = 0; f < frames; f++) {
            let acc = 0, cnt = 0;
            for (let k = Math.max(0, f - sm); k <= Math.min(frames - 1, f + sm); k++) { acc += gains[k]; cnt++; }
            smooth[f] = acc / cnt;
        }
        for (let c = 0; c < n; c++) {
            const d = buffer.getChannelData(c);
            for (let i = 0; i < d.length; i++) {
                const pos = i / hop;
                const f0 = Math.min(frames - 1, Math.floor(pos));
                const f1 = Math.min(frames - 1, f0 + 1);
                const t = pos - f0;
                d[i] *= smooth[f0] + (smooth[f1] - smooth[f0]) * t;
            }
        }
        return true;
    }

    _normalize(id, buffer, flag) {
        const key = id + '|' + (flag ? '1' : '0');
        if (!flag) {
            this.normMeta[key] = { normalized: false, leveled: false, dbfs: null, gain: 1 };
            return 1;
        }
        let leveled = false;
        if (buffer.duration >= this.LEVEL_MIN) leveled = this._levelTrack(buffer);
        const { rms, peak } = this._measure(buffer);
        if (rms < 1e-4 || peak < 1e-4) {
            this.normMeta[key] = { normalized: true, leveled, dbfs: null, gain: 1 };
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
        gain = Math.min(gain, 0.98 / peak);
        const db = 20 * Math.log10(rms);
        this.normMeta[key] = { normalized: true, leveled, dbfs: Math.round(db * 10) / 10, gain: Math.round(gain * 100) / 100 };
        try { console.info('[Sounds] norm ' + id + ': ' + db.toFixed(1) + ' dBFS' + (leveled ? ' (AGC)' : '') + ' → ×' + gain.toFixed(2)); } catch (e) {}
        return gain;
    }

    async loadSound(id, source) {
        if (!this.ctx) { this._err('load-fail', id + ': нет AudioContext', ['if (!this.ctx)']); return; }
        try {
            let arrayBuffer;
            if (source instanceof Blob) arrayBuffer = await source.arrayBuffer();
            else {
                const response = await fetch(source);
                if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
                arrayBuffer = await response.arrayBuffer();
            }
            this.loadedBuffers[id] = await this.ctx.decodeAudioData(arrayBuffer);
        } catch (e) {
            this._err('load-sound', 'не удалось загрузить/декодировать: ' + id, ['fetch(source)', 'ctx.decodeAudioData(arrayBuffer)'], e);
        }
    }

    getNormGain(id, normalize) {
        const key = id + '|' + (normalize ? '1' : '0');
        if (this.normGain[key] !== undefined) return this.normGain[key];
        const buf = this.loadedBuffers[id];
        if (!buf) return 1;
        this.normGain[key] = this._normalize(id, buf, normalize);
        return this.normGain[key];
    }
    getNormInfo(id, normalize) { return this.normMeta[id + '|' + (normalize ? '1' : '0')] || null; }

    _buildVerticalDolby(input, output) {
        // Keep legacy Dolby requests compatible without adding the noisy, colorizing DSP.
        input.connect(output);
        const engine = this;
        const graph = {
            apply() {},
            destroy: () => {
                try { input.disconnect(output); } catch (e) {}
                engine._dolbyGraphs.delete(graph);
            }
        };
        this._dolbyGraphs.add(graph);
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
        return { apply() {}, destroy: () => nodes.forEach(n => { try { n.disconnect(); } catch (e) {} }) };
    }

    // ★ play() — БЕЗ проверки ctx.state. Если suspended — звук встанет в очередь.
    play(id, options = {}) {
        if (!this.ctx || !this.loadedBuffers[id]) {
            this._err('play-miss', 'звук не воспроизведён (нет буфера): ' + id, ['this.loadedBuffers[id]', 'ctx.createBufferSource()']);
            return null;
        }
        const {
            loop = false, type = 'effects', volume = 1.0, position = null, pan = 0,
            reverb = false, dolby = false, dolbyMode = 'none',
            modeOverride = null, panSweep = false, channelGains = null,
            tailFade = 0, cutTo = 0,
            loopEndOffset = 0, offset = 0,
            normalize = (type === 'effects')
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
        gainNode.gain.value = volume * this.getNormGain(id, normalize);
        const targetBus = type === 'music' ? this.masterMusic : this.masterEffects;
        const chain = [gainNode];
        const t0 = this.ctx.currentTime;

        if (cutTo > 0) {
            try { source.stop(t0 + cutTo); } catch (e) {}
            gainNode.gain.cancelScheduledValues(t0);
            gainNode.gain.setValueAtTime(gainNode.gain.value, t0);
            gainNode.gain.linearRampToValueAtTime(0.0001, t0 + cutTo);
        } else if (tailFade > 0 && !loop && buffer.duration > tailFade) {
            gainNode.gain.setValueAtTime(gainNode.gain.value, t0 + buffer.duration - tailFade);
            gainNode.gain.linearRampToValueAtTime(0.0001, t0 + buffer.duration);
        }

        let endNode = gainNode;
        let panner = null;
        if (panSweep && this.ctx.createStereoPanner) {
            panner = this.ctx.createStereoPanner();
            panner.connect(gainNode);
            endNode = panner; chain.push(panner);
        }
        let cg = null;
        if (Array.isArray(channelGains) && channelGains.length === 2) {
            const gL = this.ctx.createGain(); gL.gain.value = channelGains[0];
            const gR = this.ctx.createGain(); gR.gain.value = channelGains[1];
            const mg = this.ctx.createChannelMerger(2);
            gL.connect(mg, 0, 0); gR.connect(mg, 0, 1);
            mg.connect(endNode);
            cg = { gL, gR }; endNode = null;
            chain.push(gL, gR, mg);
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
            else { source.connect(tmp); }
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
            }
            gainNode.connect(targetBus);
            if (reverb) {
                const delayNode = this.ctx.createDelay(); delayNode.delayTime.value = 0.28;
                const feedbackGain = this.ctx.createGain(); feedbackGain.gain.value = 0.35;
                const filterNode = this.ctx.createBiquadFilter(); filterNode.type='lowpass'; filterNode.frequency.value=1200;
                gainNode.connect(delayNode);
                delayNode.connect(filterNode); filterNode.connect(feedbackGain);
                feedbackGain.connect(delayNode); feedbackGain.connect(targetBus);
                chain.push(delayNode, feedbackGain, filterNode);
            }
        } else {
            gainNode.connect(targetBus);
        }

        if (panSweep && panner) {
            panner.pan.setValueAtTime(-1, t0);
            panner.pan.linearRampToValueAtTime(1, t0 + Math.max(0.2, Math.min(buffer.duration, cutTo || buffer.duration)));
        }

        source.start(0, offset);
        this.activeSounds.add(source);
        this._chains.set(source, { chain: chain, graph: modeGraph, id: id, type: type });
        source.onended = () => {
            this.activeSounds.delete(source);
            try { source.disconnect(); } catch (e) {}
            chain.forEach(n => { try { n.disconnect(); } catch (e) {} });
            if (modeGraph) modeGraph.destroy();
            this._chains.delete(source);
        };
        return source;
    }

    stop(source) { if (source) { try { source.stop(); this.activeSounds.delete(source); } catch (e) {} } }
    stopAll() {
        this.activeSounds.forEach(s => { try { s.stop(); } catch (e) {} });
        this.activeSounds.clear();
        this._dolbyGraphs.forEach(g => g.destroy());
        this.currentMusicTrack = null;
    }
    setMasterVolume(type, value) {
        this.volumes[type] = value;
        if (!this.ctx) return;
        const bus = type === 'music' ? this.masterMusic : this.masterEffects;
        if (bus && bus.gain) bus.gain.setTargetAtTime(value, this.ctx.currentTime, 0.05);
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
            dolbyGraphs: this._dolbyGraphs.size
        };
    }
}
window.SoundsEngine = new SoundEngine();
