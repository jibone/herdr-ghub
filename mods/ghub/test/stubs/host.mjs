// The host stand-in: enough of herdr, gpui-kit and gpui-base for main.js to
// run for real: every program a scripted answer, the window's state plain
// data the test sets, and the drawn elements recorded as plain trees.

const NODE = Symbol("node");
const HOME = "/app";
export const HELPER = `${HOME}/mods/ghub/helpers/gh.sh`;
export const SCRIPT = "the helper's text";

const store = new Map();
globalThis.localStorage = {
  getItem: (key) => (store.has(key) ? store.get(key) : null),
  setItem: (key, value) => { store.set(key, String(value)); },
};

const fresh = () => ({
  checking: false,
  props: null,
  hidden: false,
  window: { platform: "macos", visible: true },
  focused: { space: "s1", cwd: "/work/app" },
  spaces: [{ id: "s1", active: true, machine: null, folder: "/work", tabs: [{ id: "t1" }] }],
  panes: [{ tab: "t1", cwd: "/work/app" }],
  files: new Map([[HELPER, SCRIPT]]),
  // What each program answers: (args, options) => { code, stdout, stderr }.
  programs: {},
  ran: [],
});
export const host = fresh();
export const resetHost = () => { store.clear(); Object.assign(host, fresh()); };

const isElement = (x) => typeof x === "function" && x[NODE] != null;
export const nodeOf = (drawn) => drawn[NODE];

function element(kind, args = []) {
  const node = { kind, args, calls: [], children: [] };
  const self = new Proxy(function stub() {}, {
    get(_target, key) {
      if (key === NODE) return node;
      return (...given) => {
        if (key === "when") return given[0] ? given[1](self) : self;
        if (key === "child") node.children.push(isElement(given[0]) ? given[0][NODE] : given[0]);
        else if (key === "children") {
          if (!Array.isArray(given[0])) throw new Error("children wants an array");
          node.children.push(...given[0].map((c) => (isElement(c) ? c[NODE] : c)));
        } else node.calls.push([key, given]);
        return self;
      };
    },
  });
  return self;
}

// gpui-kit
export function View() {}
export const div = () => element("div");
export const svg = (path) => element("svg", [path]);

// gpui-base
export const h_flex = () => element("h_flex");
export const v_flex = () => element("v_flex");
export const TextView = { markdown: (id, text) => element("markdown", [id, text]) };

// herdr
export const appHome = () => HOME;
export const checking = () => host.checking;
export const props = () => host.props;
export const window = () => host.window;
export const focused = () => host.focused;
export const spaces = () => host.spaces;
export const panes = () => host.panes;
export const layout = () => ({ id: "root", children: [{ id: "ghub", hidden: host.hidden }] });
export const theme = () => new Proxy({}, { get: (_t, key) => (typeof key === "string" ? `theme.${key}` : undefined) });
export const readTextFile = (path) => Promise.resolve(host.files.has(path) ? host.files.get(path) : null);

export function exec(command, args = [], options = {}) {
  host.ran.push([command, args, options]);
  const answer = host.programs[command];
  if (!answer) return Promise.reject(new Error(`cannot run ${command}`));
  return Promise.resolve({ code: 0, stdout: "", stderr: "", ...answer(args, options) });
}

export function fakeCx() {
  const cx = { notified: 0, timers: [] };
  cx.spawn = (run) => run(cx);
  cx.notify = () => { cx.notified += 1; };
  cx.timer = { every: (ms, run) => { cx.timers.push([ms, run]); } };
  return cx;
}

// Lets every spawned chain run to its end: each round is one microtask turn.
export async function settle(rounds = 40) {
  for (let i = 0; i < rounds; i++) await Promise.resolve();
}

// Reading what was drawn.
export function byId(node, id) {
  if (node == null || typeof node !== "object") return null;
  if (node.calls.some(([name, [value]]) => name === "id" && value === id)) return node;
  for (const child of node.children) {
    const found = byId(child, id);
    if (found) return found;
  }
  return null;
}

export function texts(node) {
  if (typeof node === "string") return [node];
  if (node == null || typeof node !== "object") return [];
  const own = node.kind === "markdown" ? [node.args[1]] : [];
  return [...own, ...node.children.flatMap(texts)];
}

export function click(node, cx) {
  const [, [handler]] = node.calls.find(([name]) => name === "on_click");
  return handler({}, cx);
}
