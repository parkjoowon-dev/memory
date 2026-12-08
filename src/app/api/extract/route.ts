import Anthropic from "@anthropic-ai/sdk";
import { extractTextFromImages, type ImageMediaType } from "@/lib/extract";
import { refundAiQuota, takeAiQuota } from "@/lib/repo";
import { getUser, loginRequired } from "@/lib/supabase/server";

export const maxDuration = 60;

const TYPES: ImageMediaType[] = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MAX_BYTES = 5 * 1024 * 1024; // Claude 이미지 한 장 한도
const MAX_IMAGES = 5;
const DAILY = Number(process.env.AI_DAILY_LIMIT) || 20;

/** 사진 → 텍스트(OCR). multipart: image(File, 여러 개) */
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return loginRequired();
  if (!process.env.ANTHROPIC_API_KEY) {
    return Response.json({ error: "서버에 ANTHROPIC_API_KEY가 설정되지 않았습니다." }, { status: 500 });
  }
  const form = await req.formData();
  const files = form.getAll("image").filter((f): f is File => f instanceof File);
  if (!files.length) return Response.json({ error: "사진이 없습니다." }, { status: 400 });
  if (files.length > MAX_IMAGES) return Response.json({ error: `사진은 한 번에 ${MAX_IMAGES}장까지입니다.` }, { status: 400 });
  for (const f of files) {
    if (!TYPES.includes(f.type as ImageMediaType)) return Response.json({ error: "JPG·PNG·WEBP·GIF 사진만 됩니다." }, { status: 400 });
    if (f.size > MAX_BYTES) return Response.json({ error: "사진이 너무 큽니다(장당 5MB 이하)." }, { status: 413 });
  }

  const quota = await takeAiQuota(user.id, DAILY);
  if (!quota.ok) {
    return Response.json({ error: `오늘 AI 사용 횟수(${DAILY}회)를 다 썼습니다. 내일 다시 시도해 주세요.` }, { status: 429 });
  }

  try {
    const images = await Promise.all(
      files.map(async (f) => ({
        base64: Buffer.from(await f.arrayBuffer()).toString("base64"),
        mediaType: f.type as ImageMediaType,
      })),
    );
    const result = await extractTextFromImages(images);
    return Response.json({ ...result, remaining: DAILY - quota.used });
  } catch (e) {
    await refundAiQuota(user.id).catch(() => {});
    if (e instanceof Anthropic.RateLimitError) {
      return Response.json({ error: "AI 사용량이 많습니다. 잠시 뒤 다시 시도해 주세요." }, { status: 429 });
    }
    if (e instanceof Anthropic.AuthenticationError) {
      return Response.json({ error: "서버의 AI 키가 올바르지 않습니다." }, { status: 500 });
    }
    if (e instanceof Anthropic.APIError) {
      console.error("extract api error", e.status, e.message);
      return Response.json({ error: `AI 호출 실패 (${e.status ?? "연결"})` }, { status: 502 });
    }
    return Response.json({ error: e instanceof Error ? e.message : "알 수 없는 오류" }, { status: 500 });
  }
}
