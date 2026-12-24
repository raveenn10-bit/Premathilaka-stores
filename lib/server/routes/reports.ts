import { addDays, all, first, setting, today, type Row } from "../db";
import { marks, route, zDate, type Ctx } from "../http";

/** Points spent are a discount, tax is owed to the state, and bill principal belongs to the biller: none of them count as sales revenue. */
async function totals(br: string[], from: string, to: string) {
  const m = marks(br.length);
  const [s, r, e, sv, vol, w] = await Promise.all([
    first(`SELECT COUNT(*) bills,COALESCE(SUM(total_cents),0) gross,COALESCE(SUM(points_value_cents),0) points,COALESCE(SUM(tax_cents),0) tax,COALESCE(SUM(cogs_cents),0) cogs,COALESCE(SUM(cogs_incomplete),0) incomplete,COALESCE(SUM(line_discount_cents+bill_discount_cents),0) discounts FROM sales WHERE branch_id IN (${m}) AND business_date BETWEEN ? AND ?`, ...br, from, to),
    first(`SELECT COUNT(*) n,COALESCE(SUM(r.value_cents),0) value,COALESCE(SUM(r.points_value_cents),0) points,COALESCE(SUM(r.cogs_returned_cents),0) cogs,COALESCE(SUM(CASE WHEN s.total_cents>0 THEN CAST(ROUND(1.0*r.value_cents*s.tax_cents/s.total_cents) AS INTEGER) ELSE 0 END),0) tax FROM refunds r JOIN sales s ON s.id=r.sale_id WHERE r.branch_id IN (${m}) AND r.business_date BETWEEN ? AND ?`, ...br, from, to),
    first(`SELECT COALESCE(SUM(amount_cents),0) v FROM expenses WHERE voided_at IS NULL AND branch_id IN (${m}) AND business_date BETWEEN ? AND ?`, ...br, from, to),
    first(`SELECT COALESCE(SUM(amount_cents),0) v FROM service_commissions WHERE branch_id IN (${m}) AND business_date BETWEEN ? AND ?`, ...br, from, to),
    first(`SELECT COUNT(*) n,COALESCE(SUM(amount_cents),0) v,COALESCE(SUM(status='pending'),0) pending FROM service_transactions WHERE status IN ('completed','pending') AND branch_id IN (${m}) AND business_date BETWEEN ? AND ?`, ...br, from, to),
    first(`SELECT COALESCE(SUM(cost_cents),0) v FROM inventory_movements WHERE kind IN ('damaged','expired') AND branch_id IN (${m}) AND business_date BETWEEN ? AND ?`, ...br, from, to),
  ]);
  const sales = s!.gross - s!.points - s!.tax - (r!.value - r!.points - r!.tax);
  const cogs = s!.cogs - r!.cogs, gp = sales - cogs;
  return { bills: s!.bills, gross_sales: s!.gross, refunds: r!.value, refund_count: r!.n, points_value: s!.points - r!.points, tax: s!.tax - r!.tax, discounts: s!.discounts, net_sales: sales, cogs, cogs_incomplete: s!.incomplete, gross_profit: gp, service_revenue: sv!.v, service_volume: vol!.v, service_count: vol!.n, service_pending: vol!.pending, write_offs: w!.v, expenses: e!.v, net_profit: gp + sv!.v - e!.v - w!.v };
}
const net = `SELECT business_date d,branch_id,total_cents-points_value_cents-tax_cents v FROM sales UNION ALL SELECT r.business_date,r.branch_id,-(r.value_cents-r.points_value_cents-CASE WHEN s.total_cents>0 THEN CAST(ROUND(1.0*r.value_cents*s.tax_cents/s.total_cents) AS INTEGER) ELSE 0 END) FROM refunds r JOIN sales s ON s.id=r.sale_id`;

