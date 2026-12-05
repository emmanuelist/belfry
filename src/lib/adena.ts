// The Adena browser extension, called directly through window.adena. Types are copied from the
// published @adena-wallet/sdk 0.1.3 (bin/index.d.ts: AdenaWallet, AdenaResponse, TransactionParams,
// DoContractResponse) and @gnolang/tm2-js-client 3.3.0 (BroadcastTxCommitResult), keeping only what
// this site calls. The SDK itself is not installed: it pulls in web3auth and viem for social login,
// which Belfry doesn't use (docs/CONTEXT.md, SDKs and APIs).

import { ONYX } from "@core/onyx";

type AdenaResponse<D> = { code: number; status: "success" | "failure"; type: string; message: string; data: D };

type DeliverTx = { ResponseBase: { Error: unknown; Data: string | null; Log: string; Info: string }; GasWanted: string; GasUsed: string };
type BroadcastTxCommitResult = { check_tx: DeliverTx; deliver_tx: DeliverTx; hash: string; height: string };
/** What the Adena 1.23.1 extension actually returns from DoContract (seen 2026-12-05): a hex hash, no height. */
type ExtensionTxResult = { error: unknown; data: string | null; Log: string; hash: string };
type TxResult = Partial<BroadcastTxCommitResult> & Partial<ExtensionTxResult>;

type MsgCall = { caller: string; send: string; max_deposit: string; pkg_path: string; func: string; args: string[] };
type TransactionParams = {
  messages: { type: "/vm.m_call"; value: MsgCall }[];
  gasFee: number;
  gasWanted: number;
  memo?: string;
  networkInfo?: { chainId: string; rpcUrl: string };
};

type AdenaWallet = {
  AddEstablish(name: string, chainIds?: string | string[]): Promise<AdenaResponse<Record<string, never>>>;
  GetAccount(): Promise<AdenaResponse<{ address: string; chainId: string; coins: string; status: string }>>;
  GetNetwork(): Promise<AdenaResponse<{ chainId: string; networkName: string; rpcUrl: string }>>;
  AddNetwork(p: { chainId: string; chainName: string; rpcUrl: string }): Promise<AdenaResponse<unknown>>;
  SwitchNetwork(chainId: string): Promise<AdenaResponse<{ chainId: string }>>;
  DoContract(p: TransactionParams, options?: { withNotification?: boolean; isVisibleResult?: boolean } | boolean): Promise<AdenaResponse<TxResult>>;
  On(event: "changedAccount" | "changedNetwork", fn: (v: string) => void): void;
};

declare global {
  interface Window {
    adena?: AdenaWallet;
  }
}

export const INSTALL_URL = "https://www.adena.app/";
/** The fee Belfry asks for. Adena replaces it with its own estimate (about 0.006-0.009 GNOT for Belfry calls on onyx, docs/CONTEXT.md), so the site never quotes it. */
export const FEE_UGNOT = 1_000_000;

export type WalletErrorKind = "missing" | "locked" | "no_account" | "rejected" | "network" | "failed";

export class WalletError extends Error {
  readonly kind: WalletErrorKind;
  constructor(kind: WalletErrorKind, message: string) {
    super(message);
    this.kind = kind;
  }
}

/** The extension injects window.adena after page load; give it a moment before calling it missing. */
async function adena(): Promise<AdenaWallet> {
  for (let i = 0; i < 10 && !window.adena; i++) await new Promise((r) => setTimeout(r, 100));
  if (!window.adena) throw new WalletError("missing", "Adena isn't installed in this browser. It's an extension for desktop browsers.");
  return window.adena;
}

function fail(r: AdenaResponse<unknown>, what: string): never {
  if (r.type.endsWith("_REJECTED")) throw new WalletError("rejected", `You declined ${what} in Adena.`);
  if (r.type === "WALLET_LOCKED") throw new WalletError("locked", "Adena is locked. Unlock it, then try again.");
  if (r.type === "NO_ACCOUNT") throw new WalletError("no_account", "Adena has no account yet. Create or import one, then try again.");
  throw new WalletError("failed", r.message || `${what} failed (${r.type}).`);
}

