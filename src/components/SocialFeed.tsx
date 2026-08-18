"use client";

import { useEffect, useRef, useState } from "react";
import { ACTION_BY_KEY } from "@/lib/hive/config";

interface FeedEvent {
  id: number;
  tick: number;
  action: string;
  pseudo: string;
  emoji?: string | null;
  reward: number;
  flux: number;
  at: string;
}

/** Живая лента последних действий комьюнити (левый нижний угол на десктопе). */
export function SocialFeed({ compact = false }: { compact?: boolean }) {
  const [events, setEvents] = useState<FeedEvent[]>([]);
  const seenRef = useRef<Set<number>>(new Set());
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    let mounted = true;
    const pull = async () => {
      try {
        const res = await fetch("/api/hive/feed", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { events: FeedEvent[] };
        if (!mounted) return;
        setEvents(data.events.slice(-(compact ? 6 : 12)));
        for (const e of data.events) seenRef.current.add(e.id);
      } catch {
        // ignore
      }
    };
    pull();
    const t = setInterval(pull, 2500);
    return () => {
      mounted = false;
      clearInterval(t);
    };
  }, [compact]);

  if (events.length === 0) return null;

  return (
    <ul
      ref={listRef}
      className={`pointer-events-none flex flex-col gap-1 ${
        compact ? "text-[10.5px]" : "text-[11px]"
      }`}
    >
      {events.slice(compact ? -6 : -12).map((e) => {
        const cfg = ACTION_BY_KEY[e.action as keyof typeof ACTION_BY_KEY];
        const color = cfg?.color ?? "#fff";
        const icon = cfg?.icon ?? "·";
        const rewardText = e.reward > 0 ? ` · +${e.reward}⚡` : "";
        return (
          <li
            key={e.id}
            className="feed-row animate-[feedIn_0.4s_ease-out]"
            style={{ borderLeftColor: color }}
          >
            <span style={{ color }}>{icon}</span>{" "}
            <span className="text-white/75">{e.emoji ?? ""} {e.pseudo}</span>
            <span className="text-white/40">
              {" · "}{cfg?.label ?? e.action}
              {rewardText}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
