-- Money: integer cents (LKR x 100). Unit cost: integer e5 (LKR x 100000), so case costs divide without losing precision.
-- Quantity: integer thousandths (1.250 kg = 1250). Points: whole integers. Times: ISO-8601 UTC. business_date: Asia/Colombo.

CREATE TABLE roles (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, rank INTEGER NOT NULL, permissions TEXT NOT NULL CHECK (json_valid(permissions))
);
CREATE TABLE branches (
  id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, name TEXT NOT NULL, address TEXT, phone TEXT, whatsapp TEXT, hours TEXT, map_url TEXT,
  invoice_prefix TEXT NOT NULL UNIQUE, is_active INTEGER NOT NULL DEFAULT 1, show_on_web INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL
);
CREATE TABLE users (
  id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE COLLATE NOCASE, name TEXT NOT NULL, role_id TEXT NOT NULL REFERENCES roles(id),
  password_hash TEXT NOT NULL, is_active INTEGER NOT NULL DEFAULT 1, must_change_password INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, last_login_at TEXT
);
CREATE TABLE user_branches (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, branch_id TEXT NOT NULL REFERENCES branches(id), PRIMARY KEY (user_id, branch_id)
);
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, created_at TEXT NOT NULL, last_seen_at TEXT NOT NULL,
  expires_at TEXT NOT NULL, ip TEXT, user_agent TEXT
);
CREATE INDEX idx_sessions_user ON sessions(user_id);
CREATE TABLE rate_limits (key TEXT PRIMARY KEY, count INTEGER NOT NULL, reset_at INTEGER NOT NULL);
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL CHECK (json_valid(value)), updated_at TEXT NOT NULL, updated_by TEXT);
CREATE TABLE audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, user_id TEXT, user_name TEXT, branch_id TEXT, action TEXT NOT NULL,
  entity TEXT, entity_id TEXT, detail TEXT, ip TEXT
);
CREATE INDEX idx_audit_at ON audit_logs(at DESC);
CREATE INDEX idx_audit_entity ON audit_logs(entity, entity_id);
-- A document leaves each state exactly once: concurrent transitions collide on the primary key and roll back.
CREATE TABLE state_events (
  entity TEXT NOT NULL, entity_id TEXT NOT NULL, from_state TEXT NOT NULL, to_state TEXT NOT NULL, at TEXT NOT NULL, user_id TEXT,
  PRIMARY KEY (entity, entity_id, from_state)
);
CREATE TABLE doc_counters (branch_id TEXT NOT NULL, kind TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (branch_id, kind));

