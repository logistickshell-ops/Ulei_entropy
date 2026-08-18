// Pure constants shared by server (API) and client (UI).
// Do NOT read process.env here — keep this module browser-safe.

export const HIVE_STATE = {
  HOMEOSTASIS: 0,
  BLOOM: 1,
  FEVER: 2,
  NECROSIS: 3,
  SINGULARITY: 4,
} as const;

export const STATE_NAMES = [
  "Гомеостаз",
  "Цветение",
  "Лихорадка",
  "Некроз",
  "Сингулярность",
] as const;

export const STATE_COLORS: ReadonlyArray<readonly [number, number, number]> = [
  [0.12, 0.6, 1.0], // homeostasis — спокойный синий
  [1.0, 0.78, 0.2], // bloom — золото роста
  [0.95, 0.14, 0.34], // fever — красный глитч
  [0.1, 0.1, 0.16], // necrosis — тёмный распад
  [1.0, 0.97, 0.86], // singularity — белый жар
];

export const BASE_MATRIX: number[][] = [
  [0.6, 0.3, 0.05, 0.0, 0.05],
  [0.2, 0.4, 0.3, 0.05, 0.05],
  [0.1, 0.2, 0.3, 0.35, 0.05],
  [0.4, 0.1, 0.1, 0.4, 0.0],
  [0.5, 0.3, 0.1, 0.0, 0.1],
];

export const ENTROPY_DELTA = [-0.03, 0.01, 0.05, 0.02, -0.04];

export const COMMUNITY_INFLUENCE_FACTOR = 0.1;
export const ENTROPY_GROWTH_RATE = 0.002;
export const SAFETY_THRESHOLD = 0.95;
export const SAFETY_CONSECUTIVE_TICKS = 5;
export const TICK_INTERVAL_DEFAULT = 45;

export type ActionKey = "feed" | "stabilize" | "sabotage";

export interface ActionConfig {
  key: ActionKey;
  label: string;
  icon: string;
  hint: string;
  color: string;
  cooldownSec: number;
  costFlux: number;
  influenceTarget: number;
  influenceWeight: number;
  rewardChance: number;
  cooldownField: "feedAt" | "stabilizeAt" | "sabotageAt";
}

export const ACTION_CONFIG: ActionConfig[] = [
  {
    key: "feed",
    label: "Подкормить",
    icon: "💛",
    hint: "Улей растёт и дарит подарки… но может переесть",
    color: "#ffd166",
    cooldownSec: 45,
    costFlux: 10,
    influenceTarget: 1,
    influenceWeight: 0.5,
    rewardChance: 0.3,
    cooldownField: "feedAt",
  },
  {
    key: "stabilize",
    label: "Успокоить",
    icon: "💙",
    hint: "Сбрасывает энтропию. Спокойно, но почти без наград",
    color: "#4cc9f0",
    cooldownSec: 90,
    costFlux: 5,
    influenceTarget: 0,
    influenceWeight: -0.3,
    rewardChance: 0.0,
    cooldownField: "stabilizeAt",
  },
  {
    key: "sabotage",
    label: "Пошалить",
    icon: "🔥",
    hint: "Риск! Огромный куш… или путь к Некрозу",
    color: "#f72585",
    cooldownSec: 180,
    costFlux: 20,
    influenceTarget: 2,
    influenceWeight: 0.8,
    rewardChance: 0.5,
    cooldownField: "sabotageAt",
  },
];

export const ACTION_BY_KEY: Record<ActionKey, ActionConfig> = Object.fromEntries(
  ACTION_CONFIG.map((a) => [a.key, a]),
) as Record<ActionKey, ActionConfig>;

/** Человеческие описания состояний — для тултипов и подсказок. */
export const STATE_INFO: {
  name: string;
  emoji: string;
  desc: string;
  advice: string;
}[] = [
  {
    name: "Гомеостаз",
    emoji: "🔵",
    desc: "Улей спокоен и дышит ровно. Безопасно, но наград мало.",
    advice: "Самое время подкормить — риск переедания минимален.",
  },
  {
    name: "Цветение",
    emoji: "💛",
    desc: "Улей растёт и щедро делится подарками.",
    advice: "Ловите момент, но следите за энтропией — переедание близко.",
  },
  {
    name: "Лихорадка",
    emoji: "🔥",
    desc: "Улей перегрет: трещит, глючит, но платит по-крупному.",
    advice: "Пора успокаивать, иначе следом придёт Некроз.",
  },
  {
    name: "Некроз",
    emoji: "🖤",
    desc: "Улей умирает. Награды почти исчезли.",
    advice: "Спасайте всем комьюнити: успокаивайте и кормите.",
  },
  {
    name: "Сингулярность",
    emoji: "⚪",
    desc: "Редчайшее состояние. Улей раскрыт полностью.",
    advice: "Это исторический момент — запомните его.",
  },
];

/** Контекстная подсказка: что комьюнити стоит делать прямо сейчас. */
export function getHint(state: number, entropy: number): {
  text: string;
  tone: "calm" | "warn" | "danger" | "good";
} {
  if (state === 3) {
    return { text: "🖤 Улей в Некрозе. Спасаем: успокоить + подкормить", tone: "danger" };
  }
  if (entropy > 0.85) {
    return { text: "⚠️ Критический перегрев! Нужно массово успокаивать", tone: "danger" };
  }
  if (entropy > 0.65) {
    return { text: "🌡 Энтропия растёт — стоит притормозить с кормёжкой", tone: "warn" };
  }
  if (state === 4) {
    return { text: "⚪ Сингулярность! Такое бывает раз в сотни тиков", tone: "good" };
  }
  if (state === 1) {
    return { text: "💛 Цветение — награды повышены, но не переусердствуйте", tone: "good" };
  }
  if (entropy < 0.2) {
    return { text: "😴 Улей засыпает. Подкормите, чтобы он ожил", tone: "calm" };
  }
  return { text: "🔵 Улей стабилен. Хорошее время для роста", tone: "calm" };
}

/** Титулы оператора по преобладающему стилю игры. */
export function operatorTitle(counts: {
  feed: number;
  stabilize: number;
  sabotage: number;
}): { title: string; emoji: string; desc: string } {
  const total = counts.feed + counts.stabilize + counts.sabotage;
  if (total === 0) {
    return { title: "Наблюдатель", emoji: "👁", desc: "Ты ещё не касался Улья" };
  }
  const max = Math.max(counts.feed, counts.stabilize, counts.sabotage);
  const balanced = max / total < 0.45;
  if (balanced) {
    return {
      title: "Дирижёр",
      emoji: "🎼",
      desc: "Ты чувствуешь ритм и меняешь тактику по ситуации",
    };
  }
  if (max === counts.feed) {
    return { title: "Садовник", emoji: "🌱", desc: "Ты растишь Улей и кормишь комьюнити" };
  }
  if (max === counts.stabilize) {
    return { title: "Хранитель", emoji: "🛡", desc: "Ты держишь Улей на плаву в бурю" };
  }
  return { title: "Трикстер", emoji: "🔥", desc: "Ты играешь с огнём и живёшь ради куша" };
}
