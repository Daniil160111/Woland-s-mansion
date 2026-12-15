// Фон/sounds.js
// ============================================================================
// Woland's Mansion — звуковой движок. ПОЛНАЯ ВЕРСИЯ (1:1 с эталоном).
// ----------------------------------------------------------------------------
// 5 режимов, полностью соответствующих эталону Vertical Stereo Analyzer:
//
//   mono            — (L+R)·0.5 → в оба канала
//   stereo          — сквозной L→L, R→R
//   dolby           — mid=0.5(L+R); side=0.3(L−R);
//                     L = mid + delay(side, 1.0 мс)
//                     R = mid + delay(side, 0.5 мс)  [Haas-widening, ФИКС.]
//   vertical-stereo — mid=(0.8−0.35i)·(L+R)   [БЕЗ 0.5!]
//                     side=(0.2+0.7i)·(L−R)   [БЕЗ 0.5!]
//                     L = side → highshelf(4000Гц, 2+10i) → delay(0.1+0.6i мс)
//                     R = mid  → lowshelf(250Гц, 1+7i)    → delay(0.1 мс)
//                     [L = side, R = mid — ПОЛНОЕ РАЗДЕЛЕНИЕ, не sum!]
//   vertical-dolby  — то же + convolver(1.2с/0.2с decay) из side → в L
//                     + allpass(1200Гц, Q=0.3+1.2i) на оба канала
//
// Фикс: vertical-dolby РАБОТАЕТ (L=side+reverb, R=mid; allpass на оба).
// Фикс: dolby side = 0.3 (не 0.15); intensity НЕ влияет (как в эталоне).
// Фикс: vertical mid/side БЕЗ 0.5 (не 0.5×), полностью соответствует эталону.
// ============================================================================

const MODES = ['mono', 'stereo', 'dolby', 'vertical-stereo', 'vertical-dolby'];
const normMode = m => {
    if (m === 'surround') return 'dolby';
    if (m === 'dolby-vertical' || m === 'vertical') return 'vertical-dolby';
    return MODES.includes(m) ? m : 'stereo';
};
const clampNum = (v, a, b) => Math.max(a, Math.min(b, Number(v) || 0));

function rampParam(p, to, t, sec) {
    try {
        p.cancelScheduledValues(t);
        p.setValueAtTime(p.value, t);
        p.linearRampToValueAtTime(to, t + sec);
    } catch (e) { try { p.value = to; } catch (e2) {} }
}

class SoundsEngineClass {
    constructor() {
        this.ctx = null;
        this.loadedBuffers = {};
        this.normGain = {};
        this.volumes = { music: 0.8, effects: 0.8 };
        this.activeSounds = new Set();
        this._chains = new WeakMap();
        this.currentMusicTrack = null;
        this.mode = 'stereo';
        this.dolby = 100;                 // intensity 0..100 (для vertical-*)
        this.masterMusic = null;
        this.masterEffects = null;
        this.masterOut = null;
        this.reverbIn = null;
        this._proc = { music: null, effects: null };
        this._built = false;
        this._dolbyGraphs = new Set();    // живые процессоры (vertical-*)
        this._verticalImpulse = null;     // кэш convolver IR
    }

