import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { users } from "@/db/schema";
import { eq } from "drizzle-orm";

/**
 * Telegram Webhook handler
 * Обрабатывает сообщения от бота, синхронизирует пользователей
 */

const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;

interface TelegramUpdate {
  update_id: number;
  message?: {
    chat: { id: number; type: string; username?: string; first_name: string };
    from?: { id: number; username?: string; first_name: string; is_premium?: boolean };
    text?: string;
    date: number;
    entities?: Array<{ type: string; offset: number; length: number }>;
  };
  callback_query?: {
    id: string;
    from: { id: number; username?: string };
    data: string;
    message?: any;
  };
}

async function sendChatMessage(chatId: number, text: string, parseMode = "Markdown") {
  if (!TELEGRAM_BOT_TOKEN) return;
  try {
    await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text, parse_mode: parseMode }),
    });
  } catch {
    // ignore
  }
}

async function getUserByTelegramId(tgId: number) {
  const result = await db
    .select()
    .from(users)
    .where(eq(users.id, `tg:${tgId}`))
    .limit(1);
  return result[0] || null;
}

async function createTelegramUser(tgId: number, username?: string, firstName?: string) {
  const [user] = await db
    .insert(users)
    .values({
      id: `tg:${tgId}`,
      flux: 150, // бонус за подключение через TG
    })
    .returning();
  return user;
}

export async function POST(req: NextRequest) {
  if (!TELEGRAM_BOT_TOKEN) {
    return NextResponse.json({ error: "TELEGRAM_BOT_TOKEN not configured" }, { status: 500 });
  }

  const update: TelegramUpdate = await req.json();

  // Обработка команды /start
  if (update.message?.text === "/start" || update.message?.text === "start") {
    const chatId = update.message.chat.id;
    const tgUser = update.message.from;
    const username = tgUser?.username;

    let user = tgUser ? await getUserByTelegramId(tgUser.id) : null;
    let isNew = false;

    if (!user && tgUser) {
      user = await createTelegramUser(tgUser.id, username, tgUser.first_name);
      isNew = true;
    }

    const flux = user?.flux ?? 0;
    await sendChatMessage(
      chatId,
      isNew
        ? `🐝 Добро пожаловать в *Энтропийный Улей*!

Тебе начислено *150 ⚡ Flux* за подключение.

Нажми кнопку ниже, чтобы открыть кристалл 👇`
        : `🐝 С возвращением в *Улей*!

Твой баланс: *${flux} ⚡ Flux*

Открой кристалл и почувствуй ритм комьюнити 👇`,
    );
  }

  // Обработка команды /help
  else if (update.message?.text === "/help") {
    const chatId = update.message.chat.id;
    await sendChatMessage(
      chatId,
      `🐝 *Как играть в Энтропийный Улей*

Улей — это живой кристалл, который реагирует на действия всего комьюнити.

*Действия:*
💛 *Подкормить* (10⚡) — Улей растёт, но может переесть
💙 *Успокоить* (5⚡) — снижает энтропию, безопасно
🔥 *Пошалить* (20⚡) — риск! Большая награда или Некроз

*Советы:*
• Следи за энтропией — если >80%, пора успокаивать
• Действуй синхронно с другими — так эффективнее
• Награды получают те, кто чувствует ритм

Открой Улья 👇`,
    );
  }

  // Обработка команды /hive
  else if (update.message?.text === "/hive" || update.message?.text === "/myflux") {
    const chatId = update.message.chat.id;
    const tgUser = update.message.from;

    let flux = 100;
    if (tgUser) {
      const user = await getUserByTelegramId(tgUser.id);
      flux = user?.flux ?? 100;
    }

    // Получаем текущее состояние Улья
    try {
      const res = await fetch(new URL("/api/hive/state", req.url));
      const state = await res.json();
      const stateNames = ["Гомеостаз", "Цветение", "Лихорадка", "Некроз", "Сингулярность"];

      await sendChatMessage(
        chatId,
        `🐝 *Состояние Улья*

Состояние: *${stateNames[state.state]}*
Энтропия: *${Math.round(state.entropy * 100)}%*
Тик: #${state.lastTick}

Твой Flux: *${flux} ⚡*

${state.entropy > 0.8 ? "⚠️ Улей перегрет! Пора успокаивать!" : ""}`,
      );
    } catch {
      await sendChatMessage(chatId, `Твой Flux: *${flux} ⚡*\n\nУлей сейчас недоступен.`);
    }
  }

  // Обработка callback query (кнопки)
  else if (update.callback_query) {
    const { data } = update.callback_query;
    const chatId = update.callback_query.from.id;

    if (data === "open_hive") {
      await sendChatMessage(
        chatId,
        `🐝 Улей ждёт тебя!\n\nНажми на кнопку меню «🐝 Открыть Улей» внизу экрана.`,
      );
    }
  }

  return NextResponse.json({ ok: true });
}
