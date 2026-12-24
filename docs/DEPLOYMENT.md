# Deployment

## 1. Create the resources (once)

```sh
npx wrangler login
npx wrangler d1 create premathilaka-stores
```

Put the printed `database_id` into `wrangler.jsonc`. Photos are stored in D1, so R2 is not needed. It can be added later (see the note in `wrangler.jsonc`); photos already in D1 keep working.

The site must run on Cloudflare Workers. It cannot run on Vercel, because the database and server code use the Workers runtime.

### Deploying from GitHub

In the Cloudflare dashboard, create a Worker from this repository. Build command `npm run build`, deploy command `npm run cf:deploy`, branch `main`. Each push then updates the site. When a push adds a file to `migrations/`, run `npm run db:migrate:remote` first: the token Cloudflare creates for builds has no D1 permission by default.

## 2. Create the tables

```sh
npm run db:migrate:remote
```

## 3. Deploy, then set secrets

```sh
npm run deploy
npx wrangler secret put SETUP_TOKEN     # 24 or more random characters
```

Open `https://<your-domain>/setup` and create the first administrator straight away. Then remove the token:

```sh
npx wrangler secret delete SETUP_TOKEN
```

| Name | Needed | Purpose |
| --- | --- | --- |
| `SETUP_TOKEN` | Once | Creates the first administrator. Useless after that. |
| `PAYGO_MODE` | Later | `off`, `sandbox` or `live` |
| `PAYGO_API_KEY` | Later | Pay&Go key |
| `PAYGO_WEBHOOK_SECRET` | Later | Checks that Pay&Go webhooks are genuine |

`DB` (D1) and `ASSETS` are bindings in `wrangler.jsonc`, not secrets.

## 4. Domain

Add the custom domain to the Worker in the Cloudflare dashboard. HTTPS is required for sign-in cookies, camera scanning and installing the app.

## Plan limits

Passwords are hashed with PBKDF2 at 100,000 rounds, which can exceed the CPU time allowed per request on the Workers Free plan. If sign-in fails with error 1102, move to the Workers Paid plan. Check current limits and prices on Cloudflare's site.

## Backup and restore

- **Point in time:** D1 Time Travel can return the database to an earlier minute within Cloudflare's retention window.

  ```sh
  npx wrangler d1 time-travel info premathilaka-stores
  npx wrangler d1 time-travel restore premathilaka-stores --timestamp=<ISO time>
  ```

- **Copy you keep:** run weekly and store it encrypted, away from this repository. It contains customer data and purchase costs.

  ```sh
  npx wrangler d1 export premathilaka-stores --remote --output=backups/premathilaka-$(date +%F).sql
  ```

- **Test a restore** into a new database before you need one:

  ```sh
  npx wrangler d1 create premathilaka-restore-test
  npx wrangler d1 execute premathilaka-restore-test --remote --file=backups/<file>.sql
  ```

Restoring replaces everything recorded after that point. Close all drawers first.

## Later changes to the database

Add a new numbered file in `migrations/`. Never edit a migration that has already run on the live database.
