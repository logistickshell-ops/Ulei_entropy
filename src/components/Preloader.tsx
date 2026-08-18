"use client";

import { useEffect, useState } from "react";

const STAGES = [
  "Инициализация связи с Ульем",
  "Калибровка матрицы переходов",
  "Синхронизация энтропии",
  "Разогрев резонансных контуров",
  "Улей дышит…",
];

export function Preloader({ hidden }: { hidden: boolean }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (hidden) return;
    const t = setInterval(() => {
      setI((v) => (v + 1) % STAGES.length);
    }, 480);
    return () => clearInterval(t);
  }, [hidden]);

  return (
    <div
      className={`preloader fixed inset-0 z-[60] flex flex-col items-center justify-center gap-6 bg-[#04020c] text-white transition-opacity duration-700 ${
        hidden ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
    >
      <div className="relative h-20 w-20">
        <div className="absolute inset-0 animate-spin rounded-full border-2 border-white/10 border-t-amber-300/80" style={{ animationDuration: "2.2s" }} />
        <div className="absolute inset-2 animate-[spin_3s_linear_reverse_infinite] rounded-full border-2 border-white/10 border-t-sky-300/70" />
        <div className="absolute inset-0 flex items-center justify-center text-2xl">🐝</div>
      </div>
      <div className="text-[11px] uppercase tracking-[0.3em] text-white/40">
        {STAGES[i]}…
      </div>
    </div>
  );
}
