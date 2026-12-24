# Design system

Started from the UI/UX Pro Max skill and set by the client's media pack.

| Token | Light | Use |
| --- | --- | --- |
| Forest | `#1B4332` | Header, main buttons, shelf edge |
| Dark forest | `#122D21` | Footer |
| Ivory | `#F8F6F1` | Page background |
| Gold | `#C5A059` | Price tags and the one main action |
| Chili | `#B3341C` | Offers and errors |

- **Type:** Abhaya Libre for headings (one family covers Sinhala and Latin), Hanken Grotesk and Noto Sans Sinhala for text. All are served from our own domain.
- **Signature:** products stand on a green shelf edge that carries the price tag.
- **Touch:** controls are at least 44 px. The till keeps Pay in the same place at all times.
- **Motion:** product, list, menu and chart movement under half a second, slow photo changes on the home page. No animated backgrounds in the till. `prefers-reduced-motion` turns movement off.
- **Themes:** light and dark for management and the till. The website is light.
- **Photographs:** the client's media pack (generated, illustrative). Shop interiors and staff from the pack are not used, because they would look like photographs of the real shops. Products without a photo show a plain placeholder.
## Customer website (second redesign, 24 December 2026)

A lit stage in the shop's own logo colours. The owner asked for a hero like Paintzone and a header like Tondel. Colours and type are set in `app/globals.css` under `:root:has(.site)`; the till and admin keep their own set.

- **Colour:** Deep `#06281A`, Brand `#0B5A33`, Leaf `#4CA52A` (icons only), Gold `#FDB515` with dark text, white pages.
- **Type:** Plus Jakarta Sans, one 27 KB file, preloaded. Noto Sans Sinhala loads only on Sinhala pages.
- **Stage:** cut-out goods in `public/images/stage`, a large word behind them, a new light for each slide. Edited under Admin > Website as "Main showpiece".
- **Motion:** CSS only, plus one small observer for entrances. No GSAP or Embla. Reduced motion turns it off.
- **Speed:** pictures and fonts come straight from Cloudflare with cache headers, cards use 340px photos, home data is kept for 20 seconds.
- **Goods without a price:** name, pack, photo and an "Ask for price" WhatsApp button (`shopShowcase`). Goods whose name could not be read stay hidden. Turn it off under Admin > Website.
- **Phones:** shelves scroll sideways. Bottom bar and footer as before.

## Customer website (third version, client's master prompt)

This replaces the stage, leaves and marquee described above.

- **Colour:** Forest `#092D20`, Brand `#105B39`, Gold `#FFB914` with dark text, Ivory `#F3F5ED`, white pages.
- **Slider:** five wide photos, 380–520 px high, with real headings beside them. On phones the photo sits above the words. Previous, next, dots, pause, arrow keys and swipe. The old photo stays until the new one has faded in.
- **Phone bar:** Home, Categories, Search, Cart, Account. WhatsApp is the round button above it.
- **Footer:** four columns on a computer, folding groups on a phone (plain `details`, works without JavaScript).
- **Motion:** GSAP and ScrollTrigger load after the page is usable. Items below the fold start at 30% opacity, never hidden. Nothing moves with reduced motion.
