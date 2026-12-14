// Фон/sounds.js
// Realitic Atmosphere — звуковой движок. БЕЗ лимитера/компрессора (защита от
// хрипа убрана — она давала артефакты), БЕЗ усиления (norm gain ≤ 1, shelf 0 dB).
// Режимы mono/stereo/dolby(vertical) — живые процессоры на шинах: setAudioMode
// пересобирает граф с кроссфейдом 80 мс → слышно сразу на всех источниках.
class SoundEngine {
    constructor() {
        this.ctx = null;
        this.masterMusic = null;
        this.masterEffects = null;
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
        this._chains = new WeakMap();
        this._proc = { music: null, effects: null };
        this._busIn = { music: null, effects: null };
        this.normGain = {};
        this.normMeta = {};
        this.NORM_TARGET_DB = -14;
        this.NORM_BAND = 0.05;
        this.NORM_MAX_GAIN = 1;      // ★ никогда не усиливаем ★
        this.NORM_MIN_GAIN = 0.2;
    }
    _err(a, m, c, e) { try { if (window.WLogs) WLogs.error('sounds', a, m, c, e); } catch (x) {} }
    _log(a, m, c) { try { if (window.WLogs) WLogs.info('sounds', a, m, c); } catch (x) {} }
    unlock() {
        if (!this.ctx) this._createContext();
        if (this.ctx && this.ctx.state === 'suspended') { try { this.ctx.resume().catch(() => {}); } catch (e) {} }
    }
    _createContext() {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) { this._err('init-fail', 'Web Audio API недоступен', ['new AudioContext()']); return null; }
        try { this.ctx = new AC({ latencyHint: 'playback' }); }
        catch (e) { try { this.ctx = new AC(); } catch (e2) { this._err('init-fail', 'ctx', ['new AudioContext()'], e2); return null; } }
        const ctx = this.ctx;
        this.masterMusic = ctx.createGain();
        this.masterEffects = ctx.createGain();
        this._busIn.music = ctx.createGain();
        this._busIn.effects = ctx.createGain();
        this._busIn.music.connect(this.masterMusic);
        this._busIn.effects.connect(this.masterEffects);
        this.convolver = ctx.createConvolver();
        this.reverbGain = ctx.createGain();
        this.reverbGain.gain.value = 0.25;
        const rate = ctx.sampleRate, length = Math.floor(rate * 2.0);
        const impulse = ctx.createBuffer(2, length, rate);
        for (let c = 0; c < 2; c++) { const d = impulse.getChannelData(c); for (let j = 0; j < length; j++) d[j] = (Math.random() * 2 - 1) * Math.pow(1 - j / length, 2.5); }
        this.convolver.buffer = impulse;
        this.convolver.normalize = true;
        this.convolver.connect(this.reverbGain);
        this.reverbGain.connect(this._busIn.effects);
        this.setMasterVolume('music', this.volumes.music);
        this.setMasterVolume('effects', this.volumes.effects);
        this._setProc('music', true);
        this._setProc('effects', true);
        this._log('init', 'движок собран: живые процессоры режимов, без лимитера и усиления', ['_createContext()']);
        return ctx;
    }
    async init() {
        if (this.ctx) { if (this.ctx.state === 'suspended') { try { await this.ctx.resume(); } catch (e) {} } return this.ctx; }
        this._createContext();
        if (this.ctx && this.ctx.state === 'suspended') { try { await this.ctx.resume(); } catch (e) {} }
        return this.ctx;
    }
    _measure(buffer) {
        let sum = 0, count = 0, peak = 0;
        for (let c = 0; c < buffer.numberOfChannels; c++) {
            const d = buffer.getChannelData(c);
            for (let i = 0; i < d.length; i++) { const s = d[i]; sum += s * s; const a = s < 0 ? -s : s; if (a > peak) peak = a; }
            count += d.length;
        }
        return { rms: count ? Math.sqrt(sum / count) : 0, peak };
    }
    _normalize(id, buffer, flag) {
        const key = id + '|' + (flag ? '1' : '0');
        if (!flag) { this.normMeta[key] = { normalized: false, gain: 1 }; return 1; }
        const { rms, peak } = this._measure(buffer);
        if (rms < 1e-4 || peak < 1e-4) { this.normMeta[key] = { normalized: true, gain: 1 }; return 1; }
        const target = Math.pow(10, this.NORM_TARGET_DB / 20);
        const lo = target * (1 - this.NORM_BAND);
        let gain = 1;
        if (rms < lo) gain = lo / rms;
        gain = Math.min(gain, this.NORM_MAX_GAIN);
        gain = Math.max(gain, this.NORM_MIN_GAIN);
        gain = Math.min(gain, 0.98 / peak);
        this.normMeta[key] = { normalized: true, gain: Math.round(gain * 100) / 100 };
        return gain;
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
    async loadSound(id, source) {
        if (!this.ctx) { this._err('load-fail', id + ': нет ctx', ['if (!this.ctx)']); return; }
        try {
            let ab;
            if (source instanceof Blob) ab = await source.arrayBuffer();
            else { const r = await fetch(source); if (!r.ok) throw new Error('HTTP ' + r.status); ab = await r.arrayBuffer(); }
            this.loadedBuffers[id] = await this.ctx.decodeAudioData(ab);
        } catch (e) { this._err('load-sound', 'не декодировано: ' + id, ['decodeAudioData'], e); }
    }
    _params(intensity) {
        const i = intensity / 100;
        return {
            sideGain: 0.2 + i * 0.7, midGain: 0.8 - i * 0.35,
            topShelf: 0, bottomShelf: 0,          // ★ усиление убрано ★
            surround: i * 0.2, topDelay: 0.0001 + i * 0.0006,
            bottomDelay: 0.0001, phaseQ: 0.3 + i * 1.2
        };
    }
    _getVerticalImpulse() {
        if (this._verticalImpulse) return this._verticalImpulse;
        const sr = this.ctx.sampleRate, len = Math.floor(sr * 1.2);
        const imp = this.ctx.createBuffer(2, len, sr);
        for (let c = 0; c < 2; c++) { const d = imp.getChannelData(c); for (let j = 0; j < len; j++) d[j] = (Math.random() * 2 - 1) * Math.exp(-j / (sr * 0.2)); }
        this._verticalImpulse = imp;
        return imp;
    }
    _buildProc(mode) {
        const ctx = this.ctx;
        const pin = ctx.createGain(); pin.gain.value = 1;
        const out = ctx.createGain(); out.gain.value = 1;
        out.connect(ctx.destination);
        const nodes = [pin, out];
        const mk = (type, freq, gain, q) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.gain.value = gain; if (q != null) f.Q.value = q; nodes.push(f); return f; };
        const g = v => { const n = ctx.createGain(); n.gain.value = v; nodes.push(n); return n; };
        const p = this._params(this.dolbyIntensity);
        const splitter = ctx.createChannelSplitter(2); nodes.push(splitter);
        const merger = ctx.createChannelMerger(2); nodes.push(merger);
        pin.connect(splitter);
        const graph = { in: pin, out, mode, nodes, apply: () => {} };
        if (mode === 'mono') {
            const mg = g(0.5);
            splitter.connect(mg, 0); splitter.connect(mg, 1);
            mg.connect(merger, 0, 0); mg.connect(merger, 0, 1);
        } else if (mode === 'stereo') {
            splitter.connect(merger, 0, 0); splitter.connect(merger, 1, 1);
        } else if (mode === 'dolby') {
            const mgL = g(0.5), mgR = g(0.5), sgL = g(0.3), sgR = g(0.3), inv = g(-1);
            splitter.connect(mgL, 0); splitter.connect(mgL, 1);
            splitter.connect(mgR, 0); splitter.connect(mgR, 1);
            splitter.connect(sgL, 0); splitter.connect(inv, 1); inv.connect(sgL); inv.connect(sgR);
            const dL = ctx.createDelay(0.002); dL.delayTime.value = 0.001; nodes.push(dL);
            const dR = ctx.createDelay(0.002); dR.delayTime.value = 0.0005; nodes.push(dR);
            mgL.connect(merger, 0, 0); sgL.connect(dL); dL.connect(merger, 0, 0);
            mgR.connect(merger, 0, 1); sgR.connect(dR); dR.connect(merger, 0, 1);
        } else {
            const inv2 = g(-1);
            const mid = g(p.midGain), side = g(p.sideGain);
            splitter.connect(mid, 0); splitter.connect(mid, 1);
            splitter.connect(side, 0); splitter.connect(inv2, 1); inv2.connect(side);
            const topShelf = mk('highshelf', 4000, 0);
            const botShelf = mk('lowshelf', 250, 0);
            const topDelay = ctx.createDelay(0.01); topDelay.delayTime.value = p.topDelay; nodes.push(topDelay);
            const botDelay = ctx.createDelay(0.01); botDelay.delayTime.value = p.bottomDelay; nodes.push(botDelay);
            const topG = g(1), botG = g(1);
            side.connect(topShelf); topShelf.connect(topDelay); topDelay.connect(topG);
            mid.connect(botShelf); botShelf.connect(botDelay); botDelay.connect(botG);
            if (mode === 'vertical-dolby') {
                const send = g(p.surround);
                const conv = ctx.createConvolver(); conv.buffer = this._getVerticalImpulse(); conv.normalize = true; nodes.push(conv);
                side.connect(send); send.connect(conv); conv.connect(topG);
                const apT = mk('allpass', 1200, 0, p.phaseQ), apB = mk('allpass', 1200, 0, p.phaseQ);
                topG.connect(apT); apT.connect(merger, 0, 0);
                botG.connect(apB); apB.connect(merger, 0, 1);
                graph.apply = (intensity) => {
                    const q = this._params(intensity); const t = ctx.currentTime, tau = 0.03;
                    side.gain.setTargetAtTime(q.sideGain, t, tau);
                    mid.gain.setTargetAtTime(q.midGain, t, tau);
                    send.gain.setTargetAtTime(q.surround, t, tau);
                    topDelay.delayTime.setTargetAtTime(q.topDelay, t, tau);
                    apT.Q.setTargetAtTime(q.phaseQ, t, tau); apB.Q.setTargetAtTime(q.phaseQ, t, tau);
                };
            } else {
                topG.connect(merger, 0, 0); botG.connect(merger, 0, 1);
                graph.apply = (intensity) => {
                    const q = this._params(intensity); const t = ctx.currentTime, tau = 0.03;
                    side.gain.setTargetAtTime(q.sideGain, t, tau);
                    mid.gain.setTargetAtTime(q.midGain, t, tau);
                    topDelay.delayTime.setTargetAtTime(q.topDelay, t, tau);
                };
            }
        }
        merger.connect(out);
        graph.destroy = () => { nodes.forEach(n => { try { n.disconnect(); } catch (e) {} }); this._dolbyGraphs.delete(graph); };
        this._dolbyGraphs.add(graph);
        return graph;
    }
    _setProc(bus, instant) {
        if (!this.ctx) return;
        const t = this.ctx.currentTime;
        const old = this._proc[bus];
        const proc = this._buildProc(this.audioMode);
        const busGain = bus === 'music' ? this.masterMusic : this.masterEffects;
        try { busGain.disconnect(); } catch (e) {}
        busGain.connect(proc.in);
        if (instant) proc.out.gain.value = 1;
        else { proc.out.gain.setValueAtTime(0.0001, t); proc.out.gain.linearRampToValueAtTime(1, t + 0.08); }
        if (old) {
            old.out.gain.setTargetAtTime(0.0001, t, 0.03);
            setTimeout(() => { try { old.destroy(); } catch (e) {} }, 220);
        }
        this._proc[bus] = proc;
    }
    setAudioMode(mode) {
        if (mode === 'surround' || mode === 'dolby-vertical') mode = 'dolby';
        if (!['mono', 'stereo', 'dolby', 'vertical-stereo', 'vertical-dolby'].includes(mode)) mode = 'stereo';
        const changed = mode !== this.audioMode;
        this.audioMode = mode;
        if (!this.ctx) return;
        this._setProc('music', !changed);
        this._setProc('effects', !changed);
        this._log('mode', 'режим применён живьём: ' + mode, ['setAudioMode()', '_setProc()']);
    }
    setDolbyIntensity(value) {
        this.dolbyIntensity = Math.max(0, Math.min(100, Number(value) || 0));
        this._dolbyGraphs.forEach(g => { try { g.apply(this.dolbyIntensity); } catch (e) {} });
    }
    setMasterVolume(type, value) {
        this.volumes[type] = value;
        if (!this.ctx) return;
        const bus = type === 'music' ? this.masterMusic : this.masterEffects;
        if (bus && bus.gain) bus.gain.setTargetAtTime(value, this.ctx.currentTime, 0.05);
    }
    play(id, options = {}) {
        if (!this.ctx || !this.loadedBuffers[id]) { this._err('play-miss', 'нет буфера: ' + id, ['loadedBuffers[id]']); return null; }
        const {
            loop = false, type = 'effects', volume = 1.0, pan = 0,
            reverb = false, modeOverride = null, panSweep = false, channelGains = null,
            tailFade = 0, cutTo = 0, loopEndOffset = 0, offset = 0,
            normalize = (type === 'effects')
        } = options;
        const buffer = this.loadedBuffers[id];
        const ctx = this.ctx;
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        if (loop) { source.loop = true; source.loopStart = 0; source.loopEnd = Math.max(0.1, buffer.duration - loopEndOffset); }
        const gainNode = ctx.createGain();
        gainNode.gain.value = Math.min(1, volume * this.getNormGain(id, normalize));
        const chain = [gainNode];
        const t0 = ctx.currentTime;
        if (cutTo > 0) {
            try { source.stop(t0 + cutTo); } catch (e) {}
            gainNode.gain.setValueAtTime(gainNode.gain.value, t0);
            gainNode.gain.linearRampToValueAtTime(0.0001, t0 + cutTo);
        } else if (tailFade > 0 && !loop && buffer.duration > tailFade) {
            gainNode.gain.setValueAtTime(gainNode.gain.value, t0 + buffer.duration - tailFade);
            gainNode.gain.linearRampToValueAtTime(0.0001, t0 + buffer.duration);
        }
        let endNode = gainNode;
        let panner = null;
        if ((pan !== 0 || panSweep) && ctx.createStereoPanner) {
            panner = ctx.createStereoPanner(); panner.pan.value = Math.max(-1, Math.min(1, pan));
            panner.connect(gainNode); endNode = panner; chain.push(panner);
        }
        if (Array.isArray(channelGains) && channelGains.length === 2) {
            const gL = ctx.createGain(); gL.gain.value = channelGains[0];
            const gR = ctx.createGain(); gR.gain.value = channelGains[1];
            const mg = ctx.createChannelMerger(2);
            gL.connect(mg, 0, 0); gR.connect(mg, 0, 1);
            mg.connect(endNode); endNode = mg; chain.push(gL, gR, mg);
        }
        let privateProc = null, tap = null;
        const busIn = type === 'music' ? this._busIn.music : this._busIn.effects;
        if (modeOverride) {
            const saveMode = this.audioMode;
            this.audioMode = modeOverride === 'surround' ? 'dolby' : modeOverride;
            privateProc = this._buildProc(this.audioMode);
            this.audioMode = saveMode;
            tap = ctx.createGain(); tap.gain.value = this.volumes[type];
            endNode.connect(privateProc.in);
            privateProc.out.disconnect();
            privateProc.out.connect(tap);
            tap.connect(ctx.destination);
            chain.push(tap);
        } else {
            endNode.connect(busIn);
        }
        if (reverb) {
            const send = ctx.createGain(); send.gain.value = 0.3;
            gainNode.connect(send); send.connect(this.convolver);
            chain.push(send);
        }
        if (panSweep && panner) {
            panner.pan.setValueAtTime(-1, t0);
            panner.pan.linearRampToValueAtTime(1, t0 + Math.max(0.2, Math.min(buffer.duration, cutTo || buffer.duration)));
        }
        source.start(0, offset);
        this.activeSounds.add(source);
        this._chains.set(source, { chain, graph: privateProc, id, type });
        source.onended = () => {
            this.activeSounds.delete(source);
            try { source.disconnect(); } catch (e) {}
            chain.forEach(n => { try { n.disconnect(); } catch (e) {} });
            if (privateProc) { try { privateProc.destroy(); } catch (e) {} }
            this._chains.delete(source);
        };
        return source;
    }
    stop(source) { if (source) { try { source.stop(); } catch (e) {} this.activeSounds.delete(source); } }
    stopAll() {
        this.activeSounds.forEach(s => { try { s.stop(); } catch (e) {} });
        this.activeSounds.clear();
        this.currentMusicTrack = null;
    }
    isReady() { return !!this.ctx && this.ctx.state === 'running'; }
    stats() {
        return {
            ready: this.isReady(), state: this.ctx ? this.ctx.state : 'none',
            sampleRate: this.ctx ? this.ctx.sampleRate : 0,
            volumes: { ...this.volumes }, audioMode: this.audioMode,
            buffersLoaded: Object.keys(this.loadedBuffers).length,
            activeSounds: this.activeSounds.size, dolbyGraphs: this._dolbyGraphs.size
        };
    }
}
window.SoundsEngine = new SoundEngine();
