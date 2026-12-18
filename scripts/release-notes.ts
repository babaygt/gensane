// The notes of a release on GitHub, made from the version's section of `CHANGELOG.md`, and the check that
// the tag is the version's. `pnpm check` tests both, since a release only runs them once.
import { posix } from "node:path";
import { REPOSITORY, outsideCode } from "./import-docs.ts";

/** Stops a release whose tag isn't the version in `package.json`. */
export function checkRelease(tag: string, version: string): void {
  // npm publishes what it is given as the latest version, which a beta must not become.
  if (!/^\d+\.\d+\.\d+$/.test(version))
    throw new Error(`${version} isn't a version to release, such as 1.2.0`);
  if (tag !== `v${version}`)
    throw new Error(
      `the tag is ${tag}, but package.json has the version ${version}, whose tag is v${version}`,
    );
}

/** A link of the changelog, which is at the root of the repository, to the file as it was in this version. */
function linkAt(tag: string, target: string): string {
  if (/^[a-z]+:|^#/i.test(target)) return target;
  const [path = "", part] = target.split("#");
  const kind = posix.extname(path) === "" ? "tree" : "blob";
  return `${REPOSITORY}/${kind}/${tag}/${path}${part === undefined ? "" : `#${part}`}`;
}

const withLinksAt = (tag: string, text: string): string =>
  outsideCode(text, (part) =>
    part.replaceAll(/\]\(([^)\s]+)\)/g, (_, target: string) => `](${linkAt(tag, target)})`),
  );

/** Whether a line starts something of its own instead of going on with the line before it. */
const startsBlock = (line: string): boolean =>
  line.trim() === "" || /^\s*(?:[-*+]|\d+\.)\s|^#{1,6}\s/.test(line);

/** The notes of the version with this tag, such as `v1.2.0`. */
export function releaseNotes(changelog: string, tag: string): string {
  const notes: string[] = [];
  let inSection = false;
  let inCode = false;
  // Whether the next line of text belongs to the last one: GitHub shows the line breaks of a release.
  let open = false;
  for (const line of changelog.split("\n")) {
    const isFence = /^\s*```/.test(line);
    if (!inCode && line.startsWith("## ")) {
      inSection = line === `## ${tag.slice(1)}`;
      continue;
    }
    if (isFence) inCode = !inCode;
    if (!inSection) continue;
    if (inCode || isFence) {
      notes.push(line);
      open = false;
    } else if (open && !startsBlock(line)) {
      notes.push(withLinksAt(tag, `${notes.pop() ?? ""} ${line.trim()}`));
    } else {
      notes.push(withLinksAt(tag, line));
      open = line.trim() !== "" && !/^#{1,6}\s/.test(line);
    }
  }
  const text = notes.join("\n").trim();
  if (text === "") throw new Error(`CHANGELOG.md has nothing about ${tag.slice(1)}`);
  return `${text}\n`;
}
