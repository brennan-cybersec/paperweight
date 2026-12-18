# Step 2 scanner test report

Generated 2026-12-18T02:40:12.403Z (replay of saved responses). CardSight only, fronts only.

## Summary

| Measure | CardSight | Dry run (Claude Code, fronts) |
|---|---|---|
| Right card (player, year and card number) | 12/26 | n/a (no card numbers on fronts) |
| Right player | 12/26 | 26/26 |
| Right year | 23/26 | 26/26 |
| Right parallel (CardSight: of right cards, top suggestion) | 8/26 | 24/26 |
| Right card on screen (top match or one of its 5 suggestions) | 17/26 | |
| Wrong card with High confidence (would not count as a miss) | 4/26 | |
| Misses (no exact match, low confidence, error or timeout) | 9/26 | |
| Set found but not the card | 1/26 | |
| Median time per scan | 2446 ms | |

Cards with a saved CardSight response: 26 of 26.
Dry run cards 19 to 22 are not clean front-only reads (backs were seen first).

## Billing

- Live calls logged by this script: **36** (GET /v1/subscription/: 3; POST /v1/identify/card: 26; GET /v1/pricing/{id}: 2; GET /v1/images/cards/{id}: 1; GET /v1/catalog/cards: 4).
- CardSight's own counter for this key at 2026-12-18T02:39:46.306Z: **30** calls this month (all keys: 32).
- The counter lags a few minutes behind (it read 6 right after 26 scans). Compare the two numbers above after a quiet period to see how one scan is billed; re-read with `--usage`.

## Prices

- card26: no CardSight match, skipped
- card20: HTTP 200; raw records 20; graded groups 0; total 20; last sale 2026-12-17T11:15:57.242190Z; messages: Returned the maximum 20 listings for this card; older sales exist beyond this page. To page further back, set as_of_date to the oldest date in this response and query again.
- card04: HTTP 200; raw records 20; graded groups 0; total 20; last sale 2026-12-16T11:20:35.492659Z; messages: Returned the maximum 20 listings for this card; older sales exist beyond this page. To page further back, set as_of_date to the oldest date in this response and query again.

## Catalog images

- card02: HTTP 200, image/jpeg, 12530 bytes (image not kept: CardSight terms forbid storing it)

## Coverage of my players

- Mikel Brown Jr.: HTTP 200, 98 cards in the catalog
- Malachi Fields: HTTP 200, 56 cards in the catalog
- Jaxson Dart: HTTP 200, 476 cards in the catalog
- Fernando Mendoza: HTTP 200, 151 cards in the catalog

## Card by card

