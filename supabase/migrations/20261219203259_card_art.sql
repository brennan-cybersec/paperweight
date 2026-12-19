-- Step 4: card art. A private storage bucket for card pictures, readable when signed in,
-- and my 26 test photos (cropped to the card by scripts/crop-card-art.swift) as the test cards' art.
-- Step 5 adds the rules for saving new scan photos.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('card-art', 'card-art', false, 1048576, array['image/jpeg']);  -- 1 MB cap: art is a small JPEG

-- Signed-in users can view card art. No insert, update or delete for the app yet;
-- the test photos are uploaded from the Mac with the Supabase CLI.
create policy "card art is readable when signed in"
  on storage.objects for select to authenticated
  using (bucket_id = 'card-art');

-- Point each test card at its photo (matched on player and card number, both unique here).
update public.cards c
set art_path = v.art_path
from (values
  ('LeBron James', '123', 'test/card01.jpg'),
  ('Matas Buzelis', '139', 'test/card02.jpg'),
  ('Duncan Robinson', '188', 'test/card03.jpg'),
  ('Darryn Peterson', '257', 'test/card04.jpg'),
  ('Rui Hachimura', '61', 'test/card05.jpg'),
  ('Jalen Johnson', '53', 'test/card06.jpg'),
  ('Miles Bridges', '45', 'test/card07.jpg'),
  ('Bennedict Mathurin', '197', 'test/card08.jpg'),
  ('Jusuf Nurkic', '194', 'test/card09.jpg'),
  ('Max Christie', '67', 'test/card10.jpg'),
  ('De''Andre Hunter', '179', 'test/card11.jpg'),
  ('Hugo Gonzalez', '150', 'test/card12.jpg'),
  ('Paul George', '32', 'test/card13.jpg'),
  ('Derrick Jones Jr.', '55', 'test/card14.jpg'),
  ('Trevon Brazile', 'NL-35', 'test/card15.jpg'),
  ('Carter Bryant', 'DR-39', 'test/card16.jpg'),
  ('Hannes Steinbach', '269', 'test/card17.jpg'),
  ('Trevon Brazile', '290', 'test/card18.jpg'),
  ('Tre Richardson', 'BCP-175', 'test/card19.jpg'),
  ('Justin Herbert', '60', 'test/card20.jpg'),
  ('Elijah Brown', 'BCP-144', 'test/card21.jpg'),
  ('Sonny Styles', 'BCV-183', 'test/card22.jpg'),
  ('Jeremiyah Love', 'ROY-14', 'test/card23.jpg'),
  ('Fernando Mendoza', '101', 'test/card24.jpg'),
  ('Patrick Mahomes', 'HS-2', 'test/card25.jpg'),
  ('Jaxson Dart', '93', 'test/card26.jpg')
) as v (player, card_number, art_path)
where c.player = v.player and c.card_number = v.card_number;
