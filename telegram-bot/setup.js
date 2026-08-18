#!/usr/bin/env node
/**
 * Скрипт настройки Telegram бота для Энтропийного Улья
 * 
 * Использование:
 * 1. Создай бота через @BotFather, получи токен
 * 2. Запусти: node setup.js YOUR_BOT_TOKEN
 * 3. Получи ссылку на Mini App и Webhook URL
 */

const BOT_TOKEN = process.argv[2];
const HIVE_URL = process.env.HIVE_URL || "https://your-domain.com";

if (!BOT_TOKEN) {
  console.error("❌ Укажи токен бота: node setup.js YOUR_BOT_TOKEN");
  console.error("   Получи токен у @BotFather в Telegram");
  process.exit(1);
}

const TELEGRAM_API = `https://api.telegram.org/bot${BOT_TOKEN}`;

async function request(method, params = {}) {
  const url = `${TELEGRAM_API}/${method}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!data.ok) {
    throw new Error(`Telegram API error: ${data.description}`);
  }
  return data.result;
}

async function setup() {
  console.log("🐝 Настройка бота «Энтропийный Улей»...\n");

  // 1. Получаем информацию о боте
  const me = await request("getMe");
  console.log(`✅ Бот: @${me.username} (${me.first_name})`);

  // 2. Устанавливаем команду /start
  await request("setMyCommands", {
    commands: [
      { command: "start", description: "Запустить Улья" },
      { command: "help", description: "Как играть" },
      { command: "hive", description: "Текущее состояние Улья" },
      { command: "myflux", description: "Мой баланс Flux" },
    ],
  });
  console.log("✅ Команды установлены");

  // 3. URL Mini App
  const miniAppUrl = `${HIVE_URL}/?tgWebAppData=init`;
  console.log(`\n📱 Mini App URL: ${miniAppUrl}`);

  // 4. Устанавливаем кнопку меню (открывает Mini App)
  await request("setChatMenuButton", {
    menu_button: {
      type: "web_app",
      text: "🐝 Открыть Улей",
      web_app: { url: miniAppUrl },
    },
  });
  console.log("✅ Кнопка меню установлена");

  // 5. Webhook (опционально, для получения сообщений)
  const webhookUrl = `${HIVE_URL}/api/telegram/webhook`;
  try {
    await request("setWebhook", {
      url: webhookUrl,
      allowed_updates: ["message", "callback_query"],
    });
    console.log(`✅ Webhook установлен: ${webhookUrl}`);
  } catch (e) {
    console.log(`⚠️ Webhook не установлен (нужен HTTPS): ${e.message}`);
  }

  // 6. Приветственное сообщение
  console.log("\n📋 Готовое сообщение для рассылки:");
  console.log(`---
🐝 *Энтропийный Улей* проснулся!

Это живой кристалл, который чувствует настроение нашего комьюнити.

💛 Подкорми — он вырастет
💙 Успокой — он отдохнёт
🔥 Пошали — рискни ради наград

Но помни: если все будут действовать хаотично, Улей заболеет…

Открой Улья прямо сейчас 👇
---`);

  console.log("\n✅ Настройка завершена!");
  console.log(`\n🔗 Ссылка на бота: https://t.me/${me.username}`);
}

setup().catch((err) => {
  console.error("❌ Ошибка:", err.message);
  process.exit(1);
});
