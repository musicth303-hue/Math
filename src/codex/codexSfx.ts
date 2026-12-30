import { getSharedAudioContext } from '../utils/ambientAudio';
import { EXP_RAMP_FLOOR } from './codexMusic';
import type { CardRarity } from './economyTypes';
import type { SynthesisStep } from './SynthesisRitualModal';

/**
 * Tactile Pure Web Audio SFX Engine cho The Codex, Axiom Shop, Gacha & Synthesis Codex.
 * - 0 file MP3/WAV, 0 thư viện ngoài, không dùng timer lặp.
 * - Dùng chung DUY NHẤT AudioContext singleton qua getSharedAudioContext().
 * - An toàn loa mono điện thoại: HPF 140 Hz, anti-buzz -3 dB @3.2 kHz, soft limiter 5:1.
 * - Không bao giờ exponentialRamp về 0 (luôn kẹp >= EXP_RAMP_FLOOR).
 */

export const SFX_MASTERING_CONFIG = {
  masterGain: 0.72,
  highpassHz: 140,
  highpassQ: 0.7,
  antiBuzzHz: 3200,
  antiBuzzGainDb: -3.0,
  antiBuzzQ: 1.35,
  compressorThresholdDb: -8,
  compressorKneeDb: 12,
  compressorRatio: 5,
  compressorAttackSec: 0.004,
  compressorReleaseSec: 0.11,
  tearMinIntervalMs: 48,
} as const;

export interface CardRevealProfile {
  /** Chuỗi nốt hòa âm neo theo tâm D (đồng bộ hoàn toàn với codexMusic). */
  notesHz: readonly number[];
  /** Độ dài đuôi âm vang (giây). */
  decaySec: number;
  /** Khoảng giãn mỗi nốt rải hợp âm (giây). */
  staggerSec: number;
  /** Độ sáng tiếng lật giấy (Hz). */
  flickFreqHz: number;
  /** Độ lớn tổng thể [0, 1]. */
  gain: number;
  /** Có tiếng đập trầm thân thẻ (>140 Hz) không. */
  hasPunch: boolean;
  /** Có lớp ngân hào quang cuối không. */
  hasHalo: boolean;
}

const CARD_REVEAL_PROFILES: Readonly<Record<CardRarity, CardRevealProfile>> = {
  common: {
    notesHz: [587.33], // D5
    decaySec: 0.28,
    staggerSec: 0.04,
    flickFreqHz: 1450,
    gain: 0.28,
    hasPunch: false,
    hasHalo: false,
  },
  rare: {
    notesHz: [587.33, 880.0], // D5 - A5
    decaySec: 0.44,
    staggerSec: 0.055,
    flickFreqHz: 1850,
    gain: 0.34,
    hasPunch: false,
    hasHalo: false,
  },
  epic: {
    // Dm7 hòa quyện với onRareCardFlip('epic') trong codexMusic
    notesHz: [293.66, 349.23, 440.0, 523.25, 587.33], // D4 - F4 - A4 - C5 - D5
    decaySec: 0.68,
    staggerSec: 0.052,
    flickFreqHz: 2200,
    gain: 0.42,
    hasPunch: true,
    hasHalo: false,
  },
  mythic: {
    // Dmaj9 rạng rỡ hòa quyện với onRareCardFlip('mythic') trong codexMusic
    notesHz: [293.66, 369.99, 440.0, 554.37, 659.25, 880.0], // D4 - F#4 - A4 - C#5 - E5 - A5
    decaySec: 1.05,
    staggerSec: 0.05,
    flickFreqHz: 2650,
    gain: 0.48,
    hasPunch: true,
    hasHalo: true,
  },
};

export function getCardRevealProfile(rarity: CardRarity): CardRevealProfile {
  return CARD_REVEAL_PROFILES[rarity];
}

/** Tần số dải lọc giấy xé tăng dần mượt mà theo tiến độ kéo [0, 1]. */
export function computeTearFreqHz(ratio: number): number {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0));
  return Math.round(920 + clamped * 1780);
}

function safeFloor(v: number): number {
  return Math.max(EXP_RAMP_FLOOR, v);
}

function seededNoiseRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface CachedSfxBus {
  input: GainNode;
  paperShort: AudioBuffer;
  paperRip: AudioBuffer;
}

