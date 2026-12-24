const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const seen = (e: Element) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < innerHeight; };
/** Sends a copy of the picture along an arc to the basket or bill, then bumps it. Decoration only: the item is already added. */
export function fly(from: Element | null | undefined, to: string) {
  if (!from || still() || !from.animate) return;
  const target = [...document.querySelectorAll(to)].find(seen); if (!target || !seen(from)) return;
  const a = from.getBoundingClientRect(), b = target.getBoundingClientRect(), size = Math.min(a.width, a.height, 170), c = from.cloneNode(true) as HTMLElement;
  c.removeAttribute("id"); c.setAttribute("aria-hidden", "true"); Object.assign(c.style, { position: "fixed", left: `${a.left + (a.width - size) / 2}px`, top: `${a.top + (a.height - size) / 2}px`, width: `${size}px`, height: `${size}px`, margin: "0", padding: "8px", zIndex: "70", pointerEvents: "none", borderRadius: "22px", background: "#fff", objectFit: "contain", boxShadow: "0 18px 40px -12px rgb(6 40 26 / .5)", transition: "none" });
  document.body.appendChild(c);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2), lift = Math.min(-60, dy * 0.25 - 90);
  const run = c.animate([{ transform: "translate(0,0) scale(1)", opacity: 1 }, { transform: `translate(${dx * 0.45}px,${dy * 0.35 + lift}px) scale(.72) rotate(-8deg)`, opacity: 1, offset: 0.45 }, { transform: `translate(${dx}px,${dy}px) scale(.12) rotate(14deg)`, opacity: 0.5 }], { duration: 720, easing: "cubic-bezier(.45,.05,.4,1)" });
  const end = () => { c.remove(); target.animate([{ transform: "scale(1)" }, { transform: "scale(1.16)" }, { transform: "scale(.95)" }, { transform: "scale(1)" }], { duration: 420, easing: "ease-out" }); };
  run.onfinish = end; run.oncancel = () => c.remove();
}
