import type { HiveUser } from "@/db/schema";

/**
 * XP, уровни, титулы, достижения, сезоны — весь «прогрессный» слой.
 *
 * Важное правило: XP и уровни НЕ дают преимуществ над другими операторами.
 * Это только символ опыта и статуса. Влияние на Улей зависит только от Flux и комьюнити.
 */

export interface LevelCurve {
  level: number;
  xpRequired: number;
  title: string;
  emoji: string;
  resonanceMult: number; // насколько точнее «предсказание» (визуально)
}

/** Кривая: от «Послушника» до «Архитектора Энтропии». */
export const LEVELS: LevelCurve[] = [
  { level: 1,  xpRequired: 0,     title: "Послушник",            emoji: "🌱", resonanceMult: 1.0 },
  { level: 2,  xpRequired: 50,    title: "Ученик Роя",           emoji: "🐝", resonanceMult: 1.0 },
  { level: 3,  xpRequired: 150,   title: "Наблюдатель",          emoji: "👁", resonanceMult: 1.05 },
  { level: 4,  xpRequired: 350,   title: "Садовник Кристалла",   emoji: "🌿", resonanceMult: 1.05 },
  { level: 5,  xpRequired: 750,   title: "Хранитель",            emoji: "🛡", resonanceMult: 1.1 },
  { level: 6,  xpRequired: 1500,  title: "Резонатор",            emoji: "🎐", resonanceMult: 1.1 },
  { level: 7,  xpRequired: 3000,  title: "Оракул ритма",         emoji: "🔮", resonanceMult: 1.15 },
  { level: 8,  xpRequired: 6000,  title: "Архитектор Потоков",   emoji: "🌀", resonanceMult: 1.2 },
  { level: 9,  xpRequired: 12000, title: "Жрец Сингулярности",   emoji: "✨", resonanceMult: 1.25 },
  { level: 10, xpRequired: 25000, title: "Дитя Улья",            emoji: "👑", resonanceMult: 1.3 },
];

/** Префикс-ники для анонимной ленты (подбираются по стилю и пр.) */
const POOL_NAMES = [
  "Пчела", "Кристал", "Искра", "Резонанс", "Вихрь", "Осколок", "Оракул",
  "Садовник", "Трикстер", "Хранитель", "Зёрнышко", "Пульсар", "Эхо", "Фрактал",
  "Светлячок", "Мантра", "Нефрит", "Зенит", "Гекса", "Биение", "Синтез", "Траектория",
];

export function pseudoName(seed: string, isVeteran = false): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
  const idx = Math.abs(h) % POOL_NAMES.length;
  const num = 100 + (Math.abs(h) % 900);
  return `${POOL_NAMES[idx]}-${isVeteran ? "★" : ""}${num}`;
}

export interface LevelProgress {
  level: number;
  title: string;
  emoji: string;
  xpInLevel: number;
  xpForNext: number;
  progress: number;
  nextTitle: string;
}

export function getLevelProgress(user: {
  xp: number;
  level: number;
}): LevelProgress {
  const current = LEVELS.find((l) => l.level === user.level) ?? LEVELS[0];
  const next = LEVELS.find((l) => l.level === user.level + 1);
  const baseXp = current.xpRequired;
  const targetXp = next ? next.xpRequired : current.xpRequired * 2;
  const inLevel = user.xp - baseXp;
  const span = targetXp - baseXp;
  return {
    level: current.level,
    title: current.title,
    emoji: current.emoji,
    xpInLevel: Math.max(0, inLevel),
    xpForNext: span,
    progress: Math.min(1, Math.max(0, inLevel / span)),
    nextTitle: next?.title ?? current.title,
  };
}

/** Сколько XP дать за действие: зависит от того, насколько оно было «в ритме». */
export function xpForAction(params: {
  action: "feed" | "stabilize" | "sabotage";
  entropy: number;
  state: number;
  rewarded: boolean;
  safetyResetOnTick: boolean;
}) {
  let xp = 2; // база за любое действие
  // Резонанс: действие «в масть» с состоянием даёт больше опыта
  const inTune = {
    // Подкармливать лучше при низкой энтропии / гомеостазе
    feed: params.state === 0 || params.entropy < 0.3 ? 1 : 0,
    // Успокаивать — на высокой энтропии
    stabilize: params.entropy > 0.65 || params.state === 2 || params.state === 3 ? 2 : 0,
    // Шалить — в цветении есть азарт; в лихорадке уже опасно
    sabotage: params.state === 1 && params.entropy < 0.7 ? 1 : 0,
  }[params.action];
  xp += inTune;
  if (params.rewarded) xp += 5; // награда — значит угадал момент
  if (params.safetyResetOnTick) xp += 20; // оператор застал Катастрофический Сброс
  return xp;
}

/** Награды Flux за получение уровня — единовременный подарок (не P2W, заслуженное). */
export const LEVEL_UP_BONUS = 25;

/** Набор достижений (медленно расширяется). */
export interface AchievementDef {
  id: string;
  emoji: string;
  name: string;
  desc: string;
  xpReward?: number;
  fluxReward?: number;
  check: (ctx: {
    user: HiveUser;
    newState?: number;
    prevState?: number;
    entropy?: number;
    actionType?: string;
    rewarded?: boolean;
    safetyReset?: boolean;
    totalUsers?: number;
  }) => boolean;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: "first_touch",
    emoji: "🐝",
    name: "Первое касание",
    desc: "Ты впервые коснулся Улья.",
    xpReward: 5,
    check: (c) => (c.user.totalActions ?? 0) >= 1,
  },
  {
    id: "rhythm_sense",
    emoji: "🎯",
    name: "Чувство ритма",
    desc: "Получил первую награду за удачное действие.",
    xpReward: 10,
    check: (c) => (c.user.totalRewards ?? 0) >= 1,
  },
  {
    id: "gardener",
    emoji: "💛",
    name: "Садовник",
    desc: "Подкормил Улей 10 раз.",
    check: () => false, // проверяется через счётчик конкретных действий
  },
  {
    id: "guardian",
    emoji: "💙",
    name: "Хранитель",
    desc: "Успокоил Улей 10 раз на высокой энтропии.",
    check: () => false,
  },
  {
    id: "trickster",
    emoji: "🔥",
    name: "Трикстер",
    desc: "Пошалил 10 раз.",
    check: () => false,
  },
  {
    id: "conductor",
    emoji: "🎼",
    name: "Дирижёр",
    desc: "Получил все три типа наград.",
    check: () => false,
  },
  {
    id: "necrosis_survivor",
    emoji: "🖤",
    name: "Переживший Некроз",
    desc: "Застал и пережил Некроз Улья.",
    xpReward: 25,
    fluxReward: 20,
    check: (c) => c.prevState === 3 && c.newState === 0,
  },
  {
    id: "singularity",
    emoji: "⚪",
    name: "Свидетель Сингулярности",
    desc: "Улей вошёл в Сингулярность при тебе.",
    xpReward: 50,
    fluxReward: 50,
    check: (c) => c.newState === 4,
  },
  {
    id: "safety_valve",
    emoji: "⚠️",
    name: "Сброс",
    desc: "Застал Катастрофический Сброс Улья.",
    xpReward: 40,
    check: (c) => !!c.safetyReset,
  },
];

/** Сезон-1. */
export const CURRENT_SEASON = {
  number: 1,
  name: "Сезон Пробуждения",
  goal: "Общими усилиями довести Улей до Сингулярности",
  targetTicks: 120,
  bonus: "Каждый, кто коснётся Улья в этом сезоне, получает вечный бейдж «Первых»",
};
