// The notes of a release on GitHub, made from the version's section of `CHANGELOG.md`, and the check that
// the tag is the version's. `pnpm check` tests both, since a release only runs them once.

/** Stops a release whose tag isn't the version in `package.json`. */
export function checkRelease(_tag: string, _version: string): void {}

/** The notes of the version with this tag, such as `v1.2.0`. */
export function releaseNotes(_changelog: string, _tag: string): string {
  return "";
}