-- Catalogue
CREATE TABLE categories (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, name_si TEXT, slug TEXT NOT NULL UNIQUE, parent_id TEXT REFERENCES categories(id),
  icon TEXT, sort INTEGER NOT NULL DEFAULT 0, is_active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE suppliers (
  id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, contact TEXT, phone TEXT, email TEXT, address TEXT, notes TEXT,
  balance_cents INTEGER NOT NULL DEFAULT 0, is_active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL
);
CREATE TABLE products (
  id TEXT PRIMARY KEY, sku TEXT NOT NULL UNIQUE COLLATE NOCASE, slug TEXT NOT NULL UNIQUE, name TEXT NOT NULL, name_si TEXT, brand TEXT,
  category_id TEXT REFERENCES categories(id), supplier_id TEXT REFERENCES suppliers(id), pack_size TEXT, barcode TEXT UNIQUE,
  uom TEXT NOT NULL DEFAULT 'unit', case_qty INTEGER CHECK (case_qty IS NULL OR case_qty > 0),
  ref_cost_e5 INTEGER CHECK (ref_cost_e5 IS NULL OR ref_cost_e5 >= 0), purchase_uom TEXT,
  mrp_cents INTEGER CHECK (mrp_cents IS NULL OR mrp_cents > 0),
  retail_cents INTEGER CHECK (retail_cents IS NULL OR retail_cents > 0),
  wholesale_cents INTEGER CHECK (wholesale_cents IS NULL OR wholesale_cents > 0),
  min_stock_milli INTEGER NOT NULL DEFAULT 0 CHECK (min_stock_milli >= 0),
  status TEXT NOT NULL DEFAULT 'unverified' CHECK (status IN ('unverified','approved','rejected')),
  is_active INTEGER NOT NULL DEFAULT 0, show_on_web INTEGER NOT NULL DEFAULT 0, show_price_on_web INTEGER NOT NULL DEFAULT 0,
  is_featured INTEGER NOT NULL DEFAULT 0, quick_add INTEGER NOT NULL DEFAULT 0, description TEXT, description_si TEXT,
  source_ref TEXT, review_notes TEXT, identity_key TEXT NOT NULL, approved_by TEXT, approved_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  CHECK (is_active = 0 OR (status = 'approved' AND retail_cents IS NOT NULL)),
  CHECK (show_on_web = 0 OR status = 'approved'),
  CHECK (mrp_cents IS NULL OR retail_cents IS NULL OR retail_cents <= mrp_cents)
);
CREATE INDEX idx_products_identity ON products(identity_key);
CREATE INDEX idx_products_category ON products(category_id);
CREATE INDEX idx_products_web ON products(show_on_web, status);
CREATE TABLE product_packs (
  id TEXT PRIMARY KEY, product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE, label TEXT NOT NULL,
  units INTEGER NOT NULL CHECK (units > 0), barcode TEXT UNIQUE, mrp_cents INTEGER CHECK (mrp_cents IS NULL OR mrp_cents > 0),
  retail_cents INTEGER CHECK (retail_cents IS NULL OR retail_cents > 0), wholesale_cents INTEGER CHECK (wholesale_cents IS NULL OR wholesale_cents > 0),
  is_active INTEGER NOT NULL DEFAULT 1, UNIQUE (product_id, label),
  CHECK (mrp_cents IS NULL OR retail_cents IS NULL OR retail_cents <= mrp_cents)
);
CREATE TABLE product_images (
  id TEXT PRIMARY KEY, product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE, r2_key TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')), is_primary INTEGER NOT NULL DEFAULT 0,
  alt TEXT, uploaded_by TEXT, created_at TEXT NOT NULL
);
CREATE INDEX idx_images_product ON product_images(product_id);
CREATE TABLE promotions (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, name_si TEXT, product_id TEXT NOT NULL REFERENCES products(id), branch_id TEXT REFERENCES branches(id),
  price_cents INTEGER CHECK (price_cents IS NULL OR price_cents > 0), bonus_points INTEGER NOT NULL DEFAULT 0 CHECK (bonus_points >= 0),
  starts_on TEXT NOT NULL, ends_on TEXT NOT NULL, is_approved INTEGER NOT NULL DEFAULT 0, show_on_web INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL,
  CHECK (ends_on >= starts_on)
);
CREATE INDEX idx_promotions_product ON promotions(product_id);
CREATE TABLE banners (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, title_si TEXT, body TEXT, body_si TEXT, link TEXT, r2_key TEXT, placement TEXT NOT NULL DEFAULT 'hero',
  sort INTEGER NOT NULL DEFAULT 0, is_approved INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL
);

-- Import staging (private: may hold purchase costs)
CREATE TABLE import_batches (
  id TEXT PRIMARY KEY, file_name TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'staged' CHECK (status IN ('staged','committed','discarded')),
  total INTEGER NOT NULL, created_by TEXT, created_at TEXT NOT NULL, committed_at TEXT
);
CREATE TABLE import_rows (
  id TEXT PRIMARY KEY, batch_id TEXT NOT NULL REFERENCES import_batches(id) ON DELETE CASCADE, line INTEGER NOT NULL, data TEXT NOT NULL,
  issues TEXT NOT NULL DEFAULT '[]', severity TEXT NOT NULL DEFAULT 'ok' CHECK (severity IN ('ok','warning','duplicate','error')),
  duplicate_of TEXT, action TEXT NOT NULL DEFAULT 'import' CHECK (action IN ('import','merge','skip')), product_id TEXT
);
CREATE INDEX idx_import_rows ON import_rows(batch_id, line);

-- Stock: movements are the append-only truth; triggers maintain lots and balances in the same transaction.
CREATE TABLE stock_lots (
  id TEXT PRIMARY KEY, branch_id TEXT NOT NULL REFERENCES branches(id), product_id TEXT NOT NULL REFERENCES products(id), batch_no TEXT, expiry TEXT,
  unit_cost_e5 INTEGER CHECK (unit_cost_e5 IS NULL OR unit_cost_e5 >= 0), qty_milli INTEGER NOT NULL DEFAULT 0 CHECK (qty_milli >= 0),
  source TEXT NOT NULL, source_id TEXT, created_at TEXT NOT NULL
);
CREATE INDEX idx_lots_pick ON stock_lots(branch_id, product_id, qty_milli);
CREATE INDEX idx_lots_expiry ON stock_lots(expiry) WHERE expiry IS NOT NULL;
CREATE TABLE inventory_balances (
  branch_id TEXT NOT NULL REFERENCES branches(id), product_id TEXT NOT NULL REFERENCES products(id),
  qty_milli INTEGER NOT NULL DEFAULT 0 CHECK (qty_milli >= 0), PRIMARY KEY (branch_id, product_id)
);
CREATE TABLE inventory_movements (
  id TEXT PRIMARY KEY, at TEXT NOT NULL, business_date TEXT NOT NULL, branch_id TEXT NOT NULL REFERENCES branches(id), product_id TEXT NOT NULL REFERENCES products(id),
  lot_id TEXT NOT NULL REFERENCES stock_lots(id), kind TEXT NOT NULL CHECK (kind IN ('opening','purchase','sale','return','adjustment','damaged','expired','supplier_return','transfer_out','transfer_in')),
  qty_milli INTEGER NOT NULL CHECK (qty_milli <> 0), cost_cents INTEGER, ref_id TEXT, ref_item_id TEXT, reason TEXT, user_id TEXT
);
CREATE INDEX idx_mov_product ON inventory_movements(branch_id, product_id, at);
CREATE INDEX idx_mov_ref ON inventory_movements(ref_id);
CREATE INDEX idx_mov_item ON inventory_movements(ref_item_id);
CREATE TRIGGER trg_movement_apply AFTER INSERT ON inventory_movements BEGIN
  UPDATE stock_lots SET qty_milli = qty_milli + NEW.qty_milli WHERE id = NEW.lot_id;
  INSERT INTO inventory_balances (branch_id, product_id, qty_milli) SELECT NEW.branch_id, NEW.product_id, 0
    WHERE NOT EXISTS (SELECT 1 FROM inventory_balances WHERE branch_id = NEW.branch_id AND product_id = NEW.product_id);
  UPDATE inventory_balances SET qty_milli = qty_milli + NEW.qty_milli WHERE branch_id = NEW.branch_id AND product_id = NEW.product_id;
END;
CREATE TRIGGER trg_movement_no_update BEFORE UPDATE ON inventory_movements BEGIN SELECT RAISE(ABORT, 'LEDGER_IMMUTABLE'); END;
CREATE TRIGGER trg_movement_no_delete BEFORE DELETE ON inventory_movements BEGIN SELECT RAISE(ABORT, 'LEDGER_IMMUTABLE'); END;
CREATE TRIGGER trg_audit_no_update BEFORE UPDATE ON audit_logs BEGIN SELECT RAISE(ABORT, 'LEDGER_IMMUTABLE'); END;
CREATE TRIGGER trg_audit_no_delete BEFORE DELETE ON audit_logs BEGIN SELECT RAISE(ABORT, 'LEDGER_IMMUTABLE'); END;

CREATE TABLE stock_transfers (
  id TEXT PRIMARY KEY, transfer_no TEXT NOT NULL UNIQUE, from_branch TEXT NOT NULL REFERENCES branches(id), to_branch TEXT NOT NULL REFERENCES branches(id),
  status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested','approved','dispatched','received','cancelled')), note TEXT,
  created_by TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, CHECK (from_branch <> to_branch)
);
CREATE TABLE stock_transfer_items (
  id TEXT PRIMARY KEY, transfer_id TEXT NOT NULL REFERENCES stock_transfers(id), product_id TEXT NOT NULL REFERENCES products(id),
  qty_milli INTEGER NOT NULL CHECK (qty_milli > 0), received_milli INTEGER CHECK (received_milli IS NULL OR (received_milli >= 0 AND received_milli <= qty_milli)), UNIQUE (transfer_id, product_id)
);

-- Purchasing
CREATE TABLE purchase_orders (
  id TEXT PRIMARY KEY, po_no TEXT NOT NULL UNIQUE, branch_id TEXT NOT NULL REFERENCES branches(id), supplier_id TEXT NOT NULL REFERENCES suppliers(id),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','received','cancelled')), expected_on TEXT, note TEXT, created_by TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE purchase_order_items (
  id TEXT PRIMARY KEY, po_id TEXT NOT NULL REFERENCES purchase_orders(id), product_id TEXT NOT NULL REFERENCES products(id),
  qty_milli INTEGER NOT NULL CHECK (qty_milli > 0), unit_cost_e5 INTEGER
);
CREATE TABLE purchase_invoices (
  id TEXT PRIMARY KEY, grn_no TEXT NOT NULL UNIQUE, branch_id TEXT NOT NULL REFERENCES branches(id), supplier_id TEXT NOT NULL REFERENCES suppliers(id),
  supplier_invoice_no TEXT, invoice_date TEXT NOT NULL, po_id TEXT REFERENCES purchase_orders(id), total_cents INTEGER NOT NULL CHECK (total_cents >= 0),
  note TEXT, idempotency_key TEXT NOT NULL UNIQUE, business_date TEXT NOT NULL, created_by TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX uq_supplier_invoice ON purchase_invoices(supplier_id, supplier_invoice_no) WHERE supplier_invoice_no IS NOT NULL;
CREATE TABLE purchase_items (
  id TEXT PRIMARY KEY, invoice_id TEXT NOT NULL REFERENCES purchase_invoices(id), product_id TEXT NOT NULL REFERENCES products(id), pack_label TEXT NOT NULL,
  units_per_pack INTEGER NOT NULL CHECK (units_per_pack > 0), pack_qty_milli INTEGER NOT NULL CHECK (pack_qty_milli > 0), free_units_milli INTEGER NOT NULL DEFAULT 0,
  line_total_cents INTEGER NOT NULL CHECK (line_total_cents >= 0), unit_cost_e5 INTEGER NOT NULL, batch_no TEXT, expiry TEXT, lot_id TEXT NOT NULL
);
CREATE INDEX idx_purchase_items ON purchase_items(invoice_id);
CREATE TABLE supplier_ledger (
  id TEXT PRIMARY KEY, supplier_id TEXT NOT NULL REFERENCES suppliers(id), branch_id TEXT NOT NULL REFERENCES branches(id), at TEXT NOT NULL, business_date TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('invoice','payment','return','adjustment')), amount_cents INTEGER NOT NULL, method TEXT, ref_id TEXT, note TEXT,
  idempotency_key TEXT UNIQUE, user_id TEXT
);
CREATE INDEX idx_supplier_ledger ON supplier_ledger(supplier_id, at);
CREATE TRIGGER trg_supplier_ledger AFTER INSERT ON supplier_ledger BEGIN
  UPDATE suppliers SET balance_cents = balance_cents + NEW.amount_cents WHERE id = NEW.supplier_id;
END;

-- Customers and loyalty
CREATE TABLE customer_groups (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, points_pct INTEGER NOT NULL DEFAULT 100 CHECK (points_pct >= 0));
CREATE TABLE membership_tiers (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, min_lifetime_points INTEGER NOT NULL CHECK (min_lifetime_points >= 0), points_pct INTEGER NOT NULL DEFAULT 100 CHECK (points_pct >= 0));
CREATE TABLE customers (
  id TEXT PRIMARY KEY, customer_no TEXT NOT NULL UNIQUE, mobile TEXT NOT NULL UNIQUE, name TEXT NOT NULL, email TEXT, address TEXT, birthday TEXT,
  group_id TEXT REFERENCES customer_groups(id), pin_hash TEXT, points_balance INTEGER NOT NULL DEFAULT 0, lifetime_points INTEGER NOT NULL DEFAULT 0,
  credit_limit_cents INTEGER NOT NULL DEFAULT 0 CHECK (credit_limit_cents >= 0), credit_balance_cents INTEGER NOT NULL DEFAULT 0,
  registered_branch TEXT REFERENCES branches(id), is_active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL
);
CREATE TABLE customer_sessions (token_hash TEXT PRIMARY KEY, customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE, expires_at TEXT NOT NULL);
CREATE TABLE loyalty_transactions (
  id TEXT PRIMARY KEY, customer_id TEXT NOT NULL REFERENCES customers(id), branch_id TEXT, at TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('earn','bonus','redeem','expire','adjust','earn_reversal','redeem_reversal')), points INTEGER NOT NULL CHECK (points <> 0),
  expires_on TEXT, ref_id TEXT, reason TEXT, user_id TEXT, unique_key TEXT NOT NULL UNIQUE,
  CHECK (kind <> 'adjust' OR length(trim(reason)) > 0)
);
CREATE INDEX idx_loyalty_customer ON loyalty_transactions(customer_id, at);
CREATE TRIGGER trg_loyalty_guard BEFORE INSERT ON loyalty_transactions
WHEN NEW.kind IN ('redeem','expire','adjust') AND NEW.points < 0 AND (SELECT points_balance FROM customers WHERE id = NEW.customer_id) + NEW.points < 0
BEGIN SELECT RAISE(ABORT, 'INSUFFICIENT_POINTS'); END;
CREATE TRIGGER trg_loyalty_apply AFTER INSERT ON loyalty_transactions BEGIN
  UPDATE customers SET points_balance = points_balance + NEW.points,
    lifetime_points = lifetime_points + CASE WHEN NEW.kind IN ('earn','bonus','earn_reversal') THEN NEW.points ELSE 0 END WHERE id = NEW.customer_id;
