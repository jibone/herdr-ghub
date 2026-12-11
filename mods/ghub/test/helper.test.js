// The real helpers/gh.sh over a stand-in gh: which repo it reads from the
// git remote, what it asks gh, and how it says what went wrong.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const HELPER = join(import.meta.dirname, "..", "helpers", "gh.sh");

// Prints what it was asked as JSON; signed out unless GH_TOKEN is "good".
const FAKE_GH = `#!/bin/sh
if [ -n "$GH_FAILS" ]; then echo "$GH_FAILS" >&2; exit 1; fi
if [ -n "$GH_NEEDS_TOKEN" ] && [ "$GH_TOKEN" != good ]; then
  echo 'To get started with GitHub CLI, please run:  gh auth login' >&2; exit 4
fi
printf '{"host":"%s","args":"' "$GH_HOST"
for arg in "$@"; do case $arg in query=*) ;; *) printf '%s ' "$arg" ;; esac; done
printf '"}\\n'
`;
// A login shell whose profile exports the token.
const FAKE_SHELL = `#!/bin/sh
GITHUB_TOKEN=good exec /bin/sh -c "$2" "$3"
`;

function run(remote, args, env = {}) {
  const dir = mkdtempSync(join(tmpdir(), "ghub-helper-"));
  try {
    for (const [name, text] of [["gh", FAKE_GH], ["login-shell", FAKE_SHELL]]) {
      writeFileSync(join(dir, name), text);
      chmodSync(join(dir, name), 0o755);
    }
    spawnSync("git", ["init", "-q", dir]);
    if (remote) spawnSync("git", ["-C", dir, "remote", "add", "origin", remote]);
    const clean = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^(GH_|GITHUB_TOKEN$)/.test(key)));
    const done = spawnSync("sh", ["-c", readFileSync(HELPER, "utf8"), "gh.sh", ...args], {
      cwd: dir, encoding: "utf8",
      env: { ...clean, HERDR_GHUB_GH_BIN: join(dir, "gh"), SHELL: join(dir, "login-shell"), ...env },
    });
    return { code: done.status, err: done.stderr, out: done.status === 0 ? JSON.parse(done.stdout) : null };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("every way of writing a github.com remote names the same repo", () => {
  for (const remote of ["git@github.com:me/app.git", "https://github.com/me/app", "https://me@github.com/me/app.git/", "ssh://git@github.com/me/app.git"]) {
    const { code, out } = run(remote, ["list"]);
    assert.equal(code, 0, remote);
    assert.equal(out.host, "", remote);
    assert.match(out.args, /^api graphql -f owner=me -f name=app -F n=50 /, remote);
  }
});

test("an item is asked for by number, in that repo", () => {
  assert.match(run("git@github.com:me/app.git", ["issue", "12"]).out.args, /^issue view 12 -R me\/app --json number,title,body,/);
  assert.match(run("git@github.com:me/app.git", ["pr", "7"]).out.args, /^pr view 7 -R me\/app --json .*statusCheckRollup $/);
});

test("another host is GitHub Enterprise: gh is pointed at it", () => {
  const { out } = run("https://ghe.example.com/me/app.git", ["pr", "7"]);
  assert.equal(out.host, "ghe.example.com");
  assert.match(out.args, /^pr view 7 -R ghe\.example\.com\/me\/app /);
});

test("no remote, or one that is not owner/repo, is not a GitHub repo", () => {
  assert.equal(run(null, ["list"]).code, 3);
  assert.equal(run("https://gitlab.com/group/sub/app.git", ["list"]).code, 3);
  assert.equal(run("/srv/git/app.git", ["list"]).code, 3);
});

test("a missing gh says so", () => {
  assert.equal(run("git@github.com:me/app.git", ["list"], { HERDR_GHUB_GH_BIN: "no-such-gh" }).code, 127);
});

test("signed out here, the token the login shell exports is used", () => {
  const { code, out } = run("git@github.com:me/app.git", ["list"], { GH_NEEDS_TOKEN: "1" });
  assert.equal(code, 0);
  assert.match(out.args, /^api graphql /);
});

test("signed out everywhere exits 2 with gh's words", () => {
  const { code, err } = run("git@github.com:me/app.git", ["list"], { GH_NEEDS_TOKEN: "1", SHELL: "/bin/sh" });
  assert.equal(code, 2);
  assert.match(err, /gh auth login/);
});

test("other trouble exits 1, and a repo GitHub does not know exits 3", () => {
  assert.equal(run("git@github.com:me/app.git", ["list"], { GH_FAILS: "HTTP 502" }).code, 1);
  assert.equal(run("git@github.com:me/app.git", ["list"], { GH_FAILS: "gh: Could not resolve to a Repository with the name 'me/app'." }).code, 3);
});
