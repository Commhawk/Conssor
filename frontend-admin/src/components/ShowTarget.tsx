"use client";

import { Fragment, useEffect } from "react";
import { useSearchParams } from "next/navigation";

/** Scrolls to the row or card named by ?show=<id> and highlights it. The key resets page filters that could hide it. */
export default function ShowTarget({ children }: { children: React.ReactNode }) {
  const id = useSearchParams().get("show");

  useEffect(() => {
    const target = id && document.getElementById(id);
    if (!target) return;
    target.setAttribute("data-shown", "");
    target.scrollIntoView({ block: "center" });
    return () => target.removeAttribute("data-shown");
  }, [id]);

  return <Fragment key={id}>{children}</Fragment>;
}
