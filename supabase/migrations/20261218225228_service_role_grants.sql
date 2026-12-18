-- Step 3 fix: backend functions use the service role, which skips row level security but
-- still needs table privileges. This project doesn't grant them on new tables by default,
-- so read-card's writes to scans and api_calls were refused (found in the step 3 simulator check).
grant select, insert, update, delete on
  public.cards, public.followed_players, public.binders, public.my_cards,
  public.price_snapshots, public.scans, public.api_calls
to service_role;
