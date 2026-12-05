// The site's absolute origin: production, each Vercel preview, and locally.
const host =
  process.env.VERCEL_ENV === "production" ? process.env.VERCEL_PROJECT_PRODUCTION_URL : process.env.VERCEL_URL;
export const origin = host ? `https://${host}` : `http://localhost:${process.env.PORT ?? 3000}`;
