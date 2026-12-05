import Link from "next/link";
import type { ReactNode } from "react";
import { Wordmark } from "@/components/brand/mark";
import { Footer } from "./footer";
import s from "./chrome.module.css";

/** The frame of every page that isn't the stage: the wordmark home, the content, the footer. */
export function Shell({ children }: { children: ReactNode }) {
  return (
    <div className={s.frame}>
      <header className={s.top}>
        <Wordmark className={s.word} markClassName={s.mark} />
        <Link href="/" className={s.back}>
          Back to the bell
        </Link>
      </header>
      <main className={s.page}>{children}</main>
      <Footer />
    </div>
  );
}
