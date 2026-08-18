"use client";

import { useEffect, useRef, useState } from "react";
import type { TickPacket } from "@/hooks/useHiveStream";
import { getHint, STATE_INFO } from "@/lib/hive/config";
import { Panel } from "./ui/Panel";
import { Tooltip } from "./ui/Tooltip";

export function cssColor(c: number[]) {
  return `rgb(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(
    c[2] * 255,
  )})`;
}

/** Живой отсчёт до следующего вдоха Улья. */
export function useTickCountdown(packet: TickPacket | null) {
  const receivedAt = useRef(Date.now());
  const [, force] = useState(0);

  useEffect(() => {
    if (packet) receivedAt.current = Date.now();
  }, [packet]);

  useEffect(() => {
    const t = setInterval(() => force((v) => v + 1), 1000);
    return () => clearInterval(t);
  }, []);

  if (!packet) return 0;
  const elapsed = Math.floor((Date.now() - receivedAt.current) / 1000);
  return Math.max(0, packet.nextTickSec - elapsed);
}

function Row({
  label,
  value,
  hint,
  title,
}: {
  label: string;
  value: React.ReactNode;
  hint?: string;
  title?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-2 py-[3px]">
      {hint ? (
        <Tooltip content={hint} title={title ?? label} side="left" width={210}>
          <span className="hud-label cursor-help border-b border-dotted border-white/20">
            {label}
          </span>
        </Tooltip>
      ) : (
        <span className="hud-label">{label}</span>
      )}
      <span className="text-right">{value}</span>
    </div>
  );
}

export function HudContent({
  packet,
  connected,
  flux,
}: {
  packet: TickPacket | null;
  connected: boolean;
  flux: number;
}) {
  const nextTick = useTickCountdown(packet);
  const state = packet?.state ?? 0;
  const entropy = packet?.entropy ?? 0.3;
  const color = cssColor(packet?.color ?? [0.12, 0.6, 1.0]);
  const pct = Math.round(entropy * 100);
  const info = STATE_INFO[state];
  const progress = packet?.nextTickSec
    ? 1 - nextTick / packet.nextTickSec
    : 0;

  return (
    <div className="text-[12.5px] leading-relaxed">
      <Row
        label="Состояние"
        title={info.name}
        hint={`${info.desc} ${info.advice}`}
        value={
          <span className="font-semibold" style={{ color }}>
            {info.emoji} {info.name}
          </span>
        }
      />

      <div className="mt-1.5">
        <div className="mb-1 flex items-center justify-between">
          <Tooltip
            side="left"
            width={220}
            title="Энтропия"
            content="Мера хаоса Улья. Растёт от кормёжки и шалостей, падает от успокоения. Выше 95% пять тиков подряд — Катастрофический Сброс."
          >
            <span className="hud-label cursor-help border-b border-dotted border-white/20">
              Энтропия
            </span>
          </Tooltip>
          <span className="font-mono text-white/85">{pct}%</span>
        </div>
        <div className="meter">
          <div
            className="meter-fill"
            style={{
              width: `${pct}%`,
              background: `linear-gradient(90deg, ${color}, #fff)`,
              boxShadow: `0 0 10px ${color}`,
            }}
          />
          <span className="meter-mark" style={{ left: "95%" }} title="порог сброса" />
        </div>
      </div>

      <div className="mt-2 border-t border-white/10 pt-1.5">
        <Row
          label="Тик"
          hint="Каждый тик Улей пересчитывает состояние по честной матрице переходов."
          value={<span className="font-mono text-white/85">#{packet?.tick ?? 0}</span>}
        />
        <div className="py-[3px]">
          <div className="mb-1 flex items-center justify-between">
            <span className="hud-label">Следующий вдох</span>
            <span className="font-mono text-white/85">{nextTick}с</span>
          </div>
          <div className="meter meter-thin">
            <div
              className="meter-fill bg-white/45"
              style={{ width: `${Math.min(100, progress * 100)}%` }}
            />
          </div>
        </div>
        <Row
          label="Твой Flux"
          hint="Валюта действий. Тратится на взаимодействие с Ульем, возвращается наградами."
          value={<span className="font-mono text-amber-300">⚡ {flux}</span>}
        />
        <Row
          label="Канал"
          hint="SSE — мгновенные обновления от Улья. При обрыве включается резервный опрос."
          value={
            <span className={connected ? "text-emerald-300" : "text-amber-300"}>
              {connected ? "● живой" : "○ резерв"}
            </span>
          }
        />
      </div>
    </div>
  );
}

/** Контекстная подсказка «что делать сейчас». */
export function HintBar({ packet }: { packet: TickPacket | null }) {
  const hint = getHint(packet?.state ?? 0, packet?.entropy ?? 0.3);
  const tones: Record<string, string> = {
    calm: "text-sky-200/80 border-sky-300/20",
    good: "text-amber-200/85 border-amber-300/25",
    warn: "text-orange-200/90 border-orange-300/30",
    danger: "text-red-200 border-red-400/40 animate-pulse",
  };
  return (
    <div className={`hint-bar glass ${tones[hint.tone]}`}>{hint.text}</div>
  );
}

export function HudPanel({
  packet,
  connected,
  flux,
}: {
  packet: TickPacket | null;
  connected: boolean;
  flux: number;
}) {
  return (
    <Panel
      title="Телеметрия"
      className="w-[248px]"
      hint="Живые показатели Улья: состояние, энтропия, обратный отсчёт до следующего тика и твой баланс."
      right={
        <span
          className={`h-2 w-2 rounded-full ${
            connected ? "bg-emerald-400" : "bg-amber-400 animate-pulse"
          }`}
        />
      }
    >
      <HudContent packet={packet} connected={connected} flux={flux} />
    </Panel>
  );
}
