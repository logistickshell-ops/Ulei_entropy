"use client";

import { useEffect, useState } from "react";
import type { TickPacket } from "@/hooks/useHiveStream";
import { STATE_INFO } from "@/lib/hive/config";
import { Panel } from "./ui/Panel";
import { Tooltip } from "./ui/Tooltip";

interface Entry {
  tick: number;
  prevState: number;
  newState: number;
  entropy: number;
  seedHash: string;
  safetyReset: boolean;
  createdAt: string;
}

const TRANSITIONS: Record<string, string> = {
  "0,1": "расцветает",
  "1,0": "остывает до покоя",
  "1,2": "впадает в лихорадку",
  "2,0": "выздоравливает",
  "2,1": "возвращается к росту",
  "2,3": "распадается в некроз",
  "3,0": "возрождается",
  "0,4": "входит в сингулярность",
  "4,0": "схлопывается",
};

function describe(e: Entry) {
  if (e.safetyReset) return "КАТАСТРОФИЧЕСКИЙ СБРОС";
  if (e.prevState === e.newState) return `остаётся в состоянии «${STATE_INFO[e.newState].name}»`;
  return (
    TRANSITIONS[`${e.prevState},${e.newState}`] ??
    `${STATE_INFO[e.prevState].name} → ${STATE_INFO[e.newState].name}`
  );
}

function fmtTime(iso: string) {
  return new Date(iso).toLocaleTimeString("ru-RU", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function useHiveHistory(packet: TickPacket | null) {
  const [entries, setEntries] = useState<Entry[]>([]);

  useEffect(() => {
    fetch("/api/hive/history", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { events: Entry[] }) => setEntries(d.events ?? []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!packet || packet.tick <= 0) return;
    setEntries((prev) => {
      if (prev.some((e) => e.tick === packet.tick)) return prev;
      return [
        {
          tick: packet.tick,
          prevState: packet.prevState,
          newState: packet.state,
          entropy: packet.entropy,
          seedHash: packet.seedHash,
          safetyReset: packet.safetyReset,
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ].slice(0, 40);
    });
  }, [packet]);

  return entries;
}

export function EventLogContent({ packet }: { packet: TickPacket | null }) {
  const entries = useHiveHistory(packet);

  if (entries.length === 0) {
    return (
      <div className="py-3 text-center text-[11px] text-white/35">
        Улей ещё не сделал ни одного вдоха…
      </div>
    );
  }

  return (
    <div className="scroll-thin max-h-48 overflow-y-auto pr-1">
      {entries.map((e) => (
        <div
          key={e.tick}
          className={`log-row ${e.safetyReset ? "text-red-300" : "text-white/75"}`}
        >
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-mono text-[10px] text-white/35">#{e.tick}</span>
            <span className="font-mono text-[10px] text-white/25">
              {fmtTime(e.createdAt)}
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-[11.5px]">
            <span style={{ color: `var(--s${e.newState})` }}>
              {STATE_INFO[e.newState].emoji}
            </span>
            <span className="truncate">{describe(e)}</span>
          </div>
          <Tooltip
            side="top"
            width={215}
            title="Честность тика"
            content="Публичный хэш случайного зерна. По нему видно, что исход тика не подкручивался."
          >
            <span className="cursor-help font-mono text-[9.5px] text-white/25">
              энтропия {(e.entropy * 100).toFixed(0)}% · seed {e.seedHash.slice(0, 8)}
            </span>
          </Tooltip>
        </div>
      ))}
    </div>
  );
}

export function EventLogPanel({ packet }: { packet: TickPacket | null }) {
  return (
    <Panel
      title="Книга пророчеств"
      className="w-[268px]"
      defaultOpen={false}
      hint="История вдохов Улья. Каждый тик подписан хэшем случайного зерна — математика честная."
    >
      <EventLogContent packet={packet} />
    </Panel>
  );
}
