"use client";

import { useMemo } from "react";
import type { ActionEvent } from "@/hooks/useHiveStream";
import { ACTION_BY_KEY } from "@/lib/hive/config";
import { Panel } from "./ui/Panel";
import { Tooltip } from "./ui/Tooltip";

function useRows(actions: ActionEvent[]) {
  return useMemo(() => {
    const now = Date.now();
    const recent = actions.filter((a) => now - a.at < 120_000);
    const counts: Record<string, number> = { feed: 0, stabilize: 0, sabotage: 0 };
    for (const a of recent) {
      if (a.action in counts) counts[a.action] += 1;
    }
    const total = recent.length;
    return {
      total,
      rows: (["feed", "stabilize", "sabotage"] as const).map((key) => ({
        key,
        cfg: ACTION_BY_KEY[key],
        count: counts[key],
        pct: total > 0 ? Math.round((counts[key] / total) * 100) : 0,
      })),
    };
  }, [actions]);
}

/** Компактная полоса-«светофор» настроения комьюнити. */
export function CommunityBar({ actions }: { actions: ActionEvent[] }) {
  const { rows, total } = useRows(actions);
  return (
    <Tooltip
      side="bottom"
      width={230}
      title="Пульс комьюнити"
      content={
        total === 0
          ? "За последние 2 минуты никто не касался Улья. Он ждёт вас."
          : rows
              .map((r) => `${r.cfg.icon} ${r.cfg.label}: ${r.count}`)
              .join(" · ")
      }
    >
      <div className="pulse-bar">
        {total === 0 ? (
          <div className="h-full w-full bg-white/10" />
        ) : (
          rows.map((r) => (
            <div
              key={r.key}
              style={{
                width: `${r.pct}%`,
                background: r.cfg.color,
                boxShadow: `0 0 10px ${r.cfg.color}`,
              }}
              className="h-full transition-all duration-500"
            />
          ))
        )}
      </div>
    </Tooltip>
  );
}

export function CommunityContent({ actions }: { actions: ActionEvent[] }) {
  const { rows, total } = useRows(actions);
  return (
    <div>
      <div className="mb-2 flex items-center justify-between text-[11px] text-white/45">
        <span>за 2 минуты</span>
        <span className="font-mono">{total} действий</span>
      </div>
      <div className="space-y-2">
        {rows.map(({ key, cfg, count, pct }) => (
          <div key={key}>
            <div className="mb-1 flex items-center justify-between text-[11px]">
              <Tooltip content={cfg.hint} title={cfg.label} side="right" width={190}>
                <span className="cursor-help text-white/70">
                  {cfg.icon} {cfg.label}
                </span>
              </Tooltip>
              <span className="font-mono text-white/45">
                {count} · {pct}%
              </span>
            </div>
            <div className="meter meter-thin">
              <div
                className="meter-fill transition-all duration-500"
                style={{
                  width: `${Math.max(2, pct)}%`,
                  background: cfg.color,
                  boxShadow: `0 0 8px ${cfg.color}`,
                }}
              />
            </div>
          </div>
        ))}
      </div>
      {total === 0 && (
        <div className="mt-2 text-center text-[11px] text-white/35">
          Улей ждёт первого касания…
        </div>
      )}
    </div>
  );
}

export function CommunityPanel({ actions }: { actions: ActionEvent[] }) {
  return (
    <Panel
      title="Пульс комьюнити"
      className="w-[248px]"
      hint="Видно без чата: золотые полосы — кормят, синие — успокаивают, красные — шалят."
    >
      <CommunityContent actions={actions} />
    </Panel>
  );
}
