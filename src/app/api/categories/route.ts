import { createCategory, listCategories } from "@/lib/repo";
import { getUser, loginRequired } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getUser();
  if (!user) return loginRequired();
  return Response.json({ categories: await listCategories(user.id) });
}

/** body = { name, parentId? } */
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return loginRequired();
  const b = await req.json().catch(() => null);
  try {
    const c = await createCategory(user.id, String(b?.name ?? ""), typeof b?.parentId === "string" ? b.parentId : null);
    return Response.json(c, { status: 201 });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "만들기 실패" }, { status: 400 });
  }
}
