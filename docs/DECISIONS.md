# Decisions
Append-only. To change a decision, add a new entry that supersedes it.

## D-001 · Build Belfry, a realm watcher, for Gnome Tavern · 2026-12-04 · accepted
**Context:** 209 entries were already submitted when work started (2026-12-04), heavily clustered on bounty/escrow boards, milestone escrow, AI-agent spend caps, savings circles and security scanners. There is one prize pool (16 upfront prizes, one per project) plus a mainnet retention prize that scores users, transactions and adoption. Judging: technical quality 40%, user appeal 20%, creativity 20%, docs and demo 20%.
**Decision:** On-chain subscriptions to any realm's render path, a relay that diffs `vm/qrender` output when the indexer shows a transaction touching the realm, delivery to Telegram, and an optional `p/feed` package for exact items.
**Alternatives:** A traction scorecard for realms (rejected: gnoscope already shows calls, users and dependents). A chain-computed game (possible but in a ~25-entry lane; no strong concept). A gnit-based wiki (gnit last pushed 2025-10; weak user appeal). Building a crowded idea "better" (caps creativity in a field of dozens of near-identical entries).
**Consequences:** Needs an always-on relay (hosting through judging and beyond), a store for snapshots and Telegram links, and real noise handling. Revisit if render diffs prove unfilterable (did not: E-003).
**Evidence:** internal/research/DOSSIER.md (sections 4–7), E-001, E-002, E-003.

## D-002 · Name "Belfry" and the one-line claim · 2026-12-04 · accepted
**Decision:** Name: Belfry. Claim, verbatim everywhere: "When a transaction changes any Gno.land realm page, Belfry sends you the lines that changed — and the realm doesn't have to do a thing."
**Name search (2026-12-04):** DoraHacks gallery 0 hits; GitHub hits are an OpenSCAD library, a VPN, Tkinter widgets, a Tauri terminal (none in alerting or web3); npm `belfry` is a date library; no CoinGecko token; no notification product on the web; `r/sys/users.ResolveName("belfry")` is nil on mainnet and onyx. Rejected: Tocsin, Hark, Crier (alerting/notification collisions), Bellman (zk-SNARK library).
**Consequences:** The break test (dossier, Thesis) obliges two features before the claim can be published: token-level masking of volatile values, and a sweep that catches indirect changes. The relay is never described as trustless.

## D-003 · Stack · 2026-12-04 · accepted
**Decision:** Next.js 16.5 app at the repo root (from the hackathon starter); Gno realm and package under `gno/`, Gno toolchain v1.8.1; relay in TypeScript on Node 26 under `relay/`; Telegram Bot API called directly (no SDK). TypeScript pinned to 6.0.3 because the lint toolchain's peer range stops below 6.1.
**Alternatives:** A Go relay using gnoclient (rejected: one language across web and relay keeps the diff/mask code shared and testable in one place).
**Consequences:** Relay host and store still open (M0 work item).

## D-004 · Sprint foundation profile · 2026-12-04 · accepted
**Decision:** Solo build: work items as a checklist in docs/PLAN.md, small commits to main that pass the gate. No GitHub labels, milestones or templates.

## D-005 · Repo private until 2026-12-16; hosting on the user's Vercel account, free tiers only · 2026-12-05 · accepted
**Decision:** GitHub repo `emmanuelist/belfry`, private while building, made public on 2026-12-16 before submitting (the rules require a public repo). Web app, relay and store on the user's Vercel account (team `emmanuel-pauls-projects`), free tiers only; ask before anything that can cost money.
**Evidence:** the user's answers, 2026-12-05.

