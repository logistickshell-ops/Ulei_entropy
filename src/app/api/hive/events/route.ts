import { NextResponse } from "next/server";
import { desc } from "drizzle-orm";
import { db } from "@/db";
import { actionLogs } from "@/db/schema";

export const dynamic = "force-dynamic";

export async function GET() {
  const logs = await db
    .select()
    .from(actionLogs)
    .orderBy(desc(actionLogs.id))
    .limit(25);
  return NextResponse.json({ logs });
}
