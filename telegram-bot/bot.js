#!/usr/bin/env node
/**
 * Telegram бот для Энтропийного Улья
 * – кнопка Mini App
 * – команды /start /help /hive
 * – webhook optional
 *
 * Запуск:
 *  TELEGRAM_BOT_TOKEN=123:ABC HIVE_URL=https://your.app node telegram-bot/bot.js
 *
 * Требует: npm install node-telegram-bot-api
 */

import TelegramBot from "node-telegram-bot-api";
import fs from "fs";

const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
if (!TOKEN) {
  console.error("❌ Укажите TELEGRAM_BOT_TOKEN в env");
  process.exit(1);
}
const HIVE_URL = process.env.HIVE_URL || process.env.NEXT_PUBLIC_HIVE_URL || "http://localhost:3000";
const BOT_USERNAME = process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME || "";

const bot = new TelegramBot(TOKEN, { polling: true });

const mainKeyboard = {
  keyboard: [
    [
      {
        text: "🐝 Открыть Улей",
        web_app: { url: HIVE_URL },
      },
    ],
    [{ text: "📊 Состояние" }, { text: "💡 Как играть" }],
  ],
  resize_keyboard: true,
};

bot.onText(/\/start/, async (msg) => {
  const chatId = msg.chat.id;
  const name = msg.from?.first_name || "оператор";

  const welcome = `🐝 *Привет, ${name}!*

Ты подключил *Энтропийный Улей* — живой кристалл комьюнити.

💛 *Подкормить* — Улей растёт, даёт награды
💙 *Успокоить* — снижает энтропию, спасает от Некроза
🔥 *Пошалить* — риск и большой куш

🎨 Когда ты нажимаешь кнопку — к кристаллу летит спрайт твоего цвета. Все видят, кто что делает.

Нажми *«🐝 Открыть Улей»* ниже — игра откроется прямо внутри Telegram!`;

  await bot.sendMessage(chatId, welcome, {
    parse_mode: "Markdown",
    reply_markup: mainKeyboard,
  });

  // Inline web_app button also
  await bot.sendMessage(chatId, "Открой Улей прямо здесь:", {
    reply_markup: {
      inline_keyboard: [
        [
          {
            text: "🐝 Открыть Улей (Mini App)",
            web_app: { url: HIVE_URL },
          },
        ],
        ...(BOT_USERNAME
          ? [
              [
                {
                  text: "🔐 Войти на сайт",
                  url: `https://t.me/${BOT_USERNAME}?start=login`,
                },
              ],
            ]
          : []),
      ],
    },
  });
});

bot.onText(/\/help/, async (msg) => {
  await bot.sendMessage(
    msg.chat.id,
    `📜 *Как играть в Улье*\n\n` +
      `Улей живёт тиками (~45 сек). Каждый тик он пересчитывает состояние по матрице + энтропии + действиям комьюнити.\n\n` +
      `*Действия:*\n` +
      `💛 Подкормить (10⚡, 45с) — растит Улей, шанс награды +15⚡\n` +
      `💙 Успокоить (5⚡, 90с) — снижает энтропию\n` +
      `🔥 Пошалить (20⚡, 180с) — риск, шанс +30⚡\n\n` +
      `*Визуал:*\n` +
      `Твой цвет летит спрайтом к кристаллу. Все видят рой действий!\n\n` +
      `*Секрет:*\n` +
      `Награды получает тот, кто чувствует ритм, а не спамит.`,
    { parse_mode: "Markdown", reply_markup: mainKeyboard },
  );
});

bot.onText(/\/hive/, async (msg) => {
  try {
    const r = await fetch(`${HIVE_URL}/api/hive/state`);
    const s = await r.json();
    const names = {
      0: "Гомеостаз 🔵",
      1: "Цветение 💛",
      2: "Лихорадка 🔥",
      3: "Некроз 🖤",
      4: "Сингулярность ⚪",
    };
    await bot.sendMessage(
      msg.chat.id,
      `📊 *Телеметрия Улья*\n\n` +
        `Состояние: ${names[s.state] || s.state}\n` +
        `Энтропия: ${(s.entropy * 100).toFixed(1)}%\n` +
        `Тик: #${s.lastTick}\n` +
        `До следующего: ${s.nextTickSec}с`,
      { parse_mode: "Markdown" },
    );
  } catch (e) {
    await bot.sendMessage(msg.chat.id, "⏳ Улей временно недоступен. Попробуй позже.");
  }
});

bot.on("message", async (msg) => {
  if (!msg.text || msg.text.startsWith("/")) return;
  if (msg.text.includes("Состояние")) {
    // proxy to /hive
    bot.emit("text", msg);
    // @ts-ignore trigger hive
    const fakeMsg = { ...msg, text: "/hive" };
    bot.processUpdate({ message: fakeMsg } as any);
  }
  if (msg.text.includes("Как играть")) {
    const fake = { ...msg, text: "/help" } as any;
    bot.processUpdate({ message: fake } as any);
  }
  // handle web_app_data from Mini App (when using sendData)
  if ((msg as any).web_app_data) {
    const data = (msg as any).web_app_data.data;
    console.log("📦 web_app_data:", data);
    try {
      const parsed = JSON.parse(data);
      if (parsed.action) {
        await bot.sendMessage(msg.chat.id, `✅ Улей принял: ${parsed.action}`);
      }
    } catch {}
  }
});

bot.on("polling_error", (e) => console.error("Polling error", e));

console.log("✅ Bot polling started");
console.log(`🔗 Hive URL: ${HIVE_URL}`);
if (BOT_USERNAME) console.log(`🤖 Bot @${BOT_USERNAME}`);
console.log("Нажми /start в Telegram");
