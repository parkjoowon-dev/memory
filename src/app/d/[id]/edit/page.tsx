import { notFound, redirect } from "next/navigation";
import DeckEditor from "@/components/DeckEditor";
import { getDeck } from "@/lib/repo";
import { getUser } from "@/lib/supabase/server";

export default async function EditDeck({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getUser();
  if (!user) redirect(`/login?next=/d/${id}/edit`);
  const deck = await getDeck(id, user.id);
  if (!deck || !deck.isOwner) notFound();
  return (
    <>
      <h2 style={{ marginTop: 0 }}>세트 편집</h2>
      <DeckEditor initial={deck} />
    </>
  );
}
