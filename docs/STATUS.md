# Status and test report

Tested on 24 December 2026 against the production build, running locally on Cloudflare's own runtime (workerd) with a real D1 emulation. It has not yet been deployed or tested on the live Cloudflare network, on physical phones, or with printers and scanners.

## Results

| Check | Result |
| --- | --- |
| Type check, lint (no warnings allowed), production build | Pass |
| Unit tests: money, returns, points, product matching, barcodes | 7 of 7 |
| API tests | 21 of 21 |
| Browser check: 30 screens at 390, 820 and 1440 px, no errors and no sideways scrolling | Pass |
| Client's product file: 236 rows, 102 ready, 134 to check, 0 on sale after import | Pass |

The API tests include: the same bill sent five times at once, two tills selling the last units, the same points spent at two tills, simultaneous refunds, transfer steps racing each other, duplicate bill payments, forged webhooks, one branch reading another, cashiers and the public looking for purchase costs, and the drawer and reports agreeing with the ledger.

## Finished

- Website in English and Sinhala: home, products with search and filters, offers, loyalty, services, branches, about, contact, customer account, WhatsApp shopping list, search-engine files
- Till: search, categories, quick picks, keyboard scanners, camera scanning, packs, weighed goods, discounts, custom and wholesale prices, hold and resume, cash, card, transfer, credit and split payments, change, returns, reprints
- Receipts at 58 mm, 80 mm and A4 through the browser's print screen (which also saves PDF), and share links
- Two branches with separate stock, staff access, sales, expenses, drawers and reports, and transfers between them
- Stock: suppliers, orders, goods receipts, supplier returns and balances, batches, expiry, low stock, adjustments, opening counts, labels
- Loyalty: points, levels, groups, birthday rate, bonus offers, expiry, adjustments with a reason
- Bill payments and reloads in manual mode, with pending recovery and reconciliation
- Dashboard, reports, Excel export, PDF through printing
- Product import, approval, photo cropping and approval
- Six staff roles, audit trail, installable app

## Waiting for the client or outside parties

| Item | Needed |
| --- | --- |
| Live site | Cloudflare account, D1 created, domain |
| Selling prices | None are in the product file. Each product needs one before it can be sold. |
| Barcodes, categories, opening stock | Not in the product file |
| Branch names and addresses | From the owner |
| Loyalty rates | Owner's decision and approval |
| Pay&Go live payments | Merchant approval, keys and API reference (see PAYGO.md) |
| Logo | The media pack's emblem is a concept. It is used for the app icon only, until approved. |
| Product photos | All 236 supplied (PREM-0001 to PREM-0236). They are generated previews of branded packs, held as pending until the owner compares them with the real packs. |
| Real shop photos | From the owner. Current photographs are generated and illustrative. |

## Known limits

- Printing goes through the phone or computer's print screen. Direct printing to a named printer needs the hardware to be chosen and tested first.
- Customers cannot register or reset a PIN online, because there is no SMS service to prove who owns a number. Staff do both at the counter.
- Camera scanning is written but has not been tried on a physical phone.
- Points expire when a customer's account is next opened or used, not at midnight.
- `npm audit` reports moderate issues in build tools' dependencies. Review them with each upgrade.

## Website redesign

Done: header with search suggestions (names, brands, categories, Sinhala), banner slider, 15 categories, product rows, editorial banners, wishlist, cart drawer, checkout to WhatsApp, product page with branch availability, recently viewed, loyalty card, bills and reload page, new footer.

- Migration `0004_storefront.sql` adds banner columns, starting banners and categories. It deletes nothing. Apply it before deploying this code.
- Prices, offers and stock in the cart come from `/api/public/cart`; what the browser stores is ignored. Stock is shown as in stock, out of stock or "ask", never as a number.
- Every banner is edited under Admin > Website, including the dates it shows between.
- Delivery is off until the shop turns it on under Admin > Website.
- Import suggests a category for the master file's own IDs. The owner can change it; approval is still needed.
- Orders are WhatsApp messages. They are not saved in the system, and no money is taken online.
- The reference site onlinekade.lk refused automated visits, so only the client's footer screenshot was used.
- Not written: privacy policy, terms and returns pages. The shop must supply the wording.

## Storefront upgrade (branch `storefront-upgrade`)

Not live until approved. Type check, lint, build, 8 unit tests, 21 API tests, `tests/ui-check.mjs` and `tests/storefront.mjs` pass. Local, unthrottled home page: largest paint 0.64–0.73 s at six widths, layout shift 0. Lighthouse, real networks and physical phones have not been tested. To release: run migration 0006 on the live database, then merge to `main`.
