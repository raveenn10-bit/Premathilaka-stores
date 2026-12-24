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
## Customer website (December 2026 redesign)

The website has its own palette and type, set in `app/globals.css` under `:root:has(.site)`. The till and admin keep the older set, described further down.

- **Colour:** Forest `#174A35`, Deep `#103B29`, Fresh `#64A846` (icons and dots only; it fails contrast as text), Ivory `#F8F7F2`, Gold `#E9B949`, Text `#17241D`. Red appears only on reduced prices and stock warnings.
- **Type:** Manrope for headings, Inter for text, Noto Sans Sinhala for Sinhala. All self-hosted.
- **Pictures:** `slide-*`, `poster-*`, `cat-*` and `logo*` in `public/images`. They are illustrative and generated, supplied by the client. Categories without a picture show an icon. Product photos go through approval.
- **Motion:** GSAP for the slider text, scroll entrances and drift; Motion for cart, stepper and photos; CSS for drawers. Only transform and opacity move. Reduced motion turns it off.
- **Phones:** full-width search button, search overlay, bottom sheet for filters, and a bottom bar with Menu, Cart, Search, Account and WhatsApp.
- **Footer:** category row, centred logo, social links, "Reach us" with phone and branch boxes, two link columns. Same order on every width. Opening hours show beside "Reach us" when a published branch has them.

