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
