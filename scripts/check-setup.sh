#!/usr/bin/env bash
# Checks that this Mac is set up for the card app.
# Run from anywhere:  bash scripts/check-setup.sh
# It never prints a key: for .env files it only says whether each name has a value.

cd "$(dirname "$0")/.." || exit 1

ok=0
fail=0
pass() { printf "  \033[32mOK\033[0m    %s\n" "$1"; ok=$((ok + 1)); }
miss() { printf "  \033[31mFIX\033[0m   %s\n" "$1"; fail=$((fail + 1)); }
note() { printf "  \033[33mLATER\033[0m %s\n" "$1"; }

echo "Tools"

if command -v node >/dev/null 2>&1; then
  want="$(tr -d '[:space:]' < .nvmrc)"
  have="$(node -v)"
  lts="$(node -p 'process.release.lts || ""')"
  if [[ "$have" == v"$want".* && -n "$lts" ]]; then
    pass "Node $have (LTS $lts)"
  else
    miss "Node $have: want an LTS release of Node $want (brew upgrade node)"
  fi
else
  miss "Node not installed (brew install node)"
fi

if command -v git >/dev/null 2>&1; then pass "$(git --version)"; else miss "Git not installed (xcode-select --install)"; fi

if xcodebuild -version >/dev/null 2>&1; then
  pass "$(xcodebuild -version | head -1)"
else
  miss "Xcode not installed or not selected (install from the App Store, then: sudo xcode-select -s /Applications/Xcode.app)"
fi

if command -v supabase >/dev/null 2>&1; then
  pass "Supabase CLI $(supabase --version 2>/dev/null | head -1)"
else
  miss "Supabase CLI not installed (brew install supabase/tap/supabase)"
fi

command -v pod >/dev/null 2>&1 && pass "CocoaPods $(pod --version)" || note "CocoaPods (needed in step 3)"
command -v watchman >/dev/null 2>&1 && pass "Watchman" || note "Watchman (needed in step 3)"

echo
echo "Supabase project"
if [[ -f supabase/config.jsonc || -f supabase/config.toml ]]; then pass "Supabase config exists"; else miss "supabase/config.jsonc missing (pull the repo)"; fi
if [[ -s supabase/.temp/project-ref ]]; then
  pass "Linked to project $(cat supabase/.temp/project-ref)"
else
  miss "Not linked on this Mac (supabase login, then supabase link --project-ref <ref>)"
fi

# check_env FILE NAME...   reports whether each NAME has a value, never the value
check_env() {
  local file="$1"; shift
  if [[ ! -f "$file" ]]; then
    miss "$file missing (copy the names from .env.example)"
    return
  fi
  local name line
  for name in "$@"; do
    line="$(grep -E "^${name}=" "$file" | tail -1)"
    if [[ -n "${line#*=}" ]]; then pass "$file: $name"; else miss "$file: $name has no value"; fi
  done
}

echo
echo "Key files (values are never printed)"
check_env .env CARDSIGHT_API_KEY ANTHROPIC_API_KEY
check_env supabase/functions/.env CARDSIGHT_API_KEY ANTHROPIC_API_KEY EBAY_APP_ID EBAY_CERT_ID
check_env app/.env EXPO_PUBLIC_SUPABASE_URL EXPO_PUBLIC_SUPABASE_ANON_KEY

echo
echo "Git"
if git check-ignore -q .env && git check-ignore -q supabase/functions/.env && git check-ignore -q app/.env; then
  pass "Every .env file is ignored by Git"
else
  miss "An .env file is NOT ignored by Git: do not commit"
fi
if git ls-files | grep -E '(^|/)\.env($|\.)' | grep -qv '\.env\.example$'; then
  miss "An .env file is committed: tell Claude Code"
else
  pass "No .env file is committed"
fi

echo
if [[ $fail -eq 0 ]]; then
  echo "All set: $ok checks passed."
else
  echo "$fail to fix, $ok passed."
  exit 1
fi
