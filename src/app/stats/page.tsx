import { redirect } from "next/navigation";
import StatsClient from "./StatsClient";
import { getUser } from "@/lib/supabase/server";

export default async function StatsPage() {
  if (!(await getUser())) redirect("/login?next=/stats");
  return <StatsClient />;
}
