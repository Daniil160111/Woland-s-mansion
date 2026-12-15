// Фон/sounds.js
// ============================================================================
// Woland's Mansion — звуковой движок (только стерео).
// ============================================================================

const clampNum = (v, a, b) => {
    const n = Number(v);
    if (!isFinite(n)) return a;
    return Math.max(a, Math.min(b, n));
};

function rampParam(p, to, t, sec) {
    try {
        const dur = Math.max(0.01, Number(sec) || 0.01);
        const target = Math.max(0.0001, Number(to) || 0.0001);
        p.cancelScheduledValues(t);
        p.setValueAtTime(Math.max(0.0001, p.value), t);
        p.linearRampToValueAtTime(target, t + dur);
    } catch (e) {
        try { p.value = to; } catch (e2) {}
    }
}

class SoundsEngineClass {
    constructor() {
        this.ctx = null;
        this.loadedBuffers = {};
        this.normGain = {};
        this.volumes = { music: 0.8, effects: 1.0 };
        this.activeSounds = new Set();
        this._chains = new WeakMap();
        this.currentMusicTrack = null;
        this.mode = 'stereo';
        this.masterMusic = null;
        this.masterEffects = null;
        this.masterOut = null;
        this.reverbIn = null;
        this._built = false;
    }

    init() {
        if (this._built) {
            this._resume();
            return this.ctx;
        }
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        try {
            this.ctx = new AC({ latencyHint: 'interactive' });
        } catch (e) {
            try { this.ctx = new AC(); } catch (e2) { return null; }
        }
        const ctx = this.ctx;

        this.masterOut = ctx.createGain();
        this.masterOut.gain.value = 1;
        this.masterOut.connect(ctx.destination);
        this._buildReverb();

        this.masterMusic = ctx.createGain();
        this.masterMusic.gain.value = this.volumes.music;
        this.masterMusic.connect(this.masterOut);

        this.masterEffects = ctx.createGain();
        this.masterEffects.gain.value = this.volumes.effects;
        this.masterEffects.connect(this.masterOut);

        this._built = true;
        this._log('init', 'движок собран: режим stereo', ['init()']);
        this._resume();
        return this.ctx;
    }

    unlock() {
        if (!this._built) this.init();
        this._resume();
    }

    _resume() {
        try {
            if (this.ctx && this.ctx.state === 'suspended') {
                this.ctx.resume().catch(() => {});
            }
        } catch (e) {}
    }

    _buildReverb() {
        const ctx = this.ctx;
        this.reverbIn = ctx.createGain();
        this.reverbIn.gain.value = 1;
        const dly = ctx.createDelay(0.5);
        dly.delayTime.value = 0.11;
        const fb = ctx.createGain();
        fb.gain.value = 0.34;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 4200;
        const out = ctx.createGain();
        out.gain.value = 0.5;
        this.reverbIn.connect(dly);
        dly.connect(lp);
        lp.connect(fb);
        fb.connect(dly);
        lp.connect(out);
        out.connect(this.masterEffects);
    }

    setAudioMode() {
        this.mode = 'stereo';
    }

    getMode() {
        return 'stereo';
    }

    setDolbyIntensity() {
        // Режим профилей удалён — всегда стерео
    }

    setMasterVolume(bus, v) {
        if (bus !== 'music' && bus !== 'effects') return;
        const val = Math.max(0, Number(v) || 0);
        this.volumes[bus] = val;
        if (!this._built) return;
        const node = bus === 'music' ? this.masterMusic : this.masterEffects;
        if (node) rampParam(node.gain, val, this.ctx.currentTime, 0.04);
    }

    getMasterVolume(bus) {
        return this.volumes[bus] ?? (bus === 'effects' ? 1.0 : 0.8);
    }

