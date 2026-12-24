-- Storefront redesign. Adds columns and rows; nothing is deleted. Categories are renamed only where the owner has not already changed them.
ALTER TABLE banners ADD COLUMN mobile_key TEXT;
ALTER TABLE banners ADD COLUMN cta TEXT;
ALTER TABLE banners ADD COLUMN cta_si TEXT;
ALTER TABLE banners ADD COLUMN tone TEXT NOT NULL DEFAULT 'dark';
ALTER TABLE banners ADD COLUMN starts_on TEXT;
ALTER TABLE banners ADD COLUMN ends_on TEXT;

UPDATE categories SET name='Bakery & Bread', name_si='බේකරි සහ පාන්', slug='bakery-bread', sort=3 WHERE id='cat_bakery' AND name='Bakery & Cakes';
UPDATE categories SET name='Dairy Products', name_si='කිරි නිෂ්පාදන', slug='dairy-products', sort=5 WHERE id='cat_dairy' AND name='Dairy & Yoghurt';
UPDATE categories SET name='Snacks & Confectionery', name_si='කෙටි කෑම සහ රසකැවිලි', slug='snacks-confectionery', sort=10 WHERE id='cat_snacks' AND name='Biscuits, Chocolate & Snacks';
UPDATE categories SET sort=7 WHERE id='cat_drinks' AND name='Beverages';
UPDATE categories SET name='Fresh Produce', name_si='නැවුම් එළවළු සහ පලතුරු', slug='fresh-produce', sort=11 WHERE id='cat_produce' AND name='Fruit & Vegetables';
UPDATE categories SET sort=9 WHERE id='cat_tea' AND name='Tea & Coffee';
UPDATE categories SET name='Sauces & Jams', name_si='සෝස් සහ ජෑම්', slug='sauces-jams', sort=12 WHERE id='cat_sauces' AND name='Sauces, Jams & Spices';
UPDATE categories SET name='Frozen Foods', name_si='ශීතකළ ආහාර', slug='frozen-foods', sort=14 WHERE id='cat_frozen' AND name='Frozen & Meat';
UPDATE categories SET is_active=0 WHERE id IN ('cat_essentials','cat_home') AND NOT EXISTS (SELECT 1 FROM products p WHERE p.category_id=categories.id);
INSERT OR IGNORE INTO categories (id, name, name_si, slug, icon, sort) VALUES
 ('cat_choc','Chocolates','චොකලට්','chocolates','chocolates',1),
 ('cat_biscuits','Biscuits & Cookies','බිස්කට් සහ කුකීස්','biscuits-cookies','biscuits',2),
 ('cat_cakes','Cakes','කේක්','cakes','cakes',4),
 ('cat_yoghurt','Yoghurt & Desserts','යෝගට් සහ අතුරුපස','yoghurt-desserts','yoghurt',6),
 ('cat_juices','Fruit Juices','පලතුරු බීම','fruit-juices','juices',8),
 ('cat_energy','Energy Drinks','ශක්තිජනක පාන','energy-drinks',NULL,13),
 ('cat_meat','Meat & Sausages','මස් සහ සොසේජස්','meat-sausages',NULL,15);

