import { NextResponse } from "next/server";
import { getPublicState } from "@/lib/hive/state";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const state = await getPublicState();
    return NextResponse.json(state);
  } catch (err) {
    console.error("hive/state error", err);
    return NextResponse.json({ error: "hive state unavailable" }, { status: 500 });
  }
}
