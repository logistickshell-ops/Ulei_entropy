import { desc, eq } from "drizzle-orm";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Tx = any;
import { db } from "@/db";
import { achievements, users } from "@/db/schema";
import type { HiveUser } from "@/db/schema";
import {
  ACHIEVEMENTS,
  LEVEL_UP_BONUS,
  getLevelProgress,
  pseudoName,
  xpForAction,
} from "./progression";
import type { ActionKey } from "./config";

export interface ProgressionResult {
  xpGained: number;
  leveledUp: boolean;
  newLevel: number;
  levelBonus: number;
  newAchievements: { id: string; emoji: string; name: string }[];
  resonance: number;
  pseudoName: string;
  newFlux: number;
  newXp: number;
  totalActions: number;
  totalRewards: number;
  totalEarned: number;
  totalSpent: number;
}

/**
 * @param tx принимает уже открытую транзакцию от вызывающего, чтобы избежать вложенных lock'ов.
 */
export async function applyProgressionInTx(
  tx: Tx,
  userId: string,
  user: HiveUser,
  params: {
    action: ActionKey;
    fluxSpent: number;
    reward: number;
    state: number;
    entropy: number;
    safetyReset: boolean;
    prevState: number;
    newState: number;
  },
): Promise<ProgressionResult> {
  const xp = xpForAction({
    action: params.action,
    entropy: params.entropy,
    state: params.state,
    rewarded: params.reward > 0,
    safetyResetOnTick: params.safetyReset,
  });

  const newTotalActions = user.totalActions + 1;
  const newTotalRewards = user.totalRewards + (params.reward > 0 ? 1 : 0);
  const newTotalEarned = user.totalEarned + params.reward;
  const newTotalSpent = user.totalSpent + params.fluxSpent;

  const before = getLevelProgress(user);
  const afterXp = user.xp + xp;
  const simUser = { ...user, xp: afterXp } as HiveUser;
  const after = getLevelProgress(simUser);
  const leveledUp = after.level > before.level;
  const levelBonus = leveledUp ? LEVEL_UP_BONUS : 0;
  const newFlux = user.flux - params.fluxSpent + params.reward + levelBonus;
  const resonance = Math.min(1, newTotalRewards / Math.min(newTotalActions, 50));

  await tx
    .update(users)
    .set({
      xp: afterXp,
      level: after.level,
      totalActions: newTotalActions,
      totalRewards: newTotalRewards,
      totalEarned: newTotalEarned,
      totalSpent: newTotalSpent,
      resonance,
      flux: newFlux,
      lastSeenAt: new Date(),
    })
    .where(eq(users.id, userId));

  // Достижения
  const already = new Set<string>(
    (
      await tx
        .select({ id: achievements.id })
        .from(achievements)
        .where(eq(achievements.userId, userId))
    ).map((r: { id: string }) => r.id.split(":").pop() ?? r.id),
  );

  const ctx = {
    user: {
      ...user,
      xp: afterXp,
      level: after.level,
      totalActions: newTotalActions,
      totalRewards: newTotalRewards,
    } as HiveUser,
    actionType: params.action,
    rewarded: params.reward > 0,
    safetyReset: params.safetyReset,
    prevState: params.prevState,
    newState: params.newState,
    entropy: params.entropy,
  };

  const newAchievements: { id: string; emoji: string; name: string }[] = [];
  for (const a of ACHIEVEMENTS) {
    const shortId = a.id;
    if (already.has(shortId)) continue;
    if (!a.check(ctx)) continue;
    await tx.insert(achievements).values({ id: `${userId}:${shortId}`, userId });
    newAchievements.push({ id: shortId, emoji: a.emoji, name: a.name });
  }

  return {
    xpGained: xp,
    leveledUp,
    newLevel: after.level,
    levelBonus,
    newAchievements,
    resonance,
    pseudoName: pseudoName(userId, after.level >= 5),
    newFlux,
    newXp: afterXp,
    totalActions: newTotalActions,
    totalRewards: newTotalRewards,
    totalEarned: newTotalEarned,
    totalSpent: newTotalSpent,
  };
}

export async function getUnlockedAchievements(userId: string) {
  const rows = await db
    .select({ id: achievements.id, unlockedAt: achievements.unlockedAt })
    .from(achievements)
    .where(eq(achievements.userId, userId))
    .orderBy(desc(achievements.unlockedAt));
  return rows.map((r) => {
    const shortId = r.id.split(":").pop() ?? r.id;
    const def = ACHIEVEMENTS.find((a) => a.id === shortId);
    return {
      id: r.id,
      emoji: def?.emoji ?? "🏅",
      name: def?.name ?? shortId,
      unlockedAt: r.unlockedAt,
    };
  });
}
