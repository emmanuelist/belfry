"use client";

// The fallback when a page fails to render. Server errors reach here with a digest only, so the
// visitor sees what to do next, never internals.
import Link from "next/link";
import s from "@/components/chrome/chrome.module.css";

export default function Error({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <main className={s.page}>
      <h1>The bell missed a beat.</h1>
      <p>
        Something failed while reading the chain for this page. It&rsquo;s usually the testnet&rsquo;s RPC dropping a
        connection, and trying again fixes it.
      </p>
      <p>
        <button type="button" className={s.retry} onClick={() => retry()}>
          Try again
        </button>{" "}
        or <Link href="/">go back to the bell</Link>.
      </p>
    </main>
  );
}
