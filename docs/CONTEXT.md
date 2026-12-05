# Context
Verified facts about everything Belfry depends on. Each entry says how it was verified, so no
session has to re-derive it or trust training data. Read before touching an integration.

## Platforms and environments
| Name | Kind | ID | Endpoint | Explorer / tools | Verified |
|---|---|---|---|---|---|
| Onyx (Test17) | Gno testnet, mainnet line, **submission target** | `onyx-1` | RPC `https://rpc.onyx.testnets.gno.land:443` · indexer `https://indexer.onyx.testnets.gno.land/graphql/query` · gnoweb `https://onyx.testnets.gno.land` | gnoscan.io, faucet.gno.land (hCaptcha, 100/200/300 GNOT) | docs networks page + queries, 2026-12-04 |
| Mainnet | Gno L1 | `gnoland-1` (since 2026-09-12) | RPC `https://rpc.gno.land:443` · indexer `https://indexer.gno.land/graphql/query` · gnoweb `https://gno.land` | gnockpit.gno.land, status.gno.land | queries 2026-12-04 |

| Vercel project `belfry` | Hosting (team `emmanuel-pauls-projects`, **Hobby**) | prj_dxIHSeLSi6cGfixcqJ4EytTSKSn8 | production https://belfry-sandy.vercel.app | `vercel ls belfry`, `vercel daemons inspect relay` | 2026-12-05 |
| Neon `belfry-db` | Postgres, free plan `free_v3`, via Vercel Marketplace | — | `DATABASE_URL` (+ `POSTGRES_*`, `PG*`) in Vercel env; local copy in `.env.local` via `vercel env pull` | Neon console via Vercel | 2026-12-05 |

