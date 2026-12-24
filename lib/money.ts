// Pure arithmetic shared by client and server. Integers only.
export const UNIT = 1000;

const lkr = new Intl.NumberFormat("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const money = (cents: number | null | undefined) => (cents == null ? "—" : `Rs. ${lkr.format(cents / 100)}`);
export const amount = (cents: number | null | undefined) => (cents == null ? "—" : lkr.format(cents / 100));
export const qtyText = (milli: number) => (milli / UNIT).toLocaleString("en-LK", { maximumFractionDigits: 3 });

/** Parses "1,250.50" into 125050. Returns null for blank or malformed text, never a guess. */
export function parseCents(text: string | number | null | undefined): number | null {
  const v = scaled(text, 2);
  return v;
}
export const parseE5 = (text: string | number | null | undefined) => scaled(text, 5);
export const parseMilli = (text: string | number | null | undefined) => scaled(text, 3);

function scaled(text: string | number | null | undefined, digits: number): number | null {
  if (text == null) return null;
  const s = String(text).trim().replace(/^(rs\.?|lkr)\s*/i, "").replace(/,/g, "");
  const m = /^(\d{1,12})(?:\.(\d*))?$/.exec(s);
  if (!m) return null;
  const frac = (m[2] ?? "").replace(/0+$/, "");
  if (frac.length > digits) return null;
  return Number(m[1]) * 10 ** digits + Number(frac.padEnd(digits, "0") || 0);
}

export const lineGross = (unitCents: number, qtyMilli: number) => Math.round((unitCents * qtyMilli) / UNIT);
export const costOf = (unitCostE5: number, qtyMilli: number) => Math.round((unitCostE5 * qtyMilli) / (UNIT * 1000));

/** Splits total across weights so the parts always add back to total (largest remainder). */
export function allocate(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum <= 0 || total === 0) return weights.map(() => 0);
  const exact = weights.map((w) => (total * w) / sum);
  const out = exact.map(Math.floor);
  let left = total - out.reduce((a, b) => a + b, 0);
  const order = exact.map((e, i) => [e - Math.floor(e), i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (const [, i] of order) {
    if (left <= 0) break;
    out[i]++;
    left--;
  }
  return out;
}

/** Cumulative share: at done === whole the full value is returned, so partial returns never drift. */
export const cumulativeShare = (value: number, done: number, whole: number) =>
  done >= whole ? value : Math.floor((value * done) / whole);

export interface EarnRule {
  approved: boolean;
  earn_spend_cents: number | null;
  earn_points: number;
}
export function earnedPoints(rule: EarnRule, spendCents: number, pcts: number[]): number {
  if (!rule.approved || !rule.earn_spend_cents || spendCents <= 0) return 0;
  const base = Math.floor(spendCents / rule.earn_spend_cents) * rule.earn_points;
  return Math.floor(pcts.reduce((v, p) => (v * p) / 100, base));
}
