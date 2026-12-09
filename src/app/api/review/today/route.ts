import { getToday } from "@/lib/repo";
import { getUser, loginRequired } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** ?c=폴더id(선택) &new=새 카드 수(기본 10) */
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return loginRequired();
  const q = new URL(req.url).searchParams;
  const newLimit = q.get("new") != null ? Number(q.get("new")) : 10;
  return Response.json(await getToday(user.id, { categoryId: q.get("c"), newLimit: Number.isFinite(newLimit) ? newLimit : 10 }));
}
