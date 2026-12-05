# Belfry — build rules and pinned context

When a transaction changes any Gno.land realm page, Belfry sends you the lines that changed — and the realm doesn't have to do a thing.

**Read `docs/STATE.md` first.** It is the current truth: what works, what's deployed, what's next.
Strategy and research live in `internal/` (gitignored); the research dossier is `internal/research/DOSSIER.md`.

## What Belfry is made of

| Part | Where | What it does |
|---|---|---|
| Subscription realm | `gno/r/belfry` | On-chain source of truth for who watches which render path (and which section), pause/unsubscribe, per-address quota, public watch counts; renders its own directory in gnoweb |
| Feed package | `gno/p/feed` | Optional: a realm imports it to expose exact items (id, title, body) so diffs are precise instead of page-level |
| Relay | `relay/` [phase M1] | Follows the indexer, re-renders touched realms, diffs with token-level masking of volatile values, sweeps for indirect changes, delivers to Telegram |
| Web app | repo root (Next.js, `src/`) | Pick a realm, preview its live page, choose a section, subscribe with the Adena wallet; link Telegram |

Run everything from the root: `npm run dev` · `npm run gate` (lint, typecheck, build) · `npm run gno:test`.

## Pinned versions

Looked up 2026-12-04, never from memory. Re-check before any upgrade.

| | Pinned |
|---|---|
| Node | 26.x (LTS; `engines >=26`). Node 20 is deprecated and must never appear |
| Next.js / React | 16.5.0 / 19.3.1 (from create-next-app@latest, 2026-12-04) |
| TypeScript | 6.0.3: newest the lint toolchain accepts (`typescript-eslint` and `eslint-config-next` peer `<6.1.0`). **TypeScript 7 must not be installed** until those peers allow it |
| ESLint | 10.x as installed by create-next-app (some eslint-config-next plugins declare peer ≤9; lint runs clean, see CONTEXT traps) |
| Gno toolchain | `gno` / `gnokey` v1.8.1 (release commit 296f29ac3), the version onyx and mainnet run. Binaries checksum-verified in `~/.local/gno-v1.8.1`; `GNOROOT` = its `src/` clone |
| Gno packages | `gnomod.toml` with `gno = "0.9"`; crossing functions take `cur realm` and call with `cross(cur)`; caller is `cur.Previous().Address()` |

```bash
curl -s https://endoflife.date/api/nodejs.json | jq -r '[.[] | select(.lts != false)][0].latest'
npm view <pkg> version ; npm view <tool> peerDependencies
gh api repos/gnolang/gno/releases --jq '.[0].tag_name'
```

## Rules

1. **No mocks, no fake data, no demo mode.** Every rendered value comes from a real source. Authoritative stores: the chain (subscriptions, watch counts, realm pages via `vm/qrender`), the indexer (which transactions touched which realm), the relay's store (snapshots, cursor, Telegram link). Never invent a realm, a page or a ping.
2. **Verify every SDK and chain call before writing it.** TypeScript: the installed `.d.ts`. Gno: the stdlib and examples in the v1.8.1 source clone (`$GNOROOT/gnovm/stdlibs`, `$GNOROOT/examples`), never training data; Gno's API moved in 2025–26 (`std` → `chain/runtime`, crossing functions). RPC/indexer: a real query against onyx, recorded in `docs/CONTEXT.md`. If a call cannot be verified, stop and say so.
3. **Phase-gated.** Build the current milestone only, then stop for confirmation. Milestones and exit criteria are in `docs/PLAN.md`; the current one is in `docs/STATE.md`.
4. **Every write persists, and the response returns the persisted row**, never an object built in memory. On chain: read back the realm state after a tx before showing success.
5. **Tests cover failure paths**: unauthorized unsubscribe, quota exceeded, empty or oversized paths, realms with no Render, RPC resets, indexer gaps, Telegram errors.
6. **No secrets in the repo.** Env vars only, blank-valued keys in `.env.example`. Keys live in `~/.local/gno-keys/` (outside the repo); never commit a mnemonic, password, bot token or chat id.
7. **Never cut scope silently.** Cuts are the user's decision. Present the tradeoff on technical merit and record an accepted cut in `docs/DECISIONS.md`.
8. **The relay retries every network call** with backoff (onyx RPC and indexer drop connections; see CONTEXT traps) and keeps a persisted cursor, so a restart never skips or double-sends a change.
9. **Never claim trustless delivery.** The relay is trusted for delivery; every ping cites the block height and tx hash so it can be checked.