## D-006 · Relay on a Vercel Daemon, state in Neon Postgres (free) · 2026-12-05 · accepted
**Context:** The relay is a continuous loop with no inbound traffic; it must stay up through judging (2026-12-18 → 21). The team is on Vercel Hobby.
**Decision:** One 1 GiB instance of the `relay` daemon in iad1 (Vercel Daemons, public beta), declared in `vercel.json`, built from `relay/Dockerfile`. State (snapshots, cursor, Telegram links, delivery log) in Neon Postgres, free plan `free_v3`, provisioned through the Vercel Marketplace as `belfry-db`.
**Constraint:** Hobby's daemon quota is 420 GB-hours of provisioned memory per month (5 Active CPU-hours). One 1 GiB instance lasts ~17.5 days, then daemons stop until the 1st (UTC). Plan: keep the relay at 0 instances (`vercel daemons scale relay iad1=0`, an override) until M1 needs it, start it for good by 2026-12-08, which covers judging and runs out around 2026-12-25; the quota resets 2027-01-01. Running past that for the retention prize needs Pro or another host: the user's call, by M4.
**Alternatives:** Vercel Functions on a schedule (Hobby schedules are too coarse for seconds-level pings); hosts outside Vercel (outside the approved free-tier scope); Upstash Redis (the web app needs per-address queries over the delivery log, which suit SQL).
**Evidence:** E-006.

