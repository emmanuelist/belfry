import Link from "next/link";
import { BELFRY_REALM, gnowebUrl } from "@core/onyx";
import { Wordmark } from "@/components/brand/mark";
import site from "@/lib/site.json";
import s from "./chrome.module.css";

export function Footer() {
  return (
    <footer className={s.footer}>
      <div className={s.footBrand}>
        <Wordmark className={s.word} markClassName={s.mark} />
        <p>Watches Gno.land realm pages and sends you the lines that changed. Runs on the onyx-1 testnet.</p>
      </div>
      <nav aria-label="Belfry" className={s.footNav}>
        <Link href="/watches">Your watches</Link>
        <a href={gnowebUrl(BELFRY_REALM)} target="_blank" rel="noopener noreferrer">
          The Belfry realm
        </a>
        <a href={`https://t.me/${site.bot}`} target="_blank" rel="noopener noreferrer">
          Telegram bot
        </a>
        <a href="https://github.com/emmanuelist/belfry" target="_blank" rel="noopener noreferrer">
          Source
        </a>
        <Link href="/privacy">Privacy</Link>
        <Link href="/terms">Terms</Link>
      </nav>
    </footer>
  );
}
