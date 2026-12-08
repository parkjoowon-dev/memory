import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";

// AI는 사진 속 글자를 텍스트로 옮기는 데만 쓴다 (OCR).
// 카드로 나누기·제목 짓기·답 채우기는 하지 않는다.
const OcrResult = z.object({
  lines: z.array(z.string()).describe("사진 속 글을 위에서 아래로, 한 항목에 한 줄씩"),
  note: z.string().describe("읽지 못한 부분(흐림, 잘림)이 있으면 짧게. 없으면 빈 문자열"),
});

export type OcrResult = z.infer<typeof OcrResult>;

const SYSTEM = `너는 사진 속 글자를 텍스트로 옮겨 적는 OCR 도구다.
- 사진에 적힌 글을 위에서 아래로, 보이는 그대로 옮긴다. 고치거나, 번역하거나, 요약하거나, 없는 내용을 채우지 않는다.
- 한 항목(한 줄, 또는 표의 한 행)을 한 줄로 쓴다.
- 표나 두 칸으로 나뉜 목록처럼 같은 행에 칸이 나뉘어 있으면 칸 사이를 " - " 로 이어 한 줄로 쓴다.
- 쪽 번호, 머리글 장식처럼 내용이 아닌 것은 빼도 된다.
- 읽을 수 없는 글자는 지어내지 말고 note 에 적는다.`;

let client: Anthropic | null = null; // ANTHROPIC_API_KEY, 처음 쓸 때 만든다

export type ImageMediaType = "image/jpeg" | "image/png" | "image/webp" | "image/gif";

export async function extractTextFromImages(images: { base64: string; mediaType: ImageMediaType }[]): Promise<OcrResult> {
  client ??= new Anthropic();
  const response = await client.beta.messages.parse({
    model: "claude-opus-5-5",
    max_tokens: 16000,
    // 정책 분류기가 거절하면 서버가 다른 모델로 다시 시도한다.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: SYSTEM,
    output_config: { effort: "low", format: betaZodOutputFormat(OcrResult) },
    messages: [
      {
        role: "user",
        content: [
          ...images.map((img) => ({
            type: "image" as const,
            source: { type: "base64" as const, media_type: img.mediaType, data: img.base64 },
          })),
          { type: "text", text: images.length > 1 ? `사진 ${images.length}장의 글을 순서대로 이어서 옮겨 줘.` : "이 사진의 글을 옮겨 줘." },
        ],
      },
    ],
  });

  if (response.stop_reason === "refusal") {
    throw new Error("AI가 이 사진의 처리를 거절했습니다. 다른 사진으로 시도해 주세요.");
  }
  if (response.stop_reason === "max_tokens") {
    throw new Error("글이 너무 많아 끝까지 읽지 못했습니다. 사진을 나눠서 올려 주세요.");
  }
  const parsed = response.parsed_output;
  if (!parsed) throw new Error("AI 응답을 해석하지 못했습니다. 다시 시도해 주세요.");
  return parsed;
}
