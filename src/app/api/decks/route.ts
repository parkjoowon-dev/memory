import { createDeck, listMyDecks, listPublicDecks } from "@/lib/repo";
import { getUser, loginRequired } from "@/lib/supabase/server";
import type { DeckInput } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getUser();
  const [mine, pub] = await Promise.all([user ? listMyDecks(user.id) : [], listPublicDecks(user?.id ?? null)]);
  return Response.json({ mine, public: pub });
}

export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return loginRequired();
  const body = (await req.json().catch(() => null)) as DeckInput | null;
  if (!body || !Array.isArray(body.cards)) return Response.json({ error: "잘못된 요청입니다." }, { status: 400 });
  const id = await createDeck(user.id, body);
  return Response.json({ id }, { status: 201 });
}
