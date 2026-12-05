# State
_Last verified: 2026-12-05 05:15 UTC at the D-007 commit_

**Thesis:** When a transaction changes any Gno.land realm page, Belfry sends you the lines that changed — and the realm doesn't have to do a thing.
**Milestone:** M0 · Rigged — all items done, awaiting the user's go for M1 (M1 checkpoint 2026-12-10 02:19 UTC) · **Deadline:** 2026-12-18 01:00 UTC (internal target 2026-12-17 01:00 UTC)
**Next action:** write M1 work items in docs/PLAN.md, then build the locked landing (D-007, brief .impeccable/surfaces/src-app-page-tsx.md) in the Next.js app on real onyx data, mobile-first
**Blocked on:** nothing

## Works (verified this session)
| Capability | Verified by | Evidence |
|---|---|---|
| Deploy a realm to onyx; gpao approves it in ~40 s | addpkg + qrender polling | E-001 |
| Direct-call change → relay diff with masked height line → Telegram ping in ~5 s | spike relay run, user confirmed receipt | E-002 |
| Starter app: thesis h1 server-rendered, previews, audit passes | starter self-test (no FAIL lines) | internal/design/audit/rig |
| Lint (0 warnings) and typecheck | `npm run lint`, `npm run typecheck` | this session |
| Relay daemon reaches onyx + Neon in production | heartbeat rows 00:15→00:21 UTC | E-006 |
| Design direction locked: live prototype reads onyx and picked up a real Post (block 1632159) | prototype v2 in internal/design/proto, screenshots at 375/1440 | D-007 |
| `belfry` realm v0: Watch/Unwatch/Link, Render directory, `WatchesAfter` for the relay; 6 tests incl. failure paths | `npm run gno:test`; Watch tx read back on onyx | E-004 |

## Deployed
| What | Network or environment | Address / URL | Last checked |
|---|---|---|---|
| Spike realm (throwaway) | onyx-1 | gno.land/r/g1hfk4wkyjvczxhccccvtyvrhtddhqx2p5esvw0a/bellspike | 2026-12-04 |
| Belfry realm v0 | onyx-1 | gno.land/r/g1hfk4wkyjvczxhccccvtyvrhtddhqx2p5esvw0a/belfry | 2026-12-04 |
| Web app (starter first screen) | Vercel production | https://belfry-sandy.vercel.app | 2026-12-05 |
| Relay hello-world daemon | Vercel production, iad1 | daemon `relay` — **scaled to 0 by override** (D-006) | 2026-12-05 |
| Neon Postgres `belfry-db` | free plan | `DATABASE_URL` | 2026-12-05 |

## Broken or unverified
- Realm Render says "1 pages" (plural); fix in realm v1 (realms are immutable)
- Token-level masking and the indirect-change sweep: not built (D-002 obligations)
- Relay held at 0 instances to save Hobby quota; must run continuously from 2026-12-08 (D-006)
- Adena signing from our own frontend: untested
- Relay ping format lacks the tx hash (spike); must cite block + tx (D-007)

## Claims not yet verified
- C-1 the thesis — needs masking + sweep built and proven (see EVIDENCE)

## Open questions
- Pursue the mainnet retention prize after judging? — the user, decide by M4
