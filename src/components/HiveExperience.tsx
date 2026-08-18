"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { HiveScene } from "./HiveScene";
import { cssColor, HintBar, HudContent, HudPanel } from "./HUD";
import { ActionPanel } from "./ActionPanel";
import { CommunityBar, CommunityContent, CommunityPanel } from "./CommunityMeter";
import { EventLogContent, EventLogPanel } from "./EventLog";
import { ProfileContent } from "./ProfilePanel";
import { Onboarding } from "./Onboarding";
import { Preloader } from "./Preloader";
import { Panel, Sheet } from "./ui/Panel";
import { Tooltip } from "./ui/Tooltip";
import { SocialFeed } from "./SocialFeed";
import { RankChip } from "./RankChip";
import { SeasonBanner } from "./SeasonBanner";
import { TelegramAuth } from "./TelegramAuth";
import { useHiveStream } from "@/hooks/useHiveStream";
import { useUser } from "@/hooks/useUser";
import { useIsMobile } from "@/hooks/useMediaQuery";
import { STATE_INFO } from "@/lib/hive/config";
import { mantra } from "@/lib/hive/mantra";
import { tg, useTelegram } from "@/lib/hive/telegram";
import { getLevelProgress } from "@/lib/hive/progression";
import type { MeResponse } from "@/hooks/useUser";

type SheetKey = "pulse" | "log" | "profile" | "feed" | "tg" | null;

