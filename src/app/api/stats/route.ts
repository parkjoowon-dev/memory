import { getStats } from "@/lib/repo";
import { getUser, loginRequired } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getUser();
  if (!user) return loginRequired();
  return Response.json(await getStats(user.id));
}
