# GitHub

A GitHub panel for the Herdr app: a "GitHub" pill in the tab bar after
Files / Changes that opens a pane on the right side of the window with the
open issues and pull requests of the repo the focused terminal is in. Click
one and it opens right there: its state, labels, description and
conversation, rendered from Markdown. It asks the `gh` CLI and only ever
reads.

## What you see

- The tab bar carries a "GitHub" pill after "Changes" (and before "Jot",
  when herdr-jot is installed): 26 px tall, 12 px type, the GitHub mark, the
  bar's muted text color until hovered or active. While the panel is open
  the pill takes the theme's `selected` background, the same active look
  Files and Changes have.
- The panel is its own right-side column (440 px default, 300–900, drag the
  divider): a card like the terminal panes — theme `background`, 1 px
  `border`, 10 px corners, 13 px type.
- A 42 px header with a 1 px rule under it: the GitHub mark and
  `owner/repo` in semibold on the left; on the right a spinner while it
  asks, an "open in browser" button and a refresh button (26 px each).
- Under it a 38 px row with two pills, "Issues" and "Pull requests", each
  with its true open count in dim 11 px; the chosen one has the `selected`
  background.
- Then one row per item, most recently updated first, 14 px side padding
  and a 1 px rule between rows: an issue or pull-request glyph in the
  theme's `done` color (`muted` for a draft), the title wrapping as needed,
  and under it in dim 11.5 px `#number · author · age`, "draft" or the
  review decision for pull requests, a comment glyph with the count when
  there are any, and the labels as small rounded chips tinted with each
  label's own GitHub color.
- At most 50 rows per list; when the repo has more, a dim last line says
  how many more are on GitHub.
- An open item replaces the list. The header becomes "‹ Issues" or
  "‹ Pull requests" (the way back) and `#number`. Below, in one scroll:
  the title (15 px semibold); a state badge (Open, Draft, Merged, Closed)
  with "author opened this 3d ago" and assignees; for a pull request the
  head and base branch as two chips with "into" between them and a line
  like `+4 −1 in 1 file · approved · checks: 2 passed`; the label chips; a
  rule; the description as rendered Markdown; a rule; "2 comments"; then
  each comment as a bordered card with the author, "approved" / "requested
  changes" / "reviewed" for a review, the age right-aligned, and its
  Markdown.
- When there is nothing to list the body holds one centered message
  instead: "No open issues", "Not a GitHub repository", "gh is not signed
  in" with what to run, "GitHub CLI not found", or "Couldn't ask GitHub"
  with gh's own last line.

## How it behaves

- Clicking the pill — or pressing `cmd-shift-i` while this layout shows —
  runs `layout.toggle {id: "ghub"}`. Each space remembers its own
  open/closed choice, exactly as Files and Changes do.
- The panel follows the focused terminal's folder in the shown space.
  Moving around inside one repo changes nothing; focusing a terminal in
  another repo (or switching to a space in one) starts that repo's list. A
  focused mod pane has no folder, so the panel stays where it was.
- It asks when it opens, when the repo changes, when the refresh button is
  clicked, every 5 minutes while open, and on reopening if the list is
  older than 30 seconds. Hidden, it asks nothing. A refresh that fails
  keeps the list already on screen.
- Clicking a row opens that item in the panel and asks gh for it; the
  refresh button then re-asks for the item, the back button returns to the
  list as it was, and the browser button opens the item (or, on the list,
  the repo) in the system browser. Links inside Markdown open in the
  browser too.
- The chosen list (Issues or Pull requests) is remembered across restarts.
- A space on another machine is asked on that machine: `git` and `gh` run
  there, with that machine's sign-in.
- No agent status is involved; nothing here changes with terminal state.
- It never writes to GitHub: no commenting, closing, merging or editing.

## What it runs and reads

Everything goes through `exec`, in the focused terminal's folder (on that
space's machine):

