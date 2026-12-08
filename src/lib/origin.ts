/**
 * 브라우저가 실제로 접속한 주소 (예: https://memory.lvup.kr).
 * Caddy 뒤 컨테이너에서는 request.url 이 http://localhost:3000 처럼 보이므로 프록시가 넘긴 헤더를 쓴다.
 */
export function publicOrigin(request: Request): string {
  const h = request.headers;
  const host = (h.get("x-forwarded-host") ?? h.get("host") ?? "").split(",")[0].trim();
  if (!host || !/^[a-z0-9.-]+(:\d+)?$/i.test(host)) return new URL(request.url).origin;
  const proto = (h.get("x-forwarded-proto") ?? new URL(request.url).protocol.replace(":", "")).split(",")[0].trim();
  return `${proto === "http" ? "http" : "https"}://${host}`;
}
