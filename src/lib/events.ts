import { EventEmitter } from "node:events";
import type { OrderStatus } from "@/db/schema";

/**
 * In-process pub/sub that powers the live (SSE) updates.
 * Works for a single server instance. For multiple instances swap this for
 * Redis pub/sub (or Postgres LISTEN/NOTIFY) — the publish/subscribe API stays the same.
 */
export type OrderEvent = {
  type: "order.created" | "order.updated";
  orderId: string;
  theaterId: string;
  number: number;
  seat: string;
  status: OrderStatus;
  previousStatus?: OrderStatus;
  at: number;
};

const g = globalThis as unknown as { __seatSnacksBus?: EventEmitter };
const bus = g.__seatSnacksBus ?? (g.__seatSnacksBus = new EventEmitter().setMaxListeners(0));

export const channels = {
  theater: (theaterId: string) => `theater:${theaterId}`,
  order: (orderId: string) => `order:${orderId}`,
};

export function publishOrderEvent(e: OrderEvent) {
  bus.emit(channels.theater(e.theaterId), e);
  bus.emit(channels.order(e.orderId), e);
}

export function subscribe(channel: string, fn: (e: OrderEvent) => void): () => void {
  bus.on(channel, fn);
  return () => bus.off(channel, fn);
}

/** Build a Server-Sent Events response that forwards one channel to the browser. */
export function sseResponse(channel: string, signal: AbortSignal): Response {
  const encoder = new TextEncoder();
  let cleanup = () => {};
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (event: string, data: unknown) => {
        try {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        } catch {
          cleanup();
        }
      };
      send("ready", { at: Date.now() });
      const unsubscribe = subscribe(channel, (e) => send("order", e));
      const heartbeat = setInterval(() => send("ping", Date.now()), 20_000);
      cleanup = () => {
        clearInterval(heartbeat);
        unsubscribe();
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      };
      signal.addEventListener("abort", () => cleanup());
    },
    cancel() {
      cleanup();
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
