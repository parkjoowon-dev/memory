import { deleteDeck, getDeck, updateDeck } from "@/lib/repo";
import { getUser, loginRequired } from "@/lib/supabase/server";
import type { DeckInput } from "@/lib/types";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const { id } = await params;
  const user = await getUser();
  const deck = await getDeck(id, user?.id ?? null);
  if (!deck) return Response.json({ error: "세트를 찾을 수 없습니다." }, { status: 404 });
  return Response.json(deck);
}

export async function PUT(req: Request, { params }: Ctx) {
  const { id } = await params;
  const user = await getUser();
  if (!user) return loginRequired();
  const body = (await req.json().catch(() => null)) as DeckInput | null;
  if (!body || !Array.isArray(body.cards)) return Response.json({ error: "잘못된 요청입니다." }, { status: 400 });
  const ok = await updateDeck(user.id, id, body);
  return ok ? Response.json({ ok }) : Response.json({ error: "내 세트만 고칠 수 있습니다." }, { status: 403 });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const { id } = await params;
  const user = await getUser();
  if (!user) return loginRequired();
  const ok = await deleteDeck(user.id, id);
  return ok ? new Response(null, { status: 204 }) : Response.json({ error: "내 세트만 지울 수 있습니다." }, { status: 403 });
}
