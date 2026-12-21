-- Data fix (Dec 21): a step 6 scan of Jaxson Dart's 2025 Panini Select #93 saved a second card,
-- "Pink Shock Concourse", because the parallel's words were in a different order from the card
-- already in `cards` ("Concourse Pink Shock", the one in my collection). Point that scan at the
-- existing card and delete the duplicate. (No-op on a database without these rows.)
update public.scans
   set card_id = 'b6f99745-89a6-4f33-84f1-cc38f40a3c7a'
 where card_id = '6f380edb-1760-4891-a89c-ad89b8f9d6f1'
   and exists (select 1 from public.cards where id = 'b6f99745-89a6-4f33-84f1-cc38f40a3c7a');

delete from public.cards
 where id = '6f380edb-1760-4891-a89c-ad89b8f9d6f1'
   and not exists (select 1 from public.scans where card_id = '6f380edb-1760-4891-a89c-ad89b8f9d6f1')
   and not exists (select 1 from public.my_cards where card_id = '6f380edb-1760-4891-a89c-ad89b8f9d6f1')
   and not exists (select 1 from public.price_snapshots where card_id = '6f380edb-1760-4891-a89c-ad89b8f9d6f1');
