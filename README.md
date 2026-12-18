# Card app

A personal iPhone app for my basketball and football cards: scan a card, see what it's worth, track my collection like a stock portfolio, check eBay listings during auctions, check packs in stores, and sort cards into binders.

Personal use only. Not on the App Store.

## Start here

* **PLAN.md** is the full plan: Status, decisions, open questions, how everything fits together, the build order (steps 0 to 10), where keys go, costs and the rules for every session. It mirrors my whiteboard, which is the main plan.
* **CLAUDE.md** is read automatically by Claude Code at the start of every session. It points to PLAN.md and its Status section.
* **Where we are:** see the Status section at the top of PLAN.md.

## Stack

* **App:** Expo (React Native), development build on iPhone (not Expo Go)
* **Backend:** Supabase (Postgres database, backend functions, storage, scheduled jobs), free plan
* **Card scanning:** Claude Haiku 5.5 reads the front and back, with Claude Opus 5.5 only when Haiku is highly unsure
* **Prices, listings and packs:** eBay Browse API
* **Design:** Mobbin collection "Sports card app" through the Mobbin MCP, plus layout references in `design/refs/scan/`

## Folders

| Folder | What's in it |
|---|---|
| `app/` | the Expo app (set up in step 1, built from step 3) |
| `supabase/migrations/` | every database change, one file each |
| `supabase/functions/` | backend functions that hold the paid API keys |
| `scripts/` | one off tools, like the step 2 scanner test |
| `test-cards/` | front and back photos of my test cards, the dry run and `answers.csv` |
| `design/refs/scan/` | my scan screen layout references (see its README) |

## Keys

Never commit a key. Every `.env` file is in `.gitignore`, and `.env.example` lists the key names. The master copy of every key lives in my password manager. See "Where keys go" in PLAN.md.

## Working on both Macs

This repo syncs a MacBook Air and a Mac Mini through GitHub. Pull before starting, push when done. Each build step gets its own branch and is merged to main only when its "Done when" is true. The Status section in PLAN.md tells either Mac where things stand.

## Connecting Mobbin (once per Mac)

```
claude mcp add mobbin --scope user --transport http https://api.mobbin.com/mcp
```

Then type `/mcp` in Claude Code, pick mobbin and sign in.
