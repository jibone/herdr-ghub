// What gh answers, reduced to what the panel draws. Pure: no host calls.

const GHOST = "ghost";
const PASSED = new Set(["SUCCESS", "NEUTRAL", "SKIPPED"]);
const RUNNING = new Set(["", "PENDING", "EXPECTED", "QUEUED", "IN_PROGRESS", "WAITING", "REQUESTED"]);
const REVIEW_TAGS = { APPROVED: "approved", CHANGES_REQUESTED: "requested changes", COMMENTED: "reviewed", DISMISSED: "dismissed" };

const login = (who) => who?.login ?? GHOST;
const label = ({ name, color }) => ({ name, color: `#${color}` });

function row(kind, node) {
  return {
    kind,
    number: node.number,
    title: node.title,
    url: node.url,
    author: login(node.author),
    updatedAt: node.updatedAt,
    comments: node.comments?.totalCount ?? 0,
    labels: (node.labels?.nodes ?? []).map(label),
    draft: node.isDraft === true,
    review: node.reviewDecision || null,
    branch: node.headRefName ?? null,
  };
}

const side = (connection, kind) => ({
  total: connection?.totalCount ?? 0,
  items: (connection?.nodes ?? []).filter(Boolean).map((node) => row(kind, node)),
});

// `gh api graphql` for the list: the repo, its open issues and open PRs.
export function listModel(json) {
  const repo = json?.data?.repository;
  if (!repo) return null;
  return {
    name: repo.nameWithOwner,
    url: repo.url,
    issues: side(repo.issues, "issue"),
    prs: side(repo.pullRequests, "pr"),
  };
}

// Templates leave HTML comments in bodies; nobody wants to read those.
const prose = (text) => (text ?? "").replace(/<!--[\s\S]*?-->/g, "").trim();

const comment = (c) => ({ author: login(c.author), at: c.createdAt, body: prose(c.body), tag: null });
const review = (r) => ({ author: login(r.author), at: r.submittedAt, body: prose(r.body), tag: REVIEW_TAGS[r.state] ?? null });

// A review that says something, or decides something, joins the conversation;
// a bare "commented" one is only a container for line comments.
const speaks = (r) => prose(r.body) !== "" || r.state === "APPROVED" || r.state === "CHANGES_REQUESTED";

export function checks(rollup) {
  const tally = { passed: 0, failed: 0, running: 0 };
  for (const check of rollup ?? []) {
    const result = check.conclusion || check.state || "";
    if (PASSED.has(result)) tally.passed += 1;
    else if (RUNNING.has(result)) tally.running += 1;
    else tally.failed += 1;
  }
  return tally;
}

const pull = (json) => ({
  draft: json.isDraft === true,
  additions: json.additions ?? 0,
  deletions: json.deletions ?? 0,
  files: json.changedFiles ?? 0,
  head: json.headRefName ?? "",
  base: json.baseRefName ?? "",
  review: json.reviewDecision || null,
  checks: checks(json.statusCheckRollup),
});

// `gh issue view` / `gh pr view --json`: one item with its conversation.
export function detailModel(kind, json) {
  if (!json || typeof json.number !== "number") return null;
  const said = [...(json.comments ?? []).map(comment), ...(json.reviews ?? []).filter(speaks).map(review)]
    .sort((a, b) => String(a.at).localeCompare(String(b.at)));
  return {
    kind,
    number: json.number,
    title: json.title ?? "",
    url: json.url ?? "",
    state: json.state ?? "OPEN",
    author: login(json.author),
    createdAt: json.createdAt ?? null,
    body: prose(json.body),
    labels: (json.labels ?? []).map(label),
    assignees: (json.assignees ?? []).map(login),
    comments: said,
    pull: kind === "pr" ? pull(json) : null,
  };
}
