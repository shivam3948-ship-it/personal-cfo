#!/bin/sh
# Installs the personal data check (scripts/scan_personal_data.py) as a git pre-push hook (D-169).
#
#   sh scripts/install_push_check.sh            # this clone, and every clone made later on this machine
#
# Git never installs hooks from a repo by itself. So this puts the hook in a git "template", which
# git copies into each new clone. The file needs nothing else from the repo, so the whole of it can
# also be pasted into a cloud environment's setup script, where this line goes first:
#   export PUSH_CHECK_SCOPE=--system PUSH_CHECK_DIR=/usr/local/share/git-push-check
set -eu

SCOPE="${PUSH_CHECK_SCOPE:---global}"  # --system in a cloud setup script, for every user of the container
DIR="${PUSH_CHECK_DIR:-$HOME/.config/git-push-check}"
HOOK="$DIR/hooks/pre-push"
mkdir -p "$DIR/hooks"

cat > "$HOOK" <<'HOOK_END'
#!/bin/sh
# Personal data check before every push. Installed by scripts/install_push_check.sh in personal-cfo.
# It runs main's copy of the check, so an old branch, or an edit to the check in the same push,
# can't weaken it. Repos without the check are left alone.
remote="$1"
url="$2"
check=$(mktemp) || exit 2
trap 'rm -f "$check"' EXIT
file=scripts/scan_personal_data.py
if ! git show "refs/remotes/$remote/main:$file" > "$check" 2>/dev/null &&
   ! git show "refs/remotes/origin/main:$file" > "$check" 2>/dev/null &&
   ! cat "$(git rev-parse --show-toplevel 2>/dev/null)/$file" > "$check" 2>/dev/null; then
  case "$url" in
    *personal-cfo*)
      echo "Push blocked: the personal data check isn't in this clone. Run: git fetch origin main" >&2
      exit 2 ;;
  esac
  exit 0
fi
python3 -I "$check" --pre-push "$remote"
HOOK_END
chmod +x "$HOOK"

current=$(git config "$SCOPE" --get init.templateDir || true)
if [ -n "$current" ] && [ "$current" != "$DIR" ]; then
  echo "git already uses another template folder ($current), so new clones won't get the check." >&2
  echo "Copy $HOOK into its hooks folder." >&2
  exit 1
fi
git config "$SCOPE" init.templateDir "$DIR"
echo "New clones on this machine will check every push."

if git rev-parse --git-dir > /dev/null 2>&1; then
  hooks=$(git rev-parse --git-path hooks)
  if [ -e "$hooks/pre-push" ] && ! cmp -s "$HOOK" "$hooks/pre-push" && ! grep -q install_push_check "$hooks/pre-push"; then
    echo "This clone already has another pre-push hook, left as it is: $hooks/pre-push" >&2
    exit 1
  fi
  mkdir -p "$hooks"
  cp "$HOOK" "$hooks/pre-push"
  echo "This clone is checked too."
fi
