// Lightweight Web Audio API micro-SFX synthesizer for Loyana's Y2K / PS2 lounge UI.
// Zero external audio assets, 0ms latency, soft glass/crystal envelopes.

const SFX_ENABLED_KEY = 'loyana_sfx';
const SFX_VOLUME_KEY = 'loyana_sfx_vol';

let audioCtx = null;
let lastClickAt = 0;
let lastReceiveAt = 0;

export function isSfxEnabled() {
    try {
        return localStorage.getItem(SFX_ENABLED_KEY) !== 'false';
    } catch {
        return true;
    }
}

export function setSfxEnabled(enabled) {
    try {
        localStorage.setItem(SFX_ENABLED_KEY, String(Boolean(enabled)));
    } catch {
        // ignore storage quota errors
    }
}

export function getSfxVolume() {
    try {
        const raw = Number(localStorage.getItem(SFX_VOLUME_KEY));
        if (Number.isFinite(raw) && raw >= 0 && raw <= 1) return raw;
    } catch {
        // ignore storage errors
    }
    return 0.45;
}

export function setSfxVolume(vol) {
    const clamped = Math.min(1, Math.max(0, Number(vol) || 0));
    try {
        localStorage.setItem(SFX_VOLUME_KEY, String(Number(clamped.toFixed(2))));
    } catch {
        // ignore storage errors
    }
    return clamped;
}

function getContext() {
    if (typeof window === 'undefined') return null;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtx) {
        audioCtx = new Ctx();
    }
    if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
    }
    return audioCtx;
}

function playTone(ctx, dest, {
    type = 'sine',
    startFreq,
    endFreq = startFreq,
    delay = 0,
    duration = 0.08,
    attack = 0.005,
    peak = 0.12,
}) {
    const t0 = ctx.currentTime + delay;
    const tEnd = t0 + duration;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, t0);
    if (endFreq !== startFreq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), tEnd);
    }

    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(Math.max(0.0002, peak), t0 + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, tEnd);

    osc.connect(gain);
    gain.connect(dest);

    osc.start(t0);
    osc.stop(tEnd + 0.01);
}

export function playSfx(kind, { force = false } = {}) {
    if (!force && !isSfxEnabled()) return;
    const masterVol = getSfxVolume();
    if (masterVol <= 0.005) return;

    const now = performance.now();
    if (kind === 'click') {
        if (now - lastClickAt < 50) return;
        lastClickAt = now;
    } else if (kind === 'receive' || kind === 'notify') {
        if (now - lastReceiveAt < 240) return;
        lastReceiveAt = now;
    }

    const ctx = getContext();
    if (!ctx) return;

    const master = ctx.createGain();
    master.gain.setValueAtTime(masterVol, ctx.currentTime);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(3400, ctx.currentTime);
    filter.connect(master);
    master.connect(ctx.destination);

    switch (kind) {
        case 'click':
            playTone(ctx, filter, {
                type: 'sine',
                startFreq: 740,
                endFreq: 490,
                duration: 0.032,
                attack: 0.003,
                peak: 0.09,
            });
            break;

        case 'toggleOn':
            playTone(ctx, filter, {
                type: 'sine',
                startFreq: 520,
                endFreq: 560,
                duration: 0.038,
                attack: 0.004,
                peak: 0.09,
            });
            playTone(ctx, filter, {
                type: 'sine',
                startFreq: 780,
                endFreq: 840,
                delay: 0.028,
                duration: 0.065,
                attack: 0.004,
                peak: 0.11,
            });
            break;

        case 'toggleOff':
            playTone(ctx, filter, {
                type: 'sine',
                startFreq: 620,
                endFreq: 560,
                duration: 0.036,
                attack: 0.004,
                peak: 0.09,
            });
            playTone(ctx, filter, {
                type: 'sine',
                startFreq: 440,
                endFreq: 390,
                delay: 0.028,
                duration: 0.065,
                attack: 0.004,
                peak: 0.09,
            });
            break;

        case 'send':
            playTone(ctx, filter, {
                type: 'sine',
                startFreq: 380,
                endFreq: 660,
                duration: 0.072,
                attack: 0.005,
                peak: 0.13,
            });
            break;

        case 'receive':
            playTone(ctx, filter, {
                type: 'sine',
                startFreq: 659.25,
                duration: 0.16,
                attack: 0.006,
                peak: 0.1,
            });
            playTone(ctx, filter, {
                type: 'triangle',
                startFreq: 987.77,
                delay: 0.025,
                duration: 0.17,
                attack: 0.008,
                peak: 0.055,
            });
            break;

        case 'react':
            playTone(ctx, filter, {
                type: 'sine',
                startFreq: 880,
                endFreq: 1174.66,
                duration: 0.065,
                attack: 0.004,
                peak: 0.1,
            });
            break;

        case 'join':
            playTone(ctx, filter, {
                type: 'triangle',
                startFreq: 587.33,
                duration: 0.24,
                attack: 0.012,
                peak: 0.11,
            });
            playTone(ctx, filter, {
                type: 'sine',
                startFreq: 880,
                delay: 0.075,
                duration: 0.29,
                attack: 0.014,
                peak: 0.11,
            });
            break;

        case 'activity':
            playTone(ctx, filter, {
                type: 'sine',
                startFreq: 523.25,
                duration: 0.22,
                attack: 0.01,
                peak: 0.11,
            });
            playTone(ctx, filter, {
                type: 'triangle',
                startFreq: 783.99,
                delay: 0.07,
                duration: 0.24,
                attack: 0.012,
                peak: 0.09,
            });
            playTone(ctx, filter, {
                type: 'sine',
                startFreq: 1046.5,
                delay: 0.14,
                duration: 0.34,
                attack: 0.015,
                peak: 0.1,
            });
            break;

        case 'notify':
            playTone(ctx, filter, {
                type: 'sine',
                startFreq: 587.33,
                duration: 0.13,
                attack: 0.006,
                peak: 0.11,
            });
            playTone(ctx, filter, {
                type: 'sine',
                startFreq: 783.99,
                delay: 0.075,
                duration: 0.18,
                attack: 0.008,
                peak: 0.1,
            });
            break;

        default:
            break;
    }
}
