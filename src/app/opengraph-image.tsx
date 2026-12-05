import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { cacheLife } from "next/cache";
import { ImageResponse } from "next/og";
import { DEMO_PAGE } from "@core/onyx";
import { lastDelivery, type Delivered } from "@/lib/deliveries";
import site from "@/lib/site.json";

// The link preview on X, Discord and Telegram, and the gallery thumbnail: the same world as the
// page (D-007, D-008, D-010). The scene, the mark, the thesis, and the slip carrying the relay's
// real last delivery for the demo page, re-read about hourly.
export const alt = `${site.name}: ${site.thesis}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const NIGHT = "#0b1020";
const BRONZE = "#e0a042";
const LIT = "#ffcf7a";
const PARCH = "#f3ead7";
const INK = "#2b2118";
const LIT_WORDS = "the lines that changed";

async function delivery(): Promise<Delivered | null> {
  "use cache";
  cacheLife({ stale: 3600, revalidate: 3600, expire: 60 * 60 * 24 * 30 });
  return lastDelivery(DEMO_PAGE).catch(() => null);
}

const clock = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "UTC" }).format(new Date(iso));
const fmt = (n: number) => new Intl.NumberFormat("en-US").format(n);

function Mark({ px }: { px: number }) {
  return (
    <svg width={px} height={px} viewBox="0 0 32 32">
      <path d="M5 29.5V14.5C5 8.6 9.6 4.3 16 2.5c6.4 1.8 11 6.1 11 12v15z" fill={BRONZE} />
      <g transform="translate(7.36 8.6) scale(.54)" fill={NIGHT}>
        <path d="M16 3.5a2 2 0 0 1 2 2v.75c4.4 1.2 6.5 4.9 6.5 9.25v4.25L27.5 24h-23l3-4.25V15.5c0-4.35 2.1-8.05 6.5-9.25V5.5a2 2 0 0 1 2-2z" />
        <path d="M12.5 25.5h7a3.5 3.5 0 0 1-7 0z" />
      </g>
    </svg>
  );
}

function Slip({ d }: { d: Delivered }) {
  const secs = d.blockAt ? ((Date.parse(d.sentAt) - Date.parse(d.blockAt)) / 1000).toFixed(1) : null;
  const line = d.added[0] ?? d.removed[0] ?? "";
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: 460,
        padding: "22px 26px 22px",
        background: PARCH,
        color: INK,
        borderRadius: 6,
        transform: "rotate(-1.5deg)",
        boxShadow: "0 30px 60px rgba(0,0,0,0.55)",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          paddingBottom: 10,
          borderBottom: `3px solid ${INK}`,
          fontFamily: "Hanken",
          fontSize: 15,
          letterSpacing: 1.5,
        }}
      >
        <span>BELFRY TELEGRAM</span>
        <span>{clock(d.sentAt)} UTC</span>
      </div>
      <div style={{ display: "flex", gap: 28, padding: "14px 0", borderBottom: `2px dashed rgba(43,33,24,0.35)` }}>
        {[
          ["FROM", `…/${d.path.split("/").pop()}`],
          ["BLOCK", fmt(d.block)],
          ...(secs ? [["AFTER THE BLOCK", `${secs} s`]] : []),
        ].map(([k, v]) => (
          <div key={k} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <span style={{ fontFamily: "Hanken", fontSize: 12, letterSpacing: 1.5, opacity: 0.7 }}>{k}</span>
            <span style={{ fontFamily: "Mono", fontSize: 19 }}>{v}</span>
          </div>
        ))}
      </div>
      <div style={{ display: "flex", marginTop: 14, fontFamily: "Mono", fontSize: 17, lineHeight: 1.45 }}>
        {`${d.added.length ? "+" : "−"} ${line.length > 76 ? `${line.slice(0, line.lastIndexOf(" ", 74))}…` : line}`}
      </div>
    </div>
  );
}

export default async function Image() {
  const [scene, gloock, hanken, mono, d] = await Promise.all([
    readFile(join(process.cwd(), "src/assets/scene/village.jpg")),
    readFile(join(process.cwd(), "src/assets/fonts/Gloock-Regular.ttf")),
    readFile(join(process.cwd(), "src/assets/fonts/HankenGrotesk-Medium.ttf")),
    readFile(join(process.cwd(), "src/assets/fonts/JetBrainsMono-Regular.ttf")),
    delivery(),
  ]);
  const [before, after] = site.thesis.replace(/'/g, "’").split(LIT_WORDS);
  const src = `data:image/jpeg;base64,${scene.toString("base64")}`;

  return new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", background: NIGHT, position: "relative" }}>
        {/* eslint-disable-next-line jsx-a11y/alt-text -- rendered to a PNG, not a page */}
        <img src={src} width={1200} height={670} style={{ position: "absolute", left: 250, top: -20, objectFit: "cover" }} />
        <div
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: 1200,
            height: 630,
            display: "flex",
            background: `linear-gradient(90deg, rgba(11,16,32,1) 0%, rgba(11,16,32,0.95) 36%, rgba(11,16,32,0.35) 54%, rgba(11,16,32,0.05) 72%, rgba(11,16,32,0.25) 100%)`,
          }}
        />
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "56px 0 56px 64px", width: 700 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <Mark px={46} />
            <span style={{ fontFamily: "Gloock", fontSize: 44, color: PARCH }}>{site.name}</span>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", fontFamily: "Gloock", fontSize: 47, lineHeight: 1.12, color: PARCH }}>
            {[
              ...before.trim().split(/\s+/).map((w) => [w, PARCH] as const),
              ...LIT_WORDS.split(" ").map((w) => [w, LIT] as const),
              ...after.trim().split(/\s+/).map((w) => [w, PARCH] as const),
            ].map(([w, c], i) => (
              <span key={i} style={{ color: c, marginRight: 12 }}>
                {w}
              </span>
            ))}
          </div>
        </div>
        {d ? (
          <div style={{ position: "absolute", right: 56, bottom: 64, display: "flex" }}>
            <Slip d={d} />
          </div>
        ) : null}
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Gloock", data: gloock, weight: 400, style: "normal" },
        { name: "Hanken", data: hanken, weight: 500, style: "normal" },
        { name: "Mono", data: mono, weight: 400, style: "normal" },
      ],
    },
  );
}
