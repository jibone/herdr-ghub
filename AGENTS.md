# herdr-ghub

A **herdr-app mod** (plugin): a small JavaScript panel that runs inside the
Herdr desktop app. This repo is the mod's source; the running app only reads
mods from its own home folder.

It puts a "GitHub" pill in the tab bar, between Changes and Jot. The pill
opens a right-side panel listing the open issues and pull requests of the
GitHub repo the focused terminal is in; clicking one shows it in the panel.
Everything comes from the `gh` CLI, and every call is a read.

## First, always

**Before any task in this repo, read `~/.config/herdr-app/AGENTS.md`.**

The Herdr app writes that guide itself and rewrites it on every start, so it
always matches the installed version. It is the source of truth for mods:
the gpui-kit way of drawing UI, the `herdr` module (`props`, `run`,
`openOverlay`, `shared`, `exec`, …), the mod folder format (`main.js`,
`mod.json`), layouts, keys, commands, and the `herdr-app` CLI. If that guide
and this file disagree, that guide wins. Re-read it every session — never
work from memory of it — and never edit it or the `.d.ts` files beside it;
the app rewrites those.

## The mod

- Written in **gpui-kit**: JavaScript that describes native GPUI elements
  (`div()`, flex, `.on_click`). No HTML, CSS, DOM, web view, Node APIs or
  `setTimeout` (use `cx.timer` / `cx.spawn`).
- The types are the truth: `gpui-kit.d.ts` (elements) and `herdr.d.ts`
  (app data and commands), both in `~/.config/herdr-app/`.
- One mod per idea. Don't edit Herdr's own shipped mods or layouts —
  clone them (`herdr-app do mod.clone '{"name":"...","as":"..."}'`)
  if you need a starting point.
- Installed names: `ghub` (folder `mods/ghub/`, layout block id `ghub`,
  asset paths `mods/ghub/…`) and `tabs-ghub`. Keep them unless renaming
  everywhere at once, including the person's layouts and keys.
- **Read-only towards GitHub.** The panel lists and shows; it never
  comments, closes, merges or edits. Adding a write is a product decision
  for the person, not a refactor.
- `herdr-app check` runs `init()` for real: the View guards its timer and
  every program with `checking()`, so a check starts no CLI. Keep it that
  way for anything new that runs a program.
- All of GitHub goes through one shell helper, `mods/ghub/helpers/gh.sh`
  (`list | issue <n> | pr <n>`): it prints gh's JSON and exits 0, or exits
  2 (gh signed out), 3 (no GitHub repo here), 127 (no gh), 1 (anything
  else) with gh's words on stderr. `lib/gh.js` reads the file and runs its
  text with `sh -c`, so a space on another machine runs it there.
  - The helper reads owner/repo from the git remote itself (origin, else
    the first remote) and resolves ssh host aliases with `ssh -G`: gh only
    recognises remotes on a GitHub host name, and this machine's remotes
    use an alias (`git@github-jibone:…`).
  - When gh isn't signed in inside Herdr (its auth is a `GITHUB_TOKEN` the
    person's shell profile exports), the helper asks `$SHELL -ilc` only to
    print that token (10 s cap), then runs gh itself with `GH_TOKEN` set.
    Never run gh inside the login shell, and never write the token to disk.

## Layout

A herdr.dev-style mod package: the mods it needs plus the recipe and keys
snippet the gallery asks for. No layout file ships; the two grafts that put
the panel on screen are in RECIPE.md's Built from.

```
mods/ghub/               the panel: main.js (the View), mod.json, icon.svg, and
  helpers/gh.sh          the one way to GitHub
  lib/                   gh.js (host calls), model.js and format.js (pure)
  ui/                    kit.js, list.js, detail.js: drawing only
  icons/                 one-color SVGs (tinted with svg())
  test/                  unit tests over host stand-ins and a fake gh
                         (not installed)
mods/tabs-ghub/          a fork of Herdr's shipped tabs mod: the pills after
                         Files/Changes for the side blocks in its SIDES table
                         ("ghub", and herdr-jot's "jot") and their per-space
                         open memory. Frozen at the version it was forked from.
test/quality/, tools/    the quality gate npm test runs after the mod's tests
.github/workflows/       CI: npm test on Linux and macOS, one workflow each
preview.png, assets/     the gallery image, and preview.html, the mockup it
                         is rendered from (sample data, never a real shot)
RECIPE.md                the brief to rebuild all of this from scratch
keys.json                the section to merge into the app home's keys.json
```

