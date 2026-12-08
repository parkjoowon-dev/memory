import { addResult, listResults } from "@/lib/repo";
import { getUser, loginRequired } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: Request, { params }: Ctx) {
  const { id } = await params;
  const user = await getUser();
  if (!user) return Response.json({ results: [] });
  return Response.json({ results: await listResults(user.id, id, "exam") });
}

export async function POST(req: Request, { params }: Ctx) {
  const { id } = await params;
  const user = await getUser();
  if (!user) return loginRequired();
  const b = await req.json().catch(() => null);
  if (b?.kind !== "exam") return Response.json({ error: "잘못된 요청입니다." }, { status: 400 });
  try {
    await addResult(user.id, id, b);
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "저장 실패" }, { status: 404 });
  }
  return Response.json({ ok: true });
}
