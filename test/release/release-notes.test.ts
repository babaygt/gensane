import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkRelease, releaseNotes } from "../../scripts/release-notes.ts";

const packageRoot = join(import.meta.dirname, "..", "..");
const changelog = await readFile(join(packageRoot, "CHANGELOG.md"), "utf8");
const versions = [...changelog.matchAll(/^## (.+)$/gm)].map(([, version = ""]) => version);

const notesOf = (...lines: string[]) =>
  releaseNotes(["# Changelog", "", "## 1.2.0", "", ...lines].join("\n"), "v1.2.0");

describe("the tag of a release", () => {
  it("is v and the version in package.json", () => {
    expect(() => checkRelease("v1.2.0", "1.2.0")).not.toThrow();
  });

  it.each(["v1.2.1", "1.2.0", "v1.2.0-beta.1", "v1.2", "vv1.2.0"])("is not %s", (tag) => {
    expect(() => checkRelease(tag, "1.2.0")).toThrow(
      `the tag is ${tag}, but package.json has the version 1.2.0, whose tag is v1.2.0`,
    );
  });

  it.each(["1.2.0-beta.1", "1.2", "01.2.0.4"])(
    "can't be made for %s, which npm would publish as the latest version",
    (version) => {
      expect(() => checkRelease(`v${version}`, version)).toThrow(
        `${version} isn't a version to release, such as 1.2.0`,
      );
    },
  );
});

describe("the notes of a release", () => {
  it("are the version's section of the changelog, without its heading", () => {
    const text =
      "# Changelog\n\n## 1.2.0\n\nThe new one.\n\n### New\n\n- A thing\n\n## 1.1.0\n\nOld.\n";
    expect(releaseNotes(text, "v1.2.0")).toBe("The new one.\n\n### New\n\n- A thing\n");
    expect(releaseNotes(text, "v1.1.0")).toBe("Old.\n");
  });

  it("need a section for exactly this version, with something in it", () => {
    const text =
      "# Changelog\n\n## 1.2.01\n\nNo.\n\n## 1x2.0\n\nNo.\n\n## 1.3.0\n\n## 1.1.0\n\nOld.\n";
    for (const tag of ["v1.2.0", "v1.3.0"])
      expect(() => releaseNotes(text, tag)).toThrow(
        `CHANGELOG.md has nothing about ${tag.slice(1)}`,
      );
  });

  it("have each paragraph and item on one line, since GitHub keeps the line breaks of a release", () => {
    expect(
      notesOf(
        "A long",
        "paragraph.",
        "",
        "- **An item** that",
        "  goes on",
        "- Another",
        "  - Inside",
        "    it",
      ),
    ).toBe("A long paragraph.\n\n- **An item** that goes on\n- Another\n  - Inside it\n");
  });

  it("keep headings, numbered items and code as they are", () => {
    const lines = [
      "### New",
      "Text",
      "1. One",
      "2. Two",
      "",
      "```ts",
      "a(",
      "  b);",
      "",
      "## not a version",
      "```",
    ];
    expect(notesOf(...lines)).toBe(`${lines.join("\n")}\n`);
  });

  it("keep the text around code apart from it", () => {
    const lines = ["Before", "```", "code", "```", "After"];
    expect(notesOf(...lines)).toBe(`${lines.join("\n")}\n`);
  });

  it("lead to the files as they were in this version", () => {
    expect(notesOf("See [the config](docs/cli/config.md#analytics) and [scripts](scripts).")).toBe(
      "See [the config](https://github.com/babaygt/gensane/blob/v1.2.0/docs/cli/config.md#analytics) and " +
        "[scripts](https://github.com/babaygt/gensane/tree/v1.2.0/scripts).\n",
    );
  });

  it("leave full addresses, links inside the notes and links in code alone", () => {
    const line = "[gensane.dev](https://gensane.dev/docs/), [New](#new) and `[a](b.md)`";
    expect(notesOf(line)).toBe(`${line}\n`);
  });
});

describe("the changelog", () => {
  it.each(versions)(
    "has notes for %s, with no links that only work inside the repository",
    (version) => {
      const notes = releaseNotes(changelog, `v${version}`);
      expect(notes.length).toBeGreaterThan(20);
      expect(notes.replaceAll(/`[^`]*`/g, "")).not.toMatch(/\]\((?!https:\/\/)/);
    },
  );

  it("lists versions newest first, each once", () => {
    const order = versions.toSorted((a, b) => b.localeCompare(a, "en", { numeric: true }));
    expect(versions).toEqual(order);
    expect(new Set(versions).size).toBe(versions.length);
  });
});
