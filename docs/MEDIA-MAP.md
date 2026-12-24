# Where the second photo pack is used

All photos in this pack are generated and illustrative. None shows the real shops, staff or stock. Product photos, names, prices and barcodes were not touched.

| Supplied file | On the site | Notes |
| --- | --- | --- |
| `hero/01`–`05` | `public/images/shop/hero/` | Slider from 768 px. Extra 1280 px copies for smaller screens. |
| `hero-mobile/01`–`05` | `public/images/shop/hero-m/` | Slider on phones, 720 × 900. Words sit under the photo. |
| `banners/01`–`08` | `public/images/shop/promo/` | "In the shop now" row. Christmas shows only between its dates in the admin (1–31 December). 07 shows a generated person at a counter. |
| `categories/*` (15) | `public/images/shop/cat/<icon>.webp` | Category tiles, category sheet, product filters |
| `icons/*` (8) | `public/images/shop/icon/` | Shortcuts and bill services. `basket` is not used yet. |
| `gallery/grocery-still-life` | `public/images/shop/gallery/` | About page, with a line saying it is an illustration |
| `gallery/bakery-illustration` | `public/images/shop/gallery/` | Held, not shown yet |
| `social/open-graph-grocery` | `public/images/shop/og-grocery.jpg` | Picture shown when a link is shared |

**Not used:** `brand/*` (the owner must approve a new logo first), the two social adverts (need approval before posting), and `gallery/checkout-illustration`, `gallery/grocery-portrait` and `services/counter-services-alternate` (people or a place that could be taken for the real shop). The pack has no provider logos, and none are shown.

`migrations/0006_shop_photos.sql` points the existing banners at the new files. It changes only banners that still use their starting photo, deletes nothing, and must be run on the live database when this version goes live.
