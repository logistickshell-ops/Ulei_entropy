import {
  boolean,
  doublePrecision,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  bigint,
} from "drizzle-orm/pg-core";

// Single-row hive state (id = 1)
export const hiveState = pgTable("hive_state", {
  id: integer("id").primaryKey().default(1),
  state: integer("state").notNull().default(0), // 0..4
  entropy: doublePrecision("entropy").notNull().default(0.3),
  lastTick: integer("last_tick").notNull().default(0),
  lastTickAt: timestamp("last_tick_at", { withTimezone: true }).notNull().defaultNow(),
  tickIntervalSec: integer("tick_interval_sec").notNull().default(45),
  highEntropyTicks: integer("high_entropy_ticks").notNull().default(0),
});

// Community influence accumulator (single row, reset each tick)
export const communityInfluence = pgTable("community_influence", {
  id: integer("id").primaryKey().default(1),
  s0: doublePrecision("s0").notNull().default(0),
  s1: doublePrecision("s1").notNull().default(0),
  s2: doublePrecision("s2").notNull().default(0),
  s3: doublePrecision("s3").notNull().default(0),
  s4: doublePrecision("s4").notNull().default(0),
});

// Anonymous players + Telegram-authenticated operators
export const users = pgTable("hive_users", {
  id: text("id").primaryKey(),
  flux: integer("flux").notNull().default(100),
  xp: integer("xp").notNull().default(0),
  level: integer("level").notNull().default(1),
  resonance: doublePrecision("resonance").notNull().default(0),
  totalActions: integer("total_actions").notNull().default(0),
  totalRewards: integer("total_rewards").notNull().default(0),
  totalEarned: integer("total_earned").notNull().default(0),
  totalSpent: integer("total_spent").notNull().default(0),
  // Настройки
  reducedMotion: boolean("reduced_motion").notNull().default(false),
  soundEnabled: boolean("sound_enabled").notNull().default(false),
  // Косметика
  auraId: text("aura_id").default("default"),
  particlesId: text("particles_id").default("default"),
  titleEmoji: text("title_emoji"),
  titleName: text("title_name"),
  // Telegram binding
  tgId: text("tg_id"), // telegram user id as string, unique if set
  tgUsername: text("tg_username"),
  tgFirstName: text("tg_first_name"),
  tgLastName: text("tg_last_name"),
  tgPhotoUrl: text("tg_photo_url"),
  tgIsPremium: boolean("tg_is_premium").default(false),
  tgAuthDate: timestamp("tg_auth_date", { withTimezone: true }),
  // Кулдауны
  feedAt: timestamp("feed_at", { withTimezone: true }),
  stabilizeAt: timestamp("stabilize_at", { withTimezone: true }),
  sabotageAt: timestamp("sabotage_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
});

// Every action -> community memory
export const actionLogs = pgTable("action_logs", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull(),
  actionType: text("action_type").notNull(),
  fluxSpent: integer("flux_spent").notNull(),
  reward: integer("reward").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Every tick -> prophecy record
export const hiveEvents = pgTable("hive_events", {
  id: serial("id").primaryKey(),
  tick: integer("tick").notNull(),
  prevState: integer("prev_state").notNull(),
  newState: integer("new_state").notNull(),
  entropy: doublePrecision("entropy").notNull(),
  seedHash: text("seed_hash").notNull(),
  safetyReset: boolean("safety_reset").notNull().default(false),
  season: integer("season").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Сезонные события (баннер в шапке)
export const seasons = pgTable("seasons", {
  id: serial("id").primaryKey(),
  number: integer("number").notNull(),
  name: text("name").notNull(),
  goal: text("goal").notNull(),
  goalCurrent: integer("goal_current").notNull().default(0),
  goalTarget: integer("goal_target").notNull(),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
  active: boolean("active").notNull().default(true),
});

// Достижения операторов
export const achievements = pgTable("achievements", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  unlockedAt: timestamp("unlocked_at", { withTimezone: true }).notNull().defaultNow(),
});

// Лента общих действий всех операторов (последние 60)
export const feedEvents = pgTable("feed_events", {
  id: serial("id").primaryKey(),
  tick: integer("tick"),
  actionType: text("action_type").notNull(),
  userId: text("user_id"),
  fluxSpent: integer("flux_spent").notNull().default(0),
  reward: integer("reward").notNull().default(0),
  pseudoName: text("pseudo_name"),
  titleEmoji: text("title_emoji"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type HiveState = typeof hiveState.$inferSelect;
export type CommunityInfluence = typeof communityInfluence.$inferSelect;
export type HiveUser = typeof users.$inferSelect;
export type ActionLog = typeof actionLogs.$inferSelect;
export type HiveEvent = typeof hiveEvents.$inferSelect;
