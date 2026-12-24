export class AppError extends Error {
  constructor(public status: number, public code: string, message: string, public detail?: unknown) {
    super(message);
  }
}
export const bad = (msg: string, code = "INVALID", detail?: unknown) => new AppError(422, code, msg, detail);
export const conflict = (msg: string, code = "CONFLICT", detail?: unknown) => new AppError(409, code, msg, detail);
export const notFound = (what = "Record") => new AppError(404, "NOT_FOUND", `${what} was not found.`);

/** Turns database guard failures into messages a cashier can act on. */
export function translate(e: unknown): AppError | null {
  if (e instanceof AppError) return e;
  const m = e instanceof Error ? e.message : String(e);
  if (m.includes("INSUFFICIENT_POINTS")) return conflict("The customer does not have enough points.", "INSUFFICIENT_POINTS");
  if (m.includes("CREDIT_LIMIT")) return conflict("This sale would exceed the customer's credit limit.", "CREDIT_LIMIT");
  if (m.includes("CASH_SESSION_CLOSED")) return conflict("The cash drawer has been closed. Open it again to continue.", "NO_CASH_SESSION");
  if (m.includes("DRAWER_SHORT")) return conflict("There is not enough cash in your drawer. Record cash in first.", "DRAWER_SHORT");
  if (m.includes("LEDGER_IMMUTABLE")) return conflict("Ledger entries cannot be changed.", "LEDGER_IMMUTABLE");
  if (/CHECK constraint failed: qty_milli/.test(m)) return conflict("Stock changed while saving. Please try again.", "STOCK_RACE");
  if (/CHECK constraint failed: returned_milli/.test(m)) return conflict("Those items were already returned.", "ALREADY_RETURNED");
  if (/CHECK constraint failed: mrp_cents/.test(m)) return bad("Selling price cannot be higher than MRP.", "ABOVE_MRP");
  if (/UNIQUE constraint failed: state_events/.test(m)) return conflict("Someone else already updated this record. Refresh and check its status.", "STATE_CHANGED");
  if (/UNIQUE constraint failed: service_transactions\.provider/.test(m)) return conflict("That provider reference is already recorded.", "DUPLICATE_REFERENCE");
  if (/UNIQUE constraint failed: purchase_invoices\.supplier/.test(m)) return conflict("That supplier invoice number is already recorded.", "DUPLICATE_INVOICE");
  if (/UNIQUE constraint failed: cash_sessions/.test(m)) return conflict("Your cash drawer is already open.", "SESSION_OPEN");
  const u = /UNIQUE constraint failed: (\w+)\.(\w+)/.exec(m);
  if (u) return conflict(u[2] === "idempotency_key" ? "This request was already processed." : `That ${u[2].replace(/_/g, " ")} is already in use.`, "DUPLICATE");
  if (m.includes("FOREIGN KEY")) return conflict("This record is linked to other records.", "LINKED");
  if (m.includes("CHECK constraint")) return bad("Some values are not allowed.", "INVALID");
  return null;
}
