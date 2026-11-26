import { unstable_rethrow } from "next/navigation";
import { ZodError } from "zod";
import { AppError } from "./orders";

/** Wraps a route handler: AppError/ZodError -> JSON error with the right status. */
export async function handle(fn: () => Promise<Response> | Response): Promise<Response> {
  try {
    return await fn();
  } catch (e) {
    unstable_rethrow(e); // let Next.js internal signals (prerender bail-out etc.) through
    if (e instanceof AppError) return Response.json({ error: e.message }, { status: e.status });
    if (e instanceof ZodError) return Response.json({ error: e.issues[0]?.message ?? "Invalid input" }, { status: 400 });
    if (e instanceof SyntaxError) return Response.json({ error: "Invalid JSON body" }, { status: 400 });
    console.error("[seat-snacks] unexpected error", e);
    return Response.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}

export const noStore = { headers: { "Cache-Control": "no-store" } };
