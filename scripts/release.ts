// Checks that a tag can be released and prints its notes: `node scripts/release.ts v1.2.0`.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { checkRelease, releaseNotes } from "./release-notes.ts";

const root = join(import.meta.dirname, "..");
const tag = process.argv[2] ?? "";
try {
  const manifest = JSON.parse(await readFile(join(root, "package.json"), "utf8")) as {
    version: string;
  };
  checkRelease(tag, manifest.version);
  process.stdout.write(releaseNotes(await readFile(join(root, "CHANGELOG.md"), "utf8"), tag));
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
