// Suggested category for each ID in the client's 236-product master file. Used only when an imported row has no category.
// Rows whose name could not be read from the invoice are left out, for the owner to decide.
const R: [cat: string, ids: string][] = [
  ["cat_choc", "1-8,11-35,45-59,65,122-126"], ["cat_biscuits", "9-10,36-44,174-176,211"], ["cat_cakes", "60-64,66-74,168-173,228-231"], ["cat_bakery", "81-84,135-136,165-167"],
  ["cat_dairy", "232"], ["cat_yoghurt", "101-102,108-109,113-117,233"], ["cat_juices", "76-80,95"], ["cat_drinks", "75,127-132,137-158,177-184,186-199"], ["cat_energy", "96-99,133-134,185,234-236"],
  ["cat_sauces", "89-94,106-107"], ["cat_produce", "103-105"], ["cat_snacks", "85-88,110-112,159-164,201,205,212,214,219-223"], ["cat_meat", "118-120"], ["cat_frozen", "121"], ["cat_tea", "224,226"],
];
export function masterCategory(sku: string, sourceRef: string | null) {
  const n = Number(/^PREM-(\d{4})$/.exec(sku)?.[1]);
  if (!n || !sourceRef?.startsWith("IMG-")) return null;
  return R.find(([, s]) => s.split(",").some((p) => { const [a, b = a] = p.split("-").map(Number); return n >= a && n <= b; }))?.[0] ?? null;
}
