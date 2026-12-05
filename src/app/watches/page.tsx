import type { Metadata } from "next";
import { Shell } from "@/components/chrome/shell";
import { Manage } from "@/components/manage/manage";

export const metadata: Metadata = {
  title: "Your watches · Belfry",
  description: "See the Gno.land realm pages your address watches with Belfry, and remove any of them.",
};

export default function WatchesPage() {
  return (
    <Shell>
      <h1>Your watches</h1>
      <p>Each watch is a row in the Belfry realm on onyx-1, owned by the address that made it. Only that address can remove it.</p>
      <Manage />
    </Shell>
  );
}