    // ---------- инициализация ----------
    init() {
        if (this._built) { this._resume(); return this.ctx; }
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        try { this.ctx = new AC({ latencyHint: 'interactive' }); }
        catch (e) { try { this.ctx = new AC(); } catch (e2) { return null; } }
        const ctx = this.ctx;

        this.masterOut = ctx.createGain();
        this.masterOut.gain.value = 1;
        this.masterOut.connect(ctx.destination);
        this._buildReverb();

        this.masterMusic = ctx.createGain();
        this.masterMusic.gain.value = this.volumes.music;
        this.masterEffects = ctx.createGain();
        this.masterEffects.gain.value = this.volumes.effects;

        this._built = true;
        this._setProc('music', true);
        this._setProc('effects', true);
        this._log('init', 'движок собран: 5 режимов (mono/stereo/dolby/vertical×2)', ['init()', '_setProc()']);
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

    // Импульс для vertical-dolby — 1.2с длина, 0.2с decay (как в эталоне)
    _getVerticalImpulse() {
        if (this._verticalImpulse) return this._verticalImpulse;
        const sr = this.ctx.sampleRate;
        const len = Math.floor(sr * 1.2);
        const imp = this.ctx.createBuffer(2, len, sr);
        for (let c = 0; c < 2; c++) {
            const d = imp.getChannelData(c);
            for (let j = 0; j < len; j++) {
                d[j] = (Math.random() * 2 - 1) * Math.exp(-j / (sr * 0.2));
            }
        }
        this._verticalImpulse = imp;
        return imp;
    }

    // ---------- процессор режима (1:1 с эталоном) ----------
    _buildProc(mode) {
        const ctx = this.ctx;
        const pin = ctx.createGain(); pin.gain.value = 1;
        const out = ctx.createGain(); out.gain.value = 1;
        out.connect(this.masterOut);
        const p = { in: pin, gain: out, mode, _nodes: [], apply: null };
        const nodes = p._nodes;
        nodes.push(pin, out);

        const sp = ctx.createChannelSplitter(2);
        const mg = ctx.createChannelMerger(2);
        nodes.push(sp, mg);
        pin.connect(sp);

        if (mode === 'mono') {
            // (L+R)·0.5 → в оба канала
            const mix = ctx.createGain(); mix.gain.value = 0.5;
            sp.connect(mix, 0); sp.connect(mix, 1);
            mix.connect(mg, 0, 0); mix.connect(mg, 0, 1);
            mg.connect(out);
            nodes.push(mix);

        } else if (mode === 'stereo') {
            sp.connect(mg, 0, 0); sp.connect(mg, 1, 1);
            mg.connect(out);

        } else if (mode === 'dolby') {
            // ★ ЭТАЛОН: mid=0.5(L+R), side=0.3(L−R); L=mid+delay(side,1мс),
            //   R=mid+delay(side,0.5мс). Интенсивность НЕ влияет (фикс. параметры).
            const inv = ctx.createGain(); inv.gain.value = -1;
            const mid = ctx.createGain(); mid.gain.value = 0.5;
            const side = ctx.createGain(); side.gain.value = 0.3;
            sp.connect(mid, 0); sp.connect(mid, 1);         // mid = 0.5·(L+R)
            sp.connect(side, 0); sp.connect(inv, 1); inv.connect(side);   // side = 0.3·(L-R)
            const dL = ctx.createDelay(0.01); dL.delayTime.value = 0.001;   // 1.0 мс
            const dR = ctx.createDelay(0.01); dR.delayTime.value = 0.0005;  // 0.5 мс
            mid.connect(mg, 0, 0);
            side.connect(dL); dL.connect(mg, 0, 0);
            mid.connect(mg, 0, 1);
            side.connect(dR); dR.connect(mg, 0, 1);
            mg.connect(out);
            nodes.push(inv, mid, side, dL, dR);
            // apply НЕ устанавливаем — intensity не влияет на dolby (как в эталоне)

        } else if (mode === 'vertical-stereo' || mode === 'vertical-dolby') {
            // ★ ЭТАЛОН vertical-*:
            //   mid = (0.8 − 0.35i) · (L+R)   [БЕЗ 0.5!]
            //   side= (0.2 + 0.7i)  · (L−R)   [БЕЗ 0.5!]
            //   L_out = side → highshelf(4k, 2+10i) → delay(0.1+0.6i мс)
            //   R_out = mid  → lowshelf(250, 1+7i)  → delay(0.1 мс)
            //   L = side, R = mid — ПОЛНОЕ РАЗДЕЛЕНИЕ каналов!
            //   vertical-dolby: + convolver(1.2с/0.2с) из side → в L
            //                   + allpass(1200Гц, Q=0.3+1.2i) на оба
            const inv = ctx.createGain(); inv.gain.value = -1;
            const midG = ctx.createGain(); midG.gain.value = 0.8;   // будет установлено apply
            const sideG = ctx.createGain(); sideG.gain.value = 0.2;
            sp.connect(midG, 0); sp.connect(midG, 1);       // midG = gain·(L+R)
            sp.connect(sideG, 0); sp.connect(inv, 1); inv.connect(sideG);  // sideG = gain·(L-R)

            const topShelf = ctx.createBiquadFilter();
            topShelf.type = 'highshelf'; topShelf.frequency.value = 4000;
            topShelf.gain.value = 2;
            const botShelf = ctx.createBiquadFilter();
            botShelf.type = 'lowshelf'; botShelf.frequency.value = 250;
            botShelf.gain.value = 1;

            const topDelay = ctx.createDelay(0.01); topDelay.delayTime.value = 0.0001;
            const botDelay = ctx.createDelay(0.01); botDelay.delayTime.value = 0.0001;

            const topG = ctx.createGain(); topG.gain.value = 1;
            const botG = ctx.createGain(); botG.gain.value = 1;

            sideG.connect(topShelf); topShelf.connect(topDelay); topDelay.connect(topG);
            midG.connect(botShelf); botShelf.connect(botDelay); botDelay.connect(botG);
            nodes.push(inv, midG, sideG, topShelf, botShelf, topDelay, botDelay, topG, botG);

            if (mode === 'vertical-dolby') {
                const conv = ctx.createConvolver();
                conv.buffer = this._getVerticalImpulse();
                conv.normalize = true;
                const surroundSend = ctx.createGain(); surroundSend.gain.value = 0;
                sideG.connect(surroundSend);
                surroundSend.connect(conv);
                conv.connect(topG);        // reverb из side → в L (topG)
                nodes.push(conv, surroundSend);

                const apTop = ctx.createBiquadFilter();
                apTop.type = 'allpass'; apTop.frequency.value = 1200; apTop.Q.value = 0.3;
                const apBot = ctx.createBiquadFilter();
                apBot.type = 'allpass'; apBot.frequency.value = 1200; apBot.Q.value = 0.3;
                topG.connect(apTop); apTop.connect(mg, 0, 0);
                botG.connect(apBot); apBot.connect(mg, 0, 1);
                nodes.push(apTop, apBot);

                p.apply = (intensity) => {
                    const i = clampNum(intensity, 0, 100) / 100;
                    const t = ctx.currentTime, tau = 0.03;
                    midG.gain.setTargetAtTime(0.8 - i * 0.35, t, tau);
                    sideG.gain.setTargetAtTime(0.2 + i * 0.7, t, tau);
                    topShelf.gain.setTargetAtTime(2 + i * 10, t, tau);
                    botShelf.gain.setTargetAtTime(1 + i * 7, t, tau);
                    topDelay.delayTime.setTargetAtTime(0.0001 + i * 0.0006, t, tau);
                    botDelay.delayTime.setTargetAtTime(0.0001, t, tau);
                    surroundSend.gain.setTargetAtTime(i * 0.4, t, tau);
                    apTop.Q.setTargetAtTime(0.3 + i * 1.2, t, tau);
                    apBot.Q.setTargetAtTime(0.3 + i * 1.2, t, tau);
                };
            } else {
                // vertical-stereo
                topG.connect(mg, 0, 0);
                botG.connect(mg, 0, 1);
                p.apply = (intensity) => {
                    const i = clampNum(intensity, 0, 100) / 100;
                    const t = ctx.currentTime, tau = 0.03;
                    midG.gain.setTargetAtTime(0.8 - i * 0.35, t, tau);
                    sideG.gain.setTargetAtTime(0.2 + i * 0.7, t, tau);
                    topShelf.gain.setTargetAtTime(2 + i * 10, t, tau);
                    botShelf.gain.setTargetAtTime(1 + i * 7, t, tau);
                    topDelay.delayTime.setTargetAtTime(0.0001 + i * 0.0006, t, tau);
                    botDelay.delayTime.setTargetAtTime(0.0001, t, tau);
                };
            }
            mg.connect(out);

        } else {
            // fallback → stereo
            sp.connect(mg, 0, 0); sp.connect(mg, 1, 1);
            mg.connect(out);
        }

        if (p.apply) this._dolbyGraphs.add(p);
        this._applyIntensityToProc(p);
        return p;
    }

    _applyIntensityToProc(p) {
        if (!p || typeof p.apply !== 'function') return;
        try { p.apply(this.dolby); } catch (e) {}
    }

    // ---------- пересборка процессора шины (кроссфейд 80 мс) ----------
    _setProc(bus, instant) {
        if (!this._built) return;
        const ctx = this.ctx;
        const t = ctx.currentTime;
        const old = this._proc[bus];
        const p = this._buildProc(this.mode);
        const busGain = bus === 'music' ? this.masterMusic : this.masterEffects;
        try { busGain.disconnect(); } catch (e) {}
        busGain.connect(p.in);
        if (instant) { p.gain.gain.value = 1; }
        else {
            p.gain.gain.setValueAtTime(0.0001, t);
            p.gain.gain.linearRampToValueAtTime(1, t + 0.08);
        }
        if (old) {
            rampParam(old.gain.gain, 0.0001, t, instant ? 0.001 : 0.08);
            setTimeout(() => {
                this._dolbyGraphs.delete(old);
                try { old.in.disconnect(); } catch (e) {}
                try { old.gain.disconnect(); } catch (e) {}
                old._nodes.forEach(n => { try { n.disconnect(); } catch (e) {} });
            }, instant ? 20 : 220);
        }
        this._proc[bus] = p;
    }

    // ---------- публичные переключатели ----------
    setAudioMode(mode) {
        const m = normMode(mode);
        this.mode = m;
        if (!this._built) return;
        this._setProc('music', false);
        this._setProc('effects', false);
        this._log('mode', 'режим звука применён ЖИВЬЁМ: ' + m, ['setAudioMode()', '_setProc(music/effects)']);
    }
    getMode() { return this.mode; }

    setDolbyIntensity(pct) {
        this.dolby = clampNum(pct, 0, 100);
        if (!this._built) return;
        this._dolbyGraphs.forEach(p => this._applyIntensityToProc(p));
        this._log('dolby', 'интенсивность = ' + this.dolby + ' (vertical-*)', ['setDolbyIntensity()']);
    }

    setMasterVolume(bus, v) {
        this.volumes[bus] = v;
        if (!this._built) return;
        const node = bus === 'music' ? this.masterMusic : this.masterEffects;
        if (node) rampParam(node.gain, Math.max(0, v), this.ctx.currentTime, 0.05);
    }
    getMasterVolume(bus) { return this.volumes[bus] ?? 0.8; }

    fadeSrcGain(src, to, sec) {
        const rec = this._chains.get(src);
        if (!rec || !this.ctx) return;
        rampParam(rec.g.gain, to, this.ctx.currentTime, sec);
    }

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

        if (opts.reverb) {
            const send = ctx.createGain(); send.gain.value = 0.35;
            node.connect(send); send.connect(this.reverbIn);
        }

        const dur = src.loop ? Infinity : buf.duration;
        if (opts.tailFade && isFinite(dur)) {
            const start = Math.max(t0, t0 + dur - opts.tailFade);
            g.gain.setValueAtTime(vol, start);
            g.gain.linearRampToValueAtTime(0.0001, t0 + dur);
        }

        // маршрутизация: шина (обычно) или личный процессор (modeOverride)
        const type = opts.type === 'music' ? 'music' : 'effects';
        let privateProc = null;
        if (opts.modeOverride) {
            privateProc = this._buildProc(normMode(opts.modeOverride));
            privateProc.gain.gain.value = this.volumes[type];
            node.connect(privateProc.in);
        } else {
            node.connect(type === 'music' ? this.masterMusic : this.masterEffects);
        }

        const offset = clampNum(opts.offset || 0, 0, Math.max(0, buf.duration - 0.05));
        try { src.start(t0, offset); } catch (e) { return null; }

        if (opts.cutTo && isFinite(dur)) {
            const cutAt = t0 + Math.min(opts.cutTo, buf.duration);
            g.gain.setValueAtTime(vol, Math.max(t0, cutAt - 0.03));
            g.gain.linearRampToValueAtTime(0.0001, cutAt);
            try { src.stop(cutAt + 0.02); } catch (e) {}
        }

        const rec = { type, id, g, node, privateProc, stopped: false };
        this._chains.set(src, rec);
        this.activeSounds.add(src);
        src.addEventListener('ended', () => {
            this.activeSounds.delete(src);
            if (privateProc) {
                this._dolbyGraphs.delete(privateProc);
                try { privateProc.in.disconnect(); } catch (e) {}
                try { privateProc.gain.disconnect(); } catch (e) {}
                privateProc._nodes.forEach(n => { try { n.disconnect(); } catch (e) {} });
            }
            try { g.disconnect(); } catch (e) {}
        });

        if (type === 'music') this._log('play-music', 'старт музыки: ' + id + ' (режим: ' + this.mode + ')', ['play(id, opts)']);
        return src;
    }

    stop(src) {
        if (!src) return;
        const rec = this._chains.get(src);
        const t = this.ctx ? this.ctx.currentTime : 0;
        try {
            if (rec) rampParam(rec.g.gain, 0.0001, t, 0.04);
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
        try { if (window.WLogs) window.WLogs[lv === 'error' ? 'error' : 'info']('sounds', a, m, c, e); } catch (x) {}
    }
}

export const SoundsEngine = new SoundsEngineClass();
window.SoundsEngine = SoundsEngine;
