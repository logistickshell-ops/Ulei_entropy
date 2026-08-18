"use client";

import { CURRENT_SEASON } from "@/lib/hive/progression";
import type { TickPacket } from "@/hooks/useHiveStream";

/**
 * Сезонный баннер под заголовком.
 * Пока статический, в будущем можно тянуть из БД (seasons).
 */
export function SeasonBanner({ packet }: { packet: TickPacket | null }) {
  const totalActions = 0; // можно апдейтить из ленты
  const goalProgress = Math.min(
    100,
    Math.round(((packet?.tick ?? 0) / CURRENT_SEASON.targetTicks) * 100),
  );

  return (
    <div className="season-banner glass">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] font-semibold tracking-[0.2em] text-amber-200/90">
            СЕЗОН · №{CURRENT_SEASON.number}
          </span>
        </div>
        <span className="font-mono text-[10px] text-white/45">
          тик {packet?.tick ?? 0}
        </span>
      </div>
      <div className="mt-0.5 flex items-baseline justify-between gap-2">
        <span className="truncate text-[11.5px] font-semibold text-white/90">
          {CURRENT_SEASON.name}
        </span>
        <span className="font-mono text-[10px] text-amber-200/80">{goalProgress}%</span>
      </div>
      <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full rounded-full bg-gradient-to-r from-amber-300 via-rose-400 to-fuchsia-500"
          style={{
            width: `${goalProgress}%`,
            boxShadow: "0 0 10px rgba(251, 191, 36, 0.6)",
          }}
        />
      </div>
      <div className="mt-0.5 text-[9.5px] leading-tight text-white/40">
        {CURRENT_SEASON.goal}. {totalActions} действий сообщества.
      </div>
    </div>
  );
}
