// One way to shorten what is too long to show whole, used on every page (critique 2, F5).
// The full value always stays in a title attribute or a link.

const ADDRESS = /^g1[0-9a-z]{38}$/;
/** A realm in a personal namespace: gno.land/r/<address>/… */
export const OWN_NAMESPACE = /^gno\.land\/r\/g1[0-9a-z]{38}\//;

/** A chip's label: the realm's name in a personal namespace, otherwise its path after r/ (gov/dao). */
export const chipLabel = (path: string): string =>
  OWN_NAMESPACE.test(path) ? (path.split("/").pop() ?? path) : path.replace(/^gno\.land\/r\//, "");

/** g1hfk4wk…w0a0: the first 8 and last 4 characters of a Gno address. */
export const shortAddr = (a: string | null | undefined): string => (a ? (a.length > 14 ? `${a.slice(0, 8)}…${a.slice(-4)}` : a) : "");

/** A transaction hash: the first 8 and last 6 characters. */
export const shortHash = (h: string): string => (h.length > 16 ? `${h.slice(0, 8)}…${h.slice(-6)}` : h);

/** gno.land/r/g1hfk4wk…w0a0/bellspike → r/g1hfk4wk…w0a0/bellspike: the address namespace shortened as shortAddr. */
export const shortPath = (path: string): string =>
  path
    .replace(/^gno\.land\//, "")
    .split("/")
    .map((p) => (ADDRESS.test(p) ? shortAddr(p) : p))
    .join("/");
