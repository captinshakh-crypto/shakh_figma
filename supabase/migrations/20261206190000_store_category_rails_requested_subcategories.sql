-- Additional store-specific filters requested for the customer catalogue.
-- Existing category and checkout relationships are preserved.
insert into public.product_subcategories
  (category_id, subcategory_key, name, sort_order, is_active)
select category.id, added.subcategory_key, added.name, added.sort_order, true
from (
  values
    ('supermarket', 'groceries', 'legumes', 'پاقلەمەنی', 60),
    ('restaurant', 'sides', 'fried_foods', 'خواردنی سوورکراوە', 40),
    ('restaurant', 'drinks', 'soft_drinks', 'پێپسی و خواردنەوەی گازی', 40)
) as added(store_type, category_key, subcategory_key, name, sort_order)
join public.product_categories category
  on category.store_type = added.store_type
 and category.category_key = added.category_key
on conflict (category_id, subcategory_key)
do update set
  name = excluded.name,
  sort_order = excluded.sort_order,
  is_active = true;
