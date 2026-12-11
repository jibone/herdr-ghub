import "./stubs/hooks.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { byId, click, fakeCx, host, nodeOf, resetHost, SCRIPT, settle, texts } from "./stubs/host.mjs";

const { default: Ghub } = await import("../main.js");

const node = (number, title, more = {}) => ({
  number, title, url: `https://github.com/me/app/x/${number}`, updatedAt: "2026-01-01T00:00:00Z",
  author: { login: "ana" }, comments: { totalCount: 2 }, labels: { nodes: [{ name: "bug", color: "d73a4a" }] }, ...more,
});
const LIST = {
  data: {
    repository: {
      nameWithOwner: "me/app",
      url: "https://github.com/me/app",
      issues: { totalCount: 1, nodes: [node(3, "Crash on start")] },
      pullRequests: { totalCount: 1, nodes: [node(7, "Fix the crash", { isDraft: false, reviewDecision: "APPROVED", headRefName: "fix" })] },
    },
  },
};
const PULL = {
  number: 7, title: "Fix the crash", url: "https://github.com/me/app/pull/7", state: "OPEN", author: { login: "ana" },
  createdAt: "2026-01-01T00:00:00Z", body: "Guards the null.", labels: [], assignees: [], comments: [],
  headRefName: "fix", baseRefName: "main", additions: 4, deletions: 1, changedFiles: 1, reviews: [], statusCheckRollup: [],
};

const git = (root) => () => (root ? { stdout: `${root}\n` } : { code: 128, stderr: "fatal: not a git repository" });
const gh = (answers) => (args) => {
  const [, , , mode] = args;
  const answer = answers[mode];
  return typeof answer === "number" ? { code: answer, stderr: "gh: no" } : { stdout: JSON.stringify(answer) };
};
const asked = () => host.ran.filter(([command]) => command === "sh").map(([, args, options]) => [args.slice(3), options.cwd]);

// The panel on a fresh host: a space in /work/app, a repo rooted at /work.
function start(setup = {}) {
  resetHost();
  host.programs = { git: git("/work"), sh: gh({ list: LIST, pr: PULL }) };
  Object.assign(host, setup);
  const cx = fakeCx();
  const view = new Ghub();
  view.init(host.props, cx);
  const draw = () => nodeOf(view.render(cx));
  return { cx, view, draw };
}

test("it lists the repo the focused terminal is in", async () => {
  const { draw } = start();
  assert.ok(texts(draw()).includes("Asking GitHub…"));
  await settle();
  const drawn = texts(draw());
  assert.deepEqual(asked(), [[["list"], "/work/app"]]);
  assert.deepEqual(host.ran[1][1].slice(0, 3), ["-c", SCRIPT, "gh.sh"]);
  for (const text of ["me/app", "Issues", "Pull requests", "Crash on start", "bug"]) assert.ok(drawn.includes(text), text);
  assert.ok(!drawn.includes("Fix the crash"));
});

test("the other list is one click away, and remembered", async () => {
  const { cx, view, draw } = start();
  draw();
  await settle();
  click(byId(draw(), "ghub-tab-prs"), cx);
  assert.ok(texts(draw()).includes("Fix the crash"));
  const again = new Ghub();
  again.init(null, fakeCx());
  assert.equal(again.tab, view.tab);
});

test("clicking an item opens it in the panel, and Back returns to the list", async () => {
  const { cx, draw } = start();
  draw();
  await settle();
  click(byId(draw(), "ghub-tab-prs"), cx);
  click(byId(draw(), "ghub-pr-7"), cx);
  assert.ok(texts(draw()).includes("Loading #7…"));
  await settle();
  const drawn = texts(draw());
  assert.deepEqual(asked().at(-1), [["pr", "7"], "/work/app"]);
  for (const text of ["#7", "Fix the crash", "Guards the null.", "fix", "main"]) assert.ok(drawn.includes(text), text);
  click(byId(draw(), "ghub-back"), cx);
  assert.ok(texts(draw()).includes("me/app"));
});

test("the browse button opens the shown thing in the browser", async () => {
  const { cx, draw } = start();
  host.programs.open = () => ({});
  draw();
  await settle();
  click(byId(draw(), "ghub-browse"), cx);
  assert.deepEqual(host.ran.at(-1).slice(0, 2), ["open", ["https://github.com/me/app"]]);
});

test("a hidden panel asks nothing, and asks once it shows", async () => {
  const { draw } = start({ hidden: true });
  draw();
  await settle();
  assert.deepEqual(host.ran, []);
  host.hidden = false;
  draw();
  await settle();
  assert.equal(asked().length, 1);
});

test("herdr-app check starts no program and no timer", async () => {
  const { cx, draw } = start({ checking: true });
  draw();
  await settle();
  assert.deepEqual(host.ran, []);
  assert.deepEqual(cx.timers, []);
});

test("moving inside the repo keeps the list; another repo starts over", async () => {
  const { draw } = start();
  draw();
  await settle();
  host.focused = { space: "s1", cwd: "/work/app/src" };
  draw();
  await settle();
  assert.equal(asked().length, 1);
  host.programs.git = git("/other");
  host.focused = { space: "s1", cwd: "/other" };
  draw();
  await settle();
  assert.deepEqual(asked().at(-1), [["list"], "/other"]);
});

test("a focused mod pane has no folder: the panel stays where it was", async () => {
  const { draw } = start();
  draw();
  await settle();
  host.focused = { space: "s1", cwd: null };
  draw();
  await settle();
  assert.equal(host.ran.length, 2);
});

test("a space on another machine is asked there", async () => {
  const { draw } = start();
  host.spaces[0].machine = "vps";
  draw();
  await settle();
  assert.deepEqual(host.ran.map(([, , options]) => options.on), ["vps", "vps"]);
});

test("trouble is said in words", async () => {
  const cases = [
    [{ git: git(null) }, "Not a GitHub repository"],
    [{ git: git("/work"), sh: gh({ list: 3 }) }, "Not a GitHub repository"],
    [{ git: git("/work"), sh: gh({ list: 2 }) }, "gh is not signed in"],
    [{ git: git("/work"), sh: gh({ list: 127 }) }, "GitHub CLI not found"],
    [{ git: git("/work"), sh: gh({ list: 1 }) }, "Couldn't ask GitHub"],
    [{ git: git("/work") }, "Couldn't ask GitHub"],
  ];
  for (const [programs, words] of cases) {
    const { draw } = start();
    host.programs = programs;
    draw();
    await settle();
    assert.ok(texts(draw()).includes(words), words);
  }
});

test("a refresh that fails keeps the list on screen", async () => {
  const { cx, draw } = start();
  draw();
  await settle();
  host.programs.sh = gh({ list: 1 });
  click(byId(draw(), "ghub-refresh"), cx);
  await settle();
  assert.equal(asked().length, 2);
  assert.ok(texts(draw()).includes("Crash on start"));
});

test("props pin a copy to a folder and open it on one item", async () => {
  const { draw } = start({ hidden: true, props: { cwd: "/pinned", item: { kind: "pr", number: 7 } } });
  draw();
  await settle();
  assert.deepEqual(asked(), [[["list"], "/pinned"], [["pr", "7"], "/pinned"]]);
  assert.ok(texts(draw()).includes("Guards the null."));
});
