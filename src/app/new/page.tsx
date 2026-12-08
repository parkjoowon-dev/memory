import { redirect } from "next/navigation";
import DeckEditor from "@/components/DeckEditor";
import { getUser } from "@/lib/supabase/server";

export default async function NewDeck() {
  if (!(await getUser())) redirect("/login?next=/new");
  return (
    <>
      <h1>새 세트 만들기</h1>
      <DeckEditor />
    </>
  );
}