Both mods are `"place": "none"` — a layout's blocks put them on screen; Herdr
docks nothing on its own.

`tabs-ghub` replaces herdr-jot's `tabs-jot` rather than sitting beside it:
a layout has one tab bar, so this fork carries the Jot pill too (drawn only
when the layout has a `jot` block). A third plugin wanting a pill adds a row
to `SIDES`.

## Developing

1. The app only reads its own home, and doesn't hot-reload a symlinked mod.
   To test, copy the mods there (test folders are dev-only and stay out):
   `rsync -a --delete --exclude test --exclude gpui-kit.d.ts --exclude herdr.d.ts --exclude jsconfig.json mods/ghub/ ~/.config/herdr-app/mods/ghub/`
   (the same for `mods/tabs-ghub/`). This machine's layouts
   (`layouts/cybrpnk.json`, `layouts/main-copy.json`) already carry the
   grafts, and its `keys.json` the key; the repo carries no layout file, so
   if the grafts ever need reapplying they are in RECIPE.md's Built from.
2. Saving a file hot-reloads every copy in the window; a broken save keeps
   the old version running and shows in `herdr-app status`. Edit here, then
   copy; never edit the installed copy.
3. After every change: `herdr-app check ~/.config/herdr-app/mods/<name>` for
   each mod. It exits nonzero with the exact error. Never call a mod done
   without a passing check — and trying it in the app.
4. `npm ci && npm test` runs the mod's tests and the quality gate.
   Node 24 or newer (`.nvmrc`, `engines`): the tests need
   `module.registerHooks`.
5. `herdr-app shot [file.png]` saves the current window frame when debugging
   the drawn UI. Nothing here can click, so to look at a list or an item
   without the person's hands, open a pinned copy in a tab and shoot it:
   `herdr-app do tab.new --mod ghub --props '{"cwd":"<a repo>","item":{"kind":"pr","number":7}}'`
   (close the tab after). A window screenshot shows the person's spaces and
   agents: never commit one uncropped.

### Code

- Comments are allowed, as in herdr-jot: the fork keeps Herdr's own, and
  the mod's say why the tricky parts are the way they are. RECIPE.md's
  Watch out carries the platform reasons regardless.
- JavaScript is functions; the one class per mod is the View Herdr requires.
  `lib/model.js` and `lib/format.js` stay pure (no `herdr` imports), `ui/`
  only draws, `lib/gh.js` holds the host calls.
- `npm test` runs the mod's tests, then the quality gate in `test/quality/`:
  eslint (size and complexity limits on the code we own, the one class per
  mod, no eslint-disable escapes, no shadowing), jscpd (no copied code),
  and the probes that keep both honest. `helpers/gh.sh` is POSIX `sh`; run
  `shellcheck mods/ghub/helpers/gh.sh` after touching it.
- The tabs-ghub fork is held to base and style rules only, and never edited
  to satisfy a rule — it's Herdr's shipped code, frozen; a rule it breaks
  joins the exemption block in `eslint.config.js` (or `.jscpd.json`'s
  ignore) instead. If the shipped tab bar changes, re-clone it and re-apply
  the change set its header comment lists.
- CI runs the same `npm test` (`.github/workflows/tests.yml`) on Linux and
  macOS, one workflow each (`linux.yml`, `macos.yml`), for every pull
  request and every push to `master`.

## Sharing (herdr.dev/mods)

- Write the `RECIPE.md` from the real files, add a `preview.png`, put this
  folder in a public GitHub repo and add the topic `herdr-mod`; it shows up
  at herdr.dev/mods within the hour. There is no `preview.png` yet: make it
  a mockup with sample data, as herdr-jot and herdr-limits do, not a shot
  of real issues.
- The mod runs programs (`gh`, `git`, `ssh -G`, `sh`, the person's login
  shell for the token fallback, `open`/`xdg-open`) and reaches the network
  through `gh`: RECIPE "What it runs and reads" and README "What it runs"
  must stay accurate, since the Herdr guide tells installing agents to warn
  about exactly that.
- A `keys.json` here is never installed directly: merge its sections into
  the app home's `keys.json`, and ask before replacing a key already in use.
