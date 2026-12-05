# Evidence
Every public claim, and the proof behind it. Proofs are append-only. Claims are re-checked
against live state before anything is published.

## Claims
| # | Claim (verbatim) | Appears in | Proof | Status | Checked |
|---|---|---|---|---|---|
| C-1 | When a transaction changes any Gno.land realm page, Belfry sends you the lines that changed — and the realm doesn't have to do a thing. | site.json (h1, title, previews); later README h1, repo description, form, video close | E-002 shows the path for a direct call on a realm with no integration; still missing: token-level masking and the indirect-change sweep (D-002) | unverified | 2026-12-04 |

## Proofs
| # | Date | Claim | Proof | Commit |
|---|---|---|---|---|
| E-001 | 2026-12-04 | A package added to onyx goes from inert to `live` and renders about 11 blocks (~40 s) after `addpkg` | addpkg tx `IZIIP4BnaU8hqL6ZAkAUU5zFtaEz+gwASTY1X06TDTc=` at height 1626965; `vm/qrender` returned `InvalidPkgPathError` at 1626972 and the page at 1626976 · `docs/evidence/E-001-2192083f8067.json` | foundation |
| E-002 | 2026-12-04 | End to end on onyx: a second wallet's `Post` changes a realm page with no integration; the relay masks the volatile height line and a Telegram message carrying only the new line is sent ~5 s after confirmation; the user confirmed receipt | Post tx `mDOU4j/imeN4Ff1Abb3ftrO9mY1zDw7Ad2qVwhzIKrY=` at height 1627003 · `docs/evidence/E-002-983394e23fe2.json`, `E-002-relay-log.txt`, `E-002-bellspike-render.md`; spike code in internal/spike/ | foundation |
| E-003 | 2026-12-04 | Render noise on busy realms is real but bounded: of the 25 most-called onyx realms, 19 never changed without a tx, 1 changed with a matching tx, 5 changed every sample with zero txs (they print the current height or time-derived values) | 7 samples over blocks 1626345→1626439 cross-checked against indexer txs; raw output in internal/research/raw/spike-render-noise-onyx-2026-12-04.md | foundation |

| E-004 | 2026-12-04 | `belfry` realm v0 live on onyx: a Watch tx from a second address is stored, listed by the realm's Render and returned by `WatchesAfter` for the relay; 6 realm tests (incl. failure paths) pass | addpkg tx `DhBfufU2PUZF3WsGAgQAzoRrSXfuNvQFghUtz1FnE6c=` (h1630189, live ~35 s later) · Watch tx `A1ikulXF1nbQrgXyjyaTtIlBhDDQsw+EbjlPhBruKRE=` (h1630203) · `docs/evidence/E-004-*.json`, `E-004-belfry-render.md` · `npm run gno:test` | realm v0 commit |
| E-005 | 2026-12-05 | Web app in production on Vercel: the public URL serves the thesis in server-rendered HTML; CI green (web gate + gno tests) | https://belfry-sandy.vercel.app (HTTP 200, thesis in HTML) · CI run 47452123079 | realm v0 commit |
| E-006 | 2026-12-05 | The relay runs as a Vercel daemon in production, reaches the onyx RPC and writes to Neon: heartbeat row upserted every minute from 00:15:04 to 00:21:41 UTC with the onyx height advancing | `docs/evidence/E-006-heartbeat.json` · `vercel daemons inspect relay` (image daemon.relay@sha256:dd6a6198…) | relay hello-world commit |
| E-007 | 2026-12-05 | The landing in the Next.js app detects a real change on onyx live: a Post at block 1635941 (confirmed 05:31:42 UTC) lit the exact new line and showed block, tx and caller at 05:31:44 UTC; the height line moved every block and was masked (learned from two renders with no call between); real changes counted 4 | Post tx `cyp+abMNb0r8APiLteQS1unNa6hwU/HNuJSyZ4cRixM=` · `docs/evidence/E-007-post4-tx.json`, `E-007-live-strike-1440.png` · core tests `cd relay && npm test` (14 pass) | landing commit |
| E-008 | 2026-12-05 | Relay v1 delivers from the deployed Vercel daemon: a Post on bellspike at block 1636626 was detected, diffed with the height line masked, and sent to a chat linked through the realm's `Link` (sha256 of a one-time code checked on chain); Telegram message 7 sent at 06:13:50 UTC and logged in Neon as `sent`. The same path ran locally first (block 1636469, message 6) | Post tx `f6ZJp/lW2AjobTNPdi7KJBSzJVnJYGFsC9OQmR8m1O4=` · Link tx `QrhHejlLJpVNqVhPtMEsm7upH/KFdH8lbMJgsNr1iR8=` (h1636359) · `docs/evidence/E-008-post7-tx.json`, `E-008-deliveries.json` (chat ids omitted) · `cd relay && npm test` (35 pass) | ca67c67 |
| E-009 | 2026-12-05 | A watch made from the deployed site with the Adena extension (1.23.1) is stored by the realm and listed in its Render: watch 3 by g1ela4zw…32mx on bellspike § Bell spike at block 1637474; the site showed it only after /api/realm read it back. Link from the site signed a one-time code's hash and the site read LinkedHash back before offering the bot link. Declining in Adena returned the panel to idle with "You declined the transaction in Adena." | Watch tx `+8omvNGOqIO6rVYGcXkR3u1XOHg7D7+jrEQwrKDGg9s=` · Link tx `kCqLHzTIjfhIikBCC0DS42+lFZdvW8RkqE/w1t+0FLY=` (h1637465) · `docs/evidence/E-009-watch3-tx.json`, `E-009-belfry-calls.json`, `E-009-belfry-render.md` | e85231f |

### E-002 relay log
~~~text
20:20:55.442 volatile lines: "Current height: 1626997"
20:20:56.004 watching gno.land/r/g1hfk4wkyjvczxhccccvtyvrhtddhqx2p5esvw0a/bellspike from height 1627001
20:21:07.198 pinged for block 1627003 (3005 ms after detection) ["- #2 Second round: the bard plays at nine (by g1qm9x5kr0…)"]
~~~