async function report(c: Ctx) {
  const br = c.branches(), m = marks(br.length), d = zDate.catch(today()), from = d.parse(c.q("from") ?? today()), to = d.parse(c.q("to") ?? today()), a = [...br, from, to];
  const [sum, daily, byBranch, methods, top, cats, services, expenses, cash, staff] = await Promise.all([
    totals(br, from, to),
    all(`SELECT d,SUM(v) net_sales FROM (${net}) WHERE branch_id IN (${m}) AND d BETWEEN ? AND ? GROUP BY d ORDER BY d`, ...a),
    Promise.all(br.map(async (b) => ({ branch_id: b, ...(await first("SELECT name branch_name FROM branches WHERE id=?", b)), ...(await totals([b], from, to)) }))),
    all(`SELECT method,SUM(v) cents FROM (SELECT p.method,p.amount_cents v FROM payments p JOIN sales s ON s.id=p.sale_id WHERE s.branch_id IN (${m}) AND s.business_date BETWEEN ? AND ?
      UNION ALL SELECT method,-money_cents FROM refunds WHERE money_cents>0 AND branch_id IN (${m}) AND business_date BETWEEN ? AND ? UNION ALL SELECT 'credit',-credit_cents FROM refunds WHERE credit_cents>0 AND branch_id IN (${m}) AND business_date BETWEEN ? AND ?) GROUP BY method ORDER BY cents DESC`, ...a, ...a, ...a),
    all(`SELECT i.product_id,p.sku,p.name,p.brand,p.pack_size,SUM((i.qty_milli-i.returned_milli)*i.units_per_pack) qty_milli,SUM(CAST(ROUND(1.0*i.net_cents*(i.qty_milli-i.returned_milli)/i.qty_milli) AS INTEGER)) net_cents FROM sale_items i JOIN sales s ON s.id=i.sale_id JOIN products p ON p.id=i.product_id WHERE s.branch_id IN (${m}) AND s.business_date BETWEEN ? AND ? GROUP BY i.product_id HAVING qty_milli>0 ORDER BY net_cents DESC LIMIT 50`, ...a),
    all(`SELECT COALESCE(k.name,'Uncategorised') name,SUM(CAST(ROUND(1.0*i.net_cents*(i.qty_milli-i.returned_milli)/i.qty_milli) AS INTEGER)) net_cents FROM sale_items i JOIN sales s ON s.id=i.sale_id JOIN products p ON p.id=i.product_id LEFT JOIN categories k ON k.id=p.category_id WHERE s.branch_id IN (${m}) AND s.business_date BETWEEN ? AND ? GROUP BY k.id ORDER BY net_cents DESC`, ...a),
    all(`SELECT b.name,b.category,COUNT(*) n,SUM(t.amount_cents) principal_cents,SUM(CASE WHEN t.status='completed' THEN t.commission_cents ELSE 0 END) commission_cents,SUM(CASE WHEN t.status='completed' THEN t.service_charge_cents ELSE 0 END) charge_cents FROM service_transactions t JOIN billers b ON b.id=t.biller_id WHERE t.status IN ('completed','pending') AND t.branch_id IN (${m}) AND t.business_date BETWEEN ? AND ? GROUP BY b.id ORDER BY principal_cents DESC`, ...a),
    all(`SELECT category,SUM(amount_cents) cents FROM expenses WHERE voided_at IS NULL AND branch_id IN (${m}) AND business_date BETWEEN ? AND ? GROUP BY category ORDER BY cents DESC`, ...a),
    all(`SELECT s.id,b.name branch_name,u.name user_name,s.opened_at,s.closed_at,s.opening_cents,s.expected_cents,s.counted_cents,s.counted_cents-s.expected_cents diff_cents FROM cash_sessions s JOIN branches b ON b.id=s.branch_id JOIN users u ON u.id=s.user_id WHERE s.branch_id IN (${m}) AND s.business_date BETWEEN ? AND ? ORDER BY s.opened_at DESC LIMIT 200`, ...a),
    all(`SELECT u.name,COUNT(*) bills,SUM(s.total_cents) total_cents FROM sales s JOIN users u ON u.id=s.user_id WHERE s.branch_id IN (${m}) AND s.business_date BETWEEN ? AND ? GROUP BY u.id ORDER BY total_cents DESC`, ...a),
  ]);
  return { from, to, summary: sum, daily, branches: byBranch, methods, top, categories: cats, services, expenses, cash, staff };
}

async function dashboard(c: Ctx) {
  const br = c.branches(), m = marks(br.length), t = today(), pos = await setting("pos"), dow = (new Date(t).getUTCDay() + 6) % 7;
  const [td, yd, wk, mo, low, exp, points, sup, spark, open, review] = await Promise.all([
    totals(br, t, t), totals(br, addDays(t, -1), addDays(t, -1)), totals(br, addDays(t, -dow), t), totals(br, `${t.slice(0, 8)}01`, t),
    all(`SELECT p.id,p.name,p.brand,p.pack_size,b.name branch_name,COALESCE(i.qty_milli,0) qty_milli,p.min_stock_milli FROM products p JOIN branches b ON b.id IN (${m}) LEFT JOIN inventory_balances i ON i.branch_id=b.id AND i.product_id=p.id WHERE p.is_active=1 AND p.min_stock_milli>0 AND COALESCE(i.qty_milli,0)<=p.min_stock_milli ORDER BY 1.0*COALESCE(i.qty_milli,0)/p.min_stock_milli LIMIT 20`, ...br),
    all(`SELECT l.id,p.name,p.brand,p.pack_size,b.name branch_name,l.qty_milli,l.expiry,l.batch_no FROM stock_lots l JOIN products p ON p.id=l.product_id JOIN branches b ON b.id=l.branch_id WHERE l.branch_id IN (${m}) AND l.qty_milli>0 AND l.expiry<=? ORDER BY l.expiry LIMIT 20`, ...br, addDays(t, pos.expiry_alert_days ?? 30)),
    first("SELECT COALESCE(SUM(points_balance),0) balance,COUNT(*) customers FROM customers WHERE is_active=1"),
    all("SELECT id,name,balance_cents FROM suppliers WHERE balance_cents<>0 ORDER BY balance_cents DESC LIMIT 10"),
    all(`SELECT d,branch_id,SUM(v) v FROM (${net}) WHERE branch_id IN (${m}) AND d BETWEEN ? AND ? GROUP BY d,branch_id ORDER BY d`, ...br, addDays(t, -13), t),
    first(`SELECT COUNT(*) n FROM cash_sessions WHERE closed_at IS NULL AND branch_id IN (${m})`, ...br),
    first("SELECT COALESCE(SUM(status='unverified'),0) unverified,COUNT(*) total,(SELECT COUNT(*) FROM product_images WHERE status='pending') images FROM products"),
  ]);
  const detail: Row = await report({ ...c, q: (k: string) => (k === "from" ? `${t.slice(0, 8)}01` : k === "to" ? t : c.q(k)) } as Ctx);
  return { date: t, today: td, yesterday: yd, week: wk, month: mo, low_stock: low, expiring: exp, loyalty: points, suppliers: sup, trend: spark, open_drawers: open!.n, products: review, month_detail: { branches: detail.branches, methods: detail.methods, top: detail.top.slice(0, 8), cash: detail.cash.slice(0, 6) } };
}
export const reportRoutes = [route("GET", "/reports", "reports.view", report), route("GET", "/dashboard", "reports.view", dashboard)];
