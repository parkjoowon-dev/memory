"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

/** 머리글의 "+ 새 세트" — 내 세트에서 폴더를 보고 있으면 그 폴더로 만든다 */
export default function NewDeckLink() {
  const path = usePathname();
  const c = useSearchParams().get("c");
  const href = path === "/" && c ? `/new?c=${c}` : "/new";
  return <Link href={href} className="btn small primary">+ 새 세트</Link>;
}
