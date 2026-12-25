# Security

- **Database:** no address of its own on the internet. Only this Worker can read it, through a binding.
- **Access:** every API route names who may use it, and the server checks the role and the branch each time. `tests/security.mjs` reads the route list from the source, so a new open route fails the test.
- **Sign-in:** passwords and PINs are stored as salted PBKDF2 hashes, session tokens as SHA-256 hashes. The staff cookie is HttpOnly, Secure and SameSite=Strict.
- **Guessing:** 6 tries per name and address in 15 minutes, 60 per name in an hour, 5 wrong quick PINs, 5 wrong customer PINs in an hour. Each address may make 600 API requests and 60 sign-in requests a minute.
- **Private pages:** admin, till, account and bill pages are never cached or indexed.
- **Public bill link:** only what is printed on the bill. Staff notes, card references, refund reasons and internal IDs are removed.
- **Logs:** web addresses are logged without their query.
- **Older builds:** preview addresses are off.
- **Secrets:** kept in Cloudflare, never in this repository. Supplier invoices, costs and customer data must not be committed.

Known: `npm audit` reports a moderate issue in `fflate`, used by `satori` inside vinext's image generator. That generator is not part of our build.
