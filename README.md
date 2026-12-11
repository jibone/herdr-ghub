<p align="center">
  <img src="preview.png" width="100%" alt="A Herdr window with the GitHub pill in its tab bar and the panel open beside the terminal, listing sample issues">
</p>

# herdr-ghub

**A GitHub panel for the [Herdr app](https://herdr.dev): the open issues and
pull requests of the repo you're in, one click from the tab bar, readable
without leaving the window.**

A "GitHub" pill sits in the tab bar next to Files and Changes. Click it (or
press `cmd-shift-i`) and a pane opens on the right side of the window listing
the open issues and pull requests of the GitHub repo the focused terminal is
in. Click one and it opens right there: state, labels, description and
conversation, rendered from Markdown.

## What you get

- **Follows where you are** — the list is for the repo of the focused
  terminal; focus a terminal in another repo and it switches. Moving around
  inside one repo refetches nothing.
- **Issues and pull requests** — two lists with true open counts, the 50
  most recently updated of each: number, author, age, comments, labels in
  their own colors, draft and review state for pull requests.
- **Read it in place** — a click shows the description and the comments
  (reviews included) as rendered Markdown, plus branches, diff size, review
  decision and checks for a pull request. One more button opens it in the
  browser.
- **Read-only** — it lists and shows. It never comments, closes or merges.
- **Uses your `gh`** — no token to paste; whatever `gh` can see, it shows.
  Remotes through an ssh host alias (`git@github-work:me/app.git`) and
  GitHub Enterprise hosts work.
- **Quiet** — asks when opened, when the repo changes, on refresh, and once
  a minute while open. Closed, it asks nothing.

## Install

Requires the Herdr app on macOS or Linux, a layout derived from Herdr's
shipped `main`, and the [GitHub CLI](https://cli.github.com) signed in
(`gh auth login`, or a `GITHUB_TOKEN` your shell exports).

**The agent way** — tell your coding agent:

```
Read ~/.config/herdr-app/AGENTS.md, then add this mod: https://github.com/jibone/herdr-ghub
```

**By hand instead:**

```sh
# the two mods (their test folders are dev-only and stay out)
rsync -a --exclude test --exclude gpui-kit.d.ts --exclude herdr.d.ts --exclude jsconfig.json \
  mods/ ~/.config/herdr-app/mods/
```

No layout file ships with the mod. Graft two edits onto any main-derived
layout:

- point the `tabs` block at `"tabs-ghub"`
- add the hidden right-side block to `work-body`, after `panel`:

```json
{ "id": "ghub", "type": "block", "content": { "mod": "ghub" },
  "size": { "px": 440 }, "min": 300, "max": 900, "hidden": true }
```

Then merge this repo's `keys.json` into `~/.config/herdr-app/keys.json`
(rename the `layout:main-copy` section to your layout's name, and check
`cmd-shift-i` isn't already bound first), and verify:

```sh
herdr-app check ~/.config/herdr-app/mods/ghub
herdr-app check ~/.config/herdr-app/mods/tabs-ghub
```

### With herdr-jot

[herdr-jot](https://github.com/jibone/herdr-jot) puts its pill in the same
tab bar, and a layout has only one. `tabs-ghub` carries both pills: if your
`tabs` block points at `tabs-jot`, point it at `tabs-ghub` instead and Jot
keeps working, with GitHub between Changes and Jot. The switch resets the
per-space open/closed memory of the side panels once.

## What it runs

The mod runs programs and, through `gh`, reaches the network:

- `git rev-parse --show-toplevel` and `git remote get-url`, to know which
  repo a folder belongs to.
- `ssh -G <host>`, only to resolve an ssh host alias in the remote URL. It
  prints configuration and connects to nothing.
- `gh api graphql`, `gh issue view`, `gh pr view` — reads only.
- Your login shell (`$SHELL -ilc`), only when `gh` is signed out inside
  Herdr, and only to print `GH_TOKEN`/`GITHUB_TOKEN` so the one `gh` call
  can use it. The token never touches a file.
- A temp folder under `$TMPDIR` (`mktemp -d`), removed when the helper
  exits: it holds each `gh` call's output.
- `open` / `xdg-open`, when you click the browser button.

It saves nothing of its own: the temp folder is deleted on exit. Spaces on
another machine run `git` and `gh` there.

## Develop

```sh
rsync -a --delete --exclude test --exclude gpui-kit.d.ts --exclude herdr.d.ts --exclude jsconfig.json \
  mods/ghub/ ~/.config/herdr-app/mods/ghub/
rsync -a --delete --exclude test --exclude gpui-kit.d.ts --exclude herdr.d.ts --exclude jsconfig.json \
  mods/tabs-ghub/ ~/.config/herdr-app/mods/tabs-ghub/
npm ci && npm test
herdr-app check ~/.config/herdr-app/mods/ghub
herdr-app check ~/.config/herdr-app/mods/tabs-ghub
```

Copy the mods, don't symlink them: Herdr won't load icons through a link
that leaves its home. Saving into the installed copy hot-reloads it.

`npm test` (Node 24 or newer) runs the mod's tests — the real `main.js` over
host stand-ins, and the real `helpers/gh.sh` over a fake `gh` — then the
quality gate in `test/quality/`: eslint and jscpd. CI runs the same on Linux
and macOS.

[RECIPE.md](RECIPE.md) is the brief to build the plugin from scratch;
[AGENTS.md](AGENTS.md) is for coding agents working in this repo.

## Notes & trade-offs

- The list is the 50 most recently updated per kind; no paging, search or
  filters. The detail shows comments and review summaries, not the diff or
  review line comments.
- The repo is the `origin` remote: in a fork you see the fork's issues.
- `mods/tabs-ghub/` is a fork of Herdr's shipped `tabs` mod, frozen at the
  version it was cloned from; if Herdr ships tab-bar changes, re-clone and
  re-apply (the fork's header comment lists its change set).

## License

[MIT](LICENSE)
