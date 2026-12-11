// Words for what the model holds. Pure: no host calls.

const MINUTE = 60_000;
const SPANS = [
  [365 * 24 * 60, "y"],
  [30 * 24 * 60, "mo"],
  [7 * 24 * 60, "w"],
  [24 * 60, "d"],
  [60, "h"],
  [1, "m"],
];

// "3h", "5d", "2mo": how long ago, in the largest whole unit.
export function ago(iso, now = Date.now()) {
  const then = Date.parse(iso ?? "");
  if (Number.isNaN(then)) return "";
  const minutes = Math.floor((now - then) / MINUTE);
  if (minutes < 1) return "now";
  const [size, unit] = SPANS.find(([span]) => minutes >= span);
  return `${Math.floor(minutes / size)}${unit}`;
}

const REVIEWS = { APPROVED: "approved", CHANGES_REQUESTED: "changes requested", REVIEW_REQUIRED: "review required" };
export const reviewWord = (decision) => REVIEWS[decision] ?? null;

// The word and theme color name for an item's state badge.
export function stateBadge(item) {
  if (item.state === "MERGED") return { word: "Merged", color: "accent" };
  if (item.state === "CLOSED") return { word: "Closed", color: "blocked" };
  if (item.pull?.draft || item.draft) return { word: "Draft", color: "muted" };
  return { word: "Open", color: "done" };
}

const plural = (n, one) => `${n} ${one}${n === 1 ? "" : "s"}`;

export function checksLine({ passed, failed, running }) {
  const parts = [];
  if (failed) parts.push(`${failed} failing`);
  if (running) parts.push(`${running} running`);
  if (passed) parts.push(`${passed} passed`);
  return parts.length ? `checks: ${parts.join(", ")}` : null;
}

export const diffLine = (pull) => `+${pull.additions} −${pull.deletions} in ${plural(pull.files, "file")}`;
export const commentsLine = (n) => (n ? plural(n, "comment") : "No comments yet");

// What went wrong, for a person: a headline and what to do about it.
const PROBLEMS = {
  "no-space": ["No space open", "Open a space in a GitHub repository."],
  "no-repo": ["Not a GitHub repository", "The focused terminal's folder has no GitHub remote."],
  "no-gh": ["GitHub CLI not found", "Install gh (cli.github.com), then run: gh auth login"],
  "signed-out": ["gh is not signed in", "Run gh auth login in a terminal, then refresh."],
  failed: ["Couldn't ask GitHub", "Check the connection, then refresh."],
};
export function problem(error) {
  const [title, hint] = PROBLEMS[error?.kind] ?? PROBLEMS.failed;
  return { title, hint, detail: error?.kind === "failed" ? error.detail ?? "" : "" };
}
