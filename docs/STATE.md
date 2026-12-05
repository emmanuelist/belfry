# State
_Last verified: 2026-12-05 11:05 UTC at the site-linked ping (E-014)_

**Thesis:** When a transaction changes any Gno.land realm page, Belfry sends you the lines that changed — and the realm doesn't have to do a thing.
**Milestone:** M3 · UI pass (checkpoint 2026-12-14 17:33 UTC); M2 done 2026-12-05 · **Deadline:** 2026-12-18 01:00 UTC (internal target 2026-12-17 01:00 UTC)
**Next action:** re-run `/benchmark judge` on the D-015 fixes (done: #4 69e63a3, #5 ad7c3bc, #2 eff1022/67c1ed8, new bot 6aa5d0f); "Pings are paused" stays until the relay runs continuously from 2026-12-08
**Blocked on:** nothing

## Works (verified this session)
| Capability | Verified by | Evidence |
|---|---|---|
| Deploy a realm to onyx; gpao approves it in ~40 s | addpkg + qrender polling | E-001 |
| Direct-call change → relay diff with masked height line → Telegram ping in ~5 s | spike relay run, user confirmed receipt | E-002 |
| Starter app: thesis h1 server-rendered, previews, audit passes | starter self-test (no FAIL lines) | internal/design/audit/rig |
| Lint (0 warnings) and typecheck | `npm run lint`, `npm run typecheck` | this session |
| Relay daemon reaches onyx + Neon in production | heartbeat rows 00:15→00:21 UTC | E-006 |
| Relay v1 from the deployed daemon: Post on bellspike → masked diff → Telegram message citing block + full tx, logged `sent` in Neon; chat linked via on-chain `Link` hash | Post at 1636626, message 7; 35 relay tests | E-008 |
| Landing in production on live onyx: server-rendered realm page with learned mask, history trace, live strike on a real Post ~2 s after confirmation | E-007; ui-audit on https://belfry-sandy.vercel.app (no FAIL) | E-007 |
| Design direction locked: live prototype reads onyx and picked up a real Post (block 1632159) | prototype v2 in internal/design/proto, screenshots at 375/1440 | D-007 |
| Signature component: the ping slip shows the relay's real last delivery (received 06:13:50 UTC, 4.9 s after block 1,636,626, 1 chat), server-rendered; no chat ids in the HTML; a live strike goes sending → received in ~3 s | production HTML + /api/delivery; live Post at 1637823; 320–1920 no overflow; ui-audit no FAIL | E-010, E-011, D-009 |
| Site basics and full homepage: mark and icons, OG image with the real slip, robots, sitemap, manifest, CSP and headers (Adena works under it), 404 and error pages, homepage sections with live values, /watches with Unwatch read back, draft privacy and terms | production checks; Unwatch #2 at 1638376; ui-audit no FAIL; 320–1920 no overflow | E-012, D-010 |
| Watch and Link from the deployed site with Adena: realm read back before success; decline handled | demo wallet, watch 3 in the realm Render | E-009 |
| A chat linked from the site receives a ping: Link via Adena, `/start <address>_<code>`, then a Post at block 1,641,247 arrived for watch #3 in ~5.5 s | user's Telegram Web, capture cropped to the bot chat | E-014 |
| The bot refuses a used link code; M2 pings seen in Telegram | user's phone capture | E-020 |
| Feed items: a bellfeed Post pinged as "+ item #1: Market day — …" | Neon message text | E-018 |
| Unwatch from the site stops pings: next Post reached watch 2 only | Neon deliveries; /watches capture | E-019 |
| The sweep pings a change made through another realm: bellrope Pull → belltower ping citing that tx, 39 s after the block | message text from Neon | E-017 |
| A value beside a moving height still pings: Ring on belltower delivered with the count line only, 7.2 s after the block | Neon delivery row | E-016 |
| M3 critique fixes live: proof first on phones (D-014), sign gutter, no-wallet states, read-only lookup and relay status on /watches, ?realm= / ?address= links, watched-realm chips | screens at 375×667/812, 768, 1440; 320–1920 no overflow; production HTML has the strip | PLAN M3 |
| Village board is the demo page: a Post at 1,646,331 pinged in 7.4 s via @belfry_bell_bot; watches on bellboard and gov/dao | Neon delivery row; production screens 375/1440 | E-021, E-022 |
| Real-realm markdown shown plain (gov/dao section names), og:title with the claim, card opens on whole lines, Replay on the first screen at 1440 | gov/dao preview at 375/1440; production HTML | 69e63a3, ad7c3bc |
| `belfry` realm v0 (now v1, E-016): Watch/Unwatch/Link, Render directory, `WatchesAfter` for the relay; 6 tests incl. failure paths | `npm run gno:test`; Watch tx read back on onyx | E-004 |

## Deployed
| What | Network or environment | Address / URL | Last checked |
|---|---|---|---|
| Demo page: village board (D-016) | onyx-1 | gno.land/r/g1hfk4wkyjvczxhccccvtyvrhtddhqx2p5esvw0a/bellboard | 2026-12-05 |
| Spike realm (throwaway, no longer the demo page) | onyx-1 | gno.land/r/g1hfk4wkyjvczxhccccvtyvrhtddhqx2p5esvw0a/bellspike | 2026-12-04 |
| Demo realms for M2: belltower, bellrope, bellfeed; package p/…/feed | onyx-1 | gno.land/r/g1hfk4wkyjvczxhccccvtyvrhtddhqx2p5esvw0a/belltower (…/bellrope, …/bellfeed); gno.land/p/g1hfk4wkyjvczxhccccvtyvrhtddhqx2p5esvw0a/feed | 2026-12-05 |
| Belfry realm v1 (current; v0 retired, its 3 watches left behind) | onyx-1 | gno.land/r/g1hfk4wkyjvczxhccccvtyvrhtddhqx2p5esvw0a/belfry/v1 | 2026-12-04 |
| Web app (landing, D-007) | Vercel production | https://belfry-sandy.vercel.app | 2026-12-05 |
| Relay v1 daemon | Vercel production, iad1 | daemon `relay` (@belfry_bell_bot) — **scaled to 0 by override** after the E-008 run (D-006) | 2026-12-05 |
| Neon Postgres `belfry-db` | free plan | `DATABASE_URL` | 2026-12-05 |

## Broken or unverified
- Cold judges 2026-12-05: all "maybe"; first screen 2 (M3 needs 3); top shared reason: pings paused on screen (D-015)
- ui-audit timing lines can FAIL from this machine: its network has 0.4–0.9 s round trips. The server side is fixed (E-013: cold visits no longer wait for the chain; first paint 1.74 s here). Re-measure from a clean network (PageSpeed's keyless quota was exhausted again at 16:30 UTC on 2026-12-05; retry early in the UTC day) before the UI pass closes
- Privacy and terms are drafts; no contact line by the user's choice; footer gets the source link when the repo goes public (2026-12-16)
- Relay held at 0 instances to save Hobby quota; must run continuously from 2026-12-08 (D-006)
- A chat linked to two addresses gets one message per watch for the same tx (E-014); merging them per chat is an open choice
- The user's Telegram Web session in the demo profile: end it in Telegram → Settings → Devices (not yet confirmed)
- Desktop 1280×800 and 1366×768: the trace now starts ~40 px below the fold (watch panel added)
- Critique 3 leftovers closed: F6 orphan fragment (ad7c3bc), F11 /watches at 1440 (b9f8145)
- The bot only answers while the daemon runs; at 0 instances a /start waits until it scales up (Telegram keeps updates ~24 h)

## Claims not yet verified
- None open: C-1 verified 2026-12-05 (E-008, E-016, E-017); re-check before publishing

## Open questions
- Pursue the mainnet retention prize after judging? — the user, decide by M4
