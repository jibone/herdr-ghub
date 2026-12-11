import { test } from "node:test";
import assert from "node:assert/strict";
import { listModel, detailModel, checks } from "../lib/model.js";
import { ago, stateBadge, checksLine, diffLine, commentsLine, problem, reviewWord } from "../lib/format.js";

const NOW = Date.parse("2026-06-01T12:00:00Z");

test("the list model keeps what a row draws", () => {
  const list = listModel({
    data: {
      repository: {
        nameWithOwner: "me/app",
        url: "https://github.com/me/app",
        issues: { totalCount: 80, nodes: [{ number: 3, title: "Crash", url: "u", updatedAt: "t", author: null, comments: { totalCount: 4 }, labels: { nodes: [{ name: "bug", color: "d73a4a" }] } }] },
        pullRequests: { totalCount: 1, nodes: [{ number: 7, title: "Fix", url: "v", updatedAt: "t", author: { login: "ana" }, comments: { totalCount: 0 }, labels: { nodes: [] }, isDraft: true, reviewDecision: "", headRefName: "fix" }] },
      },
    },
  });
  assert.equal(list.name, "me/app");
  assert.equal(list.issues.total, 80);
  assert.deepEqual(list.issues.items[0], { kind: "issue", number: 3, title: "Crash", url: "u", author: "ghost", updatedAt: "t", comments: 4, labels: [{ name: "bug", color: "#d73a4a" }], draft: false, review: null, branch: null });
  assert.deepEqual([list.prs.items[0].kind, list.prs.items[0].draft, list.prs.items[0].review, list.prs.items[0].branch], ["pr", true, null, "fix"]);
});

test("an answer without a repository is no list", () => {
  assert.equal(listModel({ data: { repository: null } }), null);
  assert.equal(listModel(null), null);
});

test("a pull request's reviews that say something join its comments, in order", () => {
  const detail = detailModel("pr", {
    number: 7, title: "Fix", state: "OPEN", author: { login: "ana" }, body: "<!-- template -->\nDone.",
    comments: [{ author: { login: "bo" }, body: "Nice", createdAt: "2026-01-03T00:00:00Z" }],
    reviews: [
      { author: { login: "cy" }, body: "", state: "COMMENTED", submittedAt: "2026-01-01T00:00:00Z" },
      { author: { login: "cy" }, body: "", state: "APPROVED", submittedAt: "2026-01-02T00:00:00Z" },
      { author: { login: "di" }, body: "Please test", state: "CHANGES_REQUESTED", submittedAt: "2026-01-04T00:00:00Z" },
    ],
    statusCheckRollup: [{ conclusion: "SUCCESS" }, { conclusion: "FAILURE" }, { status: "IN_PROGRESS", conclusion: "" }, { state: "PENDING" }],
    headRefName: "fix", baseRefName: "main", additions: 4, deletions: 1, changedFiles: 1,
  });
  assert.equal(detail.body, "Done.");
  assert.deepEqual(detail.comments.map((c) => [c.author, c.tag]), [["cy", "approved"], ["bo", null], ["di", "requested changes"]]);
  assert.deepEqual(detail.pull.checks, { passed: 1, failed: 1, running: 2 });
  assert.equal(detailModel("issue", { number: 3 }).pull, null);
  assert.equal(detailModel("issue", {}), null);
});

test("no checks is no tally", () => {
  assert.deepEqual(checks(null), { passed: 0, failed: 0, running: 0 });
  assert.equal(checksLine(checks(null)), null);
  assert.equal(checksLine({ passed: 2, failed: 1, running: 0 }), "checks: 1 failing, 2 passed");
});

test("ages read in their largest whole unit", () => {
  const before = (ms) => new Date(NOW - ms).toISOString();
  const MIN = 60_000;
  assert.deepEqual(
    [20_000, 5 * MIN, 3 * 60 * MIN, 2 * 24 * 60 * MIN, 15 * 24 * 60 * MIN, 70 * 24 * 60 * MIN, 800 * 24 * 60 * MIN].map((ms) => ago(before(ms), NOW)),
    ["now", "5m", "3h", "2d", "2w", "2mo", "2y"],
  );
  assert.equal(ago(null, NOW), "");
});

test("states, reviews and counts have their words", () => {
  assert.deepEqual(stateBadge({ state: "MERGED" }), { word: "Merged", color: "accent" });
  assert.deepEqual(stateBadge({ state: "CLOSED" }), { word: "Closed", color: "blocked" });
  assert.equal(stateBadge({ state: "OPEN", pull: { draft: true } }).word, "Draft");
  assert.equal(stateBadge({ draft: false }).word, "Open");
  assert.equal(reviewWord("APPROVED"), "approved");
  assert.equal(reviewWord(null), null);
  assert.equal(diffLine({ additions: 4, deletions: 1, files: 1 }), "+4 −1 in 1 file");
  assert.equal(commentsLine(0), "No comments yet");
  assert.equal(commentsLine(2), "2 comments");
});

test("only an unexplained failure shows gh's own words", () => {
  assert.equal(problem({ kind: "signed-out", detail: "x" }).detail, "");
  assert.deepEqual(problem({ kind: "failed", detail: "HTTP 502" }), { title: "Couldn't ask GitHub", hint: "Check the connection, then refresh.", detail: "HTTP 502" });
  assert.equal(problem({ kind: "what" }).title, "Couldn't ask GitHub");
});