## Frontend conventions

- **`DESIGN-RULES.md` is the authority for every interface**, above any skill or tool. Mobile-first at 375 px; screenshot 375 and 1440 and check 360, 393 and 430 for overflow before committing a UI change.
- Tokens live in `src/app/globals.css`. Type sizes are `clamp()` with rem floors and ceilings. Token names are product-flavoured (set when the direction is locked).
- Fonts through `next/font` only; never `<link>` tags to font CDNs.
- Every animation checks `prefers-reduced-motion`.
- Async calls wrap in `try/catch` with a shared error component; a failure never strands a flow in an in-flight state.
- Domain rule: amounts stay `bigint` ugnot end to end; render paths are `gno.land/r/...[:path]` strings validated on both sides; realm markdown from other realms is untrusted and is rendered sanitized, never as raw HTML.

## Verification before any gate

`npm run lint` (zero warnings) · `npm run typecheck` · `npm run build` · `npm run gno:test` (and the relay's tests once it exists). All green before any milestone closes; CI runs the same on every push.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Design rules

Read `DESIGN-RULES.md` before any UI work. It's the authority for layout, type, spacing, colour, touch and states: skills and tools, impeccable included, work inside it, and it wins any conflict. Build mobile-first at 375 px, with sizes and colours from the tokens in `src/app/globals.css`, and screenshot 375 and 1440 and check 360, 393 and 430 for overflow before committing a UI change.

## Where things live
| Concern | File |
|---|---|
| Current truth: what works, what's deployed, what's next | docs/STATE.md (read it first) |
| Time left and current phase | the clock line printed at session start (.claude/hooks/clock.mjs) |
| Milestones, the build window and its checkpoints, work items | docs/PLAN.md |
| Why we chose what we chose | docs/DECISIONS.md (append-only) |
| Proof that things work, and every public claim it backs | docs/EVIDENCE.md (raw captures in docs/evidence/) |
| Demo script, video script, submission draft | docs/RUNOFSHOW.md, docs/VIDEO.md, internal/SUBMISSION.md |
| Verified facts about dependencies, and traps | docs/CONTEXT.md. Read it before touching any integration. |
| Research, strategy | internal/ (gitignored) |

## Operating protocol
- **Start:** read docs/STATE.md and the clock line, then the open work items for the current milestone and the last 3 entries of docs/DECISIONS.md. Say the next action back before starting.
- **Work:** one item at a time; a small commit to main that passes the gate, with the evidence in the message.
- **Commit messages are public from the first commit.** No competitor names or strategy, no remarks about judges, sponsors or other teams, no keys or private URLs, no unverified claims ("works", "secure").
- **Parallel agents** only on independent items with their own acceptance criteria, each in its own git worktree, each merged only when its gate is green. Never two agents on the demo path at once.
- **Before publishing** a post, README change, submission or video: every factual sentence in it has a `verified` row in the claims table in docs/EVIDENCE.md, re-checked against live state today.
- **Finish** (or `/foundation handoff`): append EVIDENCE and DECISIONS, update CONTEXT and the claims table, close work items with evidence, rewrite docs/STATE.md, commit.
- **Truth rule:** never write a claim into STATE, README or a commit that wasn't verified this session. Write "unverified" instead.
- **Decisions:** never relitigate an accepted decision without new evidence; supersede it with a new entry.
