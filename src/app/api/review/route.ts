import { applyReview } from "@/lib/repo";
import { getUser, loginRequired } from "@/lib/supabase/server";

/** body = { events: [{ cardId, correct }] } — 오늘의 학습 결과 (여러 세트 섞임) */
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return loginRequired();
  const b = await req.json().catch(() => null);
  const events = Array.isArray(b?.events) ? b.events : [];
  const saved = await applyReview(user.id, events);
  return Response.json({ saved });
}
