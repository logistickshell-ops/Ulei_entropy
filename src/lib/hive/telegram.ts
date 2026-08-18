/**
 * Telegram Mini App integration
 * Works with @telegram-apps/sdk or raw window.Telegram.WebApp
 */

export interface TelegramUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
  is_premium?: boolean;
}

export interface TelegramInitData {
  query_id?: string;
  user?: TelegramUser;
  chat?: { id: number; type: string };
  start_param?: string;
  auth_date: number;
  hash: string;
}

export interface TelegramTheme {
  bg_color: string;
  text_color: string;
  hint_color: string;
  link_color: string;
  button_color: string;
  button_text_color: string;
  secondary_bg_color: string;
  header_bg_color: string;
  accent_text_color: string;
}

class TelegramSDK {
  private inTelegram = false;
  private webApp: any = null;
  private initData: TelegramInitData | null = null;
  private theme: TelegramTheme | null = null;
  private user: TelegramUser | null = null;

  /** Инициализация (вызывать сразу при загрузке) */
  init() {
    if (typeof window === "undefined") return;
    const w = window as any;
    this.webApp = w.Telegram?.WebApp;
    this.inTelegram = !!this.webApp;

    if (this.inTelegram) {
      try {
        this.webApp.ready();
        this.webApp.expand();

        // Parse init data
        const initDataRaw = this.webApp.initData;
        if (initDataRaw) {
          const params = new URLSearchParams(initDataRaw);
          this.initData = {
            query_id: params.get("query_id") || undefined,
            user: params.get("user") ? JSON.parse(params.get("user")!) : undefined,
            chat: params.get("chat") ? JSON.parse(params.get("chat")!) : undefined,
            start_param: params.get("start_param") || undefined,
            auth_date: parseInt(params.get("auth_date") || "0", 10),
            hash: params.get("hash") || "",
          };
          this.user = this.initData.user || null;
        }

        // Theme
        this.theme = {
          bg_color: this.webApp.backgroundColor || "#04020c",
          text_color: this.webApp.textColor || "#f3f0ff",
          hint_color: this.webApp.hintColor || "#888",
          link_color: this.webApp.linkColor || "#4cc9f0",
          button_color: this.webApp.buttonColor || "#4cc9f0",
          button_text_color: this.webApp.buttonTextColor || "#fff",
          secondary_bg_color: this.webApp.secondaryBackgroundColor || "#0a081c",
          header_bg_color: this.webApp.headerBgColor || "#0f0d2a",
          accent_text_color: this.webApp.accentTextColor || "#ffd166",
        };

        // Enable back button on first navigation
        this.webApp.BackButton.onClick(() => {
          this.webApp.backButton.hide();
        });

        console.log("[TG] Mini App initialized", {
          user: this.user?.username,
          theme: this.theme.bg_color,
        });
      } catch (e) {
        console.error("[TG] Init error", e);
      }
    }

    return this.inTelegram;
  }

  isInTelegram() {
    return this.inTelegram;
  }

  getUser() {
    return this.user;
  }

  getInitData() {
    return this.initData;
  }

  getTheme() {
    return this.theme;
  }

  /** Отправить данные боту */
  sendData(data: object) {
    if (this.inTelegram && this.webApp) {
      this.webApp.sendData(JSON.stringify(data));
    }
  }

  /** Показать главную кнопку (MainButton) */
  showMainButton(text: string, onClick?: () => void) {
    if (!this.inTelegram || !this.webApp) return;
    this.webApp.MainButton.setText(text);
    this.webApp.MainButton.show();
    if (onClick) {
      this.webApp.MainButton.onClick(onClick);
    }
  }

  hideMainButton() {
    if (!this.inTelegram || !this.webApp) return;
    this.webApp.MainButton.hide();
  }

  /** Показать кнопку назад */
  showBackButton(onClick?: () => void) {
    if (!this.inTelegram || !this.webApp) return;
    this.webApp.BackButton.show();
    if (onClick) {
      this.webApp.BackButton.onClick(onClick);
    }
  }

  hideBackButton() {
    if (!this.inTelegram || !this.webApp) return;
    this.webApp.BackButton.hide();
  }

  /** Haptic feedback (тактильная отдача) */
  haptic(type: "light" | "medium" | "heavy" | "rigid" | "soft" = "light") {
    if (!this.inTelegram || !this.webApp) return;
    const impact = this.webApp.HapticFeedback;
    switch (type) {
      case "light":
        impact.impactOccurred("light");
        break;
      case "medium":
        impact.impactOccurred("medium");
        break;
      case "heavy":
        impact.impactOccurred("heavy");
        break;
      case "rigid":
        impact.impactOccurred("rigid");
        break;
      case "soft":
        impact.impactOccurred("soft");
        break;
    }
  }

  /** Notification feedback */
  notify(type: "error" | "success" | "warning" = "success") {
    if (!this.inTelegram || !this.webApp) return;
    this.webApp.HapticFeedback.notificationOccurred(type);
  }

  /** Selection changed (для скроллеров) */
  selectionChanged() {
    if (!this.inTelegram || !this.webApp) return;
    this.webApp.HapticFeedback.selectionChanged();
  }

  /** Close Mini App */
  close() {
    if (!this.inTelegram || !this.webApp) return;
    this.webApp.close();
  }
}

// Singleton
export const tg = new TelegramSDK();

/** Хук для React (возвращает стабильные данные) */
export function useTelegram() {
  const inTg = typeof window !== "undefined" && tg.isInTelegram();
  const user = tg.getUser();
  const theme = tg.getTheme();
  const initData = tg.getInitData();

  return {
    inTg,
    user,
    theme,
    initData,
    tg,
  };
}
