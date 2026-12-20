-- Data fix (Dec 20): step 5's phone test saved Jeremiyah Love's Bowman Chrome ROY-14
-- with Haiku's year 2025, past the new-set warning, which made a second, wrong card.
-- Point that scan at the existing 2026 card and delete the wrong one.
-- (No-op on a database without these rows.)
update public.scans
   set card_id = '9312de47-ed44-4e1a-8052-e374905e20eb'
 where card_id = '4ac49e01-47ba-4a4b-89e7-f1e4ef3facfe'
   and exists (select 1 from public.cards where id = '9312de47-ed44-4e1a-8052-e374905e20eb');

delete from public.cards
 where id = '4ac49e01-47ba-4a4b-89e7-f1e4ef3facfe'
   and not exists (select 1 from public.scans where card_id = '4ac49e01-47ba-4a4b-89e7-f1e4ef3facfe');
