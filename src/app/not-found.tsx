import type { Metadata } from "next";
import Link from "next/link";
import { Shell } from "@/components/chrome/shell";

export const metadata: Metadata = { title: "Not found · Belfry" };

export default function NotFound() {
  return (
    <Shell>
      <h1>No page hangs at this address.</h1>
      <p>
        The link may be mistyped, or the page may have moved. <Link href="/">Go back to the bell</Link>, where you can
        preview any realm page on onyx.
      </p>
    </Shell>
  );
}
