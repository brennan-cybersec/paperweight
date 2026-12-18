-- Step 3: my 26 test cards (from test-cards/answers.csv), so search has cards to find from day one.
-- created_by stays empty: these came from the answer key, not a scan.

insert into public.cards (sport, player, year, set_name, card_number, parallel, print_run, is_rookie) values
  ('basketball', 'LeBron James', '2006-07', 'Topps', '123', 'Base', null, false),
  ('basketball', 'Matas Buzelis', '2026-27', 'Topps', '139', 'Storm', null, false),
  ('basketball', 'Duncan Robinson', '2026-27', 'Topps', '188', 'Base', null, false),
  ('basketball', 'Darryn Peterson', '2026-27', 'Topps', '257', 'Base', null, true),
  ('basketball', 'Rui Hachimura', '2026-27', 'Topps', '61', 'Base', null, false),
  ('basketball', 'Jalen Johnson', '2026-27', 'Topps', '53', 'Base', null, false),
  ('basketball', 'Miles Bridges', '2026-27', 'Topps', '45', 'Base', null, false),
  ('basketball', 'Bennedict Mathurin', '2026-27', 'Topps', '197', 'Base', null, false),
  ('basketball', 'Jusuf Nurkic', '2026-27', 'Topps', '194', 'Base', null, false),
  ('basketball', 'Max Christie', '2026-27', 'Topps', '67', 'Base', null, false),
  ('basketball', 'De''Andre Hunter', '2026-27', 'Topps', '179', 'Base', null, false),
  ('basketball', 'Hugo Gonzalez', '2026-27', 'Topps', '150', 'Base', null, false),
  ('basketball', 'Paul George', '2026-27', 'Topps', '32', 'Base', null, false),
  ('basketball', 'Derrick Jones Jr.', '2026-27', 'Topps', '55', 'Base', null, false),
  ('basketball', 'Trevon Brazile', '2026-27', 'Topps', 'NL-35', 'No Limit insert', null, true),
  ('basketball', 'Carter Bryant', '2026-27', 'Topps', 'DR-39', 'Drivers insert', null, false),
  ('basketball', 'Hannes Steinbach', '2026-27', 'Topps', '269', 'Base', null, true),
  ('basketball', 'Trevon Brazile', '2026-27', 'Topps', '290', 'Base', null, true),
  ('football', 'Tre Richardson', '2026', 'Bowman Chrome University', 'BCP-175', 'Base (1st Bowman)', null, false),
  ('football', 'Justin Herbert', '2026', 'Bowman', '60', 'Yellow', 275, false),
  ('football', 'Elijah Brown', '2026', 'Bowman Chrome University', 'BCP-144', 'Gold Refractor (1st Bowman)', 50, false),
  ('football', 'Sonny Styles', '2026', 'Bowman Chrome', 'BCV-183', 'Base', null, true),
  ('football', 'Jeremiyah Love', '2026', 'Bowman Chrome', 'ROY-14', 'Rookie of the Year Favorites insert (die-cut)', null, true),
  ('football', 'Fernando Mendoza', '2026', 'Bowman', '101', 'Base', null, true),
  ('football', 'Patrick Mahomes', '2026', 'Bowman Chrome', 'HS-2', 'Hobby Stars insert', null, false),
  ('football', 'Jaxson Dart', '2025', 'Panini Select', '93', 'Concourse Pink Shock', null, true)
on conflict do nothing;
