<p align="center"><img src="docs/media/cover.png" alt="Belfry's home page: the village board realm read live from onyx-1, its moving block height masked, the newest notice lit, and the Telegram ping the relay sent for it" width="100%"></p>

# When a transaction changes any Gno.land realm page, Belfry sends you the lines that changed — and the realm doesn't have to do a thing.

[![ci](https://github.com/emmanuelist/belfry/actions/workflows/ci.yml/badge.svg)](https://github.com/emmanuelist/belfry/actions/workflows/ci.yml)

**[Live app](https://belfry-sandy.vercel.app)** · **[Demo video](https://youtu.be/U7QWm25nsSs)** · **[Telegram bot](https://t.me/belfry_bell_bot)** · **[The Belfry realm on onyx-1](https://onyx.testnets.gno.land/r/g1hfk4wkyjvczxhccccvtyvrhtddhqx2p5esvw0a/belfry/v1)** · [How it works](#how-it-works) · [Run it](#run-it)

Every Gno realm already publishes a human-readable page through `Render()`, but nothing tells you when one changes. Diffing those pages naively doesn't work: most of them print the block height or other counters, so they change on every block. Belfry learns which values move by themselves, masks them, and pings you on Telegram only when a line really changes, with the added and removed lines, the block and the transaction. The watched realm imports nothing and emits nothing; Belfry reads the same page gnoweb shows anyone.

## Proof: nothing here is a mockup

Everything below is live on the onyx-1 testnet now.

- **The demo page**, a village notice board anyone can post to: [`r/…/bellboard`](https://onyx.testnets.gno.land/r/g1hfk4wkyjvczxhccccvtyvrhtddhqx2p5esvw0a/bellboard). It prints "Read at block N", so it changes every block. Belfry masks that line.
- **A real ping**: a notice posted at block 1,646,331 ([transaction](https://gnoscan.io/transactions/details?txhash=ASeMIau1gybo2PT6fzXQ3xYwYOlQp%2FTUqgIFeM5LMXg%3D&chainId=onyx-1)) was sent to Telegram 7.4 s after its block. The site's first screen shows the relay's own record of it. Capture: [docs/evidence/E-022-bellboard-delivery.json](docs/evidence/E-022-bellboard-delivery.json).
- **Watches are on chain**: each one is a row in the [Belfry realm](https://onyx.testnets.gno.land/r/g1hfk4wkyjvczxhccccvtyvrhtddhqx2p5esvw0a/belfry/v1), owned by the address that made it. Only that address can remove it. Two of them watch the demo board and [`r/gov/dao`](https://onyx.testnets.gno.land/r/gov/dao).
- **Changes made through another realm are caught too**: a call to `bellrope` changes the `belltower` page with no call to `belltower`. Belfry re-reads watched pages about once a minute and pinged that change 39 s after its block, naming the transaction ([E-017](docs/EVIDENCE.md)).
- **Every claim on the site and in this README** has a row in the [claims table](docs/EVIDENCE.md) pointing at its proof, with a durable capture in [docs/evidence/](docs/evidence/).

### Verify without trusting this README

No wallet, no keys. Each command asks the onyx-1 node directly.

```bash
q() { curl -s "https://rpc.onyx.testnets.gno.land/abci_query?path=%22vm/$1%22&data=0x$(printf '%s' "$2" | xxd -p | tr -d '\n')" | jq -r .result.response.ResponseBase.Data | base64 -d; echo; }

# The demo page as the chain renders it now. Run it twice: only the block line moves.
q qrender 'gno.land/r/g1hfk4wkyjvczxhccccvtyvrhtddhqx2p5esvw0a/bellboard:'

# Every watch: id, owner, block, page, section.
q qeval 'gno.land/r/g1hfk4wkyjvczxhccccvtyvrhtddhqx2p5esvw0a/belfry/v1.WatchesAfter(0, 50)'
```

Then post a notice yourself: open the [board on gnoweb](https://onyx.testnets.gno.land/r/g1hfk4wkyjvczxhccccvtyvrhtddhqx2p5esvw0a/bellboard$help) and call `Post` with any wallet. The [live app](https://belfry-sandy.vercel.app) strikes the line a couple of seconds after it lands.

## How it works

```mermaid
flowchart LR
  you([You]) -- "Watch(page, section)<br>Adena wallet" --> realm[(belfry realm<br>on onyx-1)]
  you -- "/start code" --> bot[Telegram bot]
  idx[onyx indexer] -- "txs that called<br>a watched realm" --> relay
  realm -- "WatchesAfter" --> relay[Relay<br>Vercel daemon]
  node[onyx node] -- "vm/qrender:<br>the page" --> relay
  relay -- "masked diff,<br>block + tx" --> bot
  relay --> db[(Neon Postgres:<br>snapshots, cursor,<br>delivery log)]
```

1. **Watch.** One transaction to the `belfry` realm records the page and your address: the whole page, or one section of it ([`gno/r/belfry`](gno/r/belfry/belfry.gno)). Linking Telegram stores only a hash of a one-time code on chain. The bot checks it, so your chat id never touches the chain.
2. **Read.** The relay follows the indexer for transactions that call a watched realm, and re-renders the page after each one through `vm/qrender`. A sweep re-reads every watched page about once a minute to catch changes made through other realms ([`relay/src/relay.ts`](relay/src/relay.ts)).
3. **Mask.** Before a page counts as changed, the relay compares two renders taken a few blocks apart. Any number that moved with no transaction is volatile and is masked token by token, so "Read at block 1,646,331" never rings, while a count on the same line still does ([`relay/src/core/diff.ts`](relay/src/core/diff.ts)).
4. **Ping.** The added and removed lines go to every linked chat, citing the block and the full transaction hash. The delivery is logged, and the site shows it ([`relay/src/core/ping.ts`](relay/src/core/ping.ts)).

A realm that wants exact items instead of page lines can import [`gno/p/feed`](gno/p/feed/feed.gno). Belfry then reads its items (id, title, body) rather than diffing the page. It's optional, and nothing else needs it.

## Run it

```bash
git clone https://github.com/emmanuelist/belfry && cd belfry
npm ci
cd relay && npm ci && npm test   # 49 tests: diffing, masking, sections, messages, the bot; no keys, no network
```

The realm tests need the Gno toolchain (v1.8.1): `npm run gno:test` runs 18 tests across the realm, the feed package and the demo realms, including the failure paths: unauthorised unsubscribe, quota exceeded, empty and oversized paths.

The web app is Next.js 16 (`npm run dev`); the relay is a Node 26 daemon (`relay/`, `node src/main.ts`). Both read the onyx-1 RPC and indexer. The relay also needs `DATABASE_URL` and `TELEGRAM_BOT_TOKEN` (blank keys in [`.env.example`](.env.example)).

## Limits

- **Testnet only.** Everything runs on onyx-1 and every fee is test GNOT. Nothing is on mainnet yet.
- **The relay is trusted for delivery.** It reads the chain and sends the pings. Every ping cites the chain so it can be checked: the block and transaction behind it, or, for a change no call to the realm explains, the blocks it happened between. Delivery itself is not trustless.
- **One relay instance, on a free tier.** It runs on Vercel's free daemon quota and is scheduled to run continuously from 2026-12-08 through judging. While it's stopped, the site says so and watches wait on chain.
- **Indirect changes arrive within a sweep interval** (about 60 s), and when several transactions fall in that range the ping cites the range, not a single hash.
- **Telegram only.** One address can hold up to 25 watches. No audit.
