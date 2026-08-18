import { NextResponse } from "next/server";
import { desc, gte } from "drizzle-orm";
import { db } from "@/db";
import { actionLogs, hiveEvents } from "@/db/schema";

export const dynamic = "force-dynamic";

export async function GET() {
  const events = await db
    .select()
    .from(hiveEvents)
    .orderBy(desc(hiveEvents.id))
    .limit(40);
  const since = new Date(Date.now() - 10 * 60 * 1000);
  const logs = await db
    .select()
    .from(actionLogs)
    .where(gte(actionLogs.createdAt, since));
  const counts: Record<string, number> = {};
  for (const l of logs) {
    counts[l.actionType] = (counts[l.actionType] ?? 0) + 1;
  }
  return NextResponse.json({
    events,
    actionCounts: counts,
    totalRecent: logs.length,
  });
}
