import type { Metadata } from "next";
import { BELFRY_REALM, gnowebUrl } from "@core/onyx";
import { Shell } from "@/components/chrome/shell";
import site from "@/lib/site.json";
import s from "@/components/chrome/chrome.module.css";

export const metadata: Metadata = { title: "Privacy · Belfry", description: "What Belfry stores, where, and how to remove it." };

// Each sentence describes what the code does today: the belfry realm (gno/r/belfry), the relay's
// tables (relay/src/db.ts) and this site (no cookies, no analytics). Change it when they change.
export default function PrivacyPage() {
  return (
    <Shell>
      <p className={s.draft}>Draft, 5 December 2026. A plain description of what Belfry stores, not legal advice.</p>
      <h1>Privacy</h1>
      <p>Belfry keeps the least it needs to send you a ping: what you watch, where to send it, and a record of what it sent.</p>

      <h2>On chain, in public</h2>
      <ul>
        <li>
          Each watch is a row in the{" "}
          <a href={gnowebUrl(BELFRY_REALM)} target="_blank" rel="noopener noreferrer">
            Belfry realm
          </a>{" "}
          on onyx-1: your address, the page path, the section if you chose one, and the block it was made in. Anyone can read it.
        </li>
        <li>Linking Telegram stores the sha256 hash of a one-time code against your address. Your chat id is never written on chain.</li>
        <li>Removing a watch deletes its row from the realm. The transactions that made and removed it stay in the chain&rsquo;s history, as every transaction does.</li>
      </ul>

      <h2>In the relay&rsquo;s database</h2>
      <ul>
        <li>The Telegram chat id linked to your address, and when it was linked.</li>
        <li>The hash of each link code once used, so a link can&rsquo;t be used twice.</li>
        <li>Snapshots of the public realm pages being watched, and a log of each change found.</li>
        <li>A log of each message sent: which watch, which chat, the text, and when Telegram accepted it.</li>
      </ul>
      <p>
        Sending <code>/stop</code> to @{site.bot} deletes the link between that chat and your address, and no more pings go
        there. The log of messages already sent is kept.
      </p>

      <h2>Telegram</h2>
      <p>Pings travel through Telegram&rsquo;s bot service, so Telegram handles them under its own privacy policy. The bot only reads messages you send it.</p>

      <h2>This website</h2>
      <p>
        No cookies, no analytics, no accounts. Your browser keeps one setting for this site: whether the bell sound is off.
        Your wallet is yours: Belfry asks Adena for your address and a signature on each call, and never sees your keys. The
        site is hosted on Vercel, which keeps standard request logs.
      </p>
    </Shell>
  );
}
