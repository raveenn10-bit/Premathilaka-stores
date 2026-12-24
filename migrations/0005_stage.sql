-- Main showpiece on the home page. Adds one column and rows; nothing is removed.
ALTER TABLE banners ADD COLUMN word TEXT;
UPDATE categories SET icon='sauces' WHERE id='cat_sauces' AND icon IS NULL;
UPDATE categories SET icon='energy' WHERE id='cat_energy' AND icon IS NULL;
UPDATE categories SET icon='frozen' WHERE id='cat_frozen' AND icon IS NULL;
UPDATE categories SET icon='meat' WHERE id='cat_meat' AND icon IS NULL;
UPDATE banners SET sort=9 WHERE id='bn_grocery' AND placement='hero' AND sort=1;
INSERT OR IGNORE INTO banners (id, placement, sort, tone, word, r2_key, mobile_key, title, title_si, body, body_si, cta, cta_si, link, is_approved, created_at) VALUES
 ('bn_s_fresh','stage',1,'dark','FRESH','site-static/stage/basket.webp','site-static/stage/basket-m.webp','Everything You Need, Closer to Home.','ඕනෑ හැම දෙයක්ම, ගෙදරට ළඟින්ම.','Pick what you need here and send the order to us on WhatsApp.','ඕනෑ බඩු මෙතනින් තෝරලා WhatsApp එකෙන් ඇණවුම එවන්න.','Shop Products','භාණ්ඩ බලන්න','/products',1,'2026-12-24T00:00:00.000Z'),
 ('bn_s_bakery','stage',2,'dark','BAKERY','site-static/stage/bakery.webp','site-static/stage/bakery-m.webp','Bread, buns and cake for the table.','පාන්, බනිස්, කේක්. තේ මේසයට.','See what is on the bakery shelf.','බේකරි රාක්කයේ තියෙන දේ බලන්න.','Shop Bakery','බේකරි බලන්න','/products?category=bakery-bread',1,'2026-12-24T00:00:00.000Z'),
 ('bn_s_drinks','stage',3,'dark','CHILLED','site-static/stage/drinks.webp','site-static/stage/drinks-m.webp','Cold drinks for a hot day.','රස්නෙට සීතල බීමක්.','Juices, soft drinks and energy drinks.','පලතුරු බීම, සිසිල් බීම සහ ශක්තිජනක පාන.','Shop Beverages','බීම වර්ග බලන්න','/products?category=beverages',1,'2026-12-24T00:00:00.000Z'),
 ('bn_s_sweets','stage',4,'dark','SWEETS','site-static/stage/sweets.webp','site-static/stage/sweets-m.webp','Chocolate first, questions later.','චොකලට් එකක් කමුද?','Chocolates, biscuits and cookies.','චොකලට්, බිස්කට් සහ කුකීස්.','Shop Chocolates','චොකලට් බලන්න','/products?category=chocolates',1,'2026-12-24T00:00:00.000Z'),
 ('bn_s_basket','stage',5,'dark','GROCERY','site-static/stage/everyday.webp','site-static/stage/everyday-m.webp','The whole week in one basket.','සතියේ බඩු ටික, එකම කූඩයක.','Everyday groceries for the kitchen.','කුස්සියට ඕනෑ එදිනෙදා බඩු.','Start shopping','බඩු තෝරන්න','/products',1,'2026-12-24T00:00:00.000Z');
