import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { communityInfluence, hiveEvents } from "@/db/schema";
import { STATE_COLORS } from "./config";
import { ensureTick, getLatestStateRow, TICK_INTERVAL_SEC } from "./tick-engine";

export interface PublicState {
  state: number;
  prevState: number;
  entropy: number;
  lastTick: number;
  nextTickSec: number;
  tickIntervalSec: number;
  color: number[];
  pulseAmplitude: number;
  noiseIntensity: number;
  seedHash: string;
  safetyReset: boolean;
  highEntropyTicks: number;
  influence: number[];
}

export async function getPublicState(): Promise<PublicState> {
  await ensureTick();
  const row = await getLatestStateRow();
  const inf = (
    await db
      .select()
      .from(communityInfluence)
      .where(eq(communityInfluence.id, 1))
      .limit(1)
  )[0];
  const lastEvent = (
    await db.select().from(hiveEvents).orderBy(desc(hiveEvents.id)).limit(1)
  )[0];
  const elapsedSec = Math.floor(
    (Date.now() - new Date(row.lastTickAt).getTime()) / 1000,
  );
  const nextTickSec = Math.max(0, TICK_INTERVAL_SEC - elapsedSec);
  return {
    state: row.state,
    prevState: lastEvent?.prevState ?? row.state,
    entropy: row.entropy,
    lastTick: row.lastTick,
    nextTickSec,
    tickIntervalSec: TICK_INTERVAL_SEC,
    color: [...STATE_COLORS[row.state]],
    pulseAmplitude: 0.02 + row.entropy * 0.05,
    noiseIntensity: row.entropy * 0.3,
    seedHash: lastEvent?.seedHash ?? "genesis",
    safetyReset: lastEvent?.safetyReset ?? false,
    highEntropyTicks: row.highEntropyTicks,
    influence: inf ? [inf.s0, inf.s1, inf.s2, inf.s3, inf.s4] : [0, 0, 0, 0, 0],
  };
}
