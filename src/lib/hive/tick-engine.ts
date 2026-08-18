import { eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import {
  achievements,
  actionLogs,
  communityInfluence,
  feedEvents,
  hiveEvents,
  hiveState,
  users,
} from "@/db/schema";
import {
  BASE_MATRIX,
  COMMUNITY_INFLUENCE_FACTOR,
  ENTROPY_DELTA,
  ENTROPY_GROWTH_RATE,
  SAFETY_CONSECUTIVE_TICKS,
  SAFETY_THRESHOLD,
  STATE_COLORS,
  TICK_INTERVAL_DEFAULT,
} from "./config";
import { broadcast } from "./bus";
import { makeSeededRandom, weightedChoice } from "./rng";

export interface VisualPacket {
  type: "tick";
  state: number;
  prevState: number;
  entropy: number;
  color: number[];
  pulseAmplitude: number;
  noiseIntensity: number;
  tick: number;
  seedHash: string;
  safetyReset: boolean;
  nextTickSec: number;
}

const TICK_INTERVAL_SEC = Math.max(
  15,
  Number(process.env.HIVE_TICK_INTERVAL_SEC ?? TICK_INTERVAL_DEFAULT),
);

async function ensureSingleton() {
  const row = (
    await db.select().from(hiveState).where(eq(hiveState.id, 1)).limit(1)
  )[0];
  if (!row) {
    await db
      .insert(hiveState)
      .values({
        id: 1,
        state: 0,
        entropy: 0.3,
        lastTick: 0,
        tickIntervalSec: TICK_INTERVAL_SEC,
        highEntropyTicks: 0,
      })
      .onConflictDoNothing();
  }
  const inf = (
    await db
      .select()
      .from(communityInfluence)
      .where(eq(communityInfluence.id, 1))
      .limit(1)
  )[0];
  if (!inf) {
    await db
      .insert(communityInfluence)
      .values({ id: 1, s0: 0, s1: 0, s2: 0, s3: 0, s4: 0 })
      .onConflictDoNothing();
  }
}

async function computeNextTick(): Promise<VisualPacket> {
  const [stateRow, inf] = await Promise.all([
    db
      .select()
      .from(hiveState)
      .where(eq(hiveState.id, 1))
      .limit(1)
      .then((r) => r[0]),
    db
      .select()
      .from(communityInfluence)
      .where(eq(communityInfluence.id, 1))
      .limit(1)
      .then((r) => r[0]),
  ]);
  if (!stateRow || !inf) throw new Error("hive singleton rows missing");

  const curState = stateRow.state;
  const entropy = stateRow.entropy;
  const tickId = stateRow.lastTick + 1;

  // Прозрачный seed тика: каждый тик доказуемо случаен (хэш публикуется всем).
  const { rng, seedHash } = makeSeededRandom();

  // Смешиваем базовую Марковскую матрицу с накопленным влиянием комьюнити.
  const influence = [inf.s0, inf.s1, inf.s2, inf.s3, inf.s4];
  const baseRow = BASE_MATRIX[curState] ?? BASE_MATRIX[0];
  const raw: number[] = [];
  let total = 0;
  for (let s = 0; s < 5; s++) {
    const p = Math.max(
      0.0001,
      (baseRow[s] ?? 0) + COMMUNITY_INFLUENCE_FACTOR * influence[s],
    );
    raw.push(p);
    total += p;
  }
  const probs = raw.map((p) => p / total);

  // Шум, зависящий от энтропии: хаос делает будущее непредсказуемее.
  const noiseLevel = entropy * 0.3;
  const noisy = probs.map((p) =>
    Math.max(0.0001, p + (rng() - 0.5) * 2 * noiseLevel),
  );
  const noisyTotal = noisy.reduce((a, b) => a + b, 0);
  const finalProbs = noisy.map((p) => p / noisyTotal);

  let newState = weightedChoice(rng, finalProbs);

  // Эволюция энтропии.
  let newEntropy = Math.min(
    1,
    Math.max(0, entropy + (ENTROPY_DELTA[newState] ?? 0) + ENTROPY_GROWTH_RATE),
  );

  // Safety valve: если комьюнити довело Улей до перегрева — Катастрофический Сброс.
  let highTicks = stateRow.highEntropyTicks;
  if (newEntropy > SAFETY_THRESHOLD) highTicks += 1;
  else highTicks = 0;

  let safetyReset = false;
  if (highTicks >= SAFETY_CONSECUTIVE_TICKS) {
    newState = 0;
    newEntropy = 0.5;
    highTicks = 0;
    safetyReset = true;
  }

  const color = STATE_COLORS[newState];
  const visual: VisualPacket = {
    type: "tick",
    state: newState,
    prevState: curState,
    entropy: newEntropy,
    color: [...color],
    pulseAmplitude: 0.02 + newEntropy * 0.05,
    noiseIntensity: newEntropy * 0.3,
    tick: tickId,
    seedHash,
    safetyReset,
    nextTickSec: TICK_INTERVAL_SEC,
  };

  const now = new Date();
  await db.transaction(async (tx) => {
    await tx
      .update(hiveState)
      .set({
        state: newState,
        entropy: newEntropy,
        lastTick: tickId,
        lastTickAt: now,
        highEntropyTicks: highTicks,
      })
      .where(eq(hiveState.id, 1));
    await tx
      .update(communityInfluence)
      .set({ s0: 0, s1: 0, s2: 0, s3: 0, s4: 0 })
      .where(eq(communityInfluence.id, 1));
    await tx.insert(hiveEvents).values({
      tick: tickId,
      prevState: curState,
      newState,
      entropy: newEntropy,
      seedHash,
      safetyReset,
    });
  });

  // «Свидетельские» достижения: все активные за последние 10 минут получают их на следующее действие.
  // Вместо немедленной раздачи мы просто фиксируем тик — applyProgression сам проверит условия
  // при следующем действии пользователя. Здесь же фиксируем событие в ленте.
  if (newState === 4 || safetyReset || (curState === 3 && newState === 0)) {
    const recentUsers = await db
      .selectDistinct({ id: actionLogs.userId })
      .from(actionLogs);
    console.log(
      `[hive:tick${tickId}] historical event (${newState}, reset=${safetyReset}), witnessed by ${recentUsers.length} operators`,
    );
  }

  broadcast(visual);
  return visual;
}

let tickInFlight: Promise<VisualPacket | null> | null = null;

/**
 * Ленивый тик: если интервал истёк — пересчитываем состояние и рассылаем пакет.
 * Вызывается из любого API-роута (state / stream), дедупликация в процессе.
 */
export function ensureTick(): Promise<VisualPacket | null> {
  if (!tickInFlight) {
    tickInFlight = (async () => {
      try {
        await ensureSingleton();
        const row = (
          await db.select().from(hiveState).where(eq(hiveState.id, 1)).limit(1)
        )[0];
        if (!row) return null;
        const elapsedMs = Date.now() - new Date(row.lastTickAt).getTime();
        if (elapsedMs >= TICK_INTERVAL_SEC * 1000) {
          return await computeNextTick();
        }
        return null;
      } catch (err) {
        console.error("hive tick failed", err);
        return null;
      } finally {
        tickInFlight = null;
      }
    })();
  }
  return tickInFlight;
}

export async function getLatestStateRow() {
  await ensureSingleton();
  const row = (
    await db.select().from(hiveState).where(eq(hiveState.id, 1)).limit(1)
  )[0];
  if (!row) throw new Error("hive state missing");
  return row;
}

export { TICK_INTERVAL_SEC };
