"use client";

import { useEffect, useState } from "react";

const STEPS = [
  {
    emoji: "🐝",
    title: "Это Улей",
    text: "Живой кристалл всего комьюнити. Его настроение зависит от того, что делаем мы все вместе — управлять им в одиночку нельзя.",
  },
  {
    emoji: "💛💙🔥",
    title: "Три действия",
    text: "Подкормить — Улей растёт. Успокоить — остывает. Пошалить — рискнуть ради большого куша. Кнопки внизу экрана.",
  },
  {
    emoji: "📈",
    title: "Следи за энтропией",
    text: "Это градус хаоса. Ниже 20% — Улей засыпает, выше 85% — вот-вот сорвётся в Некроз. Подсказка сверху всегда говорит, что нужно сейчас.",
  },
  {
    emoji: "🎼",
    title: "Побеждает не кликер",
    text: "Награды получает тот, кто чувствует ритм: действует вовремя и вместе с другими. Загляни в «Профиль» — там твой резонанс и титул.",
  },
];

const KEY = "hive_onboarding_v1";

export function Onboarding() {
  const [step, setStep] = useState<number | null>(null);

  useEffect(() => {
    try {
      if (!localStorage.getItem(KEY)) setStep(0);
    } catch {
      // storage unavailable
    }
  }, []);

  if (step === null) return null;

  const finish = () => {
    try {
      localStorage.setItem(KEY, "1");
    } catch {
      // ignore
    }
    setStep(null);
  };

  const s = STEPS[step];
  const last = step === STEPS.length - 1;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={finish} />
      <div className="glass fade-in relative z-10 w-full max-w-sm px-5 py-5 text-center">
        <div className="mb-2 text-3xl">{s.emoji}</div>
        <h2 className="mb-1.5 text-lg font-semibold">{s.title}</h2>
        <p className="text-[13px] leading-relaxed text-white/65">{s.text}</p>

        <div className="mt-4 flex items-center justify-center gap-1.5">
          {STEPS.map((_, i) => (
            <span
              key={i}
              className={`h-1.5 rounded-full transition-all ${
                i === step ? "w-5 bg-white/80" : "w-1.5 bg-white/25"
              }`}
            />
          ))}
        </div>

        <div className="mt-4 flex gap-2">
          <button onClick={finish} className="btn-ghost flex-1">
            Пропустить
          </button>
          <button
            onClick={() => (last ? finish() : setStep(step + 1))}
            className="btn-primary flex-1"
          >
            {last ? "Войти в Улей" : "Дальше"}
          </button>
        </div>
      </div>
    </div>
  );
}