- `git rev-parse --show-toplevel`, to know which repo a folder belongs to.
- `sh -c <the text of helpers/gh.sh>`, which runs:
  - `git remote get-url` (origin, else the first remote) for owner/repo,
    and `ssh -G <host>` to resolve an ssh host alias to its real host
    name. Nothing connects: `ssh -G` only prints configuration.
  - `gh api graphql` for the list (one request: the repo, its 50 most
    recently updated open issues and open pull requests, and true totals),
    `gh issue view <n> --json …` or `gh pr view <n> --json …` for one item.
  - Only when gh says it is signed out: the person's login shell
    (`$SHELL -ilc`), solely to print `GH_TOKEN`/`GITHUB_TOKEN`, capped at
    10 seconds. The token goes straight into the one gh call's
    environment; the temp folder below holds that shell's output until
    the helper exits.
- `open` (macOS), `xdg-open` (Linux) or `explorer.exe` (Windows) with a
  github URL, when the browser button is clicked.

It reads its own `helpers/gh.sh` and keeps one `localStorage` value (the
chosen list). Each call writes into a temp folder under `$TMPDIR`
(`mktemp -d`, removed on exit) and nothing elsewhere; it makes no network
request of its own; `gh` talks to GitHub with the person's sign-in.

## Built from

- The layout integration, two grafts onto whatever main-derived layout the
  person already runs — the package ships no layout file: the `tabs`
  block's mod pointed at `tabs-ghub`, and a hidden block added to
  `work-body` after `panel` (before `jot`, if it is there):
  `{ "id": "ghub", "type": "block", "content": { "mod": "ghub" },
  "size": { "px": 440 }, "min": 300, "max": 900, "hidden": true }`.
- `mods/ghub/` — the panel. `mod.json` is `{ "place": "none" }`.
  - `main.js`, the View: `follow(cx)` runs at the top of every `render(cx)`
    and from one `cx.timer.every(60000)`; it returns at once under
    `checking()` or while the layout's `ghub` block is hidden (found in
    `layout()` by id), else compares the place it should show with the one
    it shows. `locate` resolves the repo root and starts over only when the
    root (or machine) differs; `load` asks for the list; `view` asks for
    one item. Each answer is dropped if a newer question was asked since.
  - `lib/gh.js`: `place()` from `spaces()`, `focused()` and `panes()`;
    `exec("git", …)` and `exec("sh", ["-c", script, "gh.sh", …])` with
    `{ cwd, on: space.machine, timeout: 60000 }`, the script read with
    `readTextFile(appHome() + "/mods/ghub/helpers/gh.sh")`; exit codes
    mapped to `signed-out` (2), `no-repo` (3), `no-gh` (127), `failed`.
  - `lib/model.js` and `lib/format.js`: pure. gh's JSON reduced to rows
    and one detail (reviews that approve, request changes or say something
    join the comments in time order; check runs tallied as passed, failed,
    running; HTML comments stripped from bodies), and the words for ages,
    states, reviews and problems.
  - `ui/kit.js`, `ui/list.js`, `ui/detail.js`: `div`, `svg`, `h_flex`,
    `v_flex`, `overflow_y_scrollbar()` for both scroll areas, and
    `TextView.markdown(id, text).selectable(true)` for the description and
    each comment (unique ids: `ghub-body`, `ghub-said-<i>`).
  - `helpers/gh.sh`: POSIX sh, described under What it runs and reads.
    Exits 0 with gh's JSON on stdout, else 2 / 3 / 127 / 1 with gh's
    stderr passed through.
  - Art: `icon.svg`, the GitHub mark (16×16, filled, one color), and
    `icons/` — issue, pr, comment, refresh, external, back — 24×24
    one-color 1.5 px stroke glyphs in the style of the shipped Changes
    icon. All drawn with `svg()` so they take the text color.
  - Props, optional, for a copy placed with `tab.new {mod, props}` or
    `pane.split {mod, props}` instead of the layout block: `{ cwd, on }`
    pins it to one folder instead of following focus (and it then counts
    as always shown), `{ item: { kind: "issue" | "pr", number } }` opens
    it on that item.
