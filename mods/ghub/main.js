// The GitHub panel: the open issues and pull requests of the repo the focused
// terminal is in, asked of `gh`; click one to read it here. The layout places
// this mod ("place": "none"); the tabs-ghub fork's GitHub pill and
// cmd-shift-i toggle the hidden "ghub" block. Nothing is fetched while that
// block is hidden, and nothing is ever written: every gh call is a read.
// Props, all optional, for a copy placed as a pane or a tab instead:
// { cwd, on } pins it to one folder (on: that machine) rather than following
// focus, and { item: { kind: "issue" | "pr", number } } opens on that item.
import { View } from "gpui-kit";
import { v_flex } from "gpui-base";
import { theme, layout, props, checking, window } from "herdr";
import { place, repoRoot, fetchList, fetchDetail, browse } from "./lib/gh.js";
import { problem } from "./lib/format.js";
import { header, notice, waiting } from "./ui/kit.js";
import { listBody, TABS } from "./ui/list.js";
import { detailBody } from "./ui/detail.js";

const TICK_MS = 60_000;
// An open panel asks again this often; one just reopened, sooner.
const STALE_MS = 5 * 60_000;
const REOPENED_STALE_MS = 30_000;
const TAB_KEY = "tab";

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

// The layout's copy is shown unless its block is hidden.
const blockShown = () => find(layout(), props()?.block ?? "ghub")?.hidden !== true;

const moved = (target, where) => target.cwd !== where?.cwd || target.on !== where?.on;

// Time to ask again, unless nobody can see the window.
const due = (loadedAt, reopened) => window()?.visible !== false
  && Date.now() - loadedAt > (reopened ? REOPENED_STALE_MS : STALE_MS);

export default class Ghub extends View {
  init(_props, cx) {
    const given = props();
    this.pin = given?.cwd ? { space: null, cwd: given.cwd, on: given.on ?? null } : null;
    this.first = given?.item ?? null;
    const saved = localStorage.getItem(TAB_KEY);
    this.tab = TABS.some(([id]) => id === saved) ? saved : TABS[0][0];
    this.where = null;
    this.repo = undefined;
    this.list = null;
    this.error = null;
    this.entry = null;
    this.loading = false;
    this.loadedAt = 0;
    this.turn = 0;
    this.wasShown = false;
    if (checking()) return;
    cx.timer.every(TICK_MS, (cx) => this.follow(cx));
  }

  // Keeps the panel on the repo the person is in, and its list fresh. Runs on
  // every render and once a minute; cheap unless something actually moved.
  follow(cx) {
    if (checking()) return;
    const visible = Boolean(this.pin) || blockShown();
    const reopened = visible && !this.wasShown;
    this.wasShown = visible;
    if (!visible) return;
    const target = this.pin ?? place(this.where);
    if (!target) Object.assign(this, { where: null, repo: undefined, list: null, entry: null, error: { kind: "no-space" } });
    else if (moved(target, this.where)) this.locate(target, cx);
    else if (!this.loading && due(this.loadedAt, reopened)) this.load(cx);
  }

  // A new folder: the same repo keeps what's shown, another one starts over.
  locate(target, cx) {
    this.where = target;
    cx.spawn(async (cx) => {
      const root = await repoRoot(target);
      if (this.where !== target) return;
      const repo = root === null ? null : JSON.stringify([target.on, root]);
      if (repo !== null && repo === this.repo) return;
      this.turn += 1;
      Object.assign(this, { repo, list: null, entry: null, loading: false, error: repo ? null : { kind: "no-repo" } });
      this.load(cx);
      if (repo && this.first) this.view({ url: null, ...this.first }, cx);
      this.first = null;
      cx.notify();
    });
  }

  // Only the latest question's answer is kept. A refresh that fails keeps the
  // list already on screen; any other trouble replaces it with the reason.
  load(cx) {
    if (!this.repo) return;
    const where = this.where;
    this.turn += 1;
    const turn = this.turn;
    this.loading = true;
    cx.spawn(async (cx) => {
      const answer = await fetchList(where);
      if (turn !== this.turn) return;
      this.loading = false;
      this.loadedAt = Date.now();
      this.error = answer.error ?? null;
      if (answer.list) this.list = answer.list;
      else if (answer.error.kind !== "failed") this.list = null;
      cx.notify();
    });
  }

  view(item, cx) {
    const kept = this.entry?.item === item ? this.entry.detail : null;
    const entry = { item, detail: kept, error: null, loading: true };
    const where = this.where;
    this.entry = entry;
    cx.spawn(async (cx) => {
      const answer = await fetchDetail(where, item);
      if (this.entry !== entry) return;
      entry.loading = false;
      entry.error = answer.error ?? null;
      if (answer.detail) entry.detail = answer.detail;
      cx.notify();
    });
    cx.notify();
  }

  pick(tab, cx) {
    this.tab = tab;
    localStorage.setItem(TAB_KEY, tab);
    cx.notify();
  }

  refresh(cx) {
    if (this.entry) this.view(this.entry.item, cx);
    else if (this.repo) this.load(cx);
    else if (this.where) this.locate(this.where, cx);
    cx.notify();
  }

  listOrNotice(t, now) {
    if (this.list) {
      return listBody({ t, list: this.list, tab: this.tab, now, pick: (tab, cx) => this.pick(tab, cx), open: (item, cx) => this.view(item, cx) });
    }
    if (this.error) return notice(t, problem(this.error));
    return waiting(t, "Asking GitHub…");
  }

  render(cx) {
    this.follow(cx);
    const t = theme();
    const now = Date.now();
    const entry = this.entry;
    const url = entry ? entry.detail?.url ?? entry.item.url : this.list?.url;
    const bar = header({
      t,
      title: entry ? `#${entry.item.number}` : this.list?.name ?? "GitHub",
      back: entry ? TABS.find(([, , kind]) => kind === entry.item.kind)?.[1] ?? "Back" : null,
      busy: entry ? entry.loading : this.loading,
      onBack: (_e, cx) => { this.entry = null; cx.notify(); },
      onBrowse: url ? () => { browse(url); } : null,
      onRefresh: (_e, cx) => this.refresh(cx),
    });
    return v_flex().id("ghub").size_full().min_h(0).rounded(10).overflow_hidden().bg(t.background).border_1().border_color(t.border)
      .text_color(t.foreground).text_size(13)
      .child(bar)
      .child(entry ? detailBody({ t, entry, now }) : this.listOrNotice(t, now));
  }
}
