// Realm markdown made readable as plain text, for display only (the page card, the slip, the
// Telegram message). Diffing and masking always run on the raw lines; this never feeds them.
// The output is still plain text: React escapes it on the site, Telegram gets no parse mode.

export type PlainLine = { text: string; bullet: boolean; rule: boolean; quote: boolean; heading: 0 | 1 | 2 | 3 };

const RULE = /^\s*([-*_])(\s*\1){2,}\s*$/;
const HEADING = /^(#{1,6})\s+/;
const BULLET = /^\s*[-*+]\s+/;
const QUOTE = /^\s*(?:>\s?)+/;
const LINK = /!?\[([^\]]*)\]\([^)\s]*(?:\s+"[^"]*")?\)/g;
const ESCAPE = /\\([\\`*_{}[\]()#+\-.!|>~])/g;
const STRONG = /(\*\*|__)(?=\S)(.+?)(?<=\S)\1/g;
const EMPH = /(^|[\s(])([*_])(?=\S)([^*_]+?)(?<=\S)\2(?=$|[\s).,;:!?])/g;
const CODE = /`([^`]+)`/g;

/** Inline markdown only (links, code, emphasis, escapes): for a heading's text or a section name. */
export function plainInline(s: string): string {
  return s.replace(LINK, "$1").replace(CODE, "$1").replace(STRONG, "$2").replace(EMPH, "$1$3").replace(ESCAPE, "$1");
}

export function plainLine(line: string): PlainLine {
  if (RULE.test(line)) return { text: "", bullet: false, rule: true, quote: false, heading: 0 };
  let s = line;
  const quote = QUOTE.test(s);
  if (quote) s = s.replace(QUOTE, "");
  let heading: PlainLine["heading"] = 0;
  const h = HEADING.exec(s);
  if (h) {
    heading = Math.min(h[1].length, 3) as 1 | 2 | 3;
    s = s.slice(h[0].length);
  }
  const bullet = !h && BULLET.test(s);
  if (bullet) s = s.replace(BULLET, "");
  return { text: plainInline(s).trimEnd(), bullet, rule: false, quote, heading };
}

/** One line as plain text: a bullet becomes "•", a rule "———". */
export function plainText(line: string): string {
  const p = plainLine(line);
  if (p.rule) return "———";
  return `${p.bullet ? "• " : ""}${p.text}`;
}