END;
CREATE TRIGGER trg_loyalty_no_update BEFORE UPDATE ON loyalty_transactions BEGIN SELECT RAISE(ABORT, 'LEDGER_IMMUTABLE'); END;
CREATE TRIGGER trg_loyalty_no_delete BEFORE DELETE ON loyalty_transactions BEGIN SELECT RAISE(ABORT, 'LEDGER_IMMUTABLE'); END;
CREATE TABLE customer_ledger (
  id TEXT PRIMARY KEY, customer_id TEXT NOT NULL REFERENCES customers(id), branch_id TEXT NOT NULL, at TEXT NOT NULL, business_date TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('sale','payment','refund')), amount_cents INTEGER NOT NULL, method TEXT, ref_id TEXT, idempotency_key TEXT UNIQUE, user_id TEXT
);
CREATE INDEX idx_customer_ledger ON customer_ledger(customer_id, at);
CREATE TRIGGER trg_credit_guard BEFORE INSERT ON customer_ledger
WHEN NEW.kind = 'sale' AND (SELECT credit_balance_cents - credit_limit_cents FROM customers WHERE id = NEW.customer_id) + NEW.amount_cents > 0
BEGIN SELECT RAISE(ABORT, 'CREDIT_LIMIT'); END;
CREATE TRIGGER trg_credit_apply AFTER INSERT ON customer_ledger BEGIN
  UPDATE customers SET credit_balance_cents = credit_balance_cents + NEW.amount_cents WHERE id = NEW.customer_id;
