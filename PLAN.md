# Card app plan

A personal iPhone app for my basketball and football cards: scan a card, see what it's worth, track my collection like a stock portfolio, check eBay listings during auctions, check packs in stores, and sort cards into binders.

**How to use this file:** read it at the start of every session. Build **one step at a time, in order**. Don't start a step until the previous step's "Done when" is true. Before writing code for a step, show me the plan for that step and wait for my OK.

**This file mirrors my whiteboard**, which is the main plan. Every detail on the whiteboard is in here. When one changes, the other gets the same change (see "How the plan changes" at the bottom).

---

## Status

Updated by Claude Code at the end of every step, after I OK it.

* **Current step:** 10, Binders
* **Next step:** 11
* **Steps done:** 0, 1 Foundation, 2 Scanner test, 3 App and database, 4 Design system, 5 Scan a card, 6 Collection with real art, 7 Card photos and 3D view, 8 Portfolio dashboard, 9 Listing check
* **Step results and decisions made along the way:**
  * Step 1: Node 26 LTS pinned in `.nvmrc`. Supabase CLI 3.x uses `supabase/config.jsonc`, not `config.toml`.
  * Step 1: Supabase project `paperweight` (us-east-1) linked; backend secrets set in Supabase.
  * Step 1: `scripts/check-setup.sh` checks a Mac's setup (tools, link, every key present) without printing keys. Passed 16/16 on the Mac Mini.
  * Step 1: one root `.env.example` lists the key names for all three `.env` files (root, `supabase/functions/`, `app/`).
  * Plan change (Dec 15): the Mac Mini is the main development machine. Step 1 closed on it alone; the MacBook Air check is deferred until the Air is used.
  * Plan change (Dec 17): scanning is CardSight only, no Claude API calls in the app or scripts (no API billing; a fallback may come back later). Test photos: 26 fronts and 26 backs, JPG. Backs give the answer key its card numbers and serial numbers; CardSight is tested on fronts only. The answer key comes from a dry run instead of a hand-typed answers.csv. Step 2 uses CardSight's free plan.
  * Step 2 part 2 (Dec 17): CardSight on the 26 fronts: right card on the first try 12/26, right card anywhere in its suggestions 17/26, confidently wrong 4/26, right parallel 8/26, median 2.4 seconds a scan. Prices were included on the free plan. Its terms forbid keeping its data to build my own database.
  * Plan change (Dec 18): CardSight dropped. Scanning is Claude Haiku 5.5, with Claude Opus 5.5 only when Haiku is highly unsure or can't name the card; I confirm every scan. Every confirmed scan is saved into `cards`, so the card database builds itself as I scan (no bulk import). Card art is my own cleaned-up photo; eBay listing photos are shown live only, in their own area. Value is the median eBay asking price, and eBay's terms on that get checked before prices are built. Raw CardSight responses deleted.
  * Step 2 part 3 (Dec 18): Claude on the 26 cards. Haiku, front alone: right card 1/26 (the number and year are on the back). Haiku, front and back in one call with a year rule: right card 25/26, right card and parallel 24/26, never "sure" on a wrong card, about 4 seconds and $0.0009 a scan. Opus, front alone: year 7/26 at $0.024 a call; Opus was never needed. The test cost $0.72.
  * Plan change (Dec 18): every scan takes the front and the back, and Haiku reads both in one call. Year rule: a product year printed on the card or slab label wins; otherwise the season after the last stats row; otherwise the copyright year. The first time a set shows up, its year is confirmed once with a quick online check and saved in `cards`, so later cards from that set get it right.
  * Plan change (Dec 18): no paid Apple Developer account for now. The app goes on my iPhone with my free Apple ID and expires every 7 days, so I reinstall it from the Mac. The $99 a year comes later.
  * Step 3 (Dec 18):
    * Tables live in Supabase as migrations, with row level security.
    * The 26 test cards are loaded.
    * The app has sign-in and search on my iPhone, signed with my free Apple ID; I reinstall it every 7 days.
    * `read-card` holds the Claude key and replays saved answers in dev mode. Every call is logged in `api_calls`, and live reads stop at a $5 monthly limit.
    * New sign-ups are off.
    * A daily GitHub job keeps Supabase awake, and a weekly backup is encrypted, because the repo is public.
    * The simulator check found and fixed two bugs: the backend had no permission to write the logs, and Expo's dev-only Tools gear blocked taps near it.
    * Build files live on the Micron SSD.
  * Step 4 (Dec 19):
    * The look comes from my Mobbin references: white background, gray rounded tiles, black selected chips, bold Apple font, and classic card red (#C8102E) as the one accent.
    * The tab bar is Home, Collection, Scan, Watchlist and Profile, with Scan as a red circle in the middle.
    * Shared building blocks are in `app/src/components/ui/` and the colors and type are in `app/src/theme.ts`.
    * Home is the finished screen: search, sport chips, a tile per set with its cards fanned out, and recently added cards. It looks finished on my phone.
    * My 26 test photos are each test card's art for now. `scripts/crop-card-art.swift` crops each photo to the card, and the pictures sit in a private `card-art` storage bucket that only a signed-in account can read. Step 5's scans replace this with my own cleaned-up scan photos.
    * Profile holds sign-out and the read-card check.
    * "Create account" was removed from sign-in because new sign-ups are off.
    * The other tabs are placeholders until their steps.
  * Plan change (Dec 19): step 9 (was 8) also builds the Watchlist tab (`followed_players`), which no step covered.
  * Plan change (Dec 19): the once-per-set year check is done by me on the confirm screen, not online.
  * Step 5 (Dec 20):
    * The scan screen takes the front and back with the camera, Haiku reads both, I confirm, and the scan saves to `cards` and `scans` with both photos and confetti.
    * The card crop runs on the phone and found the card in all 15 camera photos.
    * Matching ignores accents, Jr./II and how the card number is written.
    * A set's first card shows a red year warning, and Save asks me to confirm the year.
    * `scripts/scan-report.mjs` scores a live test against `answers.csv`.
    * Live test on my phone: 10 reads, $0.04, Opus once (a Pokémon card). Nurkić was right. Jeremiyah Love was saved as 2025 past the warning; the card was fixed and the confirm step added.
  * Plan change (Dec 20): I closed step 5 after a partial phone test (2 of 26 test cards saved) instead of 24 of 26, because the reads looked right to me.
  * Plan change (Dec 20): no median asking price. eBay's API agreement forbids using eBay content to model prices, and eBay's sold data isn't open to new developers. Each card's page shows its recent completed sales live from The Card API's free plan (no storing allowed on free). Step 6 drops the weekly price job; its Done-when is now "every card I own is in and its recent sales show". Price history waits for step 8 and a source that allows storing (The Card API Plus is $19 a month).
  * Plan change (Dec 20): step 6 adds price by grade on each card's page (the middle sale price of its recent sales per grade, with the number of sales), worked out live from The Card API's sales; eBay's terms don't cover that data. PSA slabs were considered and set aside until near the end of the beta build (see Open questions): PSA's API terms forbid storing its data.
  * Step 6 (Dec 21):
    * Collection tab: a grid three cards across, sorted by Recent, A-Z or Price paid, with the total paid. I can add, edit and remove a copy (grade, price paid, date bought, serial, notes). "Add to my collection" shows right after a scan.
    * Each card's page shows price by grade and recent sales, live from The Card API's free plan. A card takes two lookups (raw and graded, up to 50 sales each). Results stay in memory for an hour and are never stored, and every call is logged in `api_calls`.
    * Sales are matched by listing title, leaving out lots and other parallels, and leaving out numbered copies for base cards. `scripts/sales-match-check.mjs` checks the matching: 20 of 26 cards had raw sales.
    * The Card API returns sales older than 30 days (Dart's go back to Jun 29), so the page shows the real "since" date.
    * Parallels now match in any word order, and the duplicate Dart card was fixed by a migration.
    * Phone check passed on a small sample, my Dart PSA 9. I test card capture with a few cards each time; the rest of my cards go in as I scan them.
    * `read-card` is back on replay mode. The live window had 7 reads for $0.007.
  * Plan change (Dec 21): new step 7, Card photos and 3D view (crop raw cards and slabs, glare fixed from a second real photo, 3D card view). Steps 7 to 10 move to 8 to 11.
  * Plan change (Dec 21): step 7's 3D view is built from the app's own views instead of three.js on expo-gl, and the glare fill only happens when the two photos match around the glare.
  * Plan change (Dec 22): step 7's 3D card turns in place at the top of the card page instead of opening full screen.
  * Step 7 (Dec 22): Glare, crop and the 3D card passed on my phone. Glare is only filled when both photos match around it. The 3D card turns in place on My card and the card page.
  * Step 8 (Dec 24): The Collection tab shows total value, gain, a weekly chart and top movers. A weekly price is the middle sale of the last 90 days, with at least 3 sales. `price-snapshots` saves it every Sunday and when I open the tab; individual sales are never stored. Phone check passed with 4 cards, 3 of them priced.
  * Plan change (Dec 24): prices come from The Card API's Builder trial, which ends about Jan 3. Then it's Plus ($19 a month) or values typed in by hand; the free plan can't store prices.
  * Plan change (Dec 24): no good buy verdict in step 9, because eBay's terms forbid using its content to suggest prices.
  * Step 9 (Dec 24): Pasting an eBay link shows the live bid and my card's value in separate boxes, with no verdict. The Watchlist follows players. Phone check passed.
  * Step 9 (Dec 24): Autographs, patch autographs and relics are separate cards, named in the parallel ("Autograph", "Gold Refractor Patch Autograph", "Relic"). I confirm the type on each scan, and prices and listings only match the same type.
  * Step 9 (Dec 24): Scanner test round 4 taught Haiku those names: still 25 of 26 right, and Mikel Brown now reads as an autograph. Two cards slipped once in 5 reads. No patch autograph or relic has been tested. `read-card` is live.
  * Plan change (Dec 24): set progress uses a set size I type in, because `cards` never holds a full set.
* **Last updated:** December 24, 2026

---

## Final call (summary)

I create the GitHub repo and gather my keys; Claude Code does the rest, one step at a time: foundation, scanner test, app and database, design system, scan, collection, portfolio, listing check, binders, pack check. The foundation is **my own card database (`cards`), built as I scan, plus Claude Haiku reading each card (Claude Opus only when Haiku is highly unsure)**, and real art comes from my own scans. It all fits well under $25 a month. The weakest link is prices: recent completed sales from The Card API's free plan, shown live and not stored, so there's no price history until a source that allows storing is chosen.

## Decisions (already made)

* Personal app only, no App Store for now
* Budget: $25 a month to start
* Basketball and football only; track raw and graded cards
* Scanning: Claude Haiku 5.5 reads each card; Claude Opus 5.5 only when Haiku is highly unsure or can't name the card. I confirm every scan before it's saved. CardSight was tested in step 2 and dropped
* Claude Code does everything after the GitHub repo exists (I do step 0)
* Stack: Expo (React Native) development build, Supabase backend, GitHub, VS Code with Claude Code. The Mac Mini is the main development machine; the MacBook Air is optional and gets set up with `scripts/check-setup.sh` when it's first used
* iPhone is the main device
* Design: the look comes from my Mobbin "Sports card app" collection through the Mobbin MCP; my own scan screenshots in `design/refs/scan/` give only the scan screens' layout; `design/refs/card-view/` gives only how the 3D card view moves (turning front to edge to back); the look still comes from Mobbin

## Open questions

Answer these before the step that needs them. Suggested answers are in brackets.

* Paid Apple Developer account ($99 a year)? Without it, the app on my iPhone expires every 7 days. **Needed by step 3.** [Not yet: free Apple ID, reinstall every 7 days]
* Light or dark look? **Needed by step 4.** [Light, like my Mobbin references]
* One accent color? **Needed by step 4.** [Red]
* Tab names? **Needed by step 4.** [Home, Collection, Scan, Watchlist, Profile]
* PSA slabs (cert lookup on slab scans, population)? **Decide near the end of the beta build.** PSA's developer portal terms (developer.collectors.com) allow only "Permitted Displays" (card sales, PSA order status, or item display as an Order Form allows), forbid storing PSA data or IDs and using it as AI input, and may carry fees. The older Public API (psacard.com/publicapi: cert lookup only, about 100 calls a day) has its own agreement, not read yet. [Pass for now]

## Still to confirm

* Answered (Dec 20): eBay's API agreement rules out a median asking price as my card's value (it forbids using eBay content to "suggest or model prices", and shown eBay content can't be more than 24 hours old). eBay's sold data (Marketplace Insights) isn't open to new developers, and `findCompletedItems` was shut down in February 2025. Completed sales come from The Card API instead.

---

## Names to use (one each, for tables and screens)

* `cards`: every card I can search. This is the card database, and every confirmed scan adds to it.
* `followed_players`: players I shop. Their cards get added to `cards` as I scan them. Example: Mikel Brown Jr.
* `my_cards`: cards I own, with grade, price paid and my photo
* `binders`: groups I make from `my_cards`
* `price_snapshots`: the weekly typical sale price per card and grade
* `scans`: each scan, which model read it (Haiku, or Opus when Haiku was highly unsure) and the result
* `api_calls`: every paid API call (Claude API), with its tokens and cost, to stay inside the budget
* **Collection**: all of `my_cards`
* **Value**: price by grade, the typical price (the middle sale price of its recent sales) for each grade (raw, PSA 10 and so on), with how many sales it's based on, plus the recent completed sales themselves. All live from The Card API; the free plan allows no storing, so nothing is saved.

Do not create tables with other names for the same things.

## How it fits together: every feature runs on the card data

**Sources (left side of the diagram):**
* **My card database (`cards`)**: the sets and players I shop (like Mikel Brown Jr.), built as I scan. This is the most important piece.
* **Card prices**: recent completed sales from The Card API (free plan: shown live, not stored)
* **eBay Browse API**: active listings by UPC, name or photo
* **Pack checklists and odds**: chase cards from `cards`, odds off the wrapper

**Backend (middle):** Supabase. It holds my API keys, makes every paid call, caches every lookup, and, once a price source that allows storing is chosen, saves each card's price once a week so the portfolio chart has history.

**Features (right side):**
* **Scan a card**: photo in, exact card out
* **Collection and binders**: real art, grade, price paid
* **Portfolio dashboard**: value, gain, history
* **Listing and pack check**: eBay link or barcode vs real value

## My card database: built as I scan

1. **Every confirmed scan is saved into `cards`**, with what Haiku read and I confirmed. The next scan of that card matches it straight away.
2. **Search `cards` first**: searches and the listing check look in `cards`, instant and free.
3. **Not in `cards` yet?** Scan it, or add it by hand.

**Why:** no paid catalog and nothing to bulk import. `cards` only holds cards I've scanned or added, so it's mine to keep.

## Listing check (for auctions)

1. **Paste the eBay link** into the app. This is the first version; sharing straight from the eBay app comes later, because it needs an iOS share extension.
2. **Browse API `getItem`**: title, photos, current bid
3. **Match the title** against my card database
4. **Value and bid in separate boxes**: no verdict; I judge

## Pack check

**Barcode first.** It names the exact product, and eBay's Browse API searches active listings by UPC. Many listings skip the UPC, so also search by name; a photo of the pack is the backup. Chase cards come from `cards`; odds come off the wrapper.

## Where each card's picture comes from (try in order, stop at the first hit)

1. **My own scan photo**: cropped and straightened, kept forever. Every card in `cards` starts from a scan, so nearly every card has one.
2. **Base card + badge**: my photo of the base version with a "Gold /50" style badge (for cards added by hand)

**Live eBay photos** appear only in a separate "On eBay now" area on a card's page, with the price and a link, never as the card's art.

**Why eBay photos can't be my card art:** eBay's API License Agreement lets the app show listing photos only while the listing is public, no more than 6 hours older than eBay (other eBay content 24 hours), kept visually separate from my own content, and deleted when the listing ends. So eBay photos are shown live in their own area and never stored. The top result can also be the wrong card (a lot, a slab, another parallel), so only show it when the listing title matches the card.

## How a scan works: Claude Haiku, Opus when Haiku is highly unsure

1. **Crop on the phone**: Apple Vision finds the card's edges. Needs a native camera module, so a development build, not Expo Go.
2. **Snap the front, then the back; Haiku reads both in one call**: player, year, set, card number, parallel, serial number, grade if slabbed, and how sure it is (sure, unsure or highly unsure). The back prints the number and year, so the front alone isn't enough. Photos are shrunk first to keep it fast and cheap. The Claude key stays in a Supabase backend function.
3. **Check `cards`**: if the card is already there, it's matched.
4. **New set? Confirm its year once**: the first time a set shows up (sport, set and year not yet in `cards`), the confirm screen flags the year and I check it against the card. It's saved with the card, so later cards from that set match it. No online lookup and no extra cost. Haiku's year rule: a product year printed on the card or slab label wins; otherwise the season after the last stats row; otherwise the copyright year.
5. **Still highly unsure, or no card named? Opus reads both sides.** This should be rare.
6. **I confirm**: the card, the parallel (chips) and the serial number if it's numbered (like 23/99). A search of `cards` is one tap away.
7. **Save**: my photo becomes the card's art, and a new card is added to `cards`. Record in `scans` which model read it, and every call in `api_calls`.

**Why:** in step 2, CardSight got the right card on the first try 12 times out of 26 and was confidently wrong 4 times. Haiku with the front and back got 25/26, was never "sure" when wrong, and costs about $0.0009 a scan; Opus wasn't needed on any of my cards.
**Parallels:** no model is reliable on foil patterns from a phone photo, so I always confirm the parallel with a chip.
**Later, if needed (not now):** Ximilar image matching (about $69 a month), free on-device text reading (Apple Vision) to skip the API for cards already in `cards`, and image embeddings with pgvector built from my own confirmed scans. CardSight was tested and dropped (step 2). CardVault was tried and dropped: its signup didn't work and its catalog is small.

## Design references

* **Mobbin:** my "Sports card app" collection, read through the Mobbin MCP (`list_collections`, then `get_collection_contents` for iOS screens). It holds Whatnot and eBay screens. The overall look comes from these: light background, gray rounded tiles, black selected chips, bold type, bottom tab bar. Read each item's comments; they say what I saved it for.
* **My own scan screenshots:** `design/refs/scan/`. They're not from Mobbin and don't match the look. Use them only for the scan screens' layout and flow, then restyle to match Mobbin. See the README in that folder.
* **3D card view references:** `design/refs/card-view/`. They give only how the 3D card view moves (turning front to edge to back); the look still comes from Mobbin. See the README in that folder.
* **My three design calls** (light or dark, accent color, tab names) are in "Open questions".
* If a screen has no reference yet, search Mobbin through the MCP and show me options before designing it.
* The old mockups on the Archive page of the whiteboard are out of date. Don't use them.

---

## Build order: finish each step before the next

0. **Before Claude Code** (me, start here)
   Create the private GitHub repo and clone it on both Macs. Sign up and save every key in my password manager: CardSight AI, the Claude API (Claude Console), eBay (production keyset), Supabase (one free project), Expo. Install VS Code with Claude Code and the Mobbin MCP. Photograph my test cards, front and back, into `test-cards/` (26 cards). The answer key comes from the dry run in step 2, not by hand. One sealed pack photo before step 10. Write down the sets and players I shop (like Mikel Brown Jr.). Put my scan screenshots in `design/refs/scan/`. Put PLAN.md, CLAUDE.md and README.md at the repo root.
   *Done when:* the repo exists and every key is in my password manager. (The card photos and answer key can be finished any time before step 2.)

1. **Foundation** (Claude Code from here on)
   Add `.gitignore` (including every `.env` file), `.env.example` with key names only, and the folder layout (`app`, `supabase/migrations`, `supabase/functions`, `scripts`, `test-cards`, `design/refs/scan`). Check that Node (LTS), Git, Xcode and the Supabase CLI are installed, and give me the install commands for anything missing. Link the Supabase project. Tell me exactly which keys to type into which file or Supabase secret; I type them myself.
   *Done when:* the repo is pushed and the same setup works on my other Mac.

2. **Scanner test** (CardSight, then Claude Haiku and Opus)
   *Part 1, dry run:* the photos are renamed `card01.jpg` to `card26.jpg`, with location data removed. The backs become `card01_back.jpg` and so on, matched to their fronts after the dry run (the dry run uses fronts only). Claude Code looks at them in batches of 10 and says what it thinks each card is: player, year, set, card number, parallel, serial number if numbered, grade if slabbed. Its guesses are saved as `test-cards/dry_run.csv`. I correct them, with card numbers and serial numbers from the backs, and the corrected list becomes the answer key, `test-cards/answers.csv`.
   *Part 2, CardSight:* a script in `scripts` runs the same photos through CardSight on the free plan, about 30 calls. Each photo is sent once and its raw response is saved (these become the dev mode data); reruns replay the saved responses and never call again. The script scores CardSight and the dry run against `answers.csv` and writes a report: CardSight vs. the dry run vs. the truth, right card, right parallel, speed, how one scan is billed, whether prices are included or cost extra, whether the catalog has images, and how well it covers my players. It logs every call in a local copy of `api_calls`. The results go into the Status section.
   *Part 3, Claude:* the same script runs the 26 photos through Claude Haiku 5.5: fronts first, then front and back for every card it isn't sure of. Claude Opus 5.5 reads the cards Haiku is highly unsure of, and all 26 fronts for comparison. Responses are saved (dev mode data), every call is logged with its tokens and cost, and the report adds Haiku and Opus next to CardSight and the dry run. About $0.50. Raw CardSight responses are deleted, per its terms.
   *Done when:* I know Haiku's hit rate on my cards, whether "highly unsure" catches its mistakes, and the real cost per scan.

3. **App and database**
   Expo development build on my iPhone, signed with my free Apple ID for now (it expires every 7 days; reinstall from the Mac). Supabase tables as migration files, with row level security on, `api_calls`, dev mode, and backend functions that hold the paid keys.
   *Done when:* the app searches `cards` on my iPhone.

4. **Design system**
   Colors, type, tab bar and cards from my Mobbin references, using my three design calls (light or dark, accent color, tab names). My scan screenshots in `design/refs/scan/` give the scan screens' layout, restyled to match.
   *Done when:* one screen looks finished on my phone.

5. **Scan a card**
   Crop the front and back on the phone, Claude Haiku reads both (Opus when it's highly unsure), then I confirm the card and parallel. This is the longest step: card cropping needs a native camera module in the development build.
   *Done when:* 24 of my 26 test cards (90%) match on the first try.

6. **Collection with real art**
   Save each scan to `my_cards` with my photo, grade and price paid. Each card's page shows, live from The Card API (free plan), kept visually separate from my own info and never stored:
   * **Price by grade** (like SportsCardsPro): Raw, PSA 9, PSA 10 and so on, each with a typical price (the middle sale price of its recent sales) and how many sales it's based on. A grade with one or two sales shows those sales instead. Tapping a grade shows its sales.
   * **Recent sales** for my card's grade: date, price, grade and where it sold, newest first.
   *Done when:* every card I own is in and its price by grade and recent sales show.

7. **Card photos and 3D view**
   * **Crop:** find raw cards and slabs by their own shape (a raw card is 2.5 × 3.5 in, a slab is taller), so no fingers or background stay in. If the corners are off, I drag them into place on the confirm screen. Photos are saved at 1200 px on the long side instead of 600, to keep detail for zooming and 3D. That's about 0.5 MB per card for front and back, or about 2,000 cards in the 1 GB free storage.
   * **Glare:** the camera spots glare (blown-out white areas) and asks me to tilt and take a second photo. The two photos are lined up by the card's corners, and each glare spot is filled from the other photo, only if the two photos match around the glare; if they don't, nothing is filled and I'm asked to snap again or use the photo as is. Every pixel comes from a real photo of my card. No AI painting. With no glare, one photo is enough.
   * **3D view:** the card photo at the top of the card page is a 3D object made from my front and back photos, and I drag across it to turn it in place, from front to edge to back; it keeps spinning a little after I let go, and a soft shine moves as it turns. A raw card is thin and a slab has a clear plastic edge (see `design/refs/card-view/`). It's built from the app's own views turned in 3D (three.js on expo-gl was tried and showed nothing on iOS). A card with no back photo shows a plain back.
   *Done when:* on my phone, a glossy slab shot under a lamp saves with no glare spots and nothing changed on the card; my slab and raw test cards crop to their edges; and I can turn my Dart slab front to edge to back.

8. **Portfolio dashboard**
   Total value, gain and top movers from `my_cards`, charted from `price_snapshots`. Weekly prices come from The Card API, which allows storing on a paid plan or the trial.
   *Done when:* the chart shows real price history.

9. **Listing check**
   First version: paste an eBay listing link; the Browse API reads it, its title is matched to `cards`, and the value shows in its own box, apart from the current bid, with no verdict. Sharing straight from the eBay app needs an iOS share extension, so it comes after.
   Watchlist: follow players in `followed_players`, and their cards in `cards` show on the Watchlist tab.
   *Done when:* it works on a live auction.

10. **Binders**
   Make binders and sort `my_cards` into them, one binder per copy; show set progress (different cards I own out of the set size I type in).
   *Done when:* my cards are sorted my way.

11. **Pack check**
    Scan a pack's barcode, compare the store price to eBay asking prices, then see the set's chase cards.
    *Done when:* it works on a real pack in a store.

---

## Where keys go

* **Never** paste a key into the Claude Code chat. Claude Code tells me the file or command; I type the key myself.
* **Paid keys** (Claude API, eBay App ID and Cert ID) and The Card API key (`CARD_API_KEY`, free plan): Supabase secrets (`supabase secrets set NAME=value`) for the live backend, and `supabase/functions/.env` for local testing. Backend functions read them by name.
* **Scanner test script** (step 2): a root `.env` with the Claude API key (`ANTHROPIC_API_KEY`), read locally. Never committed. A monthly spending limit is set in the Claude Console.
* **The app** gets only `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`. Anything starting with `EXPO_PUBLIC_` is built into the app, so no paid key ever goes there. The anon key is safe because every table has row level security.
* **Supabase database password**: typed into the terminal when the project is linked, never saved in a file.
* **Supabase service role key**: stays in my password manager. Supabase's backend functions get it automatically; it never goes in the app.
* `.env.example` lists every key name with no values. The master copy of every key lives in my password manager and gets copied to each Mac by hand.

## Monthly cost check ($25 budget)

| Item | Per month |
|---|---|
| Claude API scans (Haiku, Opus when Haiku is highly unsure) | under $1 |
| Apple Developer ($99 a year) | $0 for now (free Apple ID); about $8.25 later |
| Supabase free plan | $0 |
| The Card API (completed sales) | $0 during the trial, then $19 for Plus to keep price history |
| eBay Browse API | $0 |
| **Total** | **about $1 now, about $20 with Plus, about $28 with Plus and Apple Developer** |

SportsCardsPro's API (sold prices) is $49 a month, so it's out for now. A monthly limit in the Claude Console (for example $5) means scanning can never go over.

### Claude API cost per scan

| Model | Per scan | When |
|---|---|---|
| Haiku 5.5 (front and back) | about $0.0009 (measured) | every scan |
| Opus 5.5 | about $0.03 | only when Haiku is highly unsure (never, in step 2) |

At 300 scans a month (10 a day): about $0.30, measured in step 2. Track every call in `api_calls`.

---

## Working with Claude Code (rules for every session)

* Claude Code reads **CLAUDE.md** on its own, and it points here. **README.md** explains the repo. Ignore the Archive page of the whiteboard.
* **Status:** at the end of every step, update the Status section (step done, results, decisions) after I OK it, so any new session on either Mac knows exactly where things stand.
* One build step per session, in order. One git branch per step (`step1_foundation`, `step2_scanner_test` and so on), merged to main only when its "Done when" is true. If a step goes sideways, throw the branch away.
* Every database change is a new Supabase migration file in `supabase/migrations`, applied with the Supabase CLI. Never change tables by clicking in the Supabase dashboard. Regenerate the TypeScript types after each migration.
* **Design:** the look comes from the Mobbin "Sports card app" collection through the Mobbin MCP; `design/refs/scan/` gives only the scan screens' layout; `design/refs/card-view/` gives only how the 3D card view moves (turning front to edge to back); the look still comes from Mobbin.
* **Keys** follow "Where keys go". Never ask me to paste a key into chat.
* `.env` files are never committed; `.env.example` lists the names.
* **Dev mode:** while building, replay saved Claude API responses instead of calling the live APIs. Only call them live when testing for real, and log every live call in `api_calls`.
* Use the names in "Names to use". Don't invent new table names for the same things.
* Use an Expo development build, not Expo Go: the camera module needs it.
* Supabase's free plan pauses after a week of no activity and has no backups, so add a daily scheduled job and a weekly export.
* Compress scan photos; free storage is 1 GB.
* Respect eBay's API terms (refresh windows, eBay content kept separate, no stored listing photos).

## How the plan changes

* Claude Code never edits this plan on its own.
* When something should change (a step 2 result, a better approach, a mistake in the plan), Claude Code proposes the exact edit and the reason, and waits.
* I approve or reject it. If approved, Claude Code updates PLAN.md and notes the change in Status.
* I make the same change on the whiteboard, so the two always match.
