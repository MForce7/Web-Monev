alter table public.pi_product_activities
  add column if not exists allocation_amount numeric(18,2) not null default 0
  check (allocation_amount >= 0);

-- Preserve each researcher's existing allocation without duplicating it across
-- multiple activities: assign it to the first selected activity for that product.
with ranked_activities as (
  select
    selected.product_id,
    selected.activity_id,
    member.allocation_amount,
    row_number() over (
      partition by selected.product_id, selected.researcher_id
      order by selected.created_at, selected.activity_id
    ) as activity_order
  from public.pi_product_activities selected
  join public.pi_product_members member
    on member.product_id = selected.product_id
   and member.researcher_id = selected.researcher_id
)
update public.pi_product_activities selected
set allocation_amount = ranked.allocation_amount
from ranked_activities ranked
where ranked.activity_order = 1
  and selected.product_id = ranked.product_id
  and selected.activity_id = ranked.activity_id;
