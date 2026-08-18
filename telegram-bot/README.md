# 🐝 Telegram Mini App для Энтропийного Улья

Полноценная интеграция:

- **Авторизация через TG** (`/api/auth/telegram`) — проверяет подпись Mini App и Login Widget
- **Визуализация действий** — каждый оператор видит спрайты других игроков, летящие к кристаллу цветом действия
- **Бонусы** — +50 Flux за подключение TG, сохранение прогресса

---

## Быстрый старт

### 1. Создай бота у @BotFather

```
/newbot
Имя: Энтропийный Улей
Юзер: entropy_hive_bot
→ получишь TELEGRAM_BOT_TOKEN
```

```
/setdomain
→ укажи домен твоего деплоя (https://your-app.com)
```

### 2. Настрой env

В `.env`:

```
TELEGRAM_BOT_TOKEN=123456:ABC...
NEXT_PUBLIC_TELEGRAM_BOT_USERNAME=entropy_hive_bot
HIVE_URL=https://your-app.com
NEXT_PUBLIC_HIVE_URL=https://your-app.com
```

Для локальной разработки `HIVE_URL` может быть `https://<your-ngrok>.ngrok.io` (нужен HTTPS для Mini App).

### 3. Запусти бот (polling) или поставь webhook

**Polling (для dev):**

```bash
cd telegram-bot
npm install
TELEGRAM_BOT_TOKEN=... HIVE_URL=https://... node bot.js
```

**Или через setup.js (кнопка меню + команды):**

```bash
TELEGRAM_BOT_TOKEN=... HIVE_URL=https://... node setup.js
```

### 4. Открой Mini App

- В Telegram напиши боту `/start` → кнопка **🐝 Открыть Улей**
- Или кнопка меню внизу: **🐝 Открыть Улей**

Mini App откроется прямо внутри Telegram. При первом открытии произойдет авто-авторизация: `Telegram.WebApp.initData` → POST `/api/auth/telegram` → cookie `hive_uid=tg:123...` + бонус.

---

## 🔐 Авторизация

### Mini App flow

1. Клиент (`TelegramAuth.tsx`) берет `window.Telegram.WebApp.initData`
2. POST `/api/auth/telegram` { initData }
3. Сервер (`telegram-auth.ts`) проверяет HMAC: `HMAC(WebAppData, bot_token)`
4. Создается/обновляется пользователь `tg:{id}` с полями `tgUsername`, `tgPhotoUrl` и т.д.
5. Ставится cookie `hive_uid`
6. Клиент рефетчит `/api/user/me` → видит `isTelegram=true`

Если `TELEGRAM_BOT_TOKEN` не задан — работает dev-режим без проверки подписи (кнопка «Войти как @dev_operator»).

### Login Widget flow (веб вне Telegram)

1. В хедере сайта виджет `telegram-widget.js` (рендерится `TelegramAuth.tsx`)
2. При клике Telegram вернет объект `{ id, first_name, hash, ... }` в колбэк `onTelegramAuth`
3. Тот же POST `/api/auth/telegram` с этим объектом
4. Проверка `HMAC(sha256(bot_token), data_check_string)`
5. Авторизация аналогична Mini App

### Merge anon → TG

Если у пользователя уже был анонимный прогресс (`hive_uid` = случайный id) и он потом логинится через ТГ, сервер мерджит:

- Flux, XP, level, totalActions сохраняются
- Анонимный аккаунт удаляется, остается `tg:{id}`

---

## 🎨 Визуализация действий (спрайты)

**Где:** `src/components/SparkField.tsx`

- Ambient stars: 120 точек (30 на low-end), мерцают цветом Улья
- Action sprites: до 120 (40 на low-end) летающих спрайтов

**Как работает:**

1. Пользователь жмет 💛/💙/🔥
2. `HiveExperience.pushLocalSprite()` сразу создает локальный спрайт: `theta = random*2π`, `phi = acos(2*rand-1)`, цвет = цвет действия
3. Параллельно `POST /api/user/action` → сервер делает `broadcast` через SSE bus
4. Все подключенные клиенты (включая отправителя) получают `BusMessage { id, action, color, theta, phi }` через `/api/hive/stream`
5. `SparkField` спавнит их: частица стартует на радиусе `SPAWN_RADIUS=3.2`, летит к центру 1.5с, по пути смешивается с цветом ядра, вспыхивает в середине
6. Рендер: `THREE.Points` с `CanvasTexture` glow (радиальный градиент) + additive blending → мягкие светящиеся спрайты

**Цвет:**

```ts
feed: #ffd166 (золотой)
stabilize: #4cc9f0 (голубой)
sabotage: #f72585 (красный)
```

Все видят рой действий!

---

## 🛰 Серверная часть

- `bus.ts` — in-process Pub/Sub для SSE (`tick` + `action` с polar coords)
- `actions.ts` — транзакция: списать Flux, записать лог, bump influence, `applyProgressionInTx`, push в `feedEvents`, broadcast с `theta/phi`
- `stream/route.ts` — SSE `text/event-stream`, пинг каждые 20с
- `stream-state/route.ts` — snapshot при подключении: текущее состояние + последние 40 действий с детерминированными углами

---

## 📱 Мобилки

См. `HiveScene.tsx`, `HiveCrystal.tsx`, `SparkField.tsx`:

- Adaptive detail, DPR, `deviceMemory`/`hardwareConcurrency` детект
- Touch zoom (wheel + pinch)
- Reduced motion toggle
- 44px touch targets

---

## ✅ Checklist продакшена

- [ ] Установить `TELEGRAM_BOT_TOKEN` и `NEXT_PUBLIC_TELEGRAM_BOT_USERNAME`
- [ ] Прописать домен в @BotFather `/setDomain`
- [ ] Деплой на HTTPS (Vercel / Cloudflare / ваш сервер)
- [ ] Запустить `node setup.js` один раз для установки кнопки меню
- [ ] (Опционально) держать `bot.js` на сервере для команд /hive, /help
- [ ] Проверить `/api/auth/telegram` → `configured:true`

---

## 🧪 Тест без токена (dev)

Если нет токена:

1. Открой сайт локально
2. В профиле (👤) → «Войти как @dev_operator (dev)»
3. Получишь tg-аккаунт `tg:123456789` с бонусом

Внутри Telegram Mini App даже без токена (в dev) initData проверяться не будет — авто-авторизация сработает.

---

## 🔗 Ссылки

- Docs Mini App: https://core.telegram.org/bots/webapps
- Login Widget: https://core.telegram.org/widgets/login
- Validating: https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
