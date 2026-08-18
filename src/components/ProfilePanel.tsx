"use client";

import { useCallback, useEffect, useState } from "react";
import { ACTION_BY_KEY } from "@/lib/hive/config";
import { Tooltip } from "./ui/Tooltip";

export interface ProfileData {
  operator: {
    id: string;
    shortId: string;
    isTelegram: boolean;
    flux: number;
    xp: number;
    level: number;
    createdAt: string;
    lastSeenAt: string;
  };
  title: { title: string; emoji: string; desc: string };
  level: { level: number; xpInLevel: number; xpForNext: number; progress: number; nextTitle: string };
  stats: {
    totalActions: number;
    counts: { feed: number; stabilize: number; sabotage: number };
    totalSpent: number;
    totalEarned: number;
    netFlux: number;
    resonance: number;
    rank: number;
    operators: number;
    influenceShare: number;
    ticksWitnessed: number;
    lastActionAt: string | null;
  };
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function Stat({
  label,
  value,
  hint,
  accent,
}: {
  label: string;
  value: string;
  hint?: string;
  accent?: string;
}) {
  const body = (
    <div className="stat-cell">
      <div className="stat-value" style={accent ? { color: accent } : undefined}>
        {value}
      </div>
      <div className="stat-label">{label}</div>
    </div>
  );
  return hint ? (
    <Tooltip content={hint} title={label} side="top" width={190}>
      {body}
    </Tooltip>
  ) : (
    body
  );
}

export function ProfileContent({
  flux,
  tgName,
}: {
  flux: number;
  tgName?: string | null;
}) {
  const [data, setData] = useState<ProfileData | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    fetch("/api/user/profile", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: ProfileData | null) => setData(d))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  // Подставляем flux из пропса как «живой», если он уже известен
  const liveFlux = flux ?? data?.operator.flux ?? 0;

  useEffect(load, [load]);

  if (loading && !data) {
    return <div className="py-6 text-center text-xs text-white/40">Считываем след оператора…</div>;
  }
  if (!data) {
    return <div className="py-6 text-center text-xs text-white/40">Профиль недоступен</div>;
  }

  const { operator, title, stats } = data;
  const actionRows = (["feed", "stabilize", "sabotage"] as const).map((k) => ({
    key: k,
    cfg: ACTION_BY_KEY[k],
    count: stats.counts[k],
  }));
  const maxCount = Math.max(1, ...actionRows.map((r) => r.count));

  return (
    <div className="space-y-3">
      {/* Шапка оператора */}
      <div className="flex items-center gap-3">
        <div className="operator-avatar">{title.emoji}</div>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2">
            <span className="truncate text-base font-semibold">
              {data.title.title}
            </span>
            <span className="font-mono text-[10px] text-white/35">
              L{operator.level} · #{operator.shortId}
            </span>
          </div>
          <div className="truncate text-[11px] text-white/45">{data.title.desc}</div>
          <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-white/35">
            {operator.isTelegram || tgName ? (
              <span className="tag tag-tg">✈️ {tgName ?? "Telegram"}</span>
            ) : (
              <span className="tag">🌐 Веб-сессия</span>
            )}
            <span>с {fmtDate(operator.createdAt)}</span>
          </div>
        </div>
      </div>

      {/* Баланс */}
      <div className="flux-card">
        <div>
          <div className="text-[10px] uppercase tracking-[0.2em] text-white/40">
            Баланс Flux
          </div>
          <div className="text-2xl font-bold text-amber-300">⚡ {liveFlux}</div>
        </div>
        <Tooltip
          side="left"
          title="Чистый итог"
          content="Сколько Flux ты заработал сверх потраченного за всё время. Плюс — значит ты чувствуешь ритм Улья."
          width={210}
        >
          <div className="text-right">
            <div className="text-[10px] uppercase tracking-[0.2em] text-white/40">
              Чистый итог
            </div>
            <div
              className={`text-lg font-semibold ${
                stats.netFlux >= 0 ? "text-emerald-300" : "text-red-300"
              }`}
            >
              {stats.netFlux >= 0 ? "+" : ""}
              {stats.netFlux}
            </div>
          </div>
        </Tooltip>
      </div>

      {/* Ключевые метрики */}
      <div className="grid grid-cols-3 gap-2">
        <Stat
          label="Ранг"
          value={`${stats.rank}/${stats.operators}`}
          hint="Твоё место среди всех операторов по балансу Flux."
        />
        <Stat
          label="Резонанс"
          value={`${stats.resonance}%`}
          accent="#4cc9f0"
          hint="Доля действий, за которые Улей дал награду. Чем выше — тем лучше ты чувствуешь ритм."
        />
        <Stat
          label="Действий"
          value={String(stats.totalActions)}
          hint="Сколько раз ты касался Улья."
        />
        <Stat
          label="Вклад"
          value={`${stats.influenceShare}%`}
          accent="#ffd166"
          hint="Твоя доля во всех действиях комьюнити."
        />
        <Stat
          label="Тиков"
          value={String(stats.ticksWitnessed)}
          hint="Сколько вдохов Улья ты застал с момента подключения."
        />
        <Stat
          label="Потрачено"
          value={`${stats.totalSpent}`}
          hint="Всего Flux вложено в Улей."
        />
      </div>

      {/* Стиль игры */}
      <div>
        <div className="mb-1.5 text-[10px] uppercase tracking-[0.2em] text-white/40">
          Стиль оператора
        </div>
        <div className="space-y-1.5">
          {actionRows.map(({ key, cfg, count }) => (
            <div key={key} className="flex items-center gap-2">
              <span className="w-[104px] shrink-0 text-[11px] text-white/65">
                {cfg.icon} {cfg.label}
              </span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${Math.max(3, (count / maxCount) * 100)}%`,
                    background: cfg.color,
                    boxShadow: `0 0 8px ${cfg.color}`,
                  }}
                />
              </div>
              <span className="w-6 shrink-0 text-right font-mono text-[11px] text-white/50">
                {count}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-white/10 pt-2 text-[10px] text-white/35">
        <span>
          Последнее действие:{" "}
          {stats.lastActionAt ? fmtDate(stats.lastActionAt) : "ещё не было"}
        </span>
        <button onClick={load} className="text-white/50 underline-offset-2 hover:underline">
          обновить
        </button>
      </div>
    </div>
  );
}
