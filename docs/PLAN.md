# Plan
Build window: 2026-11-23 01:00 UTC → 2026-12-18 01:00 UTC
Started: 2026-12-04 19:13 UTC
Deadline source: https://dorahacks.io/hackathon/gnome-tavern/detail (captured in internal/research/raw/). Buffer: 10% of the window from Started, capped at 24 hours. Freeze: 80% of the window, or 48 hours before the deadline, whichever is later.

| # | Milestone | When | Exit criteria (a stranger could check these) | Due | Status |
|---|---|---|---|---|---|
| M0 | Rigged | 10% | D-001 recorded; riskiest dependency spiked with evidence; hello-world realm live on onyx and web app deployed to production; design direction locked before any UI code (references in `internal/design/bar/`, three concepts, chosen by screenshot) | 2026-12-06 02:59 UTC | done 2026-12-05 |
| M1 | Walking skeleton | 40% | From the deployed web app, a wallet subscribes to a render path on onyx; the deployed relay sees a change to that page and a Telegram ping arrives; the signature component renders a real ping, chosen from three variants | 2026-12-10 02:19 UTC | done 2026-12-05 (user confirmed) |
| M2 | Core claim | 65% | Thesis end to end with real data: token-level masking (a value changing beside a block height is still reported), indirect changes caught by the sweep, feed package imported by a realm, reversal beat (unsubscribe → no ping; an unlinked Telegram chat is refused) | 2026-12-13 09:46 UTC | |
| M3 | UI pass | 75% | `impeccable critique` and `polish` findings fixed; motion pass done; `ui-audit.mjs` shows no FAIL lines on the deployed app; first screen scores 3 against the best reference | 2026-12-14 17:33 UTC | |
| M4 | Proof surface | freeze | README proof section; every claim has a verified row in the claims table; demo video recorded on the finished UI; benchmark run | 2026-12-16 01:00 UTC | |
| M5 | Submitted | deadline − buffer | DoraHacks form submitted with the verbatim thesis, testnet deployment link, repo, video; preflight passed from a phone on cellular | 2026-12-17 01:00 UTC | |

## Work items (sprint profile)
### M0 · Rigged
- [x] D-001 build choice recorded, riskiest dependency spiked — E-001, E-002, E-003
- [x] Repo rigged: rules, docs, clock, CI, starter app passing its first-screen audit — commit "chore: foundation"
- [x] `gno/r/belfry` v0 (Watch / Unwatch / Link / Render / WatchesAfter) with tests, live on onyx — E-004
- [x] GitHub repo (private until 2026-12-16, D-005) + Vercel production deploy — E-005
- [x] Relay host and store decided with a spike — D-006, E-006
- [x] Design direction locked — D-007; brief .impeccable/surfaces/src-app-page-tsx.md

### M1 · Walking skeleton
- [x] Landing built in the app per D-007 on live onyx data (E-007; ui-audit on production: no FAIL, WARNs: 7-line h1 per D-008, card visible at ~2.7 s unthrottled): server-rendered realm page (masked height line, last real change) and history trace in the first HTML; client goes live; the strike fires only on a real render change. Done when 360/375/393/430/1440 pass with no overflow, screenshots at 375 and 1440, gate green, deployed
- [x] Shared core (render read, token-level masking, line diff) in relay/src/core, 14 tests in CI — used by both the web app and the relay, with tests for noise-only, real change, removed lines, empty render, RPC error
- [x] Relay v1 (E-008, ca67c67): reads watches from the `belfry` realm, follows the indexer for watched realms, re-renders, diffs, sends Telegram citing block + tx; persisted cursor, snapshots and delivery log in Neon; retries with backoff; no double-send across restart. Done when a Post on bellspike yields one Telegram message from the deployed daemon, logged in Neon
- [x] Site basics and full homepage (D-010, E-012, 3eb3715): mark and icons, OG image, robots, sitemap, manifest, CSP and headers, error and 404 pages, homepage sections, /watches with Unwatch, draft privacy and terms
- [ ] Footer source link when the repo goes public (2026-12-16). No contact line on privacy or terms (user, 2026-12-05)
- [ ] Relay running continuously from 2026-12-08 (clear the scale override, D-006)
- [x] Telegram link flow (E-009, E-014): the site issues a one-time code, the realm's `Link` commits its sha256, the bot links the chat on `/start <address>_<code>`; a Post on bellspike reached the site-linked chat for watch #3. An unlinked chat gets nothing (relay tests; shown live in M2's reversal beat)
- [x] Watch from the site with Adena (E-009, e85231f): sign a `Watch` tx on onyx, read the realm back before showing success. Done when a watch made from the deployed site appears in the realm's Render
- [x] Signature component (E-010, D-009, 8b7c810): the delivered ping (realm page, block, tx, caller, changed lines) rendered from a real delivery in Neon, three variants, the strongest kept

### M2 · Core claim
Token-level masking is already in the shared core with a unit test (`relay/src/core/diff.ts`, "a number beside a volatile one still rings"). M2 proves it, and the rest of the claim, on live onyx.
- [ ] Demo realms v2 on onyx, deployed once: `belltower` prints a counter on the same line as the block height and a value it reads from `bellrope` (so a call to `bellrope` changes `belltower`'s page with no call to `belltower`); `gno/p/feed`, and `bellfeed` importing it. Tests for each, failure paths included. Done when all three pages render through `vm/qrender` on onyx and `npm run gno:test` is green
- [ ] Masking beside a height, live: a call that moves `belltower`'s counter pings with that line, while blocks that only move the height ping nothing. Done when the relay's log and one Telegram message show both, with block and tx
- [ ] The sweep rings: the relay re-reads watched pages on a fixed block interval; a masked change with no direct call to the page's realm sends a ping saying it was found by re-reading, citing the block range and, when the indexer shows exactly one transaction in that range, its hash. Retries and the cursor as in v1; tests for no change, a noise-only change, an indirect change, RPC errors and indexer gaps. Done when a call to `bellrope` yields a `belltower` ping from the deployed daemon
- [ ] Feed items: when a watched realm exposes `p/feed`, the relay diffs its items (id, title, body) instead of page lines, and the ping names the item. Done when a new `bellfeed` item arrives as a one-item ping
- [ ] Reversal beat, live: Unwatch from /watches → the next change to that page sends nothing (relay log shows the skip); `/start` with a wrong or reused code is refused by the bot. Done with captures of both

### Ops (retention prize, starts after judging)
- [ ] type:ops — first 50 non-team subscribers on mainnet: who (Gno builders whose realms Belfry watches, GovDAO watchers), when (from 2026-12-21). Owner: user + Claude. Decide in M4 whether to pursue (user's call)

## Cut list
Things deliberately not being built. Each entry links the DECISIONS entry that cut it.
- (none yet)
