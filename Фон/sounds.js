// Фон/sounds.js
// ============================================================================
// Woland's Mansion — звуковой движок «Realitic Atmosphere».
// ЕДИНЫЙ ПРОФИЛЬ: STEREO (оригинальный звук, профилей объёма нет).
// ----------------------------------------------------------------------------
// КРИТИЧЕСКИЙ FIX (пропадал звук везде + меню висело на белом экране):
//   в прошлой версии _buildReverb() вызывался ДО создания masterEffects и
//   делал out.connect(this.masterEffects) с null → TypeError внутри init() →
//   init() падал, _built оставался false, каждый play() снова звал init() и
//   снова падал; вызов SoundsEngine.init() из menu.js ронял start() → белый
//   экран навсегда. Теперь шины создаются ПЕРВЫМИ, реверб подключается к уже
//   существующему узлу, а init() обёрнут и НИКОГДА не бросает наружу.
// ----------------------------------------------------------------------------
// • Убрано двойное усиление эффектов: база (BASE_EFFECTS) живёт только в шине
//   из settings-manager, play() больше не умножает на 1.25 повторно.
// • Никаких компрессоров/лимитеров (защита от хрипа удалена по требованию).
// • Вся цепочка узлов снимается по 'ended' — нет утечек при повторах.
// • stopAll() сбрасывает currentMusicTrack → меню больше не «без звука».
// • Совместимый API: init/unlock/resume/suspend, ctx, loadedBuffers, normGain,
//   volumes, masterMusic/masterEffects/masterOut/reverbIn, activeSounds,
//   _chains(WeakMap{type,id,g,node,chain}), currentMusicTrack, mode,
//   setAudioMode/getMode/setDolbyIntensity (stereo-заглушки),
//   setMasterVolume/getMasterVolume, fadeSrcGain, play, stop, stopAll,
//   isReady, stats.
// • play(id, opts): type, volume, loop, loopStart, loopEnd, loopEndOffset,
//   offset, pan, panSweep, channelGains, reverb, tailFade, cutTo.
//   Legacy-опции dolby / dolbyMode / modeOverride принимаются и игнорируются.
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
        // базы совпадают с settings-manager (music 0.85 / effects 1.25)
        this.volumes = { music: 0.85, effects: 1.25 };
        this.activeSounds = new Set();
        this._chains = new WeakMap();
        this.currentMusicTrack = null;
        this.mode = 'stereo';
        this.masterMusic = null;
        this.masterEffects = null;
        this.masterOut = null;
        this.reverbIn = null;
        this._built = false;
        this._building = false;
    }

    // ---------- инициализация: идемпотентна, не бросает наружу ----------
    init() {
        if (this._built) { this._resume(); return this.ctx; }
        if (this._building) return this.ctx;
        this._building = true;
        try {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) {
                this._log('init-fail', 'Web Audio API недоступен', ['window.AudioContext'], null, 'error');
                return null;
            }
            try { this.ctx = new AC({ latencyHint: 'playback' }); }
            catch (e) {
                try { this.ctx = new AC(); }
                catch (e2) {
                    this._log('init-fail', 'AudioContext не создан', ['new AudioContext()'], e2, 'error');
                    return null;
                }
            }
            const ctx = this.ctx;

            this.masterOut = ctx.createGain();
            this.masterOut.gain.value = 1;
            this.masterOut.connect(ctx.destination);

            // ★ ШИНЫ ПЕРВЫМИ — реверб коннектится к уже существующему узлу ★
            this.masterMusic = ctx.createGain();
            this.masterMusic.gain.value = this.volumes.music;
            this.masterMusic.connect(this.masterOut);

            this.masterEffects = ctx.createGain();
            this.masterEffects.gain.value = this.volumes.effects;
            this.masterEffects.connect(this.masterOut);

            this._buildReverb();

            this._built = true;
            this._log('init', 'движок собран: единый профиль stereo, шины готовы', ['init()', 'masterMusic/masterEffects → masterOut']);
            this._resume();
            return this.ctx;
        } catch (e) {
            this._built = false;
            this._log('init-fail', 'ошибка сборки графа', ['init()'], e, 'error');
            return this.ctx || null;
        } finally {
            this._building = false;
        }
    }

    // синхронный вызов внутри пользовательского жеста
    unlock() {
        if (!this._built) this.init();
        this._resume();
    }

    _resume() {
        try {
            if (this.ctx && (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted')) {
                this.ctx.resume().catch(() => {});
            }
        } catch (e) {}
    }
    resume() { this._resume(); }
    suspend() { try { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {}); } catch (e) {} }

    _buildReverb() {
        const ctx = this.ctx;
        if (!ctx || !this.masterEffects) return;
        this.reverbIn = ctx.createGain();
        this.reverbIn.gain.value = 1;
        const dly = ctx.createDelay(0.5);
        dly.delayTime.value = 0.11;
        const fb = ctx.createGain();
        fb.gain.value = 0.3;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 4200;
        const out = ctx.createGain();
        out.gain.value = 0.45;
        this.reverbIn.connect(dly);
        dly.connect(lp);
        lp.connect(fb);
        fb.connect(dly);
        lp.connect(out);
        out.connect(this.masterEffects);
    }

    // ---------- профиль всегда stereo (совместимость вызовов) ----------
    setAudioMode() { this.mode = 'stereo'; }
    getMode() { return 'stereo'; }
    setDolbyIntensity() {}

    setMasterVolume(bus, v) {
        if (bus !== 'music' && bus !== 'effects') return;
        const val = Math.max(0, Number(v) || 0);
        this.volumes[bus] = val;
        if (!this._built) return;
        const node = bus === 'music' ? this.masterMusic : this.masterEffects;
        if (node) rampParam(node.gain, val, this.ctx.currentTime, 0.05);
    }
    getMasterVolume(bus) {
        return this.volumes[bus] ?? (bus === 'effects' ? 1.25 : 0.85);
    }

    fadeSrcGain(src, to, sec) {
        const rec = this._chains.get(src);
        if (!rec || !this.ctx || !rec.g || !rec.g.gain) return;
        rampParam(rec.g.gain, to, this.ctx.currentTime, sec);
    }

    // ---------- воспроизведение ----------
    play(id, opts = {}) {
        if (!this._built) this.init();
        const ctx = this.ctx;
        const buf = this.loadedBuffers[id];
        if (!this._built || !ctx || !buf) return null;
        this._resume();

        const chain = [];
        let src = null;
        try {
            const t0 = ctx.currentTime + 0.005;
            src = ctx.createBufferSource();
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
            // ★ без повторного усиления: база уже в шине ★
            const vol = Math.max(0, (opts.volume ?? 1) * (this.normGain[id] ?? 1));
            const g = ctx.createGain();
            g.gain.setValueAtTime(Math.max(0.0001, vol), t0);
            src.connect(g);
            chain.push(g);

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
                chain.push(p);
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
                chain.push(sp, gl, gr, mg);
            }

            if (opts.reverb && this.reverbIn) {
                const send = ctx.createGain();
                send.gain.value = 0.4;
                node.connect(send);
                send.connect(this.reverbIn);
                chain.push(send);
            }

            const dur = src.loop ? Infinity : buf.duration;
            if (opts.tailFade && isFinite(dur)) {
                const start = Math.max(t0, t0 + dur - opts.tailFade);
                g.gain.setValueAtTime(Math.max(0.0001, vol), start);
                g.gain.linearRampToValueAtTime(0.0001, t0 + dur);
            }

            node.connect(type === 'music' ? this.masterMusic : this.masterEffects);

            const offset = clampNum(opts.offset || 0, 0, Math.max(0, buf.duration - 0.05));
            src.start(t0, offset);

            if (opts.cutTo && isFinite(dur)) {
                const cutAt = t0 + Math.min(opts.cutTo, buf.duration);
                g.gain.setValueAtTime(Math.max(0.0001, vol), Math.max(t0, cutAt - 0.03));
                g.gain.linearRampToValueAtTime(0.0001, cutAt);
                try { src.stop(cutAt + 0.02); } catch (e) {}
            }

            const rec = { type, id, g, node, chain, stopped: false };
            this._chains.set(src, rec);
            this.activeSounds.add(src);

            src.addEventListener('ended', () => {
                rec.stopped = true;
                this.activeSounds.delete(src);
                try { src.disconnect(); } catch (e) {}
                chain.forEach(n => { try { n.disconnect(); } catch (e) {} });
                this._chains.delete(src);
            });

            if (type === 'music') {
                this.currentMusicTrack = id;
                this._log('play-music', 'старт музыки: ' + id + ' (stereo)', ['play(id, opts)']);
            }
            return src;
        } catch (e) {
            try { if (src) src.disconnect(); } catch (x) {}
            chain.forEach(n => { try { n.disconnect(); } catch (x) {} });
            this._log('play-fail', 'не удалось проиграть: ' + id, ['play()'], e, 'error');
            return null;
        }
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
        if (rec && rec.type === 'music' && this.currentMusicTrack === rec.id) this.currentMusicTrack = null;
    }

    stopAll() {
        for (const src of [...this.activeSounds]) this.stop(src);
        this.activeSounds.clear();
        this.currentMusicTrack = null;
        this._log('stop-all', 'остановлены все источники', ['stopAll()']);
    }

    isReady() { return !!this.ctx && this.ctx.state === 'running'; }

    stats() {
        return {
            ready: this.isReady(),
            state: this.ctx ? this.ctx.state : 'none',
            sampleRate: this.ctx ? this.ctx.sampleRate : 0,
            volumes: { ...this.volumes },
            mode: 'stereo',
            buffersLoaded: Object.keys(this.loadedBuffers).length,
            activeSounds: this.activeSounds.size,
            currentMusicTrack: this.currentMusicTrack
        };
    }

    _log(a, m, c, e, lv) {
        try {
            if (window.WLogs) (lv === 'error' ? WLogs.error : WLogs.info)('sounds', a, m, c, e);
        } catch (x) {}
    }
}

export const SoundsEngine = new SoundsEngineClass();
window.SoundsEngine = SoundsEngine;
