/**
 * Мантра-аудио движок для Улья
 * Генерирует медитативный дрон с гармониками, эволюционирующий вместе с состоянием кристалла
 */

export interface MantraVoice {
  ctx: AudioContext;
  master: GainNode;
  droneOsc: OscillatorNode;
  droneGain: GainNode;
  harmonicOscs: OscillatorNode[];
  harmonicGains: GainNode[];
  filter: BiquadFilterNode;
  lfo: OscillatorNode;
  lfoGain: GainNode;
  started: boolean;
}

const STATE_FREQUENCIES = [110.0, 130.81, 146.83, 98.0, 196.0]; // A2, C3, D3, G2, G3
const STATE_HARMONICS = [
  [1, 3, 5, 7], // homeostasis: чистые гармоники
  [1, 2, 4, 8], // bloom: октавные, золотистые
  [1, 2.5, 4.2, 6.8], // fever: диссонанс
  [1, 1.8, 3.2, 5.1], // necrosis: приглушённые
  [1, 2, 3, 4, 5, 6, 7, 8], // singularity: полный спектр
];

function createMantraVoice(ctx: AudioContext): MantraVoice {
  const master = ctx.createGain();
  master.gain.value = 0.0;
  master.connect(ctx.destination);

  // Основной дрон (низкая частота)
  const droneOsc = ctx.createOscillator();
  droneOsc.type = "sine";
  droneOsc.frequency.value = 55.0; // A1

  const droneGain = ctx.createGain();
  droneGain.gain.value = 0.0;

  // Фильтр для сглаживания
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 800;
  filter.Q.value = 0.5;

  // Гармоники (4 голоса)
  const harmonicOscs: OscillatorNode[] = [];
  const harmonicGains: GainNode[] = [];
  for (let i = 0; i < 4; i++) {
    const osc = ctx.createOscillator();
    osc.type = i < 2 ? "sine" : "triangle";
    const gain = ctx.createGain();
    gain.gain.value = 0.0;
    osc.connect(gain).connect(filter);
    harmonicOscs.push(osc);
    harmonicGains.push(gain);
    osc.start();
  }

  // LFO для модуляции (дыхание)
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.08; // очень медленное дыхание
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 50.0;
  lfo.connect(lfoGain).connect(filter.frequency);
  lfo.start();

  droneOsc.connect(droneGain).connect(filter);
  filter.connect(master);
  droneOsc.start();

  return {
    ctx,
    master,
    droneOsc,
    droneGain,
    harmonicOscs,
    harmonicGains,
    filter,
    lfo,
    lfoGain,
    started: false,
  };
}

export class MantraEngine {
  private voice: MantraVoice | null = null;
  private targetState = 0;
  private targetEntropy = 0.3;
  private animFrame: number | null = null;

  /** Инициализация (требует жеста пользователя) */
  async init() {
    if (this.voice) return;
    try {
      const ctx = new AudioContext({ latencyHint: "interactive" });
      await ctx.resume();
      this.voice = createMantraVoice(ctx);
      this.startEvolution();
    } catch {
      // audio not available
    }
  }

  private startEvolution() {
    const evolve = () => {
      if (!this.voice) return;
      const v = this.voice;

      // Плавная эволюция к целевому состоянию
      const targetFreq = STATE_FREQUENCIES[this.targetState];
      const currentFreq = v.droneOsc.frequency.value;
      v.droneOsc.frequency.setTargetAtTime(targetFreq, v.ctx.currentTime, 2.5);

      // Энтропия влияет на яркость и сложность
      const brightness = 0.15 + this.targetEntropy * 0.35;
      const harmLevels = STATE_HARMONICS[this.targetState];

      v.harmonicOscs.forEach((osc, i) => {
        const mult = harmLevels[i] ?? 1;
        const target = targetFreq * mult;
        osc.frequency.setTargetAtTime(target, v.ctx.currentTime, 3.0);
        v.harmonicGains[i].gain.setTargetAtTime(
          brightness * (1 - i * 0.15),
          v.ctx.currentTime,
          2.0,
        );
      });

      // Фильтр открывается с энтропией
      const filterFreq = 400 + this.targetEntropy * 1200;
      v.filter.frequency.setTargetAtTime(filterFreq, v.ctx.currentTime, 2.0);
      v.filter.Q.setTargetAtTime(0.3 + this.targetEntropy * 0.8, v.ctx.currentTime, 2.0);

      // LFO ускоряется при лихорадке
      const lfoRate = this.targetState === 2 ? 0.2 : 0.05 + this.targetEntropy * 0.15;
      v.lfo.frequency.setTargetAtTime(lfoRate, v.ctx.currentTime, 1.5);

      this.animFrame = requestAnimationFrame(evolve);
    };
    evolve();
  }