END;

-- Cash drawer
CREATE TABLE cash_sessions (
  id TEXT PRIMARY KEY, branch_id TEXT NOT NULL REFERENCES branches(id), user_id TEXT NOT NULL REFERENCES users(id), opened_at TEXT NOT NULL, business_date TEXT NOT NULL,
  opening_cents INTEGER NOT NULL CHECK (opening_cents >= 0), closed_at TEXT, expected_cents INTEGER, counted_cents INTEGER CHECK (counted_cents IS NULL OR counted_cents >= 0), note TEXT
);
CREATE UNIQUE INDEX uq_open_session ON cash_sessions(branch_id, user_id) WHERE closed_at IS NULL;
CREATE TABLE cash_movements (
  id TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES cash_sessions(id), at TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('sale','refund','service','service_reversal','expense','cash_in','cash_out','supplier_payment','credit_payment')),
  amount_cents INTEGER NOT NULL CHECK (amount_cents <> 0), ref_id TEXT, note TEXT, user_id TEXT
);
CREATE INDEX idx_cash_mov ON cash_movements(session_id);
CREATE TRIGGER trg_cash_open BEFORE INSERT ON cash_movements WHEN (SELECT closed_at FROM cash_sessions WHERE id = NEW.session_id) IS NOT NULL
BEGIN SELECT RAISE(ABORT, 'CASH_SESSION_CLOSED'); END;
CREATE TRIGGER trg_cash_enough BEFORE INSERT ON cash_movements
WHEN NEW.amount_cents < 0 AND (SELECT opening_cents FROM cash_sessions WHERE id = NEW.session_id) + (SELECT COALESCE(SUM(amount_cents), 0) FROM cash_movements WHERE session_id = NEW.session_id) + NEW.amount_cents < 0
BEGIN SELECT RAISE(ABORT, 'DRAWER_SHORT'); END;

