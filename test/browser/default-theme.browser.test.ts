// What only a real browser can show: search while typing, the switch between light and dark, the copy
// button of code blocks, the alignment of table columns, the reload after a change, and many open
// pages at once. A real `gensane dev` serves a site from a temporary folder, and Chromium, without a
// window, uses its pages. Code that runs in the page is written as text, because this project is
// type-checked without the browser's types.
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { type Browser, type Page, chromium } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { runCli } from "../../src/cli/index.ts";
import { CALLOUT_COLORS } from "../../src/core/index.ts";
import {
  MemoryTerminal,
  NodeFileSystem,
  NodeModuleLoader,
  NodeWatcher,
  SystemClock,
  ScriptedPrompter,
} from "../../src/ports/index.ts";

const defaultTheme = join(import.meta.dirname, "..", "..", "themes", "default");
const post = (
  title: string,
  date: string,
  body: string,
  description = `About ${title.toLowerCase()}`,
) =>
  `---\ntitle: ${title}\ndate: ${date}\ndescription: ${description}\ntags: [testing]\n---\n${body}`;

/** A description long enough to need more than 4 lines in a card. */
const LONG = "A long description with many words in it, ".repeat(8).trim();

const files: Record<string, string> = {
  "gensane.config.mjs":
    'export default { site: { title: "Ada Lovelace\'s notes", url: "https://example.com" }, theme: { blog: { layout: "grid" }, cv: true } };\n',
  "content/blog/2026-11-17-compilers.md": post(
    "Compilers",
    "2026-11-17",
    '```ts\nconst answer = 42; // the answer\nconst name = "Ada";\n```\n\n| Tool | Year | Since |\n| --- | :-: | --: |\n| pnpm | 2021 | 5 |\n',
  ),
  "content/blog/2026-11-18-parsers.md": post("Parsers", "2026-11-18", "A note on parsing.\n", LONG),
  "content/pages/about.md": "---\ntitle: About\n---\nHello.\n",
  "content/pages/callouts.md": `---\ntitle: Callouts\n---\n${[
    "NOTE",
    "TIP",
    "IMPORTANT",
    "WARNING",
    "CAUTION",
  ]
    .map((kind) => `> [!${kind}]\n> A ${kind.toLowerCase()}.\n`)
    .join("\n")}`,
  "content/projects/lamp.md": `---\ntitle: Lamp\ndescription: ${LONG}\nstack: [Wood]\n---\n`,
  "content/projects/kettle.md":
    "---\ntitle: Kettle\ndescription: A kettle with a picture\ncover: /cover.svg\nstack: [Steel]\n---\n",
  "content/pages/tasks.md": "---\ntitle: Tasks\n---\n- [x] Done\n- [ ] Next\n",
  "content/pages/notes/index.md": "---\ntitle: Notes\n---\nWhat I keep.\n",
  "content/pages/notes/reading.md": "---\ntitle: Reading list\n---\nBooks.\n",
  "public/cover.svg":
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 9"><rect width="16" height="9"/></svg>\n',
  "content/experience/compilers.md":
    "---\ncompany: Compilers Inc\nrole: Lead\nstart: 2025-02\n---\nLed the type checker.\n\n### What changed\n\n- Errors\n- Tests\n",
  "content/education/school.md":
    "---\nschool: A school\ndegree: BSc\nfield: Computer science\nstart: 2020-10\nend: 2023-09\n---\nA thesis on parsers.\n",
  "content/talks/meetup.md": "---\ntitle: A meetup talk\nevent: Meetup\ndate: 2026-10-01\n---\n",
};

let site = "";
let address = "";
let browser: Browser;
const stop = new AbortController();
let stopped: Promise<number>;
const errors: string[] = [];