  /** Обновление состояния от тика */
  updateState(state: number, entropy: number) {
    this.targetState = state;
    this.targetEntropy = entropy;
  }

  /** Включить звук (плавный фейд-ин) */
  async fadeIn(duration = 2.0) {
    if (!this.voice || this.voice.started) return;
    const v = this.voice;
    const now = v.ctx.currentTime;
    v.master.gain.cancelScheduledValues(now);
    v.master.gain.setValueAtTime(0.0, now);
    v.master.gain.linearRampToValueAtTime(0.25, now + duration);
    v.droneGain.gain.setValueAtTime(0.0, now);
    v.droneGain.gain.linearRampToValueAtTime(0.18, now + duration);
    v.started = true;
  }

  /** Выключить звук (фейд-аут) */
  async fadeOut(duration = 1.0) {
    if (!this.voice || !this.voice.started) return;
    const v = this.voice;
    const now = v.ctx.currentTime;
    v.master.gain.cancelScheduledValues(now);
    v.master.gain.linearRampToValueAtTime(0.0, now + duration);
    v.droneGain.gain.linearRampToValueAtTime(0.0, now + duration);
    v.started = false;
  }

  /** Звук действия — аккорд-вспышка */
  playAction(key: string) {
    if (!this.voice || !this.voice.started) return;
    const v = this.voice;
    const baseFreq = STATE_FREQUENCIES[this.targetState];

    const freqMap: Record<string, number[]> = {
      feed: [baseFreq * 2, baseFreq * 2.5, baseFreq * 3], // мажорное трезвучие
      stabilize: [baseFreq * 1.5, baseFreq * 2, baseFreq * 3], // квинты, спокойно
      sabotage: [baseFreq * 1.4, baseFreq * 2.1, baseFreq * 2.8], // диссонанс
    };

    const freqs = freqMap[key] || [baseFreq * 2];
    const now = v.ctx.currentTime;

    freqs.forEach((f, i) => {
      const osc = v.ctx.createOscillator();
      const gain = v.ctx.createGain();
      osc.type = i === 0 ? "sine" : "triangle";
      osc.frequency.value = f;
      gain.gain.setValueAtTime(0.0, now);
      gain.gain.linearRampToValueAtTime(0.08 / (i + 1), now + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
      osc.connect(gain).connect(v.master);
      osc.start(now);
      osc.stop(now + 0.7);
    });
  }

  /** Звук тика — мягкий удар */
  playTick() {
    if (!this.voice || !this.voice.started) return;
    const v = this.voice;
    const now = v.ctx.currentTime;

    const osc = v.ctx.createOscillator();
    const gain = v.ctx.createGain();
    osc.frequency.value = 80 + this.targetEntropy * 40;
    gain.gain.setValueAtTime(0.0, now);
    gain.gain.linearRampToValueAtTime(0.12, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
    osc.connect(gain).connect(v.master);
    osc.start(now);
    osc.stop(now + 0.5);
  }

  /** Очистка */
  dispose() {
    if (this.animFrame) cancelAnimationFrame(this.animFrame);
    if (this.voice) {
      this.voice.ctx.close();
      this.voice = null;
    }
  }
}

// Singleton для всего приложения
export const mantra = new MantraEngine();
