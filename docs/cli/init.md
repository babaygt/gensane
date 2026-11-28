# init

`gensane init` starts a new site from a few questions, with everything a site needs to build: a `package.json`, a config, a
`.gitignore`, and a first file of each kind of content. The quickest way, without installing anything first:

```text
npx @gensane/cli init my-site
```

Each question has a default, shown in brackets, which an empty answer takes:

```text
The title of the site (My site): Ada's notes
Your name: Ada
The address of the site, if you know it: https://ada.dev
The parts you want: blog, projects, talks, about (blog, projects, talks, about): blog, about
The colors: default, paper, nord, solarized, gruvbox, midnight (default): nord
Where you will publish it: github, cloudflare, netlify, none (none): github
Add the gensane skill for AI coding agents? yes, no (yes): yes
```

An answer that doesn't fit is asked again, with the reason: an address must be a full one, such as `https://example.com`, and a
misspelled palette or host gets the closest name. The host adds the file that publishes the site there, as
[`gensane deploy init`](deploy.md) does later. The [agent skill](skill.md) teaches coding agents how a gensane site works; it is two
small folders, `.agents/skills/` and `.claude/skills/`, which can be deleted if you don't use agents. Ctrl+C stops at any question,
and nothing is written.

## Every default at once

`--yes` takes every default without asking. The title comes from the name of the folder:

<!-- runs -->
```console
$ gensane init my-site --yes
Created a site with 8 files in my-site,
and added the gensane skill for coding agents, in .agents/skills/ and .claude/skills/.

Next:
  cd my-site
  npm install
  npm run dev
```

```text files my-site
.agents/skills/gensane/SKILL.md
.agents/skills/gensane/references/config.md
.agents/skills/gensane/references/content-types.md
.agents/skills/gensane/references/problems.md
.agents/skills/gensane/references/templates.md
.claude/skills/gensane/SKILL.md
.claude/skills/gensane/references/config.md
.claude/skills/gensane/references/content-types.md
.claude/skills/gensane/references/problems.md
.claude/skills/gensane/references/templates.md
.gitignore
content/blog/2026-11-20-hello-world.md
content/index.md
content/pages/about.md
content/projects/first-project.md
content/talks/first-talk.md
gensane.config.ts
package.json
```

```ts my-site/gensane.config.ts
import { defineConfig } from "@gensane/cli";

export default defineConfig({
  site: {
    title: "My site",
    // url: "https://example.com", the address of the site, which the feed, the sitemap and link previews need
  },
  theme: {
    palette: "default",
  },
  // The menu, in this order. Without nav, it has the blog, projects, talks and about pages the site has.
  // nav: [
  //   { title: "Blog", url: "/blog/" },
  //   { title: "Projects", url: "/projects/" },
  //   { title: "Talks", url: "/talks/" },
  //   { title: "About", url: "/about/" },
  //   { title: "GitHub", url: "https://github.com/" },
  // ],
});
```

```json my-site/package.json
{
  "name": "my-site",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "gensane dev",
    "build": "gensane build",
    "check": "gensane check"
  },
  "devDependencies": {
    "@gensane/cli": "^0.3.1"
  }
}
```

The site builds as it is. Until the config has the site's address, the build warns that the feed, the sitemap and link previews are left out
([GS411](../core/diagnostics.md#gs411)); the comment in the config shows where the address goes.

The test suite builds and checks the sites `init` makes, with every default and with many kinds of answers, so a new site always
works.

## A host from the start

`--deploy` chooses the host without asking, also with `--yes`:

<!-- runs -->
```console
$ gensane init my-site --yes --deploy cloudflare
Created a site with 9 files in my-site,
and added the gensane skill for coding agents, in .agents/skills/ and .claude/skills/.

Next:
  cd my-site
  npm install
  npm run dev

To publish:
  npm run build && npx wrangler deploy
```

```jsonc my-site/wrangler.jsonc
// Cloudflare serves dist/ as static files. Publish with: npm run build && npx wrangler deploy
{
  "name": "my-site",
  "compatibility_date": "2026-11-01",
  "assets": {
    "directory": "./dist",
    "not_found_handling": "404-page"
  }
}
```

```text my-site/.gitignore
dist/
node_modules/
.cloudflare/
.wrangler/
```

## Where it writes

The site goes into the folder given, which is made if it isn't there. Without a folder, the site starts in the folder gensane runs
in. Either way the folder must be empty, apart from `.git`, so nothing of yours is ever written over:

<!-- runs -->
```console
$ gensane init --yes
error: this folder already has files, so gensane init won't write into it
hint: choose a new folder, such as: gensane init my-site
$ echo $?
1
```

## Without a terminal

Where nobody can answer, as in CI or a script, `init` doesn't wait for answers that won't come:

<!-- runs -->
```console
$ gensane init my-site
error: gensane init asks questions, but nobody can answer them here
hint: use --yes to take every default
$ echo $?
2
```

## Arguments

<!-- runs -->
```console
$ gensane init --help
Usage: gensane init [folder] [arguments]

Start a new site, from a few questions.

The folder is made if it doesn't exist; it must be empty, apart from .git. Without a folder, the site starts in the folder gensane runs in.

Arguments:
  --yes            Take every default without asking
  --deploy <host>  Add the files to publish on this host: github, cloudflare, netlify
  -h, --help       Show this help
```
