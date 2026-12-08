import { redirect } from "next/navigation";
import DeckEditor from "@/components/DeckEditor";
import { getUser } from "@/lib/supabase/server";

export default async function NewDeck({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const { c } = await searchParams;
  if (!(await getUser())) redirect(`/login?next=${encodeURIComponent(c ? `/new?c=${c}` : "/new")}`);
  return (
    <>
      <h1>새 세트 만들기</h1>
      <DeckEditor initialCategoryId={c ?? null} />
    </>
  );
}
