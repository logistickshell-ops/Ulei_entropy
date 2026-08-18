"use client";

import { useEffect, useRef, useState } from "react";
import { ACTION_CONFIG } from "@/lib/hive/config";
import type { MeResponse } from "@/hooks/useUser";
import { Tooltip } from "./ui/Tooltip";

export function ActionPanel({
  me,
  flux,
  busy,
  compact = false,
  onAction,
}: {
  me: MeResponse | null;
  flux: number;
  busy: boolean;
  compact?: boolean;
  onAction: (key: string, startCooldown: (k: string, s: number) => void) => Promise<void>;
}) {
  const [cd, setCd] = useState<Record<string, number>>({
    feed: 0,
    stabilize: 0,
    sabotage: 0,
  });
  const timersRef = useRef<Record<string, ReturnType<typeof setInterval>>>({});

  useEffect(() => {
    if (me) setCd({ ...me.cooldowns });
  }, [me]);

  useEffect(
    () => () => {
      Object.values(timersRef.current).forEach((t) => clearInterval(t));
    },
    [],
  );

  const startCooldown = (key: string, sec: number) => {
    if (timersRef.current[key]) clearInterval(timersRef.current[key]);
    setCd((p) => ({ ...p, [key]: sec }));
    timersRef.current[key] = setInterval(() => {
      setCd((p) => {
        const v = Math.max(0, (p[key] ?? 0) - 1);
        if (v === 0 && timersRef.current[key]) {
          clearInterval(timersRef.current[key]);
          delete timersRef.current[key];
        }
        return { ...p, [key]: v };
      });
    }, 1000);
  };

  return (
    <div className={compact ? "flex w-full gap-2" : "flex items-end gap-3"}>
      {ACTION_CONFIG.map((a) => {
        const remaining = cd[a.key] ?? 0;
        const poor = flux < a.costFlux;
        const disabled = busy || remaining > 0 || poor;
        const cdPct = remaining > 0 ? (remaining / a.cooldownSec) * 100 : 0;

        const btn = (
          <button
            disabled={disabled}
            onClick={() => void onAction(a.key, startCooldown)}
            className={`action-btn ${compact ? "action-btn-compact" : ""}`}
            style={{ "--accent": a.color } as React.CSSProperties}
          >
            {remaining > 0 && (
              <span className="cd-fill" style={{ height: `${cdPct}%` }} aria-hidden />
            )}
            <span className="relative z-10 flex flex-col items-center gap-0.5">
              <span className={compact ? "text-xl" : "text-2xl"}>{a.icon}</span>
              <span className={compact ? "text-[11px] font-semibold" : "text-sm font-semibold"}>
                {a.label}
              </span>
              <span className="action-cost">
                {remaining > 0 ? `⏳ ${remaining}с` : poor ? "нет Flux" : `−${a.costFlux} ⚡`}
              </span>
              {!compact && <span className="action-hint">{a.hint}</span>}
            </span>
          </button>
        );

        return (
          <Tooltip
            key={a.key}
            side="top"
            width={215}
            title={`${a.icon} ${a.label}`}
            content={
              <>
                {a.hint}
                <br />
                <span className="text-white/45">
                  Цена {a.costFlux} ⚡ · перезарядка {a.cooldownSec}с
                </span>
                {remaining > 0 && (
                  <>
                    <br />
                    <span className="text-amber-300">Готово через {remaining}с</span>
                  </>
                )}
                {poor && remaining === 0 && (
                  <>
                    <br />
                    <span className="text-red-300">Не хватает Flux</span>
                  </>
                )}
              </>
            }
            className={compact ? "flex-1" : ""}
          >
            {btn}
          </Tooltip>
        );
      })}
    </div>
  );
}