beforeAll(async () => {
  site = await mkdtemp(join(tmpdir(), "gensane-browser-"));
  for (const [path, content] of Object.entries(files)) {
    await mkdir(dirname(join(site, path)), { recursive: true });
    await writeFile(join(site, path), content);
  }
  const terminal = new MemoryTerminal();
  stopped = runCli(["dev", "--port", "0"], {
    fileSystem: new NodeFileSystem(),
    moduleLoader: new NodeModuleLoader(),
    clock: new SystemClock(),
    terminal,
    watcher: new NodeWatcher(),
    prompter: new ScriptedPrompter(),
    stopped: stop.signal,
    defaultTheme,
    skill: join(import.meta.dirname, "..", "..", "skills", "gensane"),
    siteFolder: site,
    version: "1.2.3",
  });
  for (let tries = 0; tries < 500 && address === ""; tries++) {
    address = /http:\/\/localhost:\d+/.exec(terminal.output.join("\n"))?.[0] ?? "";
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  browser = await chromium.launch();
}, 30_000);

afterAll(async () => {
  await browser?.close();
  stop.abort();
  await stopped;
  await rm(site, { recursive: true, force: true });
});

/** `#0861c9` as a browser writes a computed color, `rgb(8, 97, 201)`. */
function rgb(hex: string): string {
  const parts = [1, 3, 5].map((index) => Number.parseInt(hex.slice(index, index + 2), 16));
  return `rgb(${parts.join(", ")})`;
}

/** A new page in light colors, which fails the test file on any JavaScript error. */
async function open(path: string): Promise<Page> {
  const context = await browser.newContext({ colorScheme: "light" });
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: address });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(`${path}: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`${path}: ${message.text()}`);
  });
  await page.goto(`${address}${path}`);
  return page;
}

/** The color of the menu's link to the blog, on a page. */
async function blogLinkColorOn(path: string): Promise<string> {
  const page = await open(path);
  const color = await page.evaluate<string>(
    `getComputedStyle(document.querySelector('.site-menu a[href="/blog/"]')).color`,
  );
  await page.context().close();
  return color;
}

/** Where the elements are on the page, in order. */
async function boxesOf(page: Page, selector: string) {
  return Promise.all(
    (await page.locator(selector).all()).map(async (element) => await element.boundingBox()),
  );
}

/** Where the parts of the header are, at a width of the window. */
async function headerAt(width: number) {
  const context = await browser.newContext({ viewport: { width, height: 800 } });
  const page = await context.newPage();
  await page.goto(`${address}/`);
  const top = async (selector: string) =>
    Math.round((await page.locator(selector).boundingBox())?.y ?? -1);
  const menu = await Promise.all(
    (await page.locator(".site-menu a").all()).map(async (link) =>
      Math.round((await link.boundingBox())?.y ?? -1),
    ),
  );
  const result = {
    title: await top(".site-title"),
    menu,
    search: await top(".site-search button"),
    searchBox: await page.locator(".site-search input").isVisible(),
  };
  await context.close();
  return result;
}

describe("in a real browser", { timeout: 30_000 }, () => {
  it("finds posts while the words are typed, best first", async () => {
    const page = await open("/search/");
    await page.fill("#search-query", "pars");
    await expect
      .poll(() => page.locator(".search-results a").allTextContents())
      .toEqual(["Parsers"]);
    await page.fill("#search-query", "testing");
    await expect
      .poll(() => page.locator(".search-results a").allTextContents())
      .toEqual(["Parsers", "Compilers"]);
    await expect.poll(() => page.locator(".search-status").textContent()).toBe("Results: 2");
    await page.fill("#search-query", "nothing here");
    await expect.poll(() => page.locator(".search-status").textContent()).toBe("Results: 0");
    await page.context().close();
  });

  it("leads from the search button in the header to the search page, and searches there", async () => {
    const page = await open("/blog/");
    await page.click(".site-search button");
    await page.waitForURL(/\/search\/\?q=$/);
    await page.fill("#search-query", "compilers");
    await expect
      .poll(() => page.locator(".search-results a").allTextContents())
      .toEqual(["Compilers"]);
    const link = await page.locator(".search-results a").getAttribute("href");
    expect(link).toBe("/blog/compilers/");
    await page.context().close();
  });

  it("switches between light and dark, and remembers it on the next page", async () => {
    const page = await open("/");
    const button = page.locator(".scheme-switch");
    await expect.poll(() => button.isVisible()).toBe(true);
    const background = () =>
      page.evaluate<string>("getComputedStyle(document.body).backgroundColor");
    const light = await background();
    await button.click();
    expect(await page.evaluate<string>("document.documentElement.dataset.colorScheme")).toBe(
      "dark",
    );
    expect(await background()).not.toBe(light);
    await page.goto(`${address}/blog/`);
    expect(await page.evaluate<string>("document.documentElement.dataset.colorScheme")).toBe(
      "dark",
    );
    await page.locator(".scheme-switch").click();
    expect(await background()).toBe(light);
    await page.context().close();
  });

  it("shows a moon while the page is light, and a sun once it is dark", async () => {
    const page = await open("/");
    const visible = async (name: string) =>
      page.locator(`.scheme-switch .icon-${name}`).isVisible();
    await expect.poll(() => visible("moon")).toBe(true);
    expect(await visible("sun")).toBe(false);
    expect(await page.locator(".scheme-switch").getAttribute("aria-label")).toBe("Use dark colors");
    await page.locator(".scheme-switch").click();
    expect(await visible("sun")).toBe(true);
    expect(await visible("moon")).toBe(false);
    expect(await page.locator(".scheme-switch").getAttribute("aria-label")).toBe(
      "Use light colors",
    );
    await page.context().close();
  });

  it("keeps the header on one line on a computer, and the menu below the name on a phone", async () => {
    const computer = await headerAt(1280);
    expect(computer.menu.length).toBe(4);
    expect(new Set(computer.menu).size).toBe(1);
    expect(Math.abs((computer.menu[0] ?? 0) - computer.title)).toBeLessThan(12);
    expect(Math.abs(computer.search - computer.title)).toBeLessThan(12);
    // The box itself only fits next to the menu in the wide setting; the button leads to it.
    expect(computer.searchBox).toBe(false);

    const phone = await headerAt(390);
    expect(new Set(phone.menu).size).toBe(1);
    expect(phone.menu[0]).toBeGreaterThan(phone.title + 20);
    expect(Math.abs(phone.search - phone.title)).toBeLessThan(12);
    expect(phone.searchBox).toBe(false);
  });

  it.each(["/projects/", "/blog/"])(
    "makes the cards of a row on %s as tall as each other",
    async (path) => {
      const page = await open(path);
      const cards = await boxesOf(page, ".card, .posts-grid .post-item");
      expect(cards).toHaveLength(2);
      expect(cards[0]?.y).toBe(cards[1]?.y);
      expect(cards[0]?.height).toBe(cards[1]?.height);
      await page.context().close();
    },
  );

  it("ends the stack and links of every project card in a row at the same height", async () => {
    const page = await open("/projects/");
    // A footer can have one line or two, so their bottoms line up, not their tops.
    const bottoms = (await boxesOf(page, ".card-footer")).map(
      (box) => (box?.y ?? 0) + (box?.height ?? 0),
    );
    expect(bottoms).toHaveLength(2);
    expect(bottoms[0]).toBe(bottoms[1]);
    await page.context().close();
  });

  it.each([
    ["/projects/", ".card p"],
    ["/blog/", ".excerpt"],
  ])(
    "cuts a long text in a card on %s after 4 lines, and hides the rest",
    async (path, selector) => {
      const page = await open(path);
      const texts = await page.evaluate<
        { shown: number; whole: number; line: number; below: boolean }[]
      >(
        `[...document.querySelectorAll("${selector}")]
        .filter((text) => text.textContent.includes("A long description"))
        .map((text) => ({
          shown: text.clientHeight,
          whole: text.scrollHeight,
          line: parseFloat(getComputedStyle(text).lineHeight),
          // Whether the text still shows just below its 4th line.
          below: text.contains(
            document.elementFromPoint(
              text.getBoundingClientRect().left + 4,
              text.getBoundingClientRect().bottom + 4,
            ),
          ),
        }))`,
      );
      expect(texts).toHaveLength(1);
      const [{ shown, whole, line, below }] = texts as [(typeof texts)[number]];
      expect(whole).toBeGreaterThan(shown);
      // Heights are rounded to whole pixels, so 3 lines can be a little more than 3 line heights.
      expect(shown).toBeGreaterThan(3.5 * line);
      expect(shown).toBeLessThanOrEqual(4 * line + 1);
      expect(below).toBe(false);
      await page.context().close();
    },
  );

  it("puts a task's checkbox where the bullet would be, with no bullet", async () => {
    const page = await open("/tasks/");
    const task = await page.evaluate<{ bullet: string; item: number; box: number } | null>(
      `(() => {
        const item = document.querySelector("li.task-list-item");
        if (item === null) return null;
        return {
          bullet: getComputedStyle(item).listStyleType,
          item: item.getBoundingClientRect().left,
          box: item.querySelector("input").getBoundingClientRect().left,
        };
      })()`,
    );
    expect(task?.bullet).toBe("none");
    expect(task?.box).toBeLessThan(task?.item ?? 0);
    await page.context().close();
  });

  it("shows the blog in the menu as the current page on a post too", async () => {
    const [onBlog, onPost, onTalks] = await Promise.all([
      blogLinkColorOn("/blog/"),
      blogLinkColorOn("/blog/compilers/"),
      blogLinkColorOn("/talks/"),
    ]);
    expect(onPost).toBe(onBlog);
    expect(onTalks).not.toBe(onBlog);
  });

  it("shows the folder a page is in right above its title, not a heading's space away", async () => {
    const page = await open("/notes/reading/");
    const [folder, title] = await boxesOf(page, "article > p.meta, article > h1");
    // The space above a heading is 2.5rem, 40 pixels: the folder belongs to the title, so it is closer.
    expect((title?.y ?? 0) - ((folder?.y ?? 0) + (folder?.height ?? 0))).toBeLessThan(20);
    await page.context().close();
  });

  it("gives each kind of callout its own color and icon", async () => {
    const page = await open("/callouts/");
    const callouts = await page.evaluate<
      { kind: string; border: string; title: string; icon: string }[]
    >(
      `[...document.querySelectorAll(".callout")].map((callout) => {
        const title = callout.querySelector(".callout-title");
        const icon = getComputedStyle(title, "::before");
        return {
          kind: callout.className.replace("callout callout-", ""),
          border: getComputedStyle(callout).borderLeftColor,
          title: getComputedStyle(title).color,
          icon: icon.content === "none" ? "" : icon.maskImage,
        };
      })`,
    );
    expect(callouts.map(({ kind }) => kind)).toEqual([
      "note",
      "tip",
      "important",
      "warning",
      "caution",
    ]);
    for (const { kind, border, title, icon } of callouts) {
      const color = rgb(CALLOUT_COLORS.light[kind as keyof typeof CALLOUT_COLORS.light]);
      expect({ kind, border, title }).toEqual({ kind, border: color, title: color });
      expect(icon).toMatch(new RegExp(`/assets/callout-${kind}\\.svg"\\)$`));
    }
    await page.context().close();
  });

  it("colors code with the palette's colors", async () => {
    const page = await open("/blog/compilers/");
    const colors = await page.evaluate<Record<string, string>>(
      `(() => {
        const root = getComputedStyle(document.documentElement);
        const probe = document.createElement("span");
        document.body.append(probe);
        const colorOf = (name) => {
          probe.style.color = root.getPropertyValue(name);
          return getComputedStyle(probe).color;
        };
        const tokenColor = (kind) => getComputedStyle(document.querySelector(".hl-" + kind)).color;
        return {
          keyword: tokenColor("keyword") === colorOf("--accent"),
          string: tokenColor("string") === colorOf("--tip"),
          number: tokenColor("number") === colorOf("--warning"),
          comment: tokenColor("comment") === colorOf("--muted"),
        };
      })()`,
    );
    expect(colors).toEqual({ keyword: true, string: true, number: true, comment: true });
    await page.context().close();
  });

  it("labels a code block with its language, and copies it", async () => {
    const page = await open("/blog/compilers/");
    expect(await page.locator(".code-language").textContent()).toBe("ts");
    await page.locator(".code-copy").click();
    await expect.poll(() => page.locator(".code-copy").textContent()).toBe("Copied");
    expect(await page.evaluate<string>("navigator.clipboard.readText()")).toBe(
      'const answer = 42; // the answer\nconst name = "Ada";\n',
    );
    await page.context().close();
  });

  it("aligns table columns as the Markdown says, over the theme's own alignment", async () => {
    const page = await open("/blog/compilers/");
    const aligned = await page.evaluate<string[]>(
      '[...document.querySelectorAll("th, td")].map((cell) => getComputedStyle(cell).textAlign)',
    );
    expect(aligned).toEqual(["left", "center", "right", "left", "center", "right"]);
    await page.context().close();
  });

  it("reloads by itself after a file changes", async () => {
    const page = await open("/blog/parsers/");
    expect(await page.locator("h1").textContent()).toBe("Parsers");
    await writeFile(
      join(site, "content/blog/2026-11-18-parsers.md"),
      post("Parsers again", "2026-11-18", "Changed.\n"),
    );
    await expect
      .poll(() => page.locator("h1").textContent(), { timeout: 10_000 })
      .toBe("Parsers again");
    await page.context().close();
  });

  it("keeps loading pages at once while many pages wait for the next build", async () => {
    // A browser opens at most six connections to a server; a page waiting for a reload must not use one.
    const context = await browser.newContext();
    const pages: Page[] = [];
    for (let count = 1; count <= 9; count++) {
      const page = await context.newPage();
      page.on("pageerror", (error) => errors.push(`page ${count}: ${error.message}`));
      await page.goto(`${address}/blog/`, { timeout: 3_000 });
      pages.push(page);
    }
    expect(pages).toHaveLength(9);
    await context.close();
  });

  it("prints the CV alone, in black on white, even when the reader chose dark", async () => {
    const page = await open("/cv/");
    await page.evaluate(`localStorage.setItem("gensane-color-scheme", "dark")`);
    await page.reload();
    await page.emulateMedia({ media: "print" });
    for (const hidden of [".site-header", ".site-footer", ".print-button"])
      expect(await page.locator(hidden).isVisible()).toBe(false);
    expect(await page.locator("h1").isVisible()).toBe(true);
    expect(await page.evaluate("getComputedStyle(document.querySelector('main')).color")).toBe(
      "rgb(0, 0, 0)",
    );
    await page.context().close();
  });

  it("styles a list and a heading in a job's text as in any text, not as the timeline's own", async () => {
    const page = await open("/cv/");
    const style = (selector: string, property: string) =>
      page.evaluate(`getComputedStyle(document.querySelector("${selector}")).${property}`);
    expect(await style(".timeline .content li", "borderBottomWidth")).toBe("0px");
    expect(await style(".timeline .content li", "paddingTop")).toBe("0px");
    expect(await style(".timeline > li > h3", "fontSize")).toBe("19px");
    expect(await style(".timeline .content h3", "fontSize")).toBe("18px");
    await page.emulateMedia({ media: "print" });
    expect(await style(".timeline .content li", "breakInside")).toBe("auto");
    await page.context().close();
  });

  it("prints the CV in small sizes, the same for every part, with no room for the browser's own headers", async () => {
    const page = await open("/cv/");
    await page.emulateMedia({ media: "print" });
    const sizes = (selector: string) =>
      page.evaluate(
        `[...new Set([...document.querySelectorAll("${selector}")].map((element) => getComputedStyle(element).fontSize))]`,
      );
    // 10.5pt for each job and degree, 11pt for the parts, 10pt for the text: points are 4/3 of a pixel.
    expect(await sizes(".timeline > li > h3")).toEqual(["14px"]);
    expect(await sizes(".cv h2")).toEqual(["14.6667px"]);
    expect(await sizes(".cv .content p")).toEqual(["13.3333px"]);
    expect(await sizes(".timeline > li")).toEqual(["13.3333px"]);
    expect(
      await page.evaluate(
        "getComputedStyle(document.querySelector('.timeline > li')).borderBottomWidth",
      ),
    ).toBe("0px");
    // With no margin on the page, Chrome has nowhere to put the title, the address and the date.
    expect(
      await page.evaluate(
        `[...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]).flatMap((rule) => rule instanceof CSSMediaRule ? [...rule.cssRules] : [rule]).filter((rule) => rule instanceof CSSPageRule).map((rule) => rule.style.margin).at(-1)`,
      ),
    ).toBe("0px");
    await page.context().close();
  });

  it("opens the browser's print dialog from the CV's button", async () => {
    const page = await open("/cv/");
    await page.evaluate("window.print = () => { window.printed = true; }");
    await page.getByRole("button", { name: "Print or save as PDF" }).click();
    expect(await page.evaluate("window.printed")).toBe(true);
    await page.context().close();
  });

  it("had no JavaScript errors on any page", () => {
    expect(errors).toEqual([]);
  });
});
