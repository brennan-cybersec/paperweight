-- Data fix (Dec 24): Mikel Brown Jr.'s 2023 Topps Chrome Overtime Elite #A-MBJ is an autograph card,
-- but the scan saved it as "Base", so its price search skipped every listing that says "auto".
-- (No-op on a database without this row.)
update public.cards
   set parallel = 'Autograph'
 where id = 'cef34569-d3a9-4082-8cc0-b48d9b21d20e'
   and card_number = 'A-MBJ'
   and parallel = 'Base';