export interface CodexSfxOptions {
  nowMsFn?: () => number;
}

export class CodexSfxEngine {
  private readonly getContextFn: () => AudioContext | null;
  private readonly nowMsFn: () => number;
  private readonly busCache = new WeakMap<AudioContext, CachedSfxBus>();

  private enabled = true;
  private ecoMode = false;
  private lastTearMs = -Infinity;
  private lastTearBucket = -1;

  constructor(getContextFn: () => AudioContext | null, opts?: CodexSfxOptions) {
    this.getContextFn = getContextFn;
    this.nowMsFn = opts?.nowMsFn ?? (() => Date.now());
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setEcoMode(ecoMode: boolean): void {
    this.ecoMode = ecoMode;
  }

  public resetTearState(): void {
    this.lastTearMs = -Infinity;
    this.lastTearBucket = -1;
  }

  /** Tiếng rách giấy/niêm phong từng nấc răng cưa theo tiến độ kéo [0, 1]. */
  public playTearProgress(ratio: number): void {
    const ready = this.prepareBus();
    if (!ready) return;

    const clamped = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0));
    const bucket = Math.floor(clamped * 12);
    const nowMs = this.nowMsFn();
    if (
      bucket === this.lastTearBucket &&
      nowMs - this.lastTearMs < SFX_MASTERING_CONFIG.tearMinIntervalMs
    ) {
      return;
    }
    if (nowMs - this.lastTearMs < SFX_MASTERING_CONFIG.tearMinIntervalMs * 0.65) {
      return;
    }
    this.lastTearMs = nowMs;
    this.lastTearBucket = bucket;

    const { ctx, bus } = ready;
    const now = ctx.currentTime;
    const freqHz = computeTearFreqHz(clamped);

    // Click răng cưa siêu gọn luôn rõ trên loa điện thoại
    this.scheduleTone(ctx, bus.input, {
      type: 'triangle',
      freqStart: 420 + clamped * 520,
      freqEnd: 240 + clamped * 180,
      start: now,
      dur: 0.032,
      gain: 0.14 + clamped * 0.06,
      attack: 0.002,
    });

