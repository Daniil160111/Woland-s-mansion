// Фон/sounds.js
// Realitic Atmosphere v2.0 — Mastering & Seamless Looping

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
        this.convolver = null;
        this.reverbGain = null;
        this._verticalImpulse = null;
        this._dolbyGraphs = new Set();
        this._chains = new WeakMap();

        this.normGain = {};
        this.NORM_TARGET_DB = -14;
        this.NORM_BAND = 0.10;
        this.NORM_MAX_GAIN = 8;
        this.NORM_MIN_GAIN = 0.2;
        this.NORM_SKIP = new Set([
            'menu_theme', 'menu_settings_theme', 'menu_game_settings_theme',
            'menu_titles', 'settings_music'
        ]);
        
        // Кэш декодированных WAV
        this.decodedCache = new Map();
        
        // Настройки мастеринга
        this.useMastering = true; 
    }

    init() {
        if (this.ctx) { 
            if (this.ctx.state === 'suspended') this.ctx.resume(); 
            return; 
        }
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AudioContext();
        
        // Создаем шину мастеринга
        this.masterMusic = this.ctx.createGain();
        this.masterEffects = this.ctx.createGain();
        
        // Подключаем мастеринг только к музыке (эффекты оставляем чистыми для четкости)
        if (this.useMastering) {
            this._applyMasteringChain(this.masterMusic);
        } else {
            this.masterMusic.connect(this.ctx.destination);
        }
        
        this.masterEffects.connect(this.ctx.destination);
        
        this.convolver = this.ctx.createConvolver();
        this.reverbGain = this.ctx.createGain();
        const rate = this.ctx.sampleRate;
        const length = rate * 2.5;
        const impulse = this.ctx.createBuffer(2, length, rate);
        for (let i = 0; i < 2; i++) {
            const channel = impulse.getChannelData(i);
            for (let j = 0; j < length; j++) 
                channel[j] = (Math.random() * 2 - 1) * Math.pow(1 - j / length, 2.5);
        }
        this.convolver.buffer = impulse;
        this.convolver.connect(this.reverbGain);
        this.reverbGain.connect(this.masterEffects);
        this.reverbGain.gain.value = 0.3;
        
        this.setMasterVolume('music', this.volumes.music);
        this.setMasterVolume('effects', this.volumes.effects);
    }

    // ==================== MASTERING CHAIN (Убирает искажения ВЧ) ====================
    _applyMasteringChain(inputNode) {
        // 1. De-Esser / High Shelf Cut (срезает "песок" выше 12kHz)
        const deEsser = this.ctx.createBiquadFilter();
        deEsser.type = 'highshelf';
        deEsser.frequency.value = 12000; // Частота среза
        deEsser.gain.value = -6.0;       // Ослабление на 6dB (можно менять)

        // 2. Limiter (предотвращает клиппинг/треск)
        const limiter = this.ctx.createDynamicsCompressor();
        limiter.threshold.value = -1.0;  // Почти 0dB
        limiter.knee.value = 0;
        limiter.ratio.value = 20;        // Жесткое ограничение
        limiter.attack.value = 0.001;
        limiter.release.value = 0.1;

        inputNode.connect(deEsser);
        deEsser.connect(limiter);
        limiter.connect(this.ctx.destination);
        
        return { deEsser, limiter };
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
        const rms = count ? Math.sqrt(sum / count) : 0;
        return { rms, peak };
    }

    _normalize(id, buffer) {
        if (this.NORM_SKIP.has(id)) return 1;
        const { rms, peak } = this._measure(buffer);
        if (rms < 1e-4 || peak < 1e-4) return 1;
        const target = Math.pow(10, this.NORM_TARGET_DB / 20);
        const lo = target * (1 - this.NORM_BAND);
        const hi = target * (1 + this.NORM_BAND);
        let gain = 1;
        if (rms < lo) gain = lo / rms;
        else if (rms > hi) gain = hi / rms;
        gain = Math.min(gain, this.NORM_MAX_GAIN);
        gain = Math.max(gain, this.NORM_MIN_GAIN);
        gain = Math.min(gain, 0.98 / peak);
        return gain;
    }

    // ==================== УНИВЕРСАЛЬНЫЙ ДЕКОДЕР ====================
    _audioBufferToWav(buffer) {
        const numChannels = buffer.numberOfChannels;
        const sampleRate = buffer.sampleRate;
        const format = 1; 
        const bitDepth = 16;
        let result;
        if (numChannels === 2) {
            result = this._interleave(buffer.getChannelData(0), buffer.getChannelData(1));
        } else {
            result = buffer.getChannelData(0);
        }
        return this._encodeWAV(result, numChannels, sampleRate, format, bitDepth);
    }
    
    _interleave(inputL, inputR) {
        const length = inputL.length + inputR.length;
        const result = new Float32Array(length);
        let index = 0, inputIndex = 0;
        while (index < length) {
            result[index++] = inputL[inputIndex];
            result[index++] = inputR[inputIndex];
            inputIndex++;
        }
        return result;
    }
    
    _encodeWAV(samples, numChannels, sampleRate, format, bitDepth) {
        const bytesPerSample = bitDepth / 8;
        const blockAlign = numChannels * bytesPerSample;
        const buffer = new ArrayBuffer(44 + samples.length * bytesPerSample);
        const view = new DataView(buffer);
        
        this._writeString(view, 0, 'RIFF');
        view.setUint32(4, 36 + samples.length * bytesPerSample, true);
        this._writeString(view, 8, 'WAVE');
        this._writeString(view, 12, 'fmt ');
        view.setUint32(16, 16, true);
        view.setUint16(20, format, true);
        view.setUint16(22, numChannels, true);
        view.setUint32(24, sampleRate, true);
        view.setUint32(28, sampleRate * blockAlign, true);
        view.setUint16(32, blockAlign, true);
        view.setUint16(34, bitDepth, true);
        this._writeString(view, 36, 'data');
        view.setUint32(40, samples.length * bytesPerSample, true);
        
        for (let i = 0; i < samples.length; i++) {
            const offset = 44 + i * 2;
            const s = Math.max(-1, Math.min(1, samples[i]));
            view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
        }
        return new Blob([view], { type: 'audio/wav' });
    }
    
    _writeString(view, offset, string) {
        for (let i = 0; i < string.length; i++) {
            view.setUint8(offset + i, string.charCodeAt(i));
        }
    }

    async decodeAndCache(blob, id) {
        if (this.decodedCache.has(id)) return this.decodedCache.get(id);
        try {
            const arrayBuffer = await blob.arrayBuffer();
            const audioBuffer = await this.ctx.decodeAudioData(arrayBuffer);
            const wavBlob = this._audioBufferToWav(audioBuffer);
            this.decodedCache.set(id, { audioBuffer, wavBlob });
            return audioBuffer;
        } catch (e) {
            console.error(`Ошибка декодирования ${id}:`, e);
            throw e;
        }
    }

    async loadSound(id, source, options = {}) {
        if (!this.ctx) return;
        try {
            let blob;
            if (source instanceof Blob) blob = source;
            else {
                const response = await fetch(source);
                if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
                blob = await response.blob();
            }
            const buffer = await this.decodeAndCache(blob, id);
            this.loadedBuffers[id] = buffer;
            this.normGain[id] = this._normalize(id, buffer);
        } catch (e) {
            console.warn(`Ошибка загрузки звука ${id}:`, e);
        }
    }

    getNormGain(id) { return this.normGain[id] ?? 1; }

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
            for (let j = 0; j < len; j++) 
                d[j] = (Math.random() * 2 - 1) * Math.exp(-j / (sr * 0.2));
        }
        this._verticalImpulse = imp;
        return imp;
    }

    _buildVerticalDolby(input, output) {
        const ctx = this.ctx;
        const p = this._dolbyParams(this.dolbyIntensity);
        const splitter = ctx.createChannelSplitter(2);
        const merger = ctx.createChannelMerger(2);
        const midGain = ctx.createGain(); midGain.gain.value = p.midGain;
        const sideGain = ctx.createGain(); sideGain.gain.value = p.sideGain;
        const inv = ctx.createGain(); inv.gain.value = -1.0;
        const topShelf = ctx.createBiquadFilter(); topShelf.type='highshelf'; topShelf.frequency.value=4000; topShelf.gain.value=p.topShelf;
        const bottomShelf = ctx.createBiquadFilter(); bottomShelf.type='lowshelf'; bottomShelf.frequency.value=250; bottomShelf.gain.value=p.bottomShelf;
        const topDelay = ctx.createDelay(0.01); topDelay.delayTime.value=p.topDelay;
        const bottomDelay = ctx.createDelay(0.01); bottomDelay.delayTime.value=p.bottomDelay;
        const topGain = ctx.createGain();
        const bottomGain = ctx.createGain();
        const surroundSend = ctx.createGain(); surroundSend.gain.value=p.surround;
        const convolver = ctx.createConvolver(); convolver.buffer=this._getVerticalImpulse(); convolver.normalize=true;
        const apTop = ctx.createBiquadFilter(); apTop.type='allpass'; apTop.frequency.value=1200; apTop.Q.value=p.phaseQ;
        const apBot = ctx.createBiquadFilter(); apBot.type='allpass'; apBot.frequency.value=1200; apBot.Q.value=p.phaseQ;
        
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
            },
            destroy: () => { nodes.forEach(n => { try { n.disconnect(); } catch (e) {} }); this._dolbyGraphs.delete(graph); }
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

    // ==================== SEAMLESS LOOPING (БЕЗ ПАУЗ) ====================
    play(id, options = {}) {
        if (!this.ctx || !this.loadedBuffers[id]) return null;
        if (this.ctx.state !== 'running') { try { this.ctx.resume().catch(() => {}); } catch (e) {} }
        
        const {
            loop = false, type = 'effects', volume = 1.0, pan = 0,
            reverb = false, dolby = false, dolbyMode = 'none',
            modeOverride = null, panSweep = false, channelGains = null,
            tailFade = 0, cutTo = 0, offset = 0
        } = options;

        const buffer = this.loadedBuffers[id];
        const source = this.ctx.createBufferSource();
        source.buffer = buffer;
        
        // Если включен бесшовный цикл, мы НЕ используем source.loop = true
        // Мы будем управлять циклом вручную через crossfade
        if (loop) {
            source.loop = false; 
        }

        const gainNode = this.ctx.createGain();
        gainNode.gain.value = volume * this.getNormGain(id);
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
        
        // Логика бесшовного цикла
        if (loop) {
            this._startSeamlessLoop(source, id, options);
        }

        source.onended = () => {
            this.activeSounds.delete(source);
            try { source.disconnect(); } catch (e) {}
            chain.forEach(n => { try { n.disconnect(); } catch (e) {} });
            if (modeGraph) modeGraph.destroy();
            this._chains.delete(source);
        };
        return source;
    }

    // Механизм Crossfade Looping
    _startSeamlessLoop(currentSource, id, options) {
        const buffer = currentSource.buffer;
        const duration = buffer.duration;
        const fadeTime = 0.1; // Время кроссфейда (100мс)
        
        // Функция планирования следующего цикла
        const scheduleNext = (src) => {
            if (!this.activeSounds.has(src)) return; // Если звук остановлен, не продолжаем
            
            const nextSrc = this.ctx.createBufferSource();
            nextSrc.buffer = buffer;
            
            // Воспроизводим с начала
            nextSrc.start(0, 0); 
            
            // Создаем гейн для кроссфейда
            const nextGain = this.ctx.createGain();
            nextGain.gain.setValueAtTime(0, this.ctx.currentTime);
            nextGain.gain.linearRampToValueAtTime(options.volume * this.getNormGain(id), this.ctx.currentTime + fadeTime);
            
            // Подключаем так же, как основной источник (упрощенно: в ту же шину)
            // В реальном движке нужно клонировать всю цепь эффектов, но для музыки достаточно Gain -> Master
            nextGain.connect(this.masterMusic); 
            
            // Плавное затухание текущего
            const curGainNode = this._findGainForSource(src);
            if (curGainNode) {
                curGainNode.gain.linearRampToValueAtTime(0, this.ctx.currentTime + fadeTime);
            }
            
            // Останавливаем старый источник после фейда
            setTimeout(() => {
                try { src.stop(); } catch(e){}
                this._startSeamlessLoop(nextSrc, id, options); // Рекурсия для следующего цикла
            }, fadeTime * 1000);
        };

        // Запускаем таймер на конец трека минус время фейда
        setTimeout(() => {
            scheduleNext(currentSource);
        }, (duration - fadeTime) * 1000);
    }

    _findGainForSource(source) {
        // Вспомогательный метод для поиска узла громкости источника
        const rec = this._chains.get(source);
        if (rec && rec.chain && rec.chain.length > 0) {
            return rec.chain[0]; // Обычно первый элемент - Gain
        }
        return null;
    }

    stop(source) { 
        if (source) { 
            try { source.stop(); this.activeSounds.delete(source); } catch (e) {} 
        } 
    }
    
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
}

window.SoundsEngine = new SoundEngine();
