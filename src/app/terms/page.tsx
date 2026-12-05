import type { Metadata } from "next";
import { Shell } from "@/components/chrome/shell";
import s from "@/components/chrome/chrome.module.css";

export const metadata: Metadata = { title: "Terms · Belfry", description: "The terms for using Belfry on the onyx-1 testnet." };

export default function TermsPage() {
  return (
    <Shell>
      <p className={s.draft}>Draft, 5 December 2026. Written plainly, not legal advice.</p>
      <h1>Terms</h1>
      <p>Belfry is an experiment on the Gno.land onyx-1 testnet. By using it you accept these terms.</p>

      <h2>What it is</h2>
      <ul>
        <li>Belfry watches public realm pages and sends you the lines that changed. It runs on a testnet, and every fee is paid in test GNOT, which has no value.</li>
        <li>Delivery isn&rsquo;t guaranteed. A ping can be late or missing if the relay, the chain&rsquo;s RPC, the indexer or Telegram is down. Don&rsquo;t rely on Belfry for anything where a missed ping costs you money or safety.</li>
        <li>Every ping names the block and transaction behind it, or, when no call to the realm explains a change, the blocks it happened between. When it matters, check the page and the transaction yourself.</li>
      </ul>

      <h2>Your part</h2>
      <ul>
        <li>You&rsquo;re responsible for your wallet, its keys and what you sign with it.</li>
        <li>Each address can hold up to 25 watches. Don&rsquo;t try to overload the relay or the bot.</li>
        <li>Your watches are public on chain (see Privacy).</li>
      </ul>

      <h2>Changes</h2>
      <p>Belfry may change, pause or stop without notice. These terms may change too; the date above says when they last did.</p>
    </Shell>
  );
}
