#!/bin/sh
# The panel's one way to GitHub: `gh.sh list | issue <n> | pr <n>`, run in a
# folder of the repo. Prints gh's JSON and exits 0, or exits with one of the
# codes below and gh's own words on stderr. The mod runs this text with
# `sh -c`, so it works on another machine without being installed there.
FAILED=1
SIGNED_OUT=2
NO_REPO=3
NOT_INSTALLED=127
LIMIT=50
LOGIN_SHELL_DEADLINE_ROUNDS=50
TOKEN_MARK=herdr-ghub-token=
PRINT_TOKEN="printf '\\n%s%s\\n' \"\$0\" \"\${GH_TOKEN:-\$GITHUB_TOKEN}\""
ROW='number title url updatedAt author{login} comments{totalCount} labels(first:6){nodes{name color}}'
QUERY="query(\$owner:String!,\$name:String!,\$n:Int!){repository(owner:\$owner,name:\$name){nameWithOwner url
issues(first:\$n,states:OPEN,orderBy:{field:UPDATED_AT,direction:DESC}){totalCount nodes{$ROW}}
pullRequests(first:\$n,states:OPEN,orderBy:{field:UPDATED_AT,direction:DESC}){totalCount nodes{$ROW isDraft reviewDecision headRefName}}}}"
ISSUE_FIELDS=number,title,body,author,state,labels,assignees,comments,createdAt,url
PR_FIELDS=$ISSUE_FIELDS,isDraft,additions,deletions,changedFiles,headRefName,baseRefName,reviewDecision,reviews,statusCheckRollup

MODE=${1:-list}
NUMBER=${2:-}

GH=$(command -v "${HERDR_GHUB_GH_BIN:-gh}" 2>/dev/null) || exit "$NOT_INSTALLED"

# The repo is read from the git remote here, not by gh: gh only knows remotes
# on a GitHub host name, and an ssh alias (git@github-work:me/repo) is not one.
url=$(git remote get-url origin 2>/dev/null) || url=$(git remote get-url "$(git remote 2>/dev/null | head -1)" 2>/dev/null) || exit "$NO_REPO"
case $url in
  *://*) rest=${url#*://}; rest=${rest#*@}; host=${rest%%/*}; path=${rest#*/}; ssh=0
         case $url in ssh://*) ssh=1 ;; esac ;;
  *:*) rest=${url#*@}; host=${rest%%:*}; path=${rest#*:}; ssh=1 ;;
  *) exit "$NO_REPO" ;;
esac
host=${host%%:*}
path=${path%/}
path=${path%.git}
owner=${path%%/*}
name=${path#*/}
case $name in ''|*/*) exit "$NO_REPO" ;; esac
[ -n "$owner" ] || exit "$NO_REPO"
if [ "$ssh" -eq 1 ]; then
  real=$(ssh -G "$host" 2>/dev/null | awk '$1 == "hostname" { print $2; exit }')
  host=${real:-$host}
fi
case $host in
  github.com|ssh.github.com) repo=$owner/$name ;;
  *) repo=$host/$owner/$name; GH_HOST=$host; export GH_HOST ;;
esac

dir=$(mktemp -d "${TMPDIR:-/tmp}/herdr-ghub.XXXXXX") || exit "$FAILED"
trap 'rm -rf "$dir"' EXIT

ask_gh() {
  case $MODE in
    list) "$GH" api graphql -f owner="$owner" -f name="$name" -F n="$LIMIT" -f query="$QUERY" ;;
    issue) "$GH" issue view "$NUMBER" -R "$repo" --json "$ISSUE_FIELDS" ;;
    pr) "$GH" pr view "$NUMBER" -R "$repo" --json "$PR_FIELDS" ;;
    *) echo "unknown mode: $MODE" >&2; return 1 ;;
  esac </dev/null >"$dir/out" 2>"$dir/err"
}

signed_out() {
  grep -q 'gh auth login' "$dir/err"
}

# Herdr started from the Dock has no GITHUB_TOKEN a shell profile exports:
# ask the login shell to print it (10 s cap), never to run gh, and keep it
# in this process only. Its output is read through a pipe, never a file:
# the token must not reach the disk.
token_your_terminal_sets() {
  seen=$(
    "${SHELL:-/bin/sh}" -ilc "$PRINT_TOKEN" "$TOKEN_MARK" </dev/null 2>/dev/null &
    pid=$!
    i=0
    while [ "$i" -lt "$LOGIN_SHELL_DEADLINE_ROUNDS" ] && kill -0 "$pid" 2>/dev/null; do
      sleep 0.2
      i=$((i + 1))
    done
    kill "$pid" 2>/dev/null
    wait "$pid" 2>/dev/null
  )
  printf '%s\n' "$seen" | sed -n "s/^$TOKEN_MARK//p" | tail -1
}

ask_gh
ok=$?
if [ "$ok" -ne 0 ] && signed_out; then
  token=$(token_your_terminal_sets)
  if [ -n "$token" ]; then
    GH_TOKEN=$token
    export GH_TOKEN
    ask_gh
    ok=$?
  fi
fi

if [ "$ok" -eq 0 ]; then
  cat "$dir/out"
  exit 0
fi
cat "$dir/err" >&2
if signed_out; then exit "$SIGNED_OUT"; fi
if grep -q 'Could not resolve to a Repository' "$dir/err"; then exit "$NO_REPO"; fi
exit "$FAILED"
