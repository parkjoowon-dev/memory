import { notFound } from "next/navigation";
import { DeckProvider } from "@/components/DeckProvider";
import DeckTabs from "@/components/DeckTabs";
import { getDeck } from "@/lib/repo";
import { getUser } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function DeckLayout({ params, children }: { params: Promise<{ id: string }>; children: React.ReactNode }) {
  const { id } = await params;
  const user = await getUser();
  const deck = await getDeck(id, user?.id ?? null);
  if (!deck) notFound();
  return (
    <DeckProvider key={deck.updatedAt} initial={deck} loggedIn={!!user}>
      <DeckTabs />
      {children}
    </DeckProvider>
  );
}