## D-007 · Design direction: the living belfry; public change log · 2026-12-05 · accepted
**Context:** M0 requires the direction locked before UI code. Three rounds of static concepts (nine directions, references in `internal/design/bar/`, Dribbble and Behance curation) were rejected by the user as not compelling. The user asked for a live moving prototype with generated imagery.
**Decision:** The landing is a night scene of a gnome village around a belfry (generated image) with a live instrument on top: a real realm page read from onyx with its volatile height line visibly masked, the last real change highlighted, a strike (rings from the bell, WebAudio toll) only on a real render change, the delivered Telegram message joined to the changed line, and a seismograph-style trace of every block since the realm went live (flat where only the height moved, a spike per real change). Chosen by the user over v1 after both ran on live onyx data (prototypes and screenshots in `internal/design/proto/`). Direction contract in `.impeccable/surfaces/src-app-page-tsx.md`. Also confirmed: the site shows a public log of detected changes; Telegram links stay private.
**Alternatives:** Nine static directions across three rounds (internal/design/concepts/); v1 of the live prototype (no delivery, no history trace).
**Consequences:** Every ping message cites block and tx hash (the spike's message lacked the hash; the relay format changes). The message bubble must show the relay's real last delivery once it exists. A strike must never fire on fake data; replay is labelled. Generated scene imagery needs provenance recorded at finish.
**Evidence:** live post tx `9IQmLhq7YnfsZdUFKJLQXbaCLo8n4/EP3DVdDsDfmKM=` at block 1632159 picked up by the prototype; screenshots internal/design/proto/v2-*.png.

## D-008 · Landing type, colour and one layout exception · 2026-12-05 · accepted
**Type:** Gloock (display: the thesis and the wordmark, an engraved-serif voice for a bell and a village), Hanken Grotesk (text and labels), JetBrains Mono (chain values only: the realm page, heights, hashes, paths). All three are OFL, from Google Fonts, self-hosted by `next/font`. Not a grotesque-plus-mono default: the voice is the serif; the mono exists because the realm page and receipts really are code and data.
**Colour:** night ground (the scene's sky), parchment ink, and two signature colours: **bronze** (the bell's metal: the primary action and the moment a real change rang) and **lit** (bronze in lamplight: the changed line itself, wherever it appears). One theme by direction: the scene is a night scene. Contrast measured in `src/app/globals.css`.
**Exception (DESIGN-RULES §7, "four lines or fewer at 375 px"):** the h1 is the verbatim thesis (D-002), 22 words, so it runs 7 lines at 320–393 px and 6 at 430 px at ~1.9rem. Shrinking it to fit four lines would make it body-sized; cutting it would break the brand commitment. The primary action stays on the page and the trace follows the headline.

## D-009 · Signature component: the telegram slip · 2026-12-05 · accepted
**Context:** M1 requires the signature component rendered from a real delivery, chosen from three variants. D-007 required the message bubble to show the relay's real last delivery once it existed.
**Decision:** The ping is drawn as a telegram slip: a parchment form with a perforated edge. It shows "received HH:MM:SS UTC", from, block, seconds after the block, the changed lines as +/−, and in the footer the call, its caller, a gnoscan tx link and the number of chats. Every field comes from Neon (`changes` joined to `sent` deliveries) or from the transaction itself. The slip has four states: delivered (the relay's record), sending (seen on chain, the relay's record not yet in), unsent (on the demo page with no delivery logged) and specimen (other pages, built from the tx and labelled so). A strike shows sending, then polls `/api/delivery` for that tx until the relay logs it.
**Alternatives:** A, a Telegram-style chat bubble: familiar, but it reads as a screenshot of another app and carries no identity. B, a tally with a large "seconds after the block" figure: strong on speed, weak as an object. Its timing is kept as the slip's "after the block" field. All three ran on the same real delivery on a temporary /lab page, since deleted.
**Consequences:** "Preview" labels no longer stand in for a delivery on the demo page. Chat ids never leave the database (the query doesn't select them). The slip's field names are now a public surface, and claims about speed cite E-010.
**Evidence:** E-010.

## D-010 · The mark, the homepage below the first screen, and site basics · 2026-12-05 · accepted
**Context:** The user found the default Next.js favicon, no logo, a starter OG image and no homepage beyond the first screen. An audit (impeccable foundations, production checks) also found no robots, sitemap, manifest, error page, security headers, a way to remove watches, or privacy and terms pages.
**Decision:** (1) Mark: the belfry's lit arch with the bell inside, chosen from three by render at 16/32/64/180 px (A, a plain bell, is the generic notification icon; C, bell over a highlighted line, read as a bell on a shelf at 16 px). (2) Accepted by the user: homepage sections below the stage (how it rings, the watched-pages directory, what you're trusting, footer), /watches with Unwatch, and draft privacy and terms pages. (3) Skipped by the user's acceptance of the recommendation: an error-tracking SDK (needs a new account; Vercel logs cover the relay). (4) The homepage doesn't mention `p/feed` until it exists (M2). (5) The site stops quoting a fixed fee: Adena sets its own.
**Alternatives:** Keep the single-screen landing (a judge who scrolls finds nothing); a fixed "1 GNOT" fee line (untrue under Adena).
**Consequences:** Every factual sentence on the new surfaces has a claims row (C-2 to C-9). Privacy and terms are drafts and say so; a contact line is still missing. The source link joins the footer when the repo goes public on 2026-12-16.
**Evidence:** E-012.

## D-011 · Colour carries meaning · 2026-12-05 · accepted
**Context:** The user said colour didn't communicate. Audit: the slip's four states looked alike, masked noise used bronze (the colour of a real change), removed lines were only faint, and everything below the first screen was parchment on night.
**Decision:** Three meaning colours from the bell's world, added to the D-008 palette: **moonlight** (oklch 0.76 0.06 255) for what Belfry ignores (masked numbers and tag, the per-block beat, the flat trace, the ignored count); **verdigris** (0.8 0.09 172), the patina old bronze grows, for anything confirmed by the chain or the relay ("live", the received stamp, the watching receipt, the removal read-back, a watch on chain); **rust** (0.72 0.08 40) for removed lines, always struck and marked "−". Bronze stays the action and the strike, lit stays the changed line; on the slip, the added line is a lamplit highlighter band and each state has its own ink. The homepage's step numerals take their step's colour (I confirmed, II ignored, III changed), so the colours read as a key. Every colour keeps a word or shape beside it. Contrast measured in globals.css (all ≥5.2:1).
**Alternatives:** Conventional green/red diff colours (off-world, and red reads as error); more bronze (blurs action, change and noise together).
**Consequences:** New UI picks a role, not a swatch. The no-wallet note was shortened to one line, which removed the desktop layout shift (CLS 0.066 → 0.002).
**Evidence:** `docs/evidence/D-011-colour-1440.png`, `D-011-colour-below-1440.png`; commit 76dd8df.

## D-012 · No contact line on privacy and terms · 2026-12-05 · accepted
**Decision:** The user chose not to publish a contact line. Supersedes the D-010 consequence "a contact line is still missing".
**Consequences:** Nothing personal goes on the site. The pages stay drafts.

## D-013 · Belfry realm v1 at a new path · 2026-12-05 · accepted
**Context:** The v0 realm printed "1 pages", and deployed realms can't change.
**Decision:** Deploy v1 at `…/belfry/v1` before the M2 demos and point the site and relay at it. The user agreed ("okay").
**Consequences:** v0's three watches stay on v0; the demo wallet and `actor` watched again on v1. The relay drops its watch mirror when the realm path changes (ids restart at 1). Telegram links are keyed by address, so linked chats carry over without a new `/start`.


## D-014 · Phone home page puts the proof first · 2026-12-05 · accepted
**Context:** Critique 2 found the live page card and the slip 2–2.6 screens down on a 375 phone, below the trace, the form and the watch control.
**Decision:** The user chose "Proof first": below 48rem the order is headline, last ping, page card, slip, form and watch control, then the trace. 48–64rem uses two columns (form and trace left, card and slip right); 64rem+ is unchanged.
**Consequences:** At 375 the card starts at y≈783 (was 1496) and the slip at y≈1280 (was 2113). Commit 5fd083f.

## D-015 · First cold-judge benchmark: fix list and not-doing list · 2026-12-05 · accepted
**Context:** `/benchmark judge` (internal/benchmarks/2026-12-05-70b1117.md): three cold judges, all "maybe". Lowest scores: technical 2, user appeal 1, creativity 3, docs & demo 0; first screen 2 (M3 bar is 3). Shared reasons: "Pings are paused" on screen; every proof is on our own demo realms with QA-note content; no README or video; the bot is named @realmwatch_test_bot.
**Decision:** The user chose: relay runs continuously from 2026-12-08 as D-006 planned (not earlier); fixes #2 (a fresh demo board realm with short realistic notices as the default page, plus a watch on gov/dao), #4 (plain markdown for real realms, og:title with the claim, odometer as plain text in server HTML) and #5 (empty Preview works, whole item at the card top, Replay in view at 1440) now; README and video stay in M4. Recommended to the user: a Belfry-named bot (they create it in BotFather and set `TELEGRAM_BOT_TOKEN` in Vercel); pending their action.
**Not doing:** Discord/webhook delivery (new surface, no judge time to verify it); outside testers' watches before judging (not ours to control; retention plan after judging); restyling /watches to match home (low visibility); shrinking the illustration further (D-014 moved the proof up; judges credited the art).

## D-016 · The village board replaces bellspike as the demo page; the bot is @belfry_bell_bot · 2026-12-05 · accepted
**Context:** D-015 fix #2: judges read bellspike's QA notes ("Signature test 3", "M1 check") as a test rig. The user created a Belfry-named bot; `belfry_ping_bot` was taken, so BotFather gave @belfry_bell_bot.
**Decision:** `gno/r/bellboard`, a village notice board (newest first, plus the read height), is `DEMO_PAGE` from block 1,646,252. Its notices are fictional village notices, posted by our two keys; the page says nothing it can't show. bellspike and its watch stay on chain and in the directory (real history), but no longer lead. gov/dao is watched by `actor` so an ecosystem realm sits beside ours. The site's Watch gas went from 10M to 25M after watch #6 needed 11.6M.
**Consequences:** E-021, E-022. Commits dea8b14, 6aa5d0f, eff1022, 67c1ed8. The trace and quiet-block count restart from the board's addpkg height.


## D-017 · Finish M4 and submit early; relay still continuous from 2026-12-08 · 2026-12-05 · accepted
**Context:** The user asked to finish and submit today if ready. Missing on 2026-12-05: README, demo video, short description, public repo. Judging starts after the deadline regardless; the relay's free daemon quota (~17.5 instance-days a month, D-006) is the constraint on running it early.
**Decision:** The user chose to finish and submit today, editing the entry until the deadline; the repo goes public today (was 2026-12-16), which the user does. The relay stays at 0 until 2026-12-08 as D-006/D-015 planned. The judge re-run moves after submission.
**Consequences:** The video is recorded on today's UI; if the UI changes before the deadline it can be re-recorded and the entry edited (DoraHacks editing unverified for this event). Supersedes the 2026-12-16 repo date in STATE.