-- Sales
CREATE TABLE sales (
  id TEXT PRIMARY KEY, invoice_no TEXT NOT NULL UNIQUE, public_token TEXT NOT NULL UNIQUE, branch_id TEXT NOT NULL REFERENCES branches(id), user_id TEXT NOT NULL REFERENCES users(id),
  session_id TEXT NOT NULL REFERENCES cash_sessions(id), customer_id TEXT REFERENCES customers(id), at TEXT NOT NULL, business_date TEXT NOT NULL,
  gross_cents INTEGER NOT NULL, line_discount_cents INTEGER NOT NULL DEFAULT 0, bill_discount_cents INTEGER NOT NULL DEFAULT 0, total_cents INTEGER NOT NULL CHECK (total_cents >= 0),
  tax_cents INTEGER NOT NULL DEFAULT 0, tax_label TEXT, cogs_cents INTEGER NOT NULL DEFAULT 0, cogs_incomplete INTEGER NOT NULL DEFAULT 0,
  points_redeemed INTEGER NOT NULL DEFAULT 0, points_value_cents INTEGER NOT NULL DEFAULT 0, points_earned INTEGER NOT NULL DEFAULT 0, points_before INTEGER,
  cash_received_cents INTEGER, change_cents INTEGER NOT NULL DEFAULT 0, approved_by TEXT, note TEXT,
  refunded_cents INTEGER NOT NULL DEFAULT 0, idempotency_key TEXT NOT NULL UNIQUE, request_hash TEXT NOT NULL,
  CHECK (total_cents = gross_cents - line_discount_cents - bill_discount_cents), CHECK (refunded_cents <= total_cents)
);
CREATE INDEX idx_sales_branch_date ON sales(branch_id, business_date);
CREATE INDEX idx_sales_customer ON sales(customer_id, at);
CREATE TRIGGER trg_sale_session BEFORE INSERT ON sales WHEN (SELECT closed_at FROM cash_sessions WHERE id = NEW.session_id) IS NOT NULL
BEGIN SELECT RAISE(ABORT, 'CASH_SESSION_CLOSED'); END;
CREATE TABLE sale_items (
  id TEXT PRIMARY KEY, sale_id TEXT NOT NULL REFERENCES sales(id), product_id TEXT NOT NULL REFERENCES products(id), pack_id TEXT, name TEXT NOT NULL, name_si TEXT, pack_label TEXT,
  units_per_pack INTEGER NOT NULL DEFAULT 1, qty_milli INTEGER NOT NULL CHECK (qty_milli > 0), list_price_cents INTEGER NOT NULL, mrp_cents INTEGER, unit_price_cents INTEGER NOT NULL, price_level TEXT NOT NULL,
  promotion_id TEXT, gross_cents INTEGER NOT NULL, discount_cents INTEGER NOT NULL DEFAULT 0, net_cents INTEGER NOT NULL CHECK (net_cents >= 0), cogs_cents INTEGER,
  returned_milli INTEGER NOT NULL DEFAULT 0, CHECK (returned_milli >= 0 AND returned_milli <= qty_milli)
);
CREATE INDEX idx_sale_items_sale ON sale_items(sale_id);
CREATE INDEX idx_sale_items_product ON sale_items(product_id);
CREATE TABLE payments (
  id TEXT PRIMARY KEY, sale_id TEXT NOT NULL REFERENCES sales(id), method TEXT NOT NULL CHECK (method IN ('cash','card','bank_transfer','credit')),
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0), reference TEXT
);
CREATE INDEX idx_payments_sale ON payments(sale_id);
CREATE TABLE refunds (
  id TEXT PRIMARY KEY, refund_no TEXT NOT NULL UNIQUE, sale_id TEXT NOT NULL REFERENCES sales(id), branch_id TEXT NOT NULL REFERENCES branches(id), user_id TEXT NOT NULL, approved_by TEXT,
  at TEXT NOT NULL, business_date TEXT NOT NULL, value_cents INTEGER NOT NULL CHECK (value_cents >= 0), money_cents INTEGER NOT NULL DEFAULT 0, method TEXT, credit_cents INTEGER NOT NULL DEFAULT 0,
  points_restored INTEGER NOT NULL DEFAULT 0, points_value_cents INTEGER NOT NULL DEFAULT 0, points_reversed INTEGER NOT NULL DEFAULT 0, cogs_returned_cents INTEGER NOT NULL DEFAULT 0,
  reason TEXT NOT NULL, idempotency_key TEXT NOT NULL UNIQUE
);
CREATE INDEX idx_refunds_branch_date ON refunds(branch_id, business_date);
CREATE INDEX idx_refunds_sale ON refunds(sale_id);
CREATE TABLE refund_items (
  id TEXT PRIMARY KEY, refund_id TEXT NOT NULL REFERENCES refunds(id), sale_item_id TEXT NOT NULL REFERENCES sale_items(id), qty_milli INTEGER NOT NULL CHECK (qty_milli > 0),
  value_cents INTEGER NOT NULL, restocked INTEGER NOT NULL
);
CREATE TRIGGER trg_refund_item AFTER INSERT ON refund_items BEGIN
  UPDATE sale_items SET returned_milli = returned_milli + NEW.qty_milli WHERE id = NEW.sale_item_id;