export default function HiveExperience() {
  const { packet, actions, connected } = useHiveStream();
  const {
    me,
    flux,
    setFlux,
    setXp,
    level,
    setLevel,
    settings,
    updateSettings,
    refetch,
  } = useUser();
  const { inTg, user: tgUser } = useTelegram();
  const isMobile = useIsMobile();

  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{
    text: string;
    kind: "ok" | "err";
  } | null>(null);
  const [ready, setReady] = useState(false);
  const [sheet, setSheet] = useState<SheetKey>(null);
  const [hudOpen, setHudOpen] = useState(true);
  const [profileOpen, setProfileOpen] = useState(false);
  const [achPopups, setAchPopups] = useState<
    { id: string; emoji: string; name: string; key: number }[]
  >([]);
  const [localActions, setLocalActions] = useState<
    import("@/hooks/useHiveStream").ActionEvent[]
  >([]);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTickRef = useRef(0);

  // Прелоадер исчезает после первого пакета данных
  useEffect(() => {
    const t = setTimeout(() => setReady(true), packet ? 400 : 1400);
    return () => clearTimeout(t);
  }, [packet]);

  useEffect(() => {
    if (!settings) return;
    if (settings.soundEnabled) {
      mantra.init().then(() => mantra.fadeIn(2));
    }
  }, [settings]);

  useEffect(() => {
    if (!packet) return;
    mantra.updateState(packet.state, packet.entropy);
    if (packet.tick > lastTickRef.current) {
      if (lastTickRef.current !== 0 && settings?.soundEnabled) mantra.playTick();
      lastTickRef.current = packet.tick;
    }
  }, [packet, settings?.soundEnabled]);

  const showToast = useCallback((text: string, kind: "ok" | "err") => {
    setToast({ text, kind });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3600);
  }, []);

  // local optimistic sprite: сразу визуализируем действие оператора
  const pushLocalSprite = useCallback((key: string) => {
    const colors: Record<string, string> = {
      feed: "#ffd166",
      stabilize: "#4cc9f0",
      sabotage: "#f72585",
    };
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const evt = {
      type: "action" as const,
      id: Date.now() + Math.floor(Math.random() * 1000),
      action: key,
      color: colors[key] || "#ffffff",
      label: key,
      at: Date.now(),
      theta,
      phi,
    };
    setLocalActions((prev) => [...prev.slice(-20), evt]);
    // автоочистка через 3 сек
    setTimeout(() => {
      setLocalActions((prev) => prev.filter((a) => a.id !== evt.id));
    }, 3200);
  }, []);

  const handleAction = useCallback(
    async (key: string, startCooldown: (k: string, s: number) => void) => {
      if (busy) return;
      setBusy(true);
      // Мгновенный визуальный отклик — спрайт летит к Улью цветом действия
      pushLocalSprite(key);

      if (inTg) {
        tg.haptic(
          key === "feed" ? "soft" : key === "stabilize" ? "light" : "medium",
        );
      }
      try {
        const res = await fetch("/api/user/action", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: key }),
        });
        const data = await res.json();
        if (data.success) {
          setFlux(data.newBalance);
          if (typeof data.xpGained === "number") setXp((v) => v + data.xpGained);
          const meSnap = me as MeResponse | null;
          const newUser = meSnap?.user
            ? {
                ...meSnap.user,
                xp: (meSnap.user.xp ?? 0) + (data.xpGained ?? 0),
                flux: data.newBalance,
              }
            : null;
          if (newUser) {
            setLevel(getLevelProgress(newUser as any));
          }
          startCooldown(key, data.cooldownSec);

          const parts: string[] = [`−${data.fluxSpent} ⚡`];
          if (data.reward) parts.push(`+${data.reward}⚡ награда`);
          if (data.xpGained) parts.push(`+${data.xpGained} XP`);
          showToast(`Улей принял действие · ${parts.join(" · ")}`, "ok");

          if (settings?.soundEnabled) mantra.playAction(key);
          if (inTg && data.reward) tg.notify("success");

          if (data.leveledUp) {
            setAchPopups((p) => [
              ...p,
              {
                id: "level",
                emoji: "⬆️",
                name: `Новый уровень: ${data.newLevel} (+${data.levelBonus}⚡ бонус)`,
                key: Date.now(),
              },
            ]);
          }
          if (data.newAchievements?.length) {
            for (const a of data.newAchievements) {
              setAchPopups((p) => [
                ...p,
                { id: a.id, emoji: a.emoji, name: a.name, key: Date.now() + Math.random() },
              ]);
            }
          }
        } else {
          showToast(data.error ?? "Улей не откликнулся", "err");
          if (inTg) tg.notify("error");
          if (data.cooldownSec) startCooldown(key, data.cooldownSec);
        }
      } catch {
        showToast("Сеть молчит. Улей дышит сам.", "err");
      }
      setBusy(false);
    },
    [busy, inTg, me, setFlux, setXp, setLevel, showToast, settings?.soundEnabled],
  );

  useEffect(() => {
    if (achPopups.length === 0) return;
    const t = setTimeout(() => {
      setAchPopups((p) => p.slice(1));
    }, 3800);
    return () => clearTimeout(t);
  }, [achPopups]);

  const toggleSound = useCallback(async () => {
    if (!settings?.soundEnabled) {
      await mantra.init();
      await mantra.fadeIn(2);
      await updateSettings({ soundEnabled: true });
    } else {
      await mantra.fadeOut(0.6);
      await updateSettings({ soundEnabled: false });
    }
  }, [settings?.soundEnabled, updateSettings]);

  const toggleReducedMotion = useCallback(async () => {
    if (!settings) return;
    await updateSettings({ reducedMotion: !settings.reducedMotion });
  }, [settings, updateSettings]);

  const handleTgAuthed = useCallback(() => {
    refetch();
    showToast("Подключено через Telegram ✈️ · +50 Flux бонус", "ok");
  }, [refetch, showToast]);

  const stateIdx = packet?.state ?? 0;
  const stateColor = cssColor(packet?.color ?? [0.12, 0.6, 1.0]);
  const info = STATE_INFO[stateIdx];
  const resonance = me?.user.resonance ?? 0;
  const isTgAuthed = !!me?.user.isTelegram;
  const soundOn = settings?.soundEnabled ?? false;

  // объединяем серверные действия + локальные оптимистичные спрайты
  const mergedActions = [...actions, ...localActions];

  return (
    <main
      className="relative h-dvh w-full overflow-hidden bg-[#04020c] text-white select-none"
      data-reduced-motion={settings?.reducedMotion ? "true" : "false"}
    >
      <Preloader hidden={ready} />
      <div className="nebula" aria-hidden />
      <div className="absolute inset-0 z-0">
        <HiveScene packet={packet} actions={mergedActions} reducedMotion={settings?.reducedMotion ?? false} />
      </div>

      <Onboarding />

      {/* ===== Шапка ===== */}
      <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-2 p-2 sm:p-3">
        <div className="pointer-events-auto min-w-0">
          <div
            className="truncate text-sm font-bold uppercase tracking-[0.14em] sm:text-lg sm:tracking-[0.18em]"
            style={{ textShadow: `0 0 22px ${stateColor}` }}
          >
            Энтропийный&nbsp;Улей
          </div>
          <Tooltip
            side="bottom"
            width={230}
            title={info.name}
            content={`${info.desc} ${info.advice}`}
          >
            <div className="mt-0.5 flex cursor-help items-center gap-1.5">
              <span
                className="state-badge h-2 w-2 rounded-full"
                style={{ background: stateColor, boxShadow: `0 0 12px ${stateColor}` }}
              />
              <span className="text-[10px] tracking-wide text-white/60 sm:text-xs">
                {info.name} · {Math.round((packet?.entropy ?? 0.3) * 100)}% энтропии
              </span>
            </div>
          </Tooltip>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
          <RankChip level={level} resonance={resonance} />
          <Tooltip
            side="bottom"
            width={200}
            title="Баланс Flux"
            content="Валюта взаимодействия. Тратится на действия, возвращается наградами за верно пойманный ритм."
          >
            <div className="chip">⚡ {flux}</div>
          </Tooltip>

          {/* TG connect button in header if not authed */}
          {!isTgAuthed && !inTg && (
            <Tooltip side="left" width={220} title="Вход через Telegram" content="Сохрани прогресс, получи +50 Flux и играй из Telegram Mini App.">
              <button
                onClick={() => setSheet("tg")}
                className="icon-btn glass bg-[#2AABEE]/20 border-[#2AABEE]/30"
                aria-label="telegram login"
              >
                ✈️
              </button>
            </Tooltip>
          )}

          <Tooltip
            side="left"
            width={210}
            title="Профиль оператора"
            content="Твой титул, уровень, резонанс и стиль игры."
          >
            <button
              onClick={() => (isMobile ? setSheet("profile") : setProfileOpen((v) => !v))}
              className="icon-btn glass"
              aria-label="профиль"
            >
              {isTgAuthed ? (
                <img
                  src={me?.user.tgPhotoUrl || ""}
                  alt=""
                  className="w-6 h-6 rounded-full object-cover"
                  onError={(e) => ((e.target as HTMLImageElement).style.display = "none")}
                />
              ) : (
                "👤"
              )}
            </button>
          </Tooltip>
        </div>
      </header>

      {/* ===== Сезонный баннер ===== */}
      <div className="pointer-events-none absolute inset-x-0 top-[52px] z-20 flex justify-center px-2 sm:top-[68px]">
        <SeasonBanner packet={packet} />
      </div>

      {/* ===== Контекстная подсказка ===== */}
      <div className="pointer-events-none absolute inset-x-0 z-20 flex justify-center px-2"
           style={{ top: "clamp(118px, 16vw, 138px)" }}>
        <HintBar packet={packet} />
      </div>

      {/* ===== Десктоп: правая колонка ===== */}
      {!isMobile && (
        <div className="absolute right-3 top-[178px] z-20 flex flex-col items-end gap-2">
          {hudOpen && <HudPanel packet={packet} connected={connected} flux={flux} />}
          <CommunityPanel actions={mergedActions} />
          {profileOpen && (
            <Panel
              title="Профиль оператора"
              className="w-[296px]"
              hint="Твоя история, стиль, резонанс и ранг."
            >
              <ProfileContent flux={flux} tgName={me?.user.tgUsername ? `@${me.user.tgUsername}` : tgUser ? `@${tgUser.username ?? tgUser.first_name}` : null} />
              {/* TG auth inside profile panel */}
              {!isTgAuthed && (
                <div className="mt-3 border-t border-white/10 pt-3">
                  <TelegramAuth onAuthed={handleTgAuthed} />
                </div>
              )}
            </Panel>
          )}
        </div>
      )}

      {/* ===== Десктоп: лента + журнал слева ===== */}
      {!isMobile && (
        <div className="absolute bottom-5 left-4 z-20 flex max-w-[240px] flex-col gap-2">
          <EventLogPanel packet={packet} />
          <Panel title="Лента действий" className="w-[240px]" defaultOpen hint="Живой поток действий всех операторов.">
            <SocialFeed />
          </Panel>
        </div>
      )}

      {/* ===== Десктоп: действия ===== */}
      {!isMobile && (
        <div className="absolute bottom-5 left-1/2 z-20 -translate-x-1/2">
          <ActionPanel me={me} flux={flux} busy={busy} onAction={handleAction} />
        </div>
      )}

      {/* ===== Десктоп: нижний правый угол ===== */}
      {!isMobile && (
        <div className="absolute bottom-5 right-3 z-20 flex flex-col gap-2">
          <Tooltip
            side="left"
            width={210}
            title={soundOn ? "Мантра звучит" : "Мантра выключена"}
            content={
              soundOn
                ? "Медитативный дрон, который меняется вместе с Ульем. Кликни, чтобы приглушить."
                : "Живой звук Улья: дрон, аккорды действий и мягкие удары на тиках."
            }
          >
            <button onClick={toggleSound} className="icon-btn glass" aria-label="звук">
              {soundOn ? "🔊" : "🔇"}
            </button>
          </Tooltip>
          <Tooltip
            side="left"
            width={220}
            title="Режим спокойствия"
            content="Убирает лишние анимации и частицы для слабых устройств или комфорта. Влияет только на визуал, не на механику."
          >
            <button
              onClick={toggleReducedMotion}
              className="icon-btn glass"
              aria-label="без анимаций"
            >
              {settings?.reducedMotion ? "♿" : "✨"}
            </button>
          </Tooltip>
          <Tooltip side="left" width={195} title="Телеметрия" content="Показать или скрыть панель телеметрии.">
            <button onClick={() => setHudOpen((v) => !v)} className="icon-btn glass" aria-label="телеметрия">
              📊
            </button>
          </Tooltip>
        </div>
      )}

      {/* ===== Мобильный низ ===== */}
      {isMobile && (
        <div className="absolute inset-x-0 bottom-0 z-20 px-2 pb-2">
          <div className="mb-1.5">
            <CommunityBar actions={mergedActions} />
          </div>
          <ActionPanel me={me} flux={flux} busy={busy} compact onAction={handleAction} />
          <div className="mt-1.5 flex items-center gap-1.5">
            <button className="dock-btn" onClick={() => setSheet("pulse")}>
              📊 Улей
            </button>
            <button className="dock-btn" onClick={() => setSheet("feed")}>
              🫱 Лента
            </button>
            <button className="dock-btn" onClick={() => setSheet("log")}>
              📜 Хроника
            </button>
            <button className="dock-btn" onClick={() => setSheet("profile")}>
              👤
            </button>
            {!isTgAuthed && (
              <button className="dock-btn bg-[#2AABEE]/20" onClick={() => setSheet("tg")}>
                ✈️ TG
              </button>
            )}
            <button
              className="icon-btn glass h-9 w-9 shrink-0"
              onClick={toggleSound}
              aria-label="звук"
            >
              {soundOn ? "🔊" : "🔇"}
            </button>
          </div>
        </div>
      )}

      {/* ===== Мобильные шторки ===== */}
      <Sheet open={sheet === "pulse"} onClose={() => setSheet(null)} title="Состояние Улья">
        <HudContent packet={packet} connected={connected} flux={flux} />
        <div className="mt-4 border-t border-white/10 pt-3">
          <CommunityContent actions={mergedActions} />
        </div>
      </Sheet>
      <Sheet open={sheet === "log"} onClose={() => setSheet(null)} title="Книга пророчеств">
        <EventLogContent packet={packet} />
      </Sheet>
      <Sheet open={sheet === "feed"} onClose={() => setSheet(null)} title="Лента действий">
        <SocialFeed />
      </Sheet>
      <Sheet open={sheet === "profile"} onClose={() => setSheet(null)} title="Профиль оператора">
        <ProfileContent
          flux={flux}
          tgName={me?.user.tgUsername ? `@${me.user.tgUsername}` : tgUser ? `@${tgUser.username ?? tgUser.first_name}` : null}
        />
        {!isTgAuthed && (
          <div className="mt-4 border-t border-white/10 pt-4">
            <TelegramAuth onAuthed={handleTgAuthed} />
          </div>
        )}
        <div className="mt-3 border-t border-white/10 pt-3">
          <label className="flex cursor-pointer items-center justify-between py-1 text-[12px] text-white/70">
            <span>Режим без анимаций</span>
            <input
              type="checkbox"
              checked={!!settings?.reducedMotion}
              onChange={toggleReducedMotion}
            />
          </label>
        </div>
      </Sheet>
      <Sheet open={sheet === "tg"} onClose={() => setSheet(null)} title="Подключение Telegram">
        <div className="space-y-4">
          <div className="text-[13px] leading-relaxed text-white/70">
            Подключи Telegram, чтобы сохранить прогресс и играть из любой точки:
            <br />• +50 Flux бонус за подключение
            <br />• Синхронизация между устройствами
            <br />• Играй прямо в Mini App
          </div>
          <TelegramAuth onAuthed={() => { handleTgAuthed(); setSheet(null); }} />
          <div className="text-[10px] text-white/30">
            Безопасно: мы используем официальный Telegram Login Widget и проверяем подпись на сервере.
          </div>
        </div>
      </Sheet>

      {/* ===== Тост ===== */}
      {toast && (
        <div
          className={`toast glass absolute left-1/2 z-30 -translate-x-1/2 px-4 py-2.5 text-center text-[12px] ${
            isMobile ? "bottom-[188px] w-[92%]" : "bottom-28"
          } ${toast.kind === "ok" ? "text-emerald-300" : "text-red-300"}`}
        >
          {toast.text}
        </div>
      )}

      {/* ===== Достижения (стек вылетает снизу справа) ===== */}
      <div className="pointer-events-none absolute bottom-24 right-3 z-40 flex flex-col items-end gap-2 sm:bottom-28">
        {achPopups.slice(-3).map((p) => (
          <div key={p.key} className="achievement glass flex items-center gap-2 px-3 py-2 fade-in">
            <span className="text-xl">{p.emoji}</span>
            <div>
              <div className="text-[9.5px] uppercase tracking-[0.2em] text-amber-300/80">
                Достижение
              </div>
              <div className="text-[12px] font-semibold text-white">{p.name}</div>
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}
