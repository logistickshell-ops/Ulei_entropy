import { NextResponse } from "next/server";
import { db } from "@/db";
import { feedEvents } from "@/db/schema";
import { desc } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET() {
  const rows = await db
    .select()
    .from(feedEvents)
    .orderBy(desc(feedEvents.id))
    .limit(60);
  return NextResponse.json({
    events: rows
      .map((r) => ({
        id: r.id,
        tick: r.tick,
        action: r.actionType,
        pseudo: r.pseudoName ?? "Оператор",
        emoji: r.titleEmoji,
        reward: r.reward,
        flux: r.fluxSpent,
        at: r.createdAt,
      }))
      .reverse(),
  });
}
