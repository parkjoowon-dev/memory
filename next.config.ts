import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Vercel 은 자체 방식으로 빌드한다. 그 밖(직접 서버)에서는 standalone
  output: process.env.VERCEL ? undefined : "standalone",
  serverExternalPackages: ["postgres"],
  // next/image 최적화(sharp, 네이티브 모듈)를 쓰지 않는다 → 데스크(arm64)에서 빌드해 서버(x86_64)로 보낼 수 있다
  images: { unoptimized: true },
};

export default nextConfig;
