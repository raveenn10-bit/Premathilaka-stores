-- Points the starting banners at the client's second photo pack. A banner whose photo the shop has already changed is left alone. Nothing is deleted.
UPDATE banners SET r2_key='site-static/shop/hero/01-grocery.webp',mobile_key='site-static/shop/hero-m/01-grocery.webp',tone='light' WHERE id='bn_s_fresh' AND r2_key='site-static/stage/basket.webp';
UPDATE banners SET r2_key='site-static/shop/hero/02-bakery.webp',mobile_key='site-static/shop/hero-m/02-bakery.webp',tone='cream' WHERE id='bn_s_bakery' AND r2_key='site-static/stage/bakery.webp';
UPDATE banners SET r2_key='site-static/shop/hero/03-beverages.webp',mobile_key='site-static/shop/hero-m/03-beverages.webp',tone='light' WHERE id='bn_s_drinks' AND r2_key='site-static/stage/drinks.webp';
UPDATE banners SET r2_key='site-static/shop/hero/04-chocolates.webp',mobile_key='site-static/shop/hero-m/04-chocolates.webp',tone='dark' WHERE id='bn_s_sweets' AND r2_key='site-static/stage/sweets.webp';
UPDATE banners SET r2_key='site-static/shop/hero/05-weekly.webp',mobile_key='site-static/shop/hero-m/05-weekly.webp',tone='dark' WHERE id='bn_s_basket' AND r2_key='site-static/stage/everyday.webp';
UPDATE banners SET r2_key='site-static/shop/promo/01-everyday-essentials.webp',mobile_key=NULL,tone='light' WHERE id='bn_everyday' AND r2_key='site-static/slide-everyday.webp';
UPDATE banners SET r2_key='site-static/shop/promo/02-fresh-produce.webp',mobile_key=NULL,tone='light' WHERE id='bn_produce' AND r2_key='site-static/slide-produce.webp';
UPDATE banners SET r2_key='site-static/shop/promo/03-cold-drinks.webp',mobile_key=NULL,tone='light' WHERE id='bn_drinks' AND r2_key='site-static/slide-drinks.webp';
UPDATE banners SET r2_key='site-static/shop/promo/04-bakery.webp',mobile_key=NULL,tone='cream' WHERE id='bn_bakery' AND r2_key='site-static/slide-bakes.webp';
UPDATE banners SET r2_key='site-static/shop/promo/05-christmas.webp',mobile_key=NULL,tone='dark' WHERE id='bn_season' AND r2_key='site-static/slide-season.webp';
UPDATE banners SET r2_key='site-static/shop/promo/06-loyalty.webp',mobile_key=NULL,tone='dark' WHERE id='bn_loyalty' AND r2_key='site-static/slide-loyalty.webp';
UPDATE banners SET r2_key='site-static/shop/promo/07-bills-and-reload.webp',mobile_key=NULL,tone='dark' WHERE id='bn_utility' AND r2_key='site-static/slide-utility.webp';
UPDATE banners SET r2_key='site-static/shop/promo/08-weekly-essentials.webp',mobile_key=NULL,tone='dark' WHERE id='bn_grocery' AND r2_key='site-static/slide-grocery.webp';
