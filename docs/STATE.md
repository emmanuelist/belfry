# State
_Last verified: 2026-12-05 06:20 UTC at the relay v1 commits_

**Thesis:** When a transaction changes any Gno.land realm page, Belfry sends you the lines that changed — and the realm doesn't have to do a thing.
**Milestone:** M1 · Walking skeleton (checkpoint 2026-12-10 02:19 UTC); M0 done 2026-12-05 · **Deadline:** 2026-12-18 01:00 UTC (internal target 2026-12-17 01:00 UTC)
**Next action:** Watch + Link from the site with Adena (PLAN M1 items 5–6): sign `Watch` and `Link` on onyx from the deployed site, read the realm back, open the bot deep link; relay goes continuous on 2026-12-08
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
| `belfry` realm v0: Watch/Unwatch/Link, Render directory, `WatchesAfter` for the relay; 6 tests incl. failure paths | `npm run gno:test`; Watch tx read back on onyx | E-004 |

## Deployed
| What | Network or environment | Address / URL | Last checked |
|---|---|---|---|
| Spike realm (throwaway) | onyx-1 | gno.land/r/g1hfk4wkyjvczxhccccvtyvrhtddhqx2p5esvw0a/bellspike | 2026-12-04 |
| Belfry realm v0 | onyx-1 | gno.land/r/g1hfk4wkyjvczxhccccvtyvrhtddhqx2p5esvw0a/belfry | 2026-12-04 |
| Web app (landing, D-007) | Vercel production | https://belfry-sandy.vercel.app | 2026-12-05 |
| Relay v1 daemon | Vercel production, iad1 | daemon `relay` (@realmwatch_test_bot) — **scaled to 0 by override** after the E-008 run (D-006) | 2026-12-05 |
| Neon Postgres `belfry-db` | free plan | `DATABASE_URL` | 2026-12-05 |

## Broken or unverified
- Realm Render says "1 pages" (plural); fix in realm v1 (realms are immutable)
- Indirect-change sweep pings nobody yet: v1 learns volatile tokens and logs indirect changes only (M2, D-002)
- Landing's message bubble is a preview built from the tx, labelled so, until the relay logs deliveries
- Relay held at 0 instances to save Hobby quota; must run continuously from 2026-12-08 (D-006)
- Adena signing from our own frontend: untested
- The bot only answers while the daemon runs; at 0 instances a /start waits until it scales up (Telegram keeps updates ~24 h)

## Claims not yet verified
- C-1 the thesis — direct calls proven end to end (E-008); the indirect-change sweep still needed for "any" (see EVIDENCE)

## Open questions
- Pursue the mainnet retention prize after judging? — the user, decide by M4
