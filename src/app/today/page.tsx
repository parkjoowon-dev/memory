import { redirect } from "next/navigation";
import { Suspense } from "react";
import TodayClient from "./TodayClient";
import { getUser } from "@/lib/supabase/server";

export default async function TodayPage({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const { c } = await searchParams;
  if (!(await getUser())) redirect(`/login?next=${encodeURIComponent(c ? `/today?c=${c}` : "/today")}`);
  return (
    <Suspense>
      <TodayClient />
    </Suspense>
  );
}
