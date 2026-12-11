// The host calls: where the panel is looking, and asking gh about it.
import { exec, appHome, readTextFile, spaces, panes, focused, window } from "herdr";
import { listModel, detailModel } from "./model.js";

const HELPER = "mods/ghub/helpers/gh.sh";
const DEADLINE_MS = 60_000;
const FAILED = "failed";
const EXITS = { 2: "signed-out", 3: "no-repo", 127: "no-gh" };

const lastLine = (text) => (text ?? "").trim().split("\n").pop() ?? "";
const fail = (kind, detail = "") => ({ error: { kind, detail } });

// The folder the panel follows: the focused terminal's, in the shown space.
// A focused mod pane has no folder, so the last one stands while the space
// does; a space never looked at starts from its first terminal.
export function place(previous) {
  const space = spaces().find((s) => s.active);
  if (!space) return null;
  const on = space.machine ?? null;
  const at = focused();
  const live = at?.space === space.id ? at.cwd : null;
  const kept = previous?.space === space.id ? previous.cwd : null;
  const tabs = new Set(space.tabs.map((tab) => tab.id));
  const first = panes().find((p) => p.cwd && tabs.has(p.tab))?.cwd;
  const cwd = live ?? kept ?? first ?? space.folder;
  return cwd ? { space: space.id, cwd, on } : null;
}

// The repo's top folder: moving around inside one repo is not a new question.
export async function repoRoot({ cwd, on }) {
  const r = await exec("git", ["rev-parse", "--show-toplevel"], { cwd, on }).catch(() => null);
  return r?.code === 0 ? r.stdout.trim() : null;
}

// The helper's text goes to `sh -c`, so a space on another machine runs it
// there without the mod being installed there.
async function ask({ cwd, on }, args) {
  const script = await readTextFile(`${appHome()}/${HELPER}`).catch(() => null);
  if (!script) return fail(FAILED, "the mod's helpers/gh.sh is missing");
  let r;
  try {
    r = await exec("sh", ["-c", script, "gh.sh", ...args], { cwd, on, timeout: DEADLINE_MS });
  } catch (error) {
    return fail(FAILED, String(error?.message ?? error));
  }
  if (r.code !== 0) return fail(EXITS[r.code] ?? FAILED, lastLine(r.stderr));
  try {
    return { json: JSON.parse(r.stdout) };
  } catch {
    return fail(FAILED, "gh answered something that isn't JSON");
  }
}

export async function fetchList(where) {
  const answer = await ask(where, ["list"]);
  if (answer.error) return answer;
  const list = listModel(answer.json);
  return list ? { list } : fail("no-repo");
}

export async function fetchDetail(where, { kind, number }) {
  const answer = await ask(where, [kind, String(number)]);
  if (answer.error) return answer;
  const detail = detailModel(kind, answer.json);
  return detail ? { detail } : fail(FAILED, "gh answered without the item");
}

// The browser is the person's, on this computer, wherever the repo lives.
export function browse(url) {
  const platform = window()?.platform;
  if (platform === "windows") return exec("explorer.exe", [url]).catch(() => null);
  return exec(platform === "linux" ? "xdg-open" : "open", [url]).catch(() => null);
}
