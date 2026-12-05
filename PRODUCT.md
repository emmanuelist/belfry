# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
People who follow Gno.land realms they don't control: DAO members watching `gov/dao` proposals, readers of boards, players and traders in game or market realms. They care about one page or one section of a page and want to know when it changes, without reloading it or writing code. (Confirmed 2026-12-05.)

Secondary audience during the hackathon: judges, who arrive cold through a link preview, often on a phone, with no wallet and no account.

## Product Purpose
When a transaction changes any Gno.land realm page, Belfry sends you the lines that changed, and the realm doesn't have to do a thing. Success: a subscriber gets a Telegram message within seconds of the block, showing exactly the lines that changed, citing the block height and tx hash so it can be checked.

## Positioning
Every Gno realm already publishes a human-readable page through `Render()`. Belfry watches that page itself, so it works on realms that were never written to notify anyone. Watches are on-chain (the `belfry` realm), so who watches what is public and verifiable. A neighbouring notification product on another chain would need each contract to emit events; Belfry needs nothing from the realm.

## Operating Context
- Realm pages are markdown, viewed in gnoweb at `gno.land/r/...[:path]`. Belfry speaks in those paths.
- Changes arrive per transaction: a block height, a tx hash, the caller, the realm called.
- Delivery is Telegram. Linking a chat uses a one-time code whose sha256 is committed on chain.
- Subscribing signs a transaction with the Adena wallet on the onyx-1 testnet.

## Capabilities and Constraints
- Watch a realm page or one section of it; unwatch; per-address quota (25); public watch counts.
- Diffs mask volatile tokens (block heights, timestamps) so only real changes ping. Indirect changes (MsgRun, cross-realm calls) are caught by a sweep. Both are being built (M2).
- Optional `p/feed` package lets a realm expose exact items for precise diffs.
- **Public change log** (confirmed 2026-12-05): the site shows the changes Belfry detected on watched pages (realm, block, tx, changed lines). Telegram chat links stay private.
- The relay is trusted for delivery. Never claim trustless delivery.
- Realm markdown from other realms is untrusted and is rendered sanitized.
- Testnet only (onyx-1).

## Brand Commitments
- Name: Belfry. The thesis sentence above is used verbatim on every surface.
- No fake data: every page, ping and count shown comes from the chain, the indexer or the relay's store.

## Evidence on Hand
- Real ping delivered end to end on onyx (docs/EVIDENCE.md E-002).
- Belfry realm v0 deployed with a real watch (E-004).
- No users, testimonials or usage numbers exist yet; none may be invented.

## Product Principles
1. The change is the product: show the changed lines first, everything else is context.
2. Every claim cites its block and tx so anyone can check it.
3. Ask nothing of realm authors.
4. A cold visitor sees it working before being asked to sign anything.
