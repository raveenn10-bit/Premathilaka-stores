-- A shop can sell a product, or a pack of it, at its own price. With no row here the normal selling price applies. Nothing existing is changed.
CREATE TABLE branch_prices (
  branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  pack_id TEXT REFERENCES product_packs(id) ON DELETE CASCADE,
  retail_cents INTEGER NOT NULL CHECK (retail_cents > 0),
  updated_at TEXT NOT NULL,
  PRIMARY KEY (branch_id, item_id),
  CHECK (item_id = COALESCE(pack_id, product_id))
);
CREATE INDEX idx_branch_prices_product ON branch_prices(product_id);