| # | Answer | CardSight top match | Conf. | Card | Parallel (expected → CardSight top) | Slab | ms | Dry run |
|---|---|---|---|---|---|---|---|---|
| 01 | LeBron James, 2006-07 Topps #123 | no match (HTTP 200) |  | ❌ | base → none ❌ |  | 3423 | ✅ |
| 02 | Matas Buzelis, 2026-27 Topps #139 | Josh Hart, 2026-27 Topps Flagship Basketball / Base Set #64 | High | ❌ | storm → Storm (Medium) ❌ |  | 2478 | ❌ |
| 03 | Duncan Robinson, 2026-27 Topps #188 | Josh Hart, 2026-27 Topps Flagship Basketball / Base Set #64 (right card is suggestion 1) | Low | ❌ | base → none ❌ |  | 2965 | ✅ |
| 04 | Darryn Peterson, 2026-27 Topps #257 | Royal Pain, 2026-27 Topps Flagship Basketball / Base Set #252 (right card is suggestion 1) | Medium | ❌ | base → none ❌ |  | 2101 | ✅ |
| 05 | Rui Hachimura, 2026-27 Topps #61 | Rui Hachimura, 2026-27 Topps Flagship Basketball / Base Set #61 | Medium | ✅ | base → none ✅ |  | 1929 | ✅ |
| 06 | Jalen Johnson, 2026-27 Topps #53 | Jalen Johnson, 2026-27 Topps Flagship Basketball / Base Set #53 | Medium | ✅ | base → none ✅ |  | 2594 | ✅ |
| 07 | Miles Bridges, 2026-27 Topps #45 | Miles Bridges, 2026-27 Topps Flagship Basketball / Base Set #45 | High | ✅ | base → none ✅ |  | 2545 | ✅ |
| 08 | Bennedict Mathurin, 2026-27 Topps #197 | New Duo Powers Cavs, 2026-27 Topps Flagship Basketball / Base Set #231 (right card is suggestion 1) | Medium | ❌ | base → none ❌ |  | 2313 | ✅ |
| 09 | Jusuf Nurkic, 2026-27 Topps #194 | Ausar Thompson, 2026-27 Topps Flagship Basketball / Base Set #76 (right card is suggestion 1) | Low | ❌ | base → Gold Sandglitter (Medium) ❌ |  | 2482 | ✅ |
| 10 | Max Christie, 2026-27 Topps #67 | Max Christie, 2026-27 Topps Flagship Basketball / Base Set #67 | High | ✅ | base → Gold Rainbow (Low) ❌ |  | 2415 | ✅ |
| 11 | De'Andre Hunter, 2026-27 Topps #179 | De'Andre Hunter, 2026-27 Topps Flagship Basketball / Base Set #179 | Medium | ✅ | base → none ✅ |  | 2307 | ✅ |
| 12 | Hugo Gonzalez, 2026-27 Topps #150 | Hugo González, 2026-27 Topps Flagship Basketball / Base Set #150 | High | ✅ | base → none ✅ |  | 3494 | ✅ |
| 13 | Paul George, 2026-27 Topps #32 | Josh Hart, 2026-27 Topps Flagship Basketball / Base Set #64 | High | ❌ | base → none ❌ |  | 2013 | ✅ |
| 14 | Derrick Jones Jr., 2026-27 Topps #55 | Josh Hart, 2026-27 Topps Flagship Basketball / Base Set #64 | High | ❌ | base → none ❌ |  | 2740 | ✅ |
| 15 | Trevon Brazile, 2026-27 Topps #NL-35 | Baba Miller, 2026-27 Topps Flagship Basketball / No Limit #NL-31 | High | ❌ | base → none ❌ |  | 2700 | ✅ |
| 16 | Carter Bryant, 2026-27 Topps #DR-39 | Carter Bryant, 2026-27 Topps Flagship Basketball / Drivers #DR-39 | Medium | ✅ | base → none ✅ |  | 2136 | ✅ |
| 17 | Hannes Steinbach, 2026-27 Topps #269 | Hannes Steinbach, 2026-27 Topps Flagship Basketball / Base Set #269 | High | ✅ | base → Gold (Medium) ❌ |  | 2528 | ✅ |
| 18 | Trevon Brazile, 2026-27 Topps #290 | Trevon Brazile, 2026-27 Topps Flagship Basketball / Base Set #290 | Medium | ✅ | base → none ✅ |  | 2062 | ✅ |
| 19 | Tre Richardson, 2026 Bowman Chrome University #BCP-175 | Tre Richardson, 2026 Bowman / Chrome Prospects #BCP-175 | Low | ✅ | base → none ✅ |  | 2229 | ✅ (saw back) |
| 20 | Justin Herbert, 2026 Bowman #60 151/275 | Justin Herbert, 2026 Bowman / Base Set #60 | High | ✅ | yellow → Gold (Low) ❌ |  | 3199 | ✅ (saw back) |
| 21 | Elijah Brown, 2026 Bowman Chrome University #BCP-144 46/50 | Cam Cook, 2026 Bowman / Chrome Prospects #BCP-178 (right card is suggestion 1) | Low | ❌ | gold refractor → none ❌ |  | 2055 | ✅ (saw back) |
| 22 | Sonny Styles, 2026 Bowman Chrome #BCV-183 | Jake Golday, 2026 Bowman / Chrome #BCV-188 | Low | ❌ | base → none ❌ |  | 2391 | ✅ (saw back) |
| 23 | Jeremiyah Love, 2026 Bowman Chrome #ROY-14 | set only: Bowman / ROY Favorites | High | ❌ | base → none ❌ |  | 2319 | ✅ |
| 24 | Fernando Mendoza, 2026 Bowman #101 | Fernando Mendoza, 2026 Bowman / Base Set #101 | High | ✅ | base → Gold (Low) ❌ |  | 2432 | ✅ |
| 25 | Patrick Mahomes, 2026 Bowman Chrome #HS-2 | no match (HTTP 200) |  | ❌ | base → none ❌ |  | 2704 | ❌ |
| 26 | Jaxson Dart, 2025 Panini Select #93 | no match (HTTP 200) (slab label read: 2025 SELECT / JAXSON DART / PINK SHOCK) | High | ❌ | pink shock → none ❌ | PSA | 2446 | ✅ |

Raw responses: scripts/scanner-test/responses/ (local only). Call log: scripts/scanner-test/api_calls.jsonl.
