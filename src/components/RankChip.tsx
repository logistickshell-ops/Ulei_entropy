"use client";

import type { LevelProgress } from "@/lib/hive/progression";
import { Tooltip } from "./ui/Tooltip";

/** Маленькая плашка: уровень + прогресс-бар до следующего титула. */
export function RankChip({
  level,
  resonance,
}: {
  level: LevelProgress | null;
  resonance: number;
}) {
  if (!level) return null;
  return (
    <Tooltip
      side="bottom"
      width={225}
      title={`${level.emoji} ${level.title}`}
      content={
        <>
          Уровень оператора <b>{level.level}</b>. До титула «{level.nextTitle}» осталось{" "}
          {level.xpForNext - level.xpInLevel} XP.
          <br />
          <span className="text-white/45">
            Резонанс: {Math.round(resonance * 100)}% — доля удачных действий.
          </span>
        </>
      }
    >
      <div className="rank-chip">
        <span className="font-mono text-[11px] text-white/90">
          {level.emoji} L{level.level}
        </span>
        <span className="rank-bar">
          <span
            className="rank-fill"
            style={{
              width: `${Math.round(level.progress * 100)}%`,
            }}
          />
        </span>
      </div>
    </Tooltip>
  );
}
