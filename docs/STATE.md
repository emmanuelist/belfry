# State
_Last verified: 2026-12-04 23:50 UTC at foundation commit_

**Thesis:** When a transaction changes any Gno.land realm page, Belfry sends you the lines that changed — and the realm doesn't have to do a thing.
**Milestone:** M0 · Rigged (checkpoint 2026-12-06 02:59 UTC) · **Deadline:** 2026-12-18 01:00 UTC (internal target 2026-12-17 01:00 UTC)
**Next action:** write `gno/r/belfry` v0 (Watch / Unwatch / Render) with tests and deploy it to onyx (PLAN M0 item 3)
**Blocked on:** GitHub repo visibility and Vercel project need the user's OK (M0 item 4)

## Works (verified this session)
| Capability | Verified by | Evidence |
|---|---|---|
| Deploy a realm to onyx; gpao approves it in ~40 s | addpkg + qrender polling | E-001 |
| Direct-call change → relay diff with masked height line → Telegram ping in ~5 s | spike relay run, user confirmed receipt | E-002 |
| Starter app: thesis h1 server-rendered, previews, audit passes | starter self-test (no FAIL lines) | internal/design/audit/rig |
| Lint (0 warnings) and typecheck | `npm run lint`, `npm run typecheck` | this session |

## Deployed
| What | Network or environment | Address / URL | Last checked |
|---|---|---|---|
| Spike realm (throwaway) | onyx-1 | gno.land/r/g1hfk4wkyjvczxhccccvtyvrhtddhqx2p5esvw0a/bellspike | 2026-12-04 |
| Web app | — | not deployed | — |

## Broken or unverified
- Token-level masking and the indirect-change sweep: not built (D-002 obligations)
- Relay host and store: undecided (M0 item 5)
- Adena signing from our own frontend: untested

## Claims not yet verified
- C-1 the thesis — needs masking + sweep built and proven (see EVIDENCE)

## Open questions
- GitHub repo visibility (private until judging?) and Vercel project creation — the user
- Pursue the mainnet retention prize after judging? — the user, decide by M4
