# Premathilaka Stores

Public website, mobile till, stock, loyalty and bill-payment records for two shops, on one Cloudflare Worker with one D1 database.

Built by [Harsh Apex Digital Solutions](https://harshapex.com.lk).

## Run it locally

Needs Node 22 or later.

```sh
npm install
cp .dev.vars.example .dev.vars      # set SETUP_TOKEN to any 24+ characters
npm run db:migrate:local
npm run dev
```

Open `/setup`, enter the token and create the first administrator. The database starts with no products, prices, stock or customers.

| Command | What it does |
| --- | --- |
| `npm run typecheck`, `npm run lint` | Static checks |
| `npm run build` | Production build |
| `npm test` | Unit tests, then API tests against the built Worker (build first) |
| `npm run test:ui` | Opens every screen at three widths (needs Playwright) |

## Where things are

| Path | Contents |
| --- | --- |
| `app/(site)` | Public website, English and Sinhala |
| `app/pos` | Till |
| `app/admin` | Management screens |
| `app/api/[...path]` | One entry point for the API; each route names the permission it needs |
| `lib/server/routes` | Business rules |
| `lib/server/providers` | Pay&Go adapter |
| `migrations` | Database tables, triggers and starting settings |

## Stack

Next.js App Router API and React, run on Workers by [vinext](https://github.com/cloudflare/vinext) (Cloudflare's current recommendation for new Next.js projects), Tailwind CSS, shadcn-style components on Radix, Motion, D1 and R2.

## Documents

- [Deployment, secrets, backup and restore](docs/DEPLOYMENT.md)
- [First week: setting up the shops](docs/SHOP-SETUP.md)
- [Pay&Go](docs/PAYGO.md)
- [How the money and stock rules work](docs/RULES.md)
- [Design system](docs/DESIGN.md)
- [Test report and feature status](docs/STATUS.md)

Keep supplier invoices, product cost files and database exports out of this repository. `.gitignore` blocks CSV and Excel files.
