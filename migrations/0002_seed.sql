-- Structure only: no demo products, prices, stock, customers or transactions.
INSERT INTO roles (id, name, rank, permissions) VALUES
 ('super_admin','Super Admin',100,'["*"]'),
 ('owner','Owner',90,'["*"]'),
 ('branch_manager','Branch Manager',50,'["pos.sell","pos.custom_price","pos.discount","pos.discount_unlimited","pos.credit","pos.refund","sales.view","products.view","products.manage","cost.view","inventory.view","inventory.adjust","transfers.manage","transfers.approve","purchasing.manage","customers.manage","customers.credit","services.record","services.reconcile","cash.session","cash.view_all","expenses.manage","reports.view"]'),
 ('inventory_manager','Inventory Manager',30,'["products.view","products.manage","cost.view","inventory.view","inventory.adjust","transfers.manage","purchasing.manage","import.manage"]'),
 ('accountant','Accountant',30,'["products.view","cost.view","sales.view","inventory.view","purchasing.view","suppliers.pay","customers.manage","services.reconcile","cash.view_all","expenses.manage","reports.view"]'),
 ('cashier','Cashier',10,'["pos.sell","pos.discount","products.view","customers.manage","services.record","cash.session"]');

INSERT INTO branches (id, code, name, invoice_prefix, is_active, show_on_web, created_at) VALUES
 ('br_1','B1','Branch 1','B1-',1,0,'2026-12-24T00:00:00.000Z'),
 ('br_2','B2','Branch 2','B2-',1,0,'2026-12-24T00:00:00.000Z');

INSERT INTO categories (id, name, name_si, slug, icon, sort) VALUES
 ('cat_essentials','Grocery Essentials','අත්‍යවශ්‍ය ද්‍රව්‍ය','grocery-essentials','essentials',1),
 ('cat_bakery','Bakery & Cakes','බේකරි සහ කේක්','bakery-cakes','bakery',2),
 ('cat_dairy','Dairy & Yoghurt','කිරි සහ යෝගට්','dairy-yoghurt','dairy',3),
 ('cat_snacks','Biscuits, Chocolate & Snacks','බිස්කට්, චොකලට් සහ කෙටි කෑම','biscuits-chocolate-snacks','snacks',4),
 ('cat_drinks','Beverages','බීම වර්ග','beverages','beverages',5),
 ('cat_produce','Fruit & Vegetables','එළවළු සහ පලතුරු','fruit-vegetables','produce',6),
 ('cat_tea','Tea & Coffee','තේ සහ කෝපි','tea-coffee','tea',7),
 ('cat_sauces','Sauces, Jams & Spices','සෝස්, ජෑම් සහ කුළුබඩු','sauces-jams-spices',NULL,8),
 ('cat_frozen','Frozen & Meat','ශීතකළ සහ මස්','frozen-meat',NULL,9),
 ('cat_home','Household','ගෘහ භාණ්ඩ','household',NULL,10);

INSERT INTO settings (key, value, updated_at) VALUES
 ('business','{"name":"Premathilaka Stores","name_si":"ප්‍රේමතිලක ස්ටෝර්ස්","address":"36/1, Artigala South, Hanwella, Sri Lanka","phone":"+94784560513","whatsapp":"+94705549352","facebook":"https://www.facebook.com/share/1AL3Vro2u5/","logo_key":null}','2026-12-24T00:00:00.000Z'),
 ('receipt','{"size":"80mm","language":"si","tagline":"","footer":"Thank you for shopping with us.","footer_si":"ස්තූතියි! නැවත එන්න.","show_loyalty":true,"show_logo":true,"show_discounts":true,"show_payments":true}','2026-12-24T00:00:00.000Z'),
 ('tax','{"enabled":false,"label":"VAT","registration_no":"","rate_bp":0}','2026-12-24T00:00:00.000Z'),
 ('pos','{"max_cashier_discount_pct":0,"block_expired":true,"expiry_alert_days":30}','2026-12-24T00:00:00.000Z'),
 ('loyalty','{"approved":false,"earn_spend_cents":null,"earn_points":1,"redeem_cents_per_point":null,"min_redeem_points":0,"max_redeem_pct":100,"expiry_days":null,"birthday_pct":100,"earn_on_credit":false}','2026-12-24T00:00:00.000Z'),
 ('website','{"about":"","about_si":"","ordering_enabled":true}','2026-12-24T00:00:00.000Z');
