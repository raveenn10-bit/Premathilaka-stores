import { gtinOk } from "./identity.ts";
/** Products without a maker's barcode get an EAN-8 in the range GS1 keeps for use inside a shop (it starts with 2). It is worked out from the product ID, so nothing is stored and it can never belong to another maker's goods. */
export function shopCode(sku: string): string | null {
  const m = /^PREM-(\d{1,6})$/i.exec(sku); if (!m) return null;
  const body = `2${m[1].padStart(6, "0")}`; for (let c = 0; c < 10; c++) if (gtinOk(body + c)) return body + c;
  return null;
}
export const fromShopCode = (code: string) => (/^2\d{7}$/.test(code) && gtinOk(code) ? `PREM-${String(Number(code.slice(1, 7))).padStart(4, "0")}` : null);
/** The same pack can be read as 12 digits (UPC-A) or 13 with a zero in front. */
export const sameCode = (a: string | null | undefined, b: string) => !!a && (a.toLowerCase() === b.toLowerCase() || (/^\d{12,13}$/.test(a) && /^\d{12,13}$/.test(b) && a.padStart(13, "0") === b.padStart(13, "0")));
