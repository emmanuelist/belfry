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
