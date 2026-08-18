import { NextRequest } from "next/server";
import { subscribe } from "@/lib/hive/bus";
import { ensureTick } from "@/lib/hive/tick-engine";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const encoder = new TextEncoder();
  let ping: ReturnType<typeof setInterval> | undefined;

  const stream = new ReadableStream({
    start(controller) {
      const send = (data: unknown) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
        } catch {
          // stream closed
        }
      };
      const unsubscribe = subscribe(send);

      // Гарантируем, что при подключении клиент сразу получает свежий тик.
      ensureTick()
        .then((p) => {
          if (p) send(p);
        })
        .catch(() => {});

      ping = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(": ping\n\n"));
        } catch {
          // stream closed
        }
      }, 20000);

      req.signal.addEventListener("abort", () => {
        unsubscribe();
        if (ping) clearInterval(ping);
      });
    },
    cancel() {
      if (ping) clearInterval(ping);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
