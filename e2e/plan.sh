#!/usr/bin/env bash
# קובע מה רץ ב-CI ומדפיס run=... ו-matrix=... (ל-GITHUB_OUTPUT).
#   pull_request        כל הקבוצות מ-e2e/groups.json (הריצה המלאה)
#   push ל-main         בדיקת עשן אחת בלבד, לפני הפרסום
#   push לענף אחר       רק אם בהודעת ה-commit יש שורה "E2E: 7 16" (או "E2E: all"):
#                       רצות רק הקבוצות שמכילות את התרחישים האלה, ובכל אחת רק הם
#                       ("smoke" ברשימה מוסיף את בדיקת העשן)
set -euo pipefail
GROUPS_FILE="$(dirname "$0")/groups.json"

if [ "${EVENT:-}" = pull_request ]; then
  matrix=$(jq -c '.groups' "$GROUPS_FILE")
elif [ "${REF:-}" = refs/heads/main ]; then
  matrix='[{"name":"smoke","only":"smoke"}]'
else
  only=$(printf '%s\n' "${MESSAGE:-}" | sed -n 's/^E2E:[[:space:]]*//p' | head -1 | tr -s ' ,' ' ' | sed 's/ *$//')
  if [ -z "$only" ]; then
    matrix='[]'
  elif [ "$only" = all ]; then
    matrix=$(jq -c '.groups' "$GROUPS_FILE")
  else
    matrix=$(jq -c --arg only "$only" '
      ($only | split(" ")) as $want
      | [.groups[]
         | . as $g
         | ([$g.only | split(" ")[] | select(. as $n | $want | index($n))] | join(" ")) as $picked
         | select($picked != "")
         | {name: $g.name, only: $picked}]
      + (if ($want | index("smoke")) then [{name: "smoke", only: "smoke"}] else [] end)' "$GROUPS_FILE")
  fi
fi

if [ "$matrix" = '[]' ]; then echo "run=false"; else echo "run=true"; fi
echo "matrix=$matrix"
