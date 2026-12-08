import { deleteCategory, renameCategory } from "@/lib/repo";
import { getUser, loginRequired } from "@/lib/supabase/server";

type Ctx = { params: Promise<{ id: string }> };

/** body = { name } */
export async function PATCH(req: Request, { params }: Ctx) {
  const { id } = await params;
  const user = await getUser();
  if (!user) return loginRequired();
  const b = await req.json().catch(() => null);
  try {
    const ok = await renameCategory(user.id, id, String(b?.name ?? ""));
    return ok ? Response.json({ ok }) : Response.json({ error: "폴더를 찾을 수 없어요." }, { status: 404 });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "바꾸기 실패" }, { status: 400 });
  }
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const { id } = await params;
  const user = await getUser();
  if (!user) return loginRequired();
  const ok = await deleteCategory(user.id, id);
  return ok ? new Response(null, { status: 204 }) : Response.json({ error: "폴더를 찾을 수 없어요." }, { status: 404 });
}
