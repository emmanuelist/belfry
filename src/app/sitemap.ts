import type { MetadataRoute } from "next";
import { origin } from "@/lib/origin";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/watches", "/privacy", "/terms"].map((p) => ({ url: `${origin}${p}` }));
}
