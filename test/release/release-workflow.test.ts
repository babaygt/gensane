// The workflow only runs for real when a version is released, so what keeps a release safe is checked here.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const workflows = join(import.meta.dirname, "..", "..", ".github", "workflows");
const release = await readFile(join(workflows, "release.yml"), "utf8").catch(() => "");
const ci = await readFile(join(workflows, "ci.yml"), "utf8");
const checks = await readFile(join(workflows, "checks.yml"), "utf8").catch(() => "");

/** The lines of one job, without its comments. */
function job(name: string): string {
  const start = release.indexOf(`\n  ${name}:\n`);
  if (start === -1) return "";
  const body = release.slice(start + 1);
  const next = body.slice(1).search(/^ {2}[a-z]/m);
  return (next === -1 ? body : body.slice(0, next + 1)).replaceAll(/^ *#.*\n/gm, "");
}

describe("the release workflow", () => {
  it("runs for a pushed version tag and for nothing else", () => {
    expect(release).toContain('on:\n  push:\n    tags: ["v*"]\n\n');
  });

  it("runs every check of CI before it packs", () => {
    for (const command of ["typecheck", "lint", "fmt:check", "coverage", "build"])
      expect(checks).toContain(`- run: pnpm ${command}\n`);
    for (const workflow of [ci, release])
      expect(workflow).toContain("  check:\n    uses: ./.github/workflows/checks.yml\n");
    expect(job("pack")).toContain("needs: check");
    expect(job("publish")).toContain("needs: pack");
    expect(job("github-release")).toContain("needs: publish");
  });

  it("lets only the job that publishes ask npm for access, and only the last one write to GitHub", () => {
    expect(release).toContain("\npermissions:\n  contents: read\n");
    expect(release.match(/id-token: write/g)).toHaveLength(1);
    expect(job("publish")).toContain("id-token: write");
    expect(release.match(/contents: write/g)).toHaveLength(1);
    expect(job("github-release")).toContain("contents: write");
    expect(release).not.toContain("secrets.");
  });

  it("publishes the packed file without running any code of the repository or its tools", () => {
    expect(job("publish")).toContain("npm publish ./release/*.tgz --ignore-scripts");
    expect(job("publish")).not.toMatch(/checkout|install|npx|node scripts/);
  });

  it("takes nothing from a cache into the package", () => {
    expect(job("pack")).toContain("package-manager-cache: false");
    expect(job("pack")).not.toMatch(/cache: pnpm|actions\/cache/);
  });

  it("refuses a tag that isn't on main or isn't the version's", () => {
    expect(job("pack")).toContain("fetch-depth: 0");
    expect(job("pack")).toContain('git merge-base --is-ancestor "$GITHUB_SHA" origin/main');
    expect(job("pack")).toContain('node scripts/release.ts "$GITHUB_REF_NAME"');
  });
});
