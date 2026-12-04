# Plan
Build window: 2026-11-23 01:00 UTC → 2026-12-18 01:00 UTC
Started: 2026-12-04 19:13 UTC
Deadline source: https://dorahacks.io/hackathon/gnome-tavern/detail (captured in internal/research/raw/). Buffer: 10% of the window from Started, capped at 24 hours. Freeze: 80% of the window, or 48 hours before the deadline, whichever is later.

| # | Milestone | When | Exit criteria (a stranger could check these) | Due | Status |
|---|---|---|---|---|---|
| M0 | Rigged | 10% | D-001 recorded; riskiest dependency spiked with evidence; hello-world realm live on onyx and web app deployed to production; design direction locked before any UI code (references in `internal/design/bar/`, three concepts, chosen by screenshot) | 2026-12-06 02:59 UTC | in progress |
| M1 | Walking skeleton | 40% | From the deployed web app, a wallet subscribes to a render path on onyx; the deployed relay sees a change to that page and a Telegram ping arrives; the signature component renders a real ping, chosen from three variants | 2026-12-10 02:19 UTC | |
| M2 | Core claim | 65% | Thesis end to end with real data: token-level masking (a value changing beside a block height is still reported), indirect changes caught by the sweep, feed package imported by a realm, reversal beat (unsubscribe → no ping; an unlinked Telegram chat is refused) | 2026-12-13 09:46 UTC | |
| M3 | UI pass | 75% | `impeccable critique` and `polish` findings fixed; motion pass done; `ui-audit.mjs` shows no FAIL lines on the deployed app; first screen scores 3 against the best reference | 2026-12-14 17:33 UTC | |
| M4 | Proof surface | freeze | README proof section; every claim has a verified row in the claims table; demo video recorded on the finished UI; benchmark run | 2026-12-16 01:00 UTC | |
| M5 | Submitted | deadline − buffer | DoraHacks form submitted with the verbatim thesis, testnet deployment link, repo, video; preflight passed from a phone on cellular | 2026-12-17 01:00 UTC | |

## Work items (sprint profile)
### M0 · Rigged
- [x] D-001 build choice recorded, riskiest dependency spiked — E-001, E-002, E-003
- [x] Repo rigged: rules, docs, clock, CI, starter app passing its first-screen audit — commit "chore: foundation"
- [ ] `gno/r/belfry` v0 (Watch / Unwatch / Render of watches) with tests, live on onyx — done when `vm/qpkgmeta_json` says `live` and a Watch tx reads back in Render (evidence: tx capture in docs/evidence/)
- [ ] GitHub repo + Vercel production deploy of the web app — done when the production URL serves the thesis h1 and CI is green (needs the user's OK on repo visibility)
- [ ] Relay host and store decided with a spike — done when a hello-world worker runs on the chosen host and writes/reads the chosen store (DECISIONS entry)
- [ ] Design direction locked — done when three concepts from the product's world are screenshotted beside references in `internal/design/bar/` and one is chosen (DECISIONS entry)

### M1 · Walking skeleton
- placeholder: detailed items written when M0 closes

### M2 · Core claim
- placeholder

### Ops (retention prize, starts after judging)
- [ ] type:ops — first 50 non-team subscribers on mainnet: who (Gno builders whose realms Belfry watches, GovDAO watchers), when (from 2026-12-21). Owner: user + Claude. Decide in M4 whether to pursue (user's call)

## Cut list
Things deliberately not being built. Each entry links the DECISIONS entry that cut it.
- (none yet)