END;
CREATE TABLE held_bills (id TEXT PRIMARY KEY, branch_id TEXT NOT NULL REFERENCES branches(id), user_id TEXT NOT NULL, label TEXT NOT NULL, cart TEXT NOT NULL CHECK (json_valid(cart)), created_at TEXT NOT NULL);

CREATE TABLE expenses (
  id TEXT PRIMARY KEY, branch_id TEXT NOT NULL REFERENCES branches(id), business_date TEXT NOT NULL, category TEXT NOT NULL, amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  method TEXT NOT NULL, note TEXT, voided_at TEXT, user_id TEXT NOT NULL, created_at TEXT NOT NULL, idempotency_key TEXT NOT NULL UNIQUE
);
CREATE INDEX idx_expenses ON expenses(branch_id, business_date);

-- Utility bills and reloads: principal is money held for the biller, never retail revenue.
CREATE TABLE billers (
  id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, category TEXT NOT NULL CHECK (category IN ('reload','electricity','water','telecom','television','other')),
  commission_bp INTEGER CHECK (commission_bp IS NULL OR (commission_bp >= 0 AND commission_bp <= 10000)), service_charge_cents INTEGER NOT NULL DEFAULT 0 CHECK (service_charge_cents >= 0),
  provider_code TEXT, is_active INTEGER NOT NULL DEFAULT 1, show_on_web INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE service_transactions (
  id TEXT PRIMARY KEY, service_no TEXT NOT NULL UNIQUE, public_token TEXT NOT NULL UNIQUE, branch_id TEXT NOT NULL REFERENCES branches(id), user_id TEXT NOT NULL REFERENCES users(id), session_id TEXT NOT NULL REFERENCES cash_sessions(id),
  biller_id TEXT NOT NULL REFERENCES billers(id), mode TEXT NOT NULL CHECK (mode IN ('manual','sandbox','live')), provider TEXT NOT NULL, account_no TEXT NOT NULL,
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0), service_charge_cents INTEGER NOT NULL DEFAULT 0 CHECK (service_charge_cents >= 0), commission_cents INTEGER NOT NULL DEFAULT 0 CHECK (commission_cents >= 0),
  method TEXT NOT NULL CHECK (method IN ('cash','card','bank_transfer')), provider_ref TEXT, status TEXT NOT NULL CHECK (status IN ('pending','completed','failed','reversed')),
  reconciled_at TEXT, reconciled_by TEXT, at TEXT NOT NULL, business_date TEXT NOT NULL, note TEXT, idempotency_key TEXT NOT NULL UNIQUE,
  CHECK (status <> 'completed' OR provider_ref IS NOT NULL)
);
CREATE UNIQUE INDEX uq_provider_ref ON service_transactions(provider, provider_ref) WHERE provider_ref IS NOT NULL;
CREATE INDEX idx_service_branch_date ON service_transactions(branch_id, business_date);
CREATE TABLE service_commissions (
  id TEXT PRIMARY KEY, service_id TEXT NOT NULL REFERENCES service_transactions(id), branch_id TEXT NOT NULL, business_date TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('commission','service_charge','reversal')), amount_cents INTEGER NOT NULL, at TEXT NOT NULL
);
CREATE INDEX idx_commission ON service_commissions(branch_id, business_date);
CREATE TABLE webhook_events (id TEXT PRIMARY KEY, provider TEXT NOT NULL, received_at TEXT NOT NULL, payload TEXT NOT NULL, processed INTEGER NOT NULL DEFAULT 0);
