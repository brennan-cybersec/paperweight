# CLAUDE.md

Read **PLAN.md** first, every session. It's the full plan for this app and mirrors my whiteboard, which is the main plan. Start with its **Status** section to see where we are.

## Every session

1. Read PLAN.md, starting with Status. Tell me in one or two lines which step we're on and what's next.
2. Build one step at a time, in the order PLAN.md gives. Don't start a step until the previous step's "Done when" is true.
3. At the start of a step: make the step's git branch (`step1_foundation`, `step2_scanner_test` and so on), then show me your plan for the step and wait for my OK before changing any files.
4. Check "Open questions" in PLAN.md. If the step needs an answer that's still missing (light or dark, accent color and tab names by step 4), ask me before starting.
5. At the end of a step: tell me exactly how to check its "Done when" myself. Merge the branch only after I confirm.
6. Then propose the update to the Status section (step done, results, decisions) and apply it after I OK it.

## Changing the plan

* Never change PLAN.md on your own.
* If something in the plan looks wrong, out of date or could be better, propose the exact edit and the reason, then wait.
* After I approve, update PLAN.md and note the change in Status. I'll make the same change on the whiteboard.

## Rules (details in PLAN.md)

* **Keys:** never ask me to paste an API key into this chat. Tell me which file or command, and I type it myself. Paid keys (Claude API, eBay) live in Supabase secrets and local `.env` files that are never committed. The app only gets `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`.
* **Database:** every change is a new Supabase migration file, never a dashboard click. Row level security on every table. Regenerate TypeScript types after each migration.
* **Names:** use the table names in "Names to use". Don't create new tables for the same things.
* **Dev mode:** replay saved Claude API responses while building; only call them live for real tests, and log every live paid call in `api_calls`.
* **Scanning:** Claude Haiku 5.5 reads each card's front and back in one call. Claude Opus 5.5 is called only when Haiku is highly unsure or can't name the card. I confirm every scan before it's saved. The key stays in Supabase, every call is logged in `api_calls`, and the monthly limit is set in the Claude Console. CardSight was tested and dropped.
* **Test photos:** fronts (`cardNN.jpg`) and backs (`cardNN_back.jpg`), JPG, in `test-cards/`; Haiku reads the front and back together. Strip location data before committing.
* **Design:** the look comes from my Mobbin "Sports card app" collection through the Mobbin MCP. `design/refs/scan/` is for the scan screens' layout only. `design/refs/card-view/` gives only how the 3D card view moves (turning front to edge to back); the look still comes from Mobbin. Ignore the whiteboard's Archive page.
* **Expo:** development build, not Expo Go.
* **Supabase free plan:** add a daily scheduled job so it doesn't pause, and a weekly export, since it has no backups. Compress scan photos (1 GB storage).
* **eBay:** follow its API terms: listing info no more than 6 hours old, other eBay content no more than 24 hours, delete what's no longer public, keep eBay content visually separate from my own, never store listing photos as card art.