/** Connects the site to Adena (one approval, once) and returns the account's g1 address on onyx. */
export async function connect(): Promise<string> {
  const w = await adena();
  const est = await w.AddEstablish("Belfry", ONYX.chainId);
  // A returning visitor gets status "failure" with type ALREADY_CONNECTED: that is a connection.
  if (est.status !== "success" && est.type !== "ALREADY_CONNECTED") fail(est, "the connection");
  const net = await w.GetNetwork();
  if (net.status !== "success") fail(net, "reading the network");
  if (net.data.chainId !== ONYX.chainId) {
    let sw = await w.SwitchNetwork(ONYX.chainId);
    if (sw.type === "UNADDED_NETWORK") {
      const add = await w.AddNetwork({ chainId: ONYX.chainId, chainName: "Gno.land onyx testnet", rpcUrl: ONYX.rpc });
      if (add.status !== "success") fail(add, "adding the onyx network");
      sw = await w.SwitchNetwork(ONYX.chainId);
    }
    if (sw.status !== "success" && sw.type !== "REDUNDANT_CHANGE_REQUEST") fail(sw, "switching to onyx");
  }
  const acct = await w.GetAccount();
  if (acct.status !== "success") fail(acct, "reading the account");
  if (!/^g1[0-9a-z]{38}$/.test(acct.data.address)) throw new WalletError("failed", "Adena returned an address Belfry can't read.");
  return acct.data.address;
}

/** Why a committed transaction failed, from the realm's panic text, in words a visitor can act on. */
function explain(log: string): string {
  const panic = /panic: ([^\n]+)/i.exec(log)?.[1] ?? log.split("\n")[0];
  if (/insufficient (funds|coins)|insufficient fee|not enough/i.test(log)) {
    return "This address doesn't have enough onyx GNOT for the 1 GNOT fee. Get free test tokens at faucet.gno.land, then try again.";
  }
  return panic.slice(0, 200);
}

/** A committed call: its hash (hex from the extension, base64 from the SDK shape), and its height when the wallet reports one. */
export type Sent = { hash: string; height: number | null };

/** Signs and broadcasts one call to a realm, and returns once the chain has committed it. */
export async function call(caller: string, pkg: string, func: string, args: string[], gasWanted: number): Promise<Sent> {
  const w = await adena();
  const r = await w.DoContract(
    {
      messages: [{ type: "/vm.m_call", value: { caller, send: "", max_deposit: "", pkg_path: pkg, func, args } }],
      gasFee: FEE_UGNOT,
      gasWanted,
      networkInfo: { chainId: ONYX.chainId, rpcUrl: ONYX.rpc },
    },
    { withNotification: false, isVisibleResult: false },
  );
  const d = r.data ?? {};
  const log = d.Log || d.deliver_tx?.ResponseBase?.Log || d.check_tx?.ResponseBase?.Log || "";
  if (r.status !== "success") {
    if (log) throw new WalletError("failed", explain(log));
    fail(r, "the transaction");
  }
  const err = d.error ?? d.deliver_tx?.ResponseBase?.Error ?? d.check_tx?.ResponseBase?.Error;
  if (err) throw new WalletError("failed", explain(log || "the transaction failed"));
  if (!d.hash) throw new WalletError("failed", "Adena didn't return a transaction hash.");
  const height = Number(d.height);
  return { hash: d.hash, height: Number.isSafeInteger(height) && height > 0 ? height : null };
}

/** A one-time Telegram link code: 22 characters of [A-Za-z0-9], with its hex sha256. */
export async function linkCode(): Promise<{ code: string; hash: string }> {
  const abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  // 62 symbols: rejecting bytes ≥ 248 (= 4 × 62) keeps every symbol equally likely.
  let code = "";
  while (code.length < 22) {
    for (const b of crypto.getRandomValues(new Uint8Array(32))) {
      if (b < 248 && code.length < 22) code += abc[b % 62];
    }
  }
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(code));
  const hash = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return { code, hash };
}
