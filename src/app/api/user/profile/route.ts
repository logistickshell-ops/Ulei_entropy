import { NextRequest, NextResponse } from "next/server";
import { desc, eq, gt, sql } from "drizzle-orm";
import { db } from "@/db";
import { actionLogs, feedEvents, hiveEvents, users } from "@/db/schema";
import { operatorTitle } from "@/lib/hive/config";
import { getLevelProgress } from "@/lib/hive/progression";
import { UID_COOKIE } from "@/lib/hive/user";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const uid = req.cookies.get(UID_COOKIE)?.value;
  if (!uid) {
    return NextResponse.json({ error: "no session" }, { status: 401 });
  }

  const user = (await db.select().from(users).where(eq(users.id, uid)).limit(1))[0];
  if (!user) {
    return NextResponse.json({ error: "user not found" }, { status: 404 });
  }

  // Статистика действий оператора
  const perAction = await db
    .select({
      actionType: actionLogs.actionType,
      count: sql<number>`count(*)::int`,
      spent: sql<number>`coalesce(sum(${actionLogs.fluxSpent}), 0)::int`,
      earned: sql<number>`coalesce(sum(${actionLogs.reward}), 0)::int`,
      rewarded: sql<number>`coalesce(sum(case when ${actionLogs.reward} > 0 then 1 else 0 end), 0)::int`,
    })
    .from(actionLogs)
    .where(eq(actionLogs.userId, uid))
    .groupBy(actionLogs.actionType);

  const counts = { feed: 0, stabilize: 0, sabotage: 0 };
  let totalSpent = 0;
  let totalEarned = 0;
  let totalRewarded = 0;
  let totalActions = 0;
  for (const row of perAction) {
    if (row.actionType in counts) {
      counts[row.actionType as keyof typeof counts] = row.count;
    }
    totalActions += row.count;
    totalSpent += row.spent;
    totalEarned += row.earned;
    totalRewarded += row.rewarded;
  }

  // Ранг
  const [{ higher }] = await db
    .select({ higher: sql<number>`count(*)::int` })
    .from(users)
    .where(gt(users.flux, user.flux));
  const [{ operators }] = await db
    .select({ operators: sql<number>`count(*)::int` })
    .from(users);

  const lastAction = (
    await db
      .select()
      .from(actionLogs)
      .where(eq(actionLogs.userId, uid))
      .orderBy(desc(actionLogs.id))
      .limit(1)
  )[0];

  const [{ globalActions }] = await db
    .select({ globalActions: sql<number>`count(*)::int` })
    .from(actionLogs);

  const [{ ticksWitnessed }] = await db
    .select({ ticksWitnessed: sql<number>`count(*)::int` })
    .from(hiveEvents)
    .where(gt(hiveEvents.createdAt, user.createdAt));

  const levelProgress = getLevelProgress(user);
  const title = operatorTitle(counts);
  const resonance =
    totalActions > 0
      ? Math.min(1, totalRewarded / Math.min(totalActions, 50))
      : 0;

  return NextResponse.json({
    operator: {
      id: user.id,
      shortId: user.id.slice(0, 8).toUpperCase(),
      isTelegram: user.id.startsWith("tg:"),
      flux: user.flux,
      xp: user.xp,
      level: user.level,
      createdAt: user.createdAt,
      lastSeenAt: user.lastSeenAt,
    },
    title,
    level: levelProgress,
    stats: {
      totalActions,
      counts,
      totalSpent,
      totalEarned,
      netFlux: totalEarned - totalSpent + (user.flux - 100),
      resonance,
      rank: higher + 1,
      operators,
      influenceShare: globalActions > 0 ? Math.round((totalActions / globalActions) * 1000) / 10 : 0,
      ticksWitnessed,
      lastActionAt: lastAction?.createdAt ?? null,
    },
  });
}
