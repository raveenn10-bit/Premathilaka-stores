# Pay&Go

**Status: manual mode.** Staff pay through the provider's own app or terminal and record the result. The system cannot send a live payment.

## What is built

- Bearer-key requests to `https://paygo.lk/api/v1` with an `Idempotency-Key` header
- Webhook endpoint `/api/webhooks/paygo`, checking `X-PayGo-Signature` (HMAC-SHA256, five-minute limit)
- Payments saved as pending before a request leaves, so an unanswered request can be checked later
- Timeouts treated as "unknown", never as "failed"

These follow the public page https://paygo.lk/developers/docs as read in December 2026.

## What is missing

The public page names the bill-collection operations but does not give their paths, fields or amount units. None have been guessed. To finish:

1. Register the business as a Pay&Go merchant and get approval for bill collection.
2. Get sandbox keys and the API reference from the Pay&Go console.
3. Write the five functions of `BillProvider` in `lib/server/providers/paygo.ts` from that reference.
4. Set `PAYGO_API_KEY`, `PAYGO_WEBHOOK_SECRET` and `PAYGO_MODE=sandbox`. Enter each biller's Pay&Go code under Bills & reload, Billers.
5. Add the "Pay with Pay&Go" choice to the payment form (the API already accepts `mode: "api"`).
6. Test success, decline, timeout, duplicate and webhook cases in the sandbox. Decide how webhook events update a payment.
7. Change to live keys and `PAYGO_MODE=live`.

A key that does not match the mode keeps the module off.