    fadeSrcGain(src, to, sec) {
        const rec = this._chains.get(src);
        if (!rec || !this.ctx || !rec.g || !rec.g.gain) return;
        rampParam(rec.g.gain, to, this.ctx.currentTime, sec);
    }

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
            src.loopStart = clampNum(opts.loopStart || 0, 0, Math.max(0, buf.duration - 0.1));
            src.loopEnd = clampNum(
                opts.loopEnd != null ? opts.loopEnd : (buf.duration - (opts.loopEndOffset || 0)),
                Math.min(buf.duration, src.loopStart + 0.1),
                buf.duration
            );
        }

        const type = opts.type === 'music' ? 'music' : 'effects';
        const baseGain = type === 'effects' ? 1.25 : 1.0;
        const vol = Math.max(0, (opts.volume ?? 1) * baseGain * (this.normGain[id] ?? 1));

        const g = ctx.createGain();
        g.gain.setValueAtTime(Math.max(0.0001, vol), t0);
        src.connect(g);
        let node = g;

        if (opts.pan !== undefined || opts.panSweep) {
            const p = ctx.createStereoPanner();
            p.pan.value = clampNum(opts.pan ?? 0, -1, 1);
            if (opts.panSweep) {
                const dur = src.loop ? 4 : buf.duration;
                p.pan.setValueAtTime(-0.7, t0);
                p.pan.linearRampToValueAtTime(0.7, t0 + Math.max(0.1, dur * 0.9));
            }
            node.connect(p);
            node = p;
        }

        if (Array.isArray(opts.channelGains)) {
            const sp = ctx.createChannelSplitter(2);
            const gl = ctx.createGain();
            gl.gain.value = opts.channelGains[0] ?? 1;
            const gr = ctx.createGain();
            gr.gain.value = opts.channelGains[1] ?? 1;
            const mg = ctx.createChannelMerger(2);
            node.connect(sp);
            sp.connect(gl, 0);
            sp.connect(gr, 1);
            gl.connect(mg, 0, 0);
            gr.connect(mg, 0, 1);
            node = mg;
        }

        if (opts.reverb) {
            const send = ctx.createGain();
            send.gain.value = 0.4;
            node.connect(send);
            send.connect(this.reverbIn);
        }

        const dur = src.loop ? Infinity : buf.duration;
        if (opts.tailFade && isFinite(dur)) {
            const start = Math.max(t0, t0 + dur - opts.tailFade);
            g.gain.setValueAtTime(Math.max(0.0001, vol), start);
            g.gain.linearRampToValueAtTime(0.0001, t0 + dur);
        }

        node.connect(type === 'music' ? this.masterMusic : this.masterEffects);

        const offset = clampNum(opts.offset || 0, 0, Math.max(0, buf.duration - 0.05));
        try {
            src.start(t0, offset);
        } catch (e) {
            return null;
        }

        if (opts.cutTo && isFinite(dur)) {
            const cutAt = t0 + Math.min(opts.cutTo, buf.duration);
            g.gain.setValueAtTime(Math.max(0.0001, vol), Math.max(t0, cutAt - 0.03));
            g.gain.linearRampToValueAtTime(0.0001, cutAt);
            try { src.stop(cutAt + 0.02); } catch (e) {}
        }

        const rec = { type, id, g, node, stopped: false };
        this._chains.set(src, rec);
        this.activeSounds.add(src);
        src.addEventListener('ended', () => {
            rec.stopped = true;
            this.activeSounds.delete(src);
            try { g.disconnect(); } catch (e) {}
        });

        if (type === 'music') {
            this._log('play-music', 'старт музыки: ' + id + ' (stereo)', ['play(id, opts)']);
        }
        return src;
    }

    stop(src) {
        if (!src) return;
        const rec = this._chains.get(src);
        if (rec) rec.stopped = true;
        const t = this.ctx ? this.ctx.currentTime : 0;
        try {
            if (rec && rec.g && rec.g.gain) rampParam(rec.g.gain, 0.0001, t, 0.04);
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

    _log(a, m, c, e, lv) {
        try {
            if (window.WLogs) {
                (lv === 'error' ? WLogs.error : WLogs.info)('sounds', a, m, c, e);
            }
        } catch (x) {}
    }
}

export const SoundsEngine = new SoundsEngineClass();
window.SoundsEngine = SoundsEngine;
