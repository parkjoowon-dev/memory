import { applyProgress } from "@/lib/repo";
import { getUser, loginRequired } from "@/lib/supabase/server";
import type { ProgressEvent } from "@/lib/types";

type Ctx = { params: Promise<{ id: string }> };

const valid = (e: unknown): e is ProgressEvent => {
  const x = e as ProgressEvent;
  if (!x || typeof x.cardId !== "string") return false;
  return (
    (x.type === "known" && typeof x.value === "boolean") ||
    (x.type === "answer" && typeof x.correct === "boolean") ||
    x.type === "clear"
  );
};

/** body = { events: ProgressEvent[] } */
export async function POST(req: Request, { params }: Ctx) {
  const { id } = await params;
  const user = await getUser();
  if (!user) return loginRequired();
  const body = await req.json().catch(() => null);
  const events = Array.isArray(body?.events) ? body.events.filter(valid) : [];
  try {
    await applyProgress(user.id, id, events);
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "저장 실패" }, { status: 404 });
  }
  return Response.json({ ok: true });
}
