# Card app plan

A personal iPhone app for my basketball and football cards: scan a card, see what it's worth, track my collection like a stock portfolio, check eBay listings during auctions, check packs in stores, and sort cards into binders.

**How to use this file:** read it at the start of every session. Build **one step at a time, in order**. Don't start a step until the previous step's "Done when" is true. Before writing code for a step, show me the plan for that step and wait for my OK.

**This file mirrors my whiteboard**, which is the main plan. Every detail on the whiteboard is in here. When one changes, the other gets the same change (see "How the plan changes" at the bottom).

---

## Status

Updated by Claude Code at the end of every step, after I OK it.

* **Current step:** 2, Scanner test (part 1: dry run to build the answer key)
* **Next step:** 2, Scanner test
* **Steps done:** 0, 1 Foundation
* **Step results and decisions made along the way:**
  * Step 1: Node 26 LTS pinned in `.nvmrc`. Supabase CLI 3.x uses `supabase/config.jsonc`, not `config.toml`.
  * Step 1: Supabase project `paperweight` (us-east-1) linked; backend secrets set in Supabase.
  * Step 1: `scripts/check-setup.sh` checks a Mac's setup (tools, link, every key present) without printing keys. Passed 16/16 on the Mac Mini.
  * Step 1: one root `.env.example` lists the key names for all three `.env` files (root, `supabase/functions/`, `app/`).
  * Plan change (Dec 15): the Mac Mini is the main development machine. Step 1 closed on it alone; the MacBook Air check is deferred until the Air is used.
  * Plan change (Dec 17): scanning is CardSight only, no Claude API calls in the app or scripts (no API billing; a fallback may come back later). Test photos: 26 fronts and 26 backs, JPG. Backs give the answer key its card numbers and serial numbers; CardSight is tested on fronts only. The answer key comes from a dry run instead of a hand-typed answers.csv. Step 2 uses CardSight's free plan.
  * (step 2 adds CardSight's hit rate, billing and price findings here)
* **Last updated:** December 17, 2026

---

## Final call (summary)

I create the GitHub repo and gather my keys; Claude Code does the rest, one step at a time: foundation, scanner test, app and database, design system, scan, collection, portfolio, listing check, binders, pack check. The foundation is **my own card database (`cards`: the sets and players I shop) plus CardSight image matching (CardSight only for now)**, and real art comes from my own scans first. It all fits about $25 a month. The weakest link is sold prices, so step 2 tests them on my cards before anything is built on them.

## Decisions (already made)

* Personal app only, no App Store for now
* Budget: $25 a month to start
* Basketball and football only; track raw and graded cards
* Scanning: CardSight only for now. No Claude API calls in the app or scripts (no API billing). A fallback reader may come back later
* Claude Code does everything after the GitHub repo exists (I do step 0)
* Stack: Expo (React Native) development build, Supabase backend, GitHub, VS Code with Claude Code. The Mac Mini is the main development machine; the MacBook Air is optional and gets set up with `scripts/check-setup.sh` when it's first used
* iPhone is the main device
* Design: the look comes from my Mobbin "Sports card app" collection through the Mobbin MCP; my own scan screenshots in `design/refs/scan/` give only the scan screens' layout

## Open questions

Answer these before the step that needs them. Suggested answers are in brackets.

* Paid Apple Developer account ($99 a year)? Without it, the app on my iPhone expires every 7 days. **Needed by step 3.** [Yes]
* Light or dark look? **Needed by step 4.** [Light, like my Mobbin references]
* One accent color? **Needed by step 4.** [Red]
* Tab names? **Needed by step 4.** [Home, Collection, Scan, Watchlist, Profile]

## Still to confirm (step 2 answers these)

* Do CardSight's prices cost extra, or are they in the Pro plan?
* Is one scan one API call?
* Does CardSight's catalog include card images?
* How well does it cover prospects like Mikel Brown Jr. (Bowman, Topps Now)?

---

## Names to use (one each, for tables and screens)

* `cards`: every card I can search. This is the card database.
* `followed_players`: players I shop. All their cards get imported into `cards`, and new releases get added as they come out. Example: Mikel Brown Jr.
* `my_cards`: cards I own, with grade, price paid and my photo
* `binders`: groups I make from `my_cards`
* `price_snapshots`: the weekly price per card and grade
* `scans`: each scan, which service matched it (CardSight for now) and the result
* `api_calls`: every paid API call (CardSight), to stay inside the budget
* **Collection**: all of `my_cards`
* **Value**: CardSight's price for that exact grade (raw, PSA 10 and so on). If there's none, the median of eBay asking prices, always labeled "asking" in the UI.

Do not create tables with other names for the same things.

## How it fits together: every feature runs on the card data

**Sources (left side of the diagram):**
* **My card database (`cards`)**: the sets and players I shop (like Mikel Brown Jr.), plus live search. This is the most important piece.
* **Card prices**: CardSight AI pricing (beta); eBay asking prices as backup
* **eBay Browse API**: active listings by UPC, name or photo
* **Pack checklists and odds**: chase cards from `cards`, odds off the wrapper

**Backend (middle):** Supabase. It holds my API keys, makes every paid call, caches every lookup, and saves each card's price once a week so the portfolio chart has history.

**Features (right side):**
* **Scan a card**: photo in, exact card out
* **Collection and binders**: real art, grade, price paid
* **Portfolio dashboard**: value, gain, history
* **Listing and pack check**: eBay link or barcode vs real value

## My card database: three layers

1. **Layer 1, sets and players I shop**: bulk imported into `cards`, for example every Mikel Brown Jr. card. Instant and free to search.
2. **Layer 2, live CardSight search**: for anything not in layer 1. One API call each.
3. **Layer 3, save every lookup**: results get saved into `cards`, so the next search for that card is instant.

**Why layers:** CardSight's 5,000 calls a month are shared with scans and weekly prices (see the call split below), and its terms on keeping a full copy of its catalog aren't clear. Layers keep searches instant and inside $25.

## Listing check (for auctions)

1. **Paste the eBay link** into the app. This is the first version; sharing straight from the eBay app comes later, because it needs an iOS share extension.
2. **Browse API `getItem`**: title, photos, current bid
3. **Match the title** against my card database
4. **Value next to the bid**: the value and a good buy verdict

## Pack check

**Barcode first.** It names the exact product, and eBay's Browse API searches active listings by UPC. Many listings skip the UPC, so also search by name; a photo of the pack is the backup. Chase cards come from `cards`; odds come off the wrapper.

## Where each card's picture comes from (try in order, stop at the first hit)

1. **My own scan photo**: the exact card I own, kept forever
2. **Catalog image**: from CardSight AI if it has one, cached per its terms (if no photo)
3. **Live eBay photo**: Browse API, refreshed daily, dropped when the listing ends (if not in catalog)
4. **Base card + badge**: the base card picture with a "Gold /50" style badge (if no listing)

**Why eBay photos can't be permanent art:** eBay's API terms say listing info in the app can't be more than 6 hours older than eBay, other eBay content no more than 24 hours, and content that's no longer public must be deleted. So show eBay photos live and refresh them; never store them as the catalog. The top result can also be the wrong card (a lot, a slab, another parallel), so only show it when the listing title matches the card.

## How a scan works: CardSight only (for now)

1. **Crop on the phone**: Apple Vision finds the card's edges. Needs a native camera module, so a development build, not Expo Go.
2. **CardSight matches it**: image match against its catalog, in under a second
3. **Miss? I search for it**: the app opens a search of `cards`, and I pick the card myself.
4. **I confirm**: pick the card and parallel; type the serial number if it's numbered (like 23/99)
5. **Save**: my photo becomes the card's art. Record in `scans` which service matched it.

**Why this order:** image matching is how CollX works: fast, and it sees colors, so it's best at telling parallels apart.
**"Miss" means:** no match, a low confidence match, or an error or timeout. The app opens the search instead.
**Later, if needed (not now):** a fallback reader (Claude Haiku or Gemini Flash) for cards CardSight misses, Ximilar as a second image matcher after CardSight (check whether its free plan covers sports card ID first), and image embeddings with pgvector built from my own confirmed scans. CardVault was tried and dropped: its signup didn't work and its catalog is small.

## Design references

* **Mobbin:** my "Sports card app" collection, read through the Mobbin MCP (`list_collections`, then `get_collection_contents` for iOS screens). It holds Whatnot and eBay screens. The overall look comes from these: light background, gray rounded tiles, black selected chips, bold type, bottom tab bar. Read each item's comments; they say what I saved it for.
* **My own scan screenshots:** `design/refs/scan/`. They're not from Mobbin and don't match the look. Use them only for the scan screens' layout and flow, then restyle to match Mobbin. See the README in that folder.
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

2. **Scanner test** (CardSight only, front photos)
   *Part 1, dry run:* the photos are renamed `card01.jpg` to `card26.jpg`, with location data removed. The backs become `card01_back.jpg` and so on, matched to their fronts after the dry run (the dry run uses fronts only). Claude Code looks at them in batches of 10 and says what it thinks each card is: player, year, set, card number, parallel, serial number if numbered, grade if slabbed. Its guesses are saved as `test-cards/dry_run.csv`. I correct them, with card numbers and serial numbers from the backs, and the corrected list becomes the answer key, `test-cards/answers.csv`.
   *Part 2, CardSight:* a script in `scripts` runs the same photos through CardSight on the free plan, about 30 calls. Each photo is sent once and its raw response is saved (these become the dev mode data); reruns replay the saved responses and never call again. The script scores CardSight and the dry run against `answers.csv` and writes a report: CardSight vs. the dry run vs. the truth, right card, right parallel, speed, how one scan is billed, whether prices are included or cost extra, whether the catalog has images, and how well it covers my players. It logs every call in a local copy of `api_calls`. The results go into the Status section.
   *Done when:* I know CardSight's hit rate on my cards and the real monthly cost.

3. **App and database**
   Expo development build on my iPhone. Supabase tables as migration files, with row level security on, `api_calls`, dev mode, and backend functions that hold the paid keys. Bulk import my sets and `followed_players` into `cards`. Decide the Apple Developer account before this step.
   *Done when:* the app searches `cards` on my iPhone.

4. **Design system**
   Colors, type, tab bar and cards from my Mobbin references, using my three design calls (light or dark, accent color, tab names). My scan screenshots in `design/refs/scan/` give the scan screens' layout, restyled to match.
   *Done when:* one screen looks finished on my phone.

5. **Scan a card**
   Crop on the phone, CardSight matches it (a miss opens a search of `cards`), then I confirm the card and parallel. This is the longest step: card cropping needs a native camera module in the development build.
   *Done when:* 24 of my 26 test cards (90%) match on the first try.

6. **Collection with real art**
   Save each scan to `my_cards` with my photo, grade and price paid. Turn on the weekly price job now (it writes `price_snapshots`) so history starts building before the dashboard exists. Price history can't be filled in later.
   *Done when:* every card I own is in and the first `price_snapshots` exist.

7. **Portfolio dashboard**
   Total value, gain and top movers from `my_cards`, charted from the `price_snapshots` the weekly job has saved since step 6.
   *Done when:* the chart shows real price history.

8. **Listing check**
   First version: paste an eBay listing link; the Browse API reads it, its title is matched to `cards`, and the value shows next to the current bid. Sharing straight from the eBay app needs an iOS share extension, so it comes after.
   *Done when:* it works on a live auction.

9. **Binders**
   Make binders and sort `my_cards` into them; show set progress where `cards` has the full set.
   *Done when:* my cards are sorted my way.

10. **Pack check**
    Scan a pack's barcode, compare the store price to eBay asking prices, then see the set's chase cards.
    *Done when:* it works on a real pack in a store.

---

## Where keys go

* **Never** paste a key into the Claude Code chat. Claude Code tells me the file or command; I type the key myself.
* **Paid keys** (CardSight, eBay App ID and Cert ID): Supabase secrets (`supabase secrets set NAME=value`) for the live backend, and `supabase/functions/.env` for local testing. Backend functions read them by name.
* **Scanner test script** (step 2): a root `.env` with the CardSight key, read locally. Never committed.
* **The app** gets only `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`. Anything starting with `EXPO_PUBLIC_` is built into the app, so no paid key ever goes there. The anon key is safe because every table has row level security.
* **Supabase database password**: typed into the terminal when the project is linked, never saved in a file.
* **Supabase service role key**: stays in my password manager. Supabase's backend functions get it automatically; it never goes in the app.
* `.env.example` lists every key name with no values. The master copy of every key lives in my password manager and gets copied to each Mac by hand.

## Monthly cost check ($25 budget)

| Item | Per month |
|---|---|
| CardSight AI Pro | $14.95 |
| Apple Developer ($99 a year) | about $8.25 |
| Supabase free plan | $0 |
| eBay Browse API | $0 |
| **Total** | **about $23** |

SportsCardsPro's API and CSV tier is $49 a month, so it's out for now. If prices turn out to cost extra on CardSight, this total changes, so step 2 checks it.

### CardSight calls a month, shared (Pro: 5,000)

| Use | Calls a month |
|---|---|
| Weekly prices | my cards x 4 (300 cards: 1,200) |
| Scans | about 300 (10 a day), every scan starts here |
| Bulk import | first month, then new cards of my players |
| Live searches | the rest, about 110 a day |

Track usage in `api_calls` so live searches never eat the weekly price job.

---

## Working with Claude Code (rules for every session)

* Claude Code reads **CLAUDE.md** on its own, and it points here. **README.md** explains the repo. Ignore the Archive page of the whiteboard.
* **Status:** at the end of every step, update the Status section (step done, results, decisions) after I OK it, so any new session on either Mac knows exactly where things stand.
* One build step per session, in order. One git branch per step (`step1_foundation`, `step2_scanner_test` and so on), merged to main only when its "Done when" is true. If a step goes sideways, throw the branch away.
* Every database change is a new Supabase migration file in `supabase/migrations`, applied with the Supabase CLI. Never change tables by clicking in the Supabase dashboard. Regenerate the TypeScript types after each migration.
* **Design:** the look comes from the Mobbin "Sports card app" collection through the Mobbin MCP; `design/refs/scan/` gives only the scan screens' layout.
* **Keys** follow "Where keys go". Never ask me to paste a key into chat.
* `.env` files are never committed; `.env.example` lists the names.
* **Dev mode:** while building, replay saved CardSight responses instead of calling the live APIs. Only call them live when testing for real, and log every live call in `api_calls`.
* Use the names in "Names to use". Don't invent new table names for the same things.
* Use an Expo development build, not Expo Go: the camera module needs it.
* Supabase's free plan pauses after a week of no activity and has no backups, so add a daily scheduled job and a weekly export.
* Compress scan photos; free storage is 1 GB.
* Respect eBay's API terms (refresh windows, no stored listing photos).

## How the plan changes

* Claude Code never edits this plan on its own.
* When something should change (a step 2 result, a better approach, a mistake in the plan), Claude Code proposes the exact edit and the reason, and waits.
* I approve or reject it. If approved, Claude Code updates PLAN.md and notes the change in Status.
* I make the same change on the whiteboard, so the two always match.
