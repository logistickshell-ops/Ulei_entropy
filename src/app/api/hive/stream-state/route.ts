import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { actionLogs, hiveState } from "@/db/schema";
import { desc, eq } from "drizzle-orm";
import { getPublicState } from "@/lib/hive/state";

export const dynamic = "force-dynamic";

/**
 * Отдаёт полный снимок: текущее состояние + последние N действий (для воссоздания частиц
 * на клиенте в момент подключения).
 */
export async function GET(req: NextRequest) {
  const since = Number(req.nextUrl.searchParams.get("since") ?? "0") || 0;

  const [state, recent] = await Promise.all([
    getPublicState(),
    db
      .select()
      .from(actionLogs)
      .orderBy(desc(actionLogs.id))
      .limit(40),
    db.select().from(hiveState).where(eq(hiveState.id, 1)).limit(1),
  ]);

  // Детерминированно вычисляем углы для частиц «по id», чтобы все клиенты видели одинаково.
  const particles = recent
    .filter((r) => Number(r.id) > since)
    .map((r) => {
      const seed = Number(r.id) * 2654435761; // Knuth hash
      const theta = ((seed >>> 0) / 0xffffffff) * Math.PI * 2;
      const phi = Math.acos(2 * (((seed >>> 16) & 0xffff) / 0xffff) - 1);
      return {
        id: Number(r.id),
        action: r.actionType,
        at: r.createdAt,
        reward: r.reward,
        flux: r.fluxSpent,
        theta,
        phi,
      };
    });

  return NextResponse.json({ state, particles });
}
