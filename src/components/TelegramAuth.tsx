"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { tg } from "@/lib/hive/telegram";

interface TelegramAuthProps {
  onAuthed?: (user: any) => void;
  compact?: boolean;
}

declare global {
  interface Window {
    onTelegramAuth?: (user: any) => void;
    Telegram?: any;
  }
}

export function TelegramAuth({ onAuthed, compact = false }: TelegramAuthProps) {
  const [status, setStatus] = useState<"idle" | "checking" | "in_telegram" | "authed" | "error">("idle");
  const [tgUser, setTgUser] = useState<any>(null);
  const [botUsername, setBotUsername] = useState<string | null>(null);
  const widgetRef = useRef<HTMLDivElement>(null);
  const [devMode, setDevMode] = useState(false);

  const checkTelegramEnv = useCallback(() => {
    const w = window as any;
    const webApp = w.Telegram?.WebApp;
    return !!webApp?.initData;
  }, []);

  const authWithInitData = useCallback(async (initData: string) => {
    try {
      setStatus("checking");
      const res = await fetch("/api/auth/telegram", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ initData }),
      });
      const data = await res.json();
      if (!data.ok && data.error) throw new Error(data.error);
      if (data.ok) {
        setStatus("authed");
        setTgUser(data.user);
        onAuthed?.(data.user);
        // reload page or trigger user refresh? The parent hook useUser will pick cookie on next fetch
        // dispatch event
        window.dispatchEvent(new CustomEvent("tg-authed", { detail: data.user }));
        return true;
      }
    } catch (e) {
      console.error("[TG Auth] failed", e);
      setStatus("error");
    }
    return false;
  }, [onAuthed]);

  const authWithWidgetData = useCallback(async (userData: any) => {
    try {
      setStatus("checking");
      const res = await fetch("/api/auth/telegram", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(userData),
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || "auth failed");
      setStatus("authed");
      setTgUser(data.user);
      onAuthed?.(data.user);
      window.dispatchEvent(new CustomEvent("tg-authed", { detail: data.user }));
      return true;
    } catch (e) {
      console.error("[TG widget auth] failed", e);
      setStatus("error");
      return false;
    }
  }, [onAuthed]);

  useEffect(() => {
    // Check if we are inside Telegram Mini App
    tg.init();
    const w = window as any;
    const webApp = w.Telegram?.WebApp;
    const initData = webApp?.initData;

    if (initData && initData.length > 0) {
      setStatus("in_telegram");
      // auto auth
      authWithInitData(initData);
    } else {
      setStatus("idle");
    }

    // Fetch bot username for widget
    fetch("/api/auth/telegram")
      .then((r) => r.json())
      .then((d) => {
        if (d.configured === false) setDevMode(true);
      })
      .catch(() => {});

    // check env for username
    const username = (process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME as string) || null;
    if (username) setBotUsername(username);

    // global callback for Telegram Login Widget
    window.onTelegramAuth = (user: any) => {
      authWithWidgetData(user);
    };

    return () => {
      if (window.onTelegramAuth) delete window.onTelegramAuth;
    };
  }, [authWithInitData, authWithWidgetData]);

  useEffect(() => {
    if (status !== "idle" || !widgetRef.current || checkTelegramEnv()) return;
    if (!botUsername && !devMode) return; // wait for username or dev

    // If we are in Telegram env, don't show widget
    if (checkTelegramEnv()) return;

    // Load Telegram widget script for web login if we have bot username OR dev mode (show mock)
    if (!botUsername && !devMode) return;

    // Avoid double inject
    if (widgetRef.current.querySelector("script")) return;

    if (botUsername) {
      const script = document.createElement("script");
      script.src = "https://telegram.org/js/telegram-widget.js?22";
      script.async = true;
      script.setAttribute("data-telegram-login", botUsername);
      script.setAttribute("data-size", compact ? "medium" : "large");
      script.setAttribute("data-onauth", "onTelegramAuth(user)");
      script.setAttribute("data-request-access", "write");
      // optional: data-radius for rounded
      script.setAttribute("data-radius", "12");
      widgetRef.current.innerHTML = "";
      widgetRef.current.appendChild(script);
    }
  }, [botUsername, devMode, status, compact, checkTelegramEnv]);

  if (status === "authed" && tgUser) {
    return (
      <div className={`tg-authed ${compact ? "tg-authed-compact" : ""}`}>
        <img
          src={tgUser.tgPhotoUrl || `https://t.me/i/userpic/320/${tgUser.tgUsername || ""}.jpg`}
          alt=""
          className="tg-avatar"
          onError={(e) => {
            (e.target as HTMLImageElement).style.display = "none";
          }}
        />
        <div className="tg-info">
          <div className="tg-name">
            {tgUser.tgFirstName || tgUser.tgUsername || "Оператор"} {tgUser.tgUsername ? `@${tgUser.tgUsername}` : ""}
          </div>
          <div className="tg-sub">Подключено через Telegram · L{tgUser.level ?? 1}</div>
        </div>
        <span className="tg-check">✓</span>
      </div>
    );
  }

  if (status === "checking" || status === "in_telegram") {
    return (
      <div className="tg-auth-loading">
        <span className="tg-spinner">◎</span> Подключение через Telegram...
      </div>
    );
  }

  // show dev mock login if no token configured and not in telegram
  if (devMode && !botUsername && status === "idle") {
    return (
      <div className="tg-login-box">
        <div className="tg-login-title">🔐 Вход через Telegram</div>
        <div className="tg-login-desc">
          {checkTelegramEnv()
            ? "Авторизация через Telegram Mini App"
            : "В dev-режиме без токена бота доступен тестовый вход"}
        </div>
        <button
          className="btn-primary"
          onClick={() => {
            // Mock TG user for dev
            const mockInitData =
              `query_id=dev&user=${encodeURIComponent(
                JSON.stringify({
                  id: 123456789,
                  first_name: "Dev",
                  username: "dev_operator",
                  is_premium: true,
                }),
              )}&auth_date=${Math.floor(Date.now() / 1000)}&hash=mock`;
            authWithInitData(mockInitData);
          }}
        >
          Войти как @dev_operator (dev)
        </button>
        <div className="text-[10px] text-white/35 mt-2">
          Для продакшена установи TELEGRAM_BOT_TOKEN и NEXT_PUBLIC_TELEGRAM_BOT_USERNAME
        </div>
      </div>
    );
  }

  return (
    <div className="tg-login-wrap">
      <div ref={widgetRef} className="tg-widget" />
      {!botUsername && !devMode && (
        <div className="tg-login-box">
          <div className="tg-login-title">🔐 Вход через Telegram</div>
          <div className="tg-login-desc">
            Укажи NEXT_PUBLIC_TELEGRAM_BOT_USERNAME для отображения виджета, либо открой сайт внутри Telegram Mini App.
          </div>
        </div>
      )}
    </div>
  );
}

/** Compact button for header */
export function TelegramLoginButton({ onAuthed }: { onAuthed?: () => void }) {
  const [isAuthed, setIsAuthed] = useState(false);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    // quick check if already authed via /api/user/me
    fetch("/api/user/me")
      .then((r) => r.json())
      .then((d) => {
        if (d.user?.isTelegram) setIsAuthed(true);
      })
      .finally(() => setChecking(false));

    const handler = () => {
      setIsAuthed(true);
      onAuthed?.();
    };
    window.addEventListener("tg-authed", handler as any);
    return () => window.removeEventListener("tg-authed", handler as any);
  }, [onAuthed]);

  if (checking) return null;
  if (isAuthed) return null;

  return (
    <div className="tg-quick-login">
      <TelegramAuth compact onAuthed={onAuthed} />
    </div>
  );
}