-- Starting banners. All of them can be edited, hidden or replaced under Website in the admin.
INSERT OR IGNORE INTO banners (id, placement, sort, tone, r2_key, mobile_key, title, title_si, body, body_si, cta, cta_si, link, starts_on, ends_on, is_approved, created_at) VALUES
 ('bn_grocery','hero',1,'light','site-static/slide-grocery.webp','site-static/slide-grocery-m.webp','Everything You Need, Closer to Home.','ඕනෑ හැම දෙයක්ම, ගෙදරට ළඟින්ම.','Fill your basket here, send it to us on WhatsApp, and collect it in Hanwella.','මෙතනින් බඩු තෝරන්න, WhatsApp එකෙන් එවන්න, හංවැල්ලෙන් අරගෙන යන්න.','Shop Products','භාණ්ඩ බලන්න','/products',NULL,NULL,1,'2026-12-24T00:00:00.000Z'),
 ('bn_everyday','hero',2,'light','site-static/slide-everyday.webp','site-static/slide-everyday-m.webp','Everyday essentials, all in one basket.','එදිනෙදා බඩු, එකම කූඩයකට.','Bread, milk, eggs and what the kitchen needs.','පාන්, කිරි, බිත්තර සහ කුස්සියට ඕනෑ දේ.','Start shopping','බඩු තෝරන්න','/products',NULL,NULL,1,'2026-12-24T00:00:00.000Z'),
 ('bn_produce','hero',3,'light','site-static/slide-produce.webp','site-static/slide-produce-m.webp','Fruit and vegetables for the week.','සතියටම එළවළු සහ පලතුරු.',NULL,NULL,'Shop Fresh Produce','එළවළු පලතුරු බලන්න','/products?category=fresh-produce',NULL,NULL,1,'2026-12-24T00:00:00.000Z'),
 ('bn_drinks','hero',4,'light','site-static/slide-drinks.webp','site-static/slide-drinks-m.webp','Something cold to drink?','සීතල බීමක් බොමුද?','Soft drinks, juices and water.','සිසිල් බීම, පලතුරු බීම සහ වතුර.','Shop Beverages','බීම වර්ග බලන්න','/products?category=beverages',NULL,NULL,1,'2026-12-24T00:00:00.000Z'),
 ('bn_bakery','hero',5,'cream','site-static/slide-bakes.webp','site-static/slide-bakes-m.webp','Bread, buns and something sweet.','පාන්, බනිස්, තව රස දෙයක්.','See what is on the bakery shelf.','බේකරි රාක්කයේ තියෙන දේ බලන්න.','Shop Bakery','බේකරි බලන්න','/products?category=bakery-bread',NULL,NULL,1,'2026-12-24T00:00:00.000Z'),
 ('bn_season','hero',6,'cream','site-static/slide-season.webp','site-static/slide-season-m.webp','Happy Christmas from all of us.','සැමට සුබ නත්තලක්.','Thank you for shopping with us this year.','මේ අවුරුද්දේ අප සමඟ සිටියාට ස්තූතියි.','Browse the shop','භාණ්ඩ බලන්න','/products','2026-12-01','2026-12-31',1,'2026-12-24T00:00:00.000Z'),
 ('bn_loyalty','hero',7,'cream','site-static/slide-loyalty.webp','site-static/slide-loyalty-m.webp','Your shopping adds up.','ගන්න හැම දේටම ලකුණු.','One points balance for every Premathilaka Stores branch.','හැම ශාඛාවකටම එකම ලකුණු ගිණුමක්.','See how it works','ක්‍රමය බලන්න','/loyalty',NULL,NULL,1,'2026-12-24T00:00:00.000Z'),
 ('bn_utility','hero',8,'dark','site-static/slide-utility.webp','site-static/slide-utility-m.webp','Bills and reloads, at the same counter.','බිල් සහ රීලෝඩ්, එකම කවුන්ටරයෙන්.','Ask our staff which services are available today.','අද තියෙන සේවා ගැන කාර්ය මණ්ඩලයෙන් අහන්න.','View services','සේවා බලන්න','/services',NULL,NULL,1,'2026-12-24T00:00:00.000Z'),
 ('bn_e_bakery','bakery',1,'cream','site-static/slide-bakery.webp','site-static/slide-bakery-m.webp','For today''s tea table','තේ මේසයට රස කෑම','Loaves, buns, cakes and cookies.','පාන්, බනිස්, කේක් සහ කුකීස්.','Shop bakery','බේකරි බලන්න','/products?category=bakery-bread',NULL,NULL,1,'2026-12-24T00:00:00.000Z'),
 ('bn_e_essentials','essentials',1,'dark','site-static/poster-basket.webp',NULL,'The weekly basket','සතියේ බඩු ටික','Start with the things you always run out of.','නිතරම ඉවර වෙන දේවලින් පටන් ගන්න.','Shop all products','සියලු භාණ්ඩ','/products',NULL,NULL,1,'2026-12-24T00:00:00.000Z'),
 ('bn_e_chocolates','chocolates',1,'cream','site-static/cat-snacks.webp',NULL,'Chocolate, biscuits and small treats','චොකලට්, බිස්කට් සහ රසකැවිලි',NULL,NULL,'Shop chocolates','චොකලට් බලන්න','/products?category=chocolates',NULL,NULL,1,'2026-12-24T00:00:00.000Z'),
 ('bn_e_reload','reload',1,'cream','site-static/services.webp',NULL,'Mobile reload','රීලෝඩ්','Give your number at the counter and keep the receipt.','කවුන්ටරයට අංකය දීලා රිසිට්පත ගන්න.','Reload services','රීලෝඩ් සේවා','/services',NULL,NULL,1,'2026-12-24T00:00:00.000Z');
