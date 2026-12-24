-- Step 8: price_snapshots holds a weekly typical sale price instead of an eBay asking price
-- (eBay's terms forbid using its content to model prices). The table has never been filled.
do $$ begin
  if exists (select 1 from public.price_snapshots) then
    raise exception 'price_snapshots has rows; expected it to be empty';
  end if;
end $$;

alter table public.price_snapshots rename column median_asking to typical_price;
alter table public.price_snapshots rename column listing_count to sale_count;
alter table public.price_snapshots alter column source set default 'card_api';

comment on table public.price_snapshots is
  'One row per card, grade and week (its Monday): the middle price of the sales in the 90 days up to the end of that week.';
comment on column public.price_snapshots.typical_price is 'Null when fewer than 3 sales had a price.';