- `mods/tabs-ghub/` — Herdr's shipped `tabs` mod forked: its own
  `win-*.svg` assets, a `SIDES` table of side blocks (`ghub`, then `jot`),
  one `sideButton` pill per block the layout actually has, bound to
  `layout.toggle`, and a `syncSide` per-space memory mirroring the shipped
  `syncPanel` (localStorage `"sides"`). On layouts with neither block the
  fork renders exactly what the shipped tab bar renders.
- Shipped things used as-is: the `files` card look, `mods/pane/close.svg`,
  `mods/workspace-chrome/spinner.svg`, `mods/files/file.svg`,
  `mods/changes/changes.svg`.
- `keys.json`: `"layout:<name>": { "cmd-shift-i": { "command":
  "layout.toggle", "args": { "id": "ghub" } } }`, the section named after
  the layout that got the grafts, merged by hand into the app home's keys.

## Watch out

- gh only recognises git remotes whose host is a GitHub host name. A
  remote through an ssh alias (`git@github-work:me/app.git`) makes every
  `gh … ` that resolves the repo itself fail with "none of the git remotes
  … point to a known GitHub host". That is why the helper parses the
  remote and passes `owner`, `name` and `-R owner/repo` explicitly, and
  why owner and name go to GraphQL with `-f` (raw), not `-F` (which would
  turn a repo named `123` or `true` into a number or a boolean).
- A Herdr started from the Dock has the login shell's PATH but not the
  variables a shell profile exports, so a gh that authenticates through
  `GITHUB_TOKEN` is signed out inside `exec`. Hence the login-shell
  fallback; it costs a shell start on every call when it is needed.
- `herdr-app check` runs `init()` and one `render()` for real. Without the
  `checking()` guards it would start git and gh on every check.
- A mod copy keeps running while its block is hidden, and `render` still
  runs when live data changes: the hidden check in `follow` is what keeps
  a closed panel from asking GitHub.
- `init(props)`'s argument was not what `tab.new {props}` passed when this
  was built; read `props()` from `herdr` instead.
- `TextView.markdown` renders embedded HTML by default, which GitHub
  bodies use (`<details>`, `<img>`); template HTML comments are stripped
  first. Images in bodies are not fetched.
- The list is the 50 most recently updated per kind, with true totals;
  there is no paging, search or filter. The detail shows issue comments
  and review summaries, not review line comments or the diff.
- The repo is `origin` (else the first remote), not gh's default-repo
  setting: in a fork, the panel shows the fork's issues, not upstream's.
- The `tabs` fork is frozen: Herdr never updates a clone. If the shipped
  tab bar changes, re-clone it and re-apply the fork's change set (its
  header comment lists it). It replaces herdr-jot's `tabs-jot` and keeps
  its own localStorage, so the first run resets the per-space open memory
  of Files/Changes and Jot once.
- Windows is untested: the helper needs `sh`.

## Done when

- `npm ci && npm test` passes: the mod's tests over host stand-ins and a
  fake gh, then the quality gate.
- `herdr-app check` passes for both `mods/ghub` and `mods/tabs-ghub`, and
  `herdr-app status` shows no errors with the panel open.
- The pill sits after Changes (before Jot), highlights while open, and
  toggles the panel; `cmd-shift-i` does the same.
- In a terminal inside a GitHub repo the header shows its `owner/repo` and
  both counts match `gh issue list` / `gh pr list`; in a folder without a
  GitHub remote the panel says "Not a GitHub repository".
- A repo whose remote uses an ssh host alias lists like any other.
- Clicking a row shows that item's description and comments; Back returns
  to the list; the browser button opens the same item on github.com.
- Focusing a terminal in a different repo switches the list; `cd` within
  the same repo does not refetch.
- With the panel closed, no `gh` process is started.