## Chain calls we use
| Call | Exact form | Notes | Verified |
|---|---|---|---|
| Render a page | `abci_query?path="vm/qrender"&data=0x<hex("gno.land/r/x:path")>` → base64 markdown in `result.response.ResponseBase.Data` | Error `/vm.InvalidPkgPathError` for unknown or still-inert packages; a realm without Render returns empty Data | 2026-12-04 |
| Package status | `vm/qpkgmeta_json` with data = package path → `{"path","status":"live","creator","height","max_deposit"}` | Lets us tell "pending approval" from "live" | 2026-12-04 |
| Package files | `vm/qfile` with the package path → newline-separated file list | | 2026-12-04 |
| Call a function read-only | `vm/qeval` with data `gno.land/r/sys/users.ResolveName("belfry")` | Returns Go-quoted typed values: `("…" string)`, `(true bool)`, `(1 int)`; strings escape `\t`/`\n` (parsed by `parseGnoValue` in relay/src/core/ping.ts) | 2026-12-05 |
| Chain height | `GET /status` → `result.sync_info.latest_block_height` | Onyx blocks ~3–4 s apart in the samples | 2026-12-04 |
| Tx by hash | `GET /tx?hash=0x<hex of the base64 hash>` | Used for evidence captures | 2026-12-04 |
| Tx on gnoscan | `https://gnoscan.io/transactions/details?txhash=<base64 url-encoded, or hex>&chainId=onyx-1` | Both forms show block, func and fee (checked with E-008 and E-009 txs) | 2026-12-05 |
| Block time | RPC `block` with `params:["<height>"]` → `result.block.header.time` (RFC 3339, nanoseconds) | Block 1636626 → 2026-12-05T06:13:45.783813699Z, used for the slip's "after the block" | 2026-12-05 |
| Adena sets the fee | `DoContract`'s `gasFee`/`gasWanted` are replaced by Adena's own estimate: Belfry calls cost 0.0055-0.0090 GNOT on onyx (Watch 9,020 ugnot, Link ~5,600, Unwatch 8,414). Watch locks a storage deposit (~0.53 GNOT) that Unwatch refunds. Never quote a fixed fee in the UI | indexer `gas_fee` for belfry txs, E-012 | 2026-12-05 |
| next/og fonts | `ImageResponse` rejects variable TTFs (`Cannot read properties of undefined (reading '256')`) and ignores CSS `inset`; use static instances (Google Fonts CSS API with an old user agent serves TTF) and explicit left/top/width/height | local render, 2026-12-05 | 2026-12-05 |
| Next route announcer | Next renders a hidden element with `role="alert"`; a script waiting for `[role=alert]` must scope to `main` | demo script, 2026-12-05 | 2026-12-05 |
| Cache lifetime and slow reads | `cacheLife("minutes")` expires after 1 h; the next request then blocks on the whole read (the landing's waits for a block, up to ~12 s). For slow reads use `{ stale: 60, revalidate: 60, expire: 30 days }` so a quiet site serves the last copy and refreshes in the background. `expire` under 5 min or `stale` under 30 s drops the read out of the prerender | local production server timings, E-013 | 2026-12-05 |
| Indexer | GraphQL `getTransactions(where:{ block_height:{gt:N}, messages:{ value:{ MsgCall:{ pkg_path:{ eq:"…" } } } } }, limit)` with fragment `... on MsgCall { caller func pkg_path args }`; also `getBlocks`, `latestBlockHeight`, and GraphQL **subscriptions** `getTransactions` / `getBlocks` | Filters direct MsgCalls only; MsgRun and cross-realm effects need a sweep | 2026-12-04 |
| Deploy | `gnokey maketx addpkg -pkgdir . -pkgpath gno.land/r/<addr>/<name> -gas-fee 1000000ugnot -gas-wanted 20000000 -max-deposit 10000000ugnot -chainid onyx-1 -remote https://rpc.onyx.testnets.gno.land:443 <key>` | ~4.4M gas for a small realm | E-001 |
| Call | `gnokey maketx call -pkgpath … -func Post -args "…" -gas-fee 1000000ugnot -gas-wanted 5000000 -chainid onyx-1 -remote … <key>` | | E-002 |

## Gno language (v1.8.1) facts we rely on
- `gnomod.toml`: `module = "gno.land/r/<addr>/<name>"`, `gno = "0.9"`.
- Crossing functions take `cur realm` as the first parameter; callers pass `cross(cur)` (in tests: test functions take `(cur realm, t *testing.T)`).
- The caller's address is `cur.Previous().Address()`. `runtime.PreviousRealm()` does not exist in this version.
- `chain/runtime` provides `ChainHeight()`, `ChainID()`, `AssertOriginCall()`; tests use `testing.SetRealm(testing.NewUserRealm(addr))`.
- gnoweb renders `<gno-columns>`, `<gno-frame>`, `<gno-button href label variant />`, `<gno-details>`, alerts and forms (`p/jeronimoalbi/mdform`); production gnoweb strips raw HTML.
- Code submission on onyx and mainnet is **inert** until the gpao oracle enables it (automatic if it typechecks; ~40 s on onyx, E-001).

## SDKs and APIs
| Package / API | Pinned version | Calls we use | Verified in |
|---|---|---|---|
| Telegram Bot API | HTTPS, no SDK | `getMe`, `getUpdates`, `sendMessage {chat_id, text, disable_web_page_preview}` | live calls 2026-12-04 |
| @gnolang/gno-js-client / tm2-js-client | 4.0.0 available (not yet installed) | — | npm 2026-12-04 |
| Adena extension (window.adena) | 1.23.1 (Chrome Web Store id oefglhbffgfkcpboeackfgdagmlnihnh) | `AddEstablish(name, chainId?)`, `GetNetwork`, `SwitchNetwork("onyx-1")`, `AddNetwork`, `GetAccount`, `DoContract({messages:[{type:"/vm.m_call", value:{caller,send,max_deposit,pkg_path,func,args}}], gasFee, gasWanted, networkInfo})` | types from @adena-wallet/sdk 0.1.3 `bin/index.d.ts` (not installed); behaviour from live calls 2026-12-05, see Traps |
| @neondatabase/serverless | 1.2.2 (relay) | ``neon(DATABASE_URL)`` → tagged template ``sql`…` `` returning row objects | relay/node_modules/@neondatabase/serverless/index.d.ts:595 |

## Traps
- **Daemon quota (Hobby):** 420 GB-hours provisioned memory and 5 Active CPU-hours per month; one 1 GiB instance runs out in ~17.5 days and all daemons stop until the 1st. The relay is held at 0 instances by a scaling override; `vercel daemons scale relay --reset` restores the configured 1. Overrides win over `vercel.json`.
- **Daemons run only for production deployments**; previews don't start them. The daemon has no `HOSTNAME` env, so instance ids need another source.
- **Onyx RPC and indexer reset connections** (`ECONNRESET`, 2 of 3 relay runs on 2026-12-04). Every call needs retry with backoff, or the relay dies mid-change (E-002 log; first run crashed).
- **Rendered pages contain volatile values**: block heights, time-derived amounts, countdowns. 5 of the 25 busiest onyx realms changed every sample with no tx (E-003). Diff only after a tx touches the realm, and mask volatile tokens learned from no-tx samples.
- **Historical `vm/qrender` is unreliable**: `height=1000` errors, `height=1500000` returned the latest page. Keep our own snapshots.
- **`testing.SetRealm` only applies to the frame that calls it.** Called from a helper function, it has no effect on the test's later `cross(cur)` calls (all callers looked identical). Call it inline in the test body; use `testutils.TestAddress("name")` for user addresses.
- **`avl.Tree.Get` returns only the value** (nil when absent) in p/nt/avl/v0; `sort` has `Sort`/`Stable` over `sort.Interface` but no `Slice` helpers; a struct type can't share a name with a function (`Watch`).
- **`urequire.AbortsWithMessage(t, cur, msg, fn)`** takes the test's realm as its second argument.
- **zsh `path` variable**: `for path in …` in a shell loop overwrites `PATH`. Use another name.
- **`.env*` in .gitignore also hides `.env.example`**; the negation `!.env.example` is required.
- **Mainnet GNOT transfers** were locked at genesis (§126). `params/bank:p:restricted_denoms` returns `[]` on 2026-12-04 (a missing key returns `null`), so they appear unlocked; date of unlock unknown.
- **The indexer trails the chain by a few blocks.** A page re-read at the chain head can already show a call the indexer hasn't listed yet. The sweep once logged a real Post as an "indirect change" and saved it into the snapshot, so the tick found nothing to diff and no ping went out (2026-12-05). Only treat a change as indirect once `latestBlockHeight` ≥ the rendered height.
- **Postgres jsonb rejects `\u0000`** in strings (`unsupported Unicode escape sequence`). The mask key separator is `\u001f`.
- **React fetch memoization:** identical GETs within one server render return the same response, so two "separate" renders to learn the mask were one read. Vary a header (`x-belfry-read`) per read.
- **Only one Telegram `getUpdates` consumer per bot.** Stop the local relay before scaling the daemon up. A restarted local relay can also fail on `:8080` EADDRINUSE while the old one finishes its 25 s long-poll.
- **Daemon image (`node:26-slim`) has no `/etc/ssl/certs`**: OpenSSL logs a warning at start; Node's bundled CAs still serve HTTPS (Telegram, onyx, Neon all reached, E-008).
- **`vercel logs daemon` is not a source**: use `vercel logs runtime --query 'source:daemon' --since 10m`.
- **Adena 1.23.1 `DoContract` does not return the SDK's `BroadcastTxCommitResult`.** It returns `{status:"success", type:"TRANSACTION_SUCCESS", data:{error, data, Log, hash}}`, with the hash in **hex** (the indexer and gnokey use base64) and **no height**. Read either shape (src/lib/adena.ts).
- **Adena `AddEstablish` on a site that is already connected** returns `status:"failure", type:"ALREADY_CONNECTED"`. That is a connection, not an error. Connections are per hostname (localhost and the Vercel URL each need one).
- **Adena can't open its approval windows in headless Chromium**: `AddEstablish` returns `UNEXPECTED_ERROR` (code 9000) and no popup appears. Run the scripted browser headed. A locked wallet also fails; unlock through `chrome-extension://<id>/popup.html` first.
- **Adena's approval popup shows arguments reversed** (`yrfleb/...` for `.../belfry`; a hash appears backwards) because of its right-to-left truncation. Don't compare popup text with the signed value.
- **A read right after a commit can hit an RPC node one block behind**: `LinkedHash` returned the old value for ~1–3 s after `DoContract` returned. Re-read for a few seconds before reporting a mismatch.
- **Adena's onboarding requires ticking "I agree to the Terms of Use"**: the user does that step themselves (2026-12-05), never the script.
- **ESLint 10 with eslint-config-next 16.5 plugins** declaring peer ≤9: `npm ls` shows "invalid" but lint runs clean.

## Environment
| Var | Purpose | Where to get it |
|---|---|---|
| DATABASE_URL | Neon Postgres for the relay and web app | provisioned by the Neon integration; `vercel env pull` |
| GNO_RPC | Relay's chain RPC (defaults to onyx) | docs/CONTEXT.md platforms |
| TELEGRAM_BOT_TOKEN | Bot that sends pings (not yet set in Vercel) | @BotFather (`/newbot`); the bot is @belfry_ping_bot (was @realmwatch_test_bot until 2026-12-05); the relay keeps its update cursor per bot (`tg_offset:<bot id>`) because update ids restart with a new token |
| (local only) gnokey home | Testnet keys `deployer` (g1hfk4wkyjvczxhccccvtyvrhtddhqx2p5esvw0a) and `actor` (g1qm9x5kr0w7ujckwxhyfhs46wlwrna09sux0tra) | `~/.local/gno-keys/gnome`, outside the repo; recovery phrases there too |

## Gno traps found in M2 (2026-12-05)
- A user address can deploy packages under `gno.land/p/<its address>/…` as well as realms (E-015).
- Calling another realm's crossing function from a test: `bellrope.Pull(cross(cur), …)`, the same form as a local call.
- `uassert.PanicsWithMessage` takes a realm argument in v1.8.1, so it can't be used from a plain `p/` test (`func TestX(t *testing.T)`); recover in a small helper instead.
- A realm's Render may call another realm's non-crossing getter (`bellrope.Reading()`), as `r/nt/commondao` does with `users.ResolveAddress`.

