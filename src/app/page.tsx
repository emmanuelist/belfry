import { getImageProps } from "next/image";
import { Footer } from "@/components/chrome/footer";
import { Home as Below } from "@/components/home/home";
import { Stage } from "@/components/stage/stage";
import { readDemo } from "@/lib/demo";
import { chipPaths, readWatchSummary } from "@/lib/watches";
import { DEMO_PAGE } from "@core/onyx";
import site from "@/lib/site.json";
import tall from "@/assets/scene/village-tall.jpg";
import wide from "@/assets/scene/village.jpg";

// The landing (D-007, brief .impeccable/surfaces/src-app-page-tsx.md). The scene and the thesis are
// server-rendered; the demo realm's page, its history and the last real change are read on the
// server too, so the first HTML is complete. The stage then goes live.

const LIT = "the lines that changed";

function Scene() {
  const common = { alt: "A gnome village at night around a stone belfry, its bronze bell lit in the arch", priority: true };
  const {
    props: { srcSet: wideSet },
  } = getImageProps({ ...common, src: wide, sizes: "100vw" });
  const { props: tallProps } = getImageProps({ ...common, src: tall, sizes: "100vw" });
  return (
    <picture>
      <source media="(min-width: 64rem)" srcSet={wideSet} width={wide.width} height={wide.height} />
      {/* eslint-disable-next-line jsx-a11y/alt-text -- alt comes from getImageProps */}
      <img {...tallProps} data-scene="" />
    </picture>
  );
}

export default async function Home() {
  const [demo, watches] = await Promise.all([readDemo(), readWatchSummary()]);
  // Display typography only: a typographic apostrophe in the headline. The words stay verbatim.
  const [before, after] = site.thesis.replace(/'/g, "\u2019").split(LIT);
  const heading = (
    <>
      {before}
      <em>{LIT}</em>
      {after}
    </>
  );
  return (
    <>
      <main>
        <Stage
          demo={demo}
          scene={<Scene />}
          heading={heading}
          lede={site.lede}
          watched={watches.ok ? chipPaths(watches.rows, DEMO_PAGE) : []}
        />
        <Below demo={demo} watches={watches} />
      </main>
      <Footer />
    </>
  );
}