    if (!this.ecoMode) {
      this.scheduleNoiseBurst(ctx, bus.input, bus.paperShort, {
        start: now,
        dur: 0.048,
        filterType: 'bandpass',
        freqStart: freqHz,
        freqEnd: freqHz * 1.18,
        q: 2.2,
        gain: 0.24 + clamped * 0.1,
      });
    }
  }

  /** Tiếng xé bung niêm phong + bật nắp hộp khi mở gói thẻ (kéo hết hoặc chạm 1 lần). */
  public playPackOpen(packType: 'standard' | 'theme' = 'standard'): void {
    const ready = this.prepareBus();
    if (!ready) return;
    const { ctx, bus } = ready;
    const now = ctx.currentTime;

    // 1. Dải giấy niêm phong rách dứt khoát
    this.scheduleNoiseBurst(ctx, bus.input, bus.paperRip, {
      start: now,
      dur: 0.24,
      filterType: 'bandpass',
      freqStart: 950,
      freqEnd: 3100,
      q: 1.4,
      gain: this.ecoMode ? 0.28 : 0.42,
    });

    // 2. Cú bật thân hộp ấm (>140 Hz)
    this.scheduleTone(ctx, bus.input, {
      type: 'triangle',
      freqStart: 250,
      freqEnd: 148,
      start: now + 0.09,
      dur: 0.16,
      gain: 0.34,
      attack: 0.004,
    });

    // 3. Tiếng mở khóa ánh kim (Theme Folio rực rỡ hơn)
    const chime = packType === 'theme' ? [587.33, 739.99, 880.0, 1174.66] : [440.0, 587.33, 880.0];
    const notes = this.ecoMode ? chime.slice(0, 2) : chime;
    notes.forEach((hz, i) => {
      this.scheduleTone(ctx, bus.input, {
        type: 'sine',
        freqStart: hz,
        start: now + 0.13 + i * 0.045,
        dur: 0.34,
        gain: 0.16,
        attack: 0.006,
      });
    });
  }

  /** Nhịp lặng căng thẳng ngắn khi sắp khai ấn thẻ Epic/Mythic. */
  public playCardPreDrop(rarity: CardRarity): void {
    if (rarity !== 'epic' && rarity !== 'mythic') return;
    const ready = this.prepareBus();
    if (!ready) return;
    const { ctx, bus } = ready;
    const now = ctx.currentTime;

    this.scheduleTone(ctx, bus.input, {
      type: 'sine',
      freqStart: rarity === 'mythic' ? 293.66 : 261.63,
      freqEnd: rarity === 'mythic' ? 440.0 : 349.23,
      start: now,
      dur: rarity === 'mythic' ? 0.15 : 0.09,
      gain: 0.18,
      attack: 0.015,
    });
  }

  /** Tiếng lật và lộ thẻ phân tầng rõ rệt theo 4 bậc hiếm + xu Axiom khi trùng. */
  public playCardFlip(rarity: CardRarity, isDuplicate = false): void {
    const ready = this.prepareBus();
    if (!ready) return;
    const { ctx, bus } = ready;
    const now = ctx.currentTime;
    const profile = getCardRevealProfile(rarity);

    // 1. Tiếng vuốt/lật mặt thẻ giấy
    this.scheduleNoiseBurst(ctx, bus.input, bus.paperShort, {
      start: now,
      dur: this.ecoMode ? 0.045 : 0.07,
      filterType: 'bandpass',
      freqStart: profile.flickFreqHz * 0.72,
      freqEnd: profile.flickFreqHz * 1.28,
      q: 1.9,
      gain: 0.24,
    });

    // 2. Thân bass ấm (Epic / Mythic) nằm trên 140 Hz để rung rõ loa điện thoại
    if (profile.hasPunch) {
      this.scheduleTone(ctx, bus.input, {
        type: 'triangle',
        freqStart: rarity === 'mythic' ? 235 : 196,
        freqEnd: 146.83,
        start: now + 0.015,
        dur: rarity === 'mythic' ? 0.28 : 0.18,
        gain: rarity === 'mythic' ? 0.42 : 0.3,
        attack: 0.004,
      });
    }

    // 3. Rải hợp âm pha lê (ECO giảm bớt voice trên)
    const activeNotes =
      this.ecoMode && profile.notesHz.length > 3
        ? profile.notesHz.slice(0, 3)
        : profile.notesHz;
    activeNotes.forEach((hz, idx) => {
      this.scheduleTone(ctx, bus.input, {
        type: idx % 2 === 0 ? 'sine' : 'triangle',
        freqStart: hz,
        start: now + 0.02 + idx * profile.staggerSec,
        dur: profile.decaySec * (0.85 + idx * 0.08),
        gain: (profile.gain / Math.max(1.4, Math.sqrt(activeNotes.length))) * (idx === 0 ? 1.0 : 0.85),
        attack: 0.005,
      });
    });

    // 4. Hào quang lấp lánh riêng cho Mythic (bỏ qua ở ECO)
    if (profile.hasHalo && !this.ecoMode) {
      this.scheduleTone(ctx, bus.input, {
        type: 'sine',
        freqStart: 1174.66, // D6
        freqEnd: 1174.66,
        start: now + 0.18,
        dur: 0.85,
        gain: 0.14,
        attack: 0.08,
      });
      this.scheduleTone(ctx, bus.input, {
        type: 'sine',
        freqStart: 1479.98, // F#6
        start: now + 0.26,
        dur: 0.72,
        gain: 0.09,
        attack: 0.07,
      });
    }

    // 5. Xu hoàn Axiom nếu mở ra thẻ trùng
    if (isDuplicate) {
      this.scheduleTone(ctx, bus.input, {
        type: 'sine',
        freqStart: 1046.5,
        start: now + 0.16,
        dur: 0.22,
        gain: 0.12,
        attack: 0.004,
      });
    }
  }

  /** Tiếng đóng dấu chốt đổi đồ / mua Streak Freeze / khắc mảnh Synthesis. */
  public playPurchaseConfirm(kind: 'offer' | 'freeze' | 'shard' = 'offer'): void {
    const ready = this.prepareBus();
    if (!ready) return;
    const { ctx, bus } = ready;
    const now = ctx.currentTime;

    if (kind === 'freeze') {
      // Âm băng tinh thể trong trẻo
      [659.25, 987.77, 1318.5].forEach((hz, i) => {
        if (this.ecoMode && i === 2) return;
        this.scheduleTone(ctx, bus.input, {
          type: 'sine',
          freqStart: hz,
          start: now + i * 0.04,
          dur: 0.34,
          gain: 0.2,
          attack: 0.004,
        });
      });
      return;
    }

    if (kind === 'shard') {
      // Tiếng chạm khắc đá/kim loại trầm sáng
      this.scheduleTone(ctx, bus.input, {
        type: 'triangle',
        freqStart: 293.66,
        freqEnd: 220.0,
        start: now,
        dur: 0.12,
        gain: 0.28,
        attack: 0.003,
      });
      this.scheduleTone(ctx, bus.input, {
        type: 'sine',
        freqStart: 880.0,
        start: now + 0.04,
        dur: 0.38,
        gain: 0.2,
        attack: 0.004,
      });
      return;
    }

    // Quầy đổi hàng: tiếng đóng dấu sáp + hợp âm vàng ấm
    this.scheduleTone(ctx, bus.input, {
      type: 'triangle',
      freqStart: 260,
      freqEnd: 155,
      start: now,
      dur: 0.095,
      gain: 0.32,
      attack: 0.003,
    });
    this.scheduleTone(ctx, bus.input, {
      type: 'sine',
      freqStart: 587.33,
      start: now + 0.035,
      dur: 0.28,
      gain: 0.22,
      attack: 0.005,
    });
    this.scheduleTone(ctx, bus.input, {
      type: 'sine',
      freqStart: 880.0,
      start: now + 0.085,
      dur: 0.36,
      gain: 0.2,
      attack: 0.005,
    });
  }

  /** Tiếng nhận thưởng nhiệm vụ lấp lánh đi lên. */
  public playQuestClaim(): void {
    const ready = this.prepareBus();
    if (!ready) return;
    const { ctx, bus } = ready;
    const now = ctx.currentTime;
    const notes = this.ecoMode ? [587.33, 880.0] : [587.33, 739.99, 880.0, 1174.66];
    notes.forEach((hz, i) => {
      this.scheduleTone(ctx, bus.input, {
        type: 'sine',
        freqStart: hz,
        start: now + i * 0.045,
        dur: 0.28,
        gain: 0.19,
        attack: 0.004,
      });
    });
  }

  /** Micro-tick xúc giác nhẹ cho điều hướng, chọn tab, đổi nhiệm vụ và báo lỗi nhẹ. */
  public playUiTick(kind: 'tab' | 'select' | 'reroll' | 'error' = 'select'): void {
    const ready = this.prepareBus();
    if (!ready) return;
    const { ctx, bus } = ready;
    const now = ctx.currentTime;

    if (kind === 'error') {
      this.scheduleTone(ctx, bus.input, {
        type: 'triangle',
        freqStart: 220,
        freqEnd: 175,
        start: now,
        dur: 0.09,
        gain: 0.22,
        attack: 0.004,
      });
      this.scheduleTone(ctx, bus.input, {
        type: 'triangle',
        freqStart: 185,
        freqEnd: 148,
        start: now + 0.085,
        dur: 0.11,
        gain: 0.2,
        attack: 0.004,
      });
      return;
    }

    if (kind === 'reroll') {
      this.scheduleNoiseBurst(ctx, bus.input, bus.paperShort, {
        start: now,
        dur: 0.055,
        filterType: 'bandpass',
        freqStart: 1200,
        freqEnd: 2200,
        q: 1.8,
        gain: 0.2,
      });
      this.scheduleTone(ctx, bus.input, {
        type: 'sine',
        freqStart: 523.25,
        freqEnd: 659.25,
        start: now + 0.02,
        dur: 0.12,
        gain: 0.15,
        attack: 0.004,
      });
      return;
    }

    if (kind === 'tab') {
      this.scheduleTone(ctx, bus.input, {
        type: 'sine',
        freqStart: 392.0,
        freqEnd: 460.0,
        start: now,
        dur: 0.06,
        gain: 0.14,
        attack: 0.003,
      });
      return;
    }

    this.scheduleTone(ctx, bus.input, {
      type: 'sine',
      freqStart: 620,
      freqEnd: 480,
      start: now,
      dur: 0.042,
      gain: 0.12,
      attack: 0.002,
    });
  }

  /** Âm thanh cộng hưởng kết tinh 5 bước đồng bộ với SynthesisRitualModal (2,2 s). */
  public playSynthesisPhase(step: SynthesisStep): void {
    const ready = this.prepareBus();
    if (!ready) return;
    const { ctx, bus } = ready;
    const now = ctx.currentTime;

    switch (step) {
      case 'locate':
        [587.33, 659.25, 739.99, 880.0].forEach((hz, i) => {
          if (this.ecoMode && i >= 2) return;
          this.scheduleTone(ctx, bus.input, {
            type: 'sine',
            freqStart: hz,
            start: now + i * 0.075,
            dur: 0.24,
            gain: 0.14,
            attack: 0.006,
          });
        });
        break;

      case 'converge':
        this.scheduleTone(ctx, bus.input, {
          type: 'triangle',
          freqStart: 293.66,
          freqEnd: 587.33,
          start: now,
          dur: 0.52,
          gain: 0.24,
          attack: 0.04,
        });
        if (!this.ecoMode) {
          this.scheduleTone(ctx, bus.input, {
            type: 'sine',
            freqStart: 440.0,
            freqEnd: 880.0,
            start: now + 0.03,
            dur: 0.48,
            gain: 0.16,
            attack: 0.05,
          });
        }
        break;

      case 'silence':
        // Tiếng chốt từ tính siêu gọn trước khoảng lặng hàn bạch kim 160 ms
        this.scheduleTone(ctx, bus.input, {
          type: 'sine',
          freqStart: 1318.5,
          freqEnd: 880.0,
          start: now,
          dur: 0.055,
          gain: 0.18,
          attack: 0.002,
        });
        break;

      case 'engrave':
        if (!this.ecoMode) {
          this.scheduleNoiseBurst(ctx, bus.input, bus.paperRip, {
            start: now,
            dur: 0.45,
            filterType: 'bandpass',
            freqStart: 1800,
            freqEnd: 3400,
            q: 3.5,
            gain: 0.16,
          });
        }
        this.scheduleTone(ctx, bus.input, {
          type: 'sine',
          freqStart: 880.0,
          freqEnd: 1174.66,
          start: now,
          dur: 0.5,
          gain: 0.18,
          attack: 0.03,
        });
        break;

      case 'seal': {
        // Đóng ấn bạch kim Dmaj9 dày và rực sáng
        this.scheduleTone(ctx, bus.input, {
          type: 'triangle',
          freqStart: 220.0,
          freqEnd: 146.83,
          start: now,
          dur: 0.34,
          gain: 0.44,
          attack: 0.004,
        });
        const chord = this.ecoMode
          ? [293.66, 440.0, 587.33]
          : [293.66, 369.99, 440.0, 554.37, 659.25, 880.0];
        chord.forEach((hz, i) => {
          this.scheduleTone(ctx, bus.input, {
            type: i % 2 === 0 ? 'sine' : 'triangle',
            freqStart: hz,
            start: now + 0.015 + i * 0.028,
            dur: 1.1,
            gain: 0.16,
            attack: 0.012,
          });
        });
        break;
      }
    }
  }

  private prepareBus(): { ctx: AudioContext; bus: CachedSfxBus } | null {
    if (!this.enabled) return null;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      return null;
    }
    const ctx = this.getContextFn();
    if (!ctx) return null;

    const state = ctx.state as string;
    if (state === 'suspended' || state === 'interrupted') {
      try {
        const res = ctx.resume?.();
        if (res && typeof (res as Promise<void>).catch === 'function') {
          void (res as Promise<void>).catch(() => {});
        }
      } catch {
        // An toàn nếu trình duyệt chưa cho resume
      }
    }

    let bus = this.busCache.get(ctx);
    if (!bus) {
      const input = ctx.createGain();
      input.gain.value = SFX_MASTERING_CONFIG.masterGain;

      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = SFX_MASTERING_CONFIG.highpassHz;
      hp.Q.value = SFX_MASTERING_CONFIG.highpassQ;

      const antiBuzz = ctx.createBiquadFilter();
      antiBuzz.type = 'peaking';
      antiBuzz.frequency.value = SFX_MASTERING_CONFIG.antiBuzzHz;
      antiBuzz.gain.value = SFX_MASTERING_CONFIG.antiBuzzGainDb;
      antiBuzz.Q.value = SFX_MASTERING_CONFIG.antiBuzzQ;

      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = SFX_MASTERING_CONFIG.compressorThresholdDb;
      limiter.knee.value = SFX_MASTERING_CONFIG.compressorKneeDb;
      limiter.ratio.value = SFX_MASTERING_CONFIG.compressorRatio;
      limiter.attack.value = SFX_MASTERING_CONFIG.compressorAttackSec;
      limiter.release.value = SFX_MASTERING_CONFIG.compressorReleaseSec;

      input.connect(hp);
      hp.connect(antiBuzz);
      antiBuzz.connect(limiter);
      limiter.connect(ctx.destination);

      const sr = ctx.sampleRate || 44100;
      const rng = seededNoiseRng(10101);
      const makeNoiseBuf = (sec: number, crispness: number): AudioBuffer => {
        const len = Math.max(64, Math.floor(sr * sec));
        const buf = ctx.createBuffer(1, len, sr);
        const data = buf.getChannelData(0);
        let prev = 0;
        for (let i = 0; i < len; i++) {
          const w = rng() * 2 - 1;
          const hpVal = w - prev * crispness;
          prev = w;
          data[i] = Math.max(-1, Math.min(1, hpVal));
        }
        return buf;
      };

      bus = {
        input,
        paperShort: makeNoiseBuf(0.085, 0.45),
        paperRip: makeNoiseBuf(0.46, 0.35),
      };
      this.busCache.set(ctx, bus);
    }

    return { ctx, bus };
  }

  private scheduleTone(
    ctx: AudioContext,
    dest: AudioNode,
    spec: {
      type: OscillatorType;
      freqStart: number;
      freqEnd?: number;
      start: number;
      dur: number;
      gain: number;
      attack: number;
    }
  ): void {
    const osc = ctx.createOscillator();
    osc.type = spec.type;
    osc.frequency.setValueAtTime(safeFloor(spec.freqStart), spec.start);
    if (spec.freqEnd !== undefined && spec.freqEnd !== spec.freqStart) {
      osc.frequency.exponentialRampToValueAtTime(safeFloor(spec.freqEnd), spec.start + spec.dur);
    }

    const env = ctx.createGain();
    env.gain.setValueAtTime(EXP_RAMP_FLOOR, spec.start);
    env.gain.exponentialRampToValueAtTime(safeFloor(spec.gain), spec.start + spec.attack);
    env.gain.exponentialRampToValueAtTime(EXP_RAMP_FLOOR, spec.start + spec.dur);

    osc.connect(env);
    env.connect(dest);
    osc.start(spec.start);
    osc.stop(spec.start + spec.dur + 0.03);
  }

  private scheduleNoiseBurst(
    ctx: AudioContext,
    dest: AudioNode,
    buffer: AudioBuffer,
    spec: {
      start: number;
      dur: number;
      filterType: BiquadFilterType;
      freqStart: number;
      freqEnd: number;
      q: number;
      gain: number;
    }
  ): void {
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = spec.filterType;
    filter.Q.value = spec.q;
    filter.frequency.setValueAtTime(safeFloor(spec.freqStart), spec.start);
    filter.frequency.exponentialRampToValueAtTime(safeFloor(spec.freqEnd), spec.start + spec.dur);

    const env = ctx.createGain();
    env.gain.setValueAtTime(EXP_RAMP_FLOOR, spec.start);
    env.gain.exponentialRampToValueAtTime(safeFloor(spec.gain), spec.start + 0.008);
    env.gain.exponentialRampToValueAtTime(EXP_RAMP_FLOOR, spec.start + spec.dur);

    src.connect(filter);
    filter.connect(env);
    env.connect(dest);
    src.start(spec.start);
    src.stop(spec.start + spec.dur + 0.02);
  }
}

export const codexSfx = new CodexSfxEngine(getSharedAudioContext);
