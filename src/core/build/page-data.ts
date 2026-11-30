/** Turns entries and routes into the variables that templates see. */
import { SafeHtml } from "../../template/index.ts";
import type { ContentDate } from "../../frontmatter/index.ts";
import type { ContentEntry, EntryOf } from "../content/entries.ts";
import type { Analytics, NavItem } from "./build-site.ts";
import type { Collections } from "../site/collections.ts";
import type { Theme } from "../theme/theme-settings.ts";
import { type SiteAddress, absoluteUrl } from "../feeds/site-address.ts";
import { compareDates } from "../site/order.ts";
import type { Pagination, Route, RouteKind, Tag } from "../site/routes.ts";
import {
  type SectionFolder,
  type SectionItem,
  folderOwnedBy,
  foldersAbove,
} from "../site/sections.ts";

export type TemplateData = Readonly<Record<string, unknown>>;

/** The title of a page that has no content file of its own. */
export const DEFAULT_TITLES: Readonly<Partial<Record<RouteKind, string>>> = {
  home: "Home",
  blog: "Blog",
  archive: "Archive",
  tags: "Tags",
  projects: "Projects",
  talks: "Talks",
  search: "Search",
  about: "About",
  cv: "CV",
  "not-found": "Page not found",
};

/** The pages a site's menu leads to, in this order, when the site has them. */
const NAVIGATION: readonly RouteKind[] = ["blog", "projects", "talks", "about"];

export interface VariableSources {
  readonly site: TemplateData;
  readonly theme: Theme;
  readonly collections: Collections;
  readonly routes: readonly Route[];
  /** The address of the feed, when the site has one. */
  readonly feed: string | undefined;
  /** The address of the site's icon, when it has one. */
  readonly favicon: string | undefined;
  /** The day of the build, as `YYYY-MM-DD`, when it is known. */
  readonly today: string | undefined;
  /** The menu from the config, if it has one. */
  readonly nav: readonly NavItem[] | undefined;
  readonly analytics: Analytics | undefined;
  /** The site's own HTML for `<head>`, if it has some. */
  readonly head: string | undefined;
  /** The address of the site, when the config has a valid one: link previews need full addresses. */
  readonly address: SiteAddress | undefined;
}

/** `/uses` → `/uses/`, as the page's own address is written. A file, such as `/cv.pdf`, stays as it is. */
function pageAddress(url: string): string {
  if (!url.startsWith("/") || url.startsWith("//") || /[?#]/.test(url)) return url;
  const last = url.slice(url.lastIndexOf("/") + 1);
  return last === "" || last.includes(".") ? url : `${url}/`;
}

/**
 * `"page"` on the item's own page, `"true"` on the pages below it, as `aria-current` says it.
 * The home page is above every page, so only its own page marks it. An address on another site is
 * never a page's address, nor the start of one, so it is never marked.
 */
function currentOf(item: string, page: string): "page" | "true" | false {
  if (item === page) return "page";
  return item !== "/" && page.startsWith(item) ? "true" : false;
}

/** A link as a full address: from the root of the site, from the page it is on, or on another site as it is. */
function fullAddress(address: SiteAddress, link: string, page: string): string {
  if (link.startsWith("/") && !link.startsWith("//")) return absoluteUrl(address, link);
  return new URL(link, absoluteUrl(address, page)).href;
}

/**
 * Converts each entry once, so the same post is the same value in `collections.posts`,
 * in `pagination.items` and as `page`.
 */
/** `2026-11-21` as a date from frontmatter, so the `date` filter can write it and talks can be compared with it. */
function dateOf(day: string): ContentDate {
  const [year = 0, month = 1, date = 1] = day.split("-").map(Number);
  return { text: day, year, month, day: date };
}

export class TemplateVariables {
  readonly #site: TemplateData;
  readonly #theme: TemplateData;
  readonly #navigation: readonly NavItem[];
  /** The addresses of the menu, which the build checks like links, for the ones a config writes. */
  readonly menuUrls: readonly string[];
  readonly #lists: TemplateData;
  readonly #feed: string | undefined;
  readonly #search: string | undefined;
  readonly #favicon: string | undefined;
  readonly #today: ContentDate | undefined;
  readonly #pages = new Map<ContentEntry, TemplateData>();
  readonly #collections: TemplateData;
  readonly #analytics: TemplateData;
  readonly #head: SafeHtml | undefined;
  readonly #address: SiteAddress | undefined;

  constructor({
    site,
    theme,
    collections,
    routes,
    feed,
    favicon,
    today,
    nav,
    analytics,
    head,
    address,
  }: VariableSources) {
    this.#address = address;
    this.#favicon = favicon;
    // Templates see whether the page asks before Google counts a visit: only Google needs it, and it
    // asks unless the config says no.
    this.#analytics = {
      ...analytics,
      consent: analytics?.google !== undefined && analytics.consent !== false,
    };
    this.#head = head === undefined ? undefined : new SafeHtml(head);
    this.#today = today === undefined ? undefined : dateOf(today);
    this.#search = routes.find((route) => route.kind === "search")?.url;
    this.#site = site;
    this.#theme = { ...theme };
    this.#feed = feed;
    const urlOf = (kind: RouteKind) => routes.find((found) => found.kind === kind)?.url;
    this.#navigation =
      nav?.map(({ title, url }) => ({ title, url: pageAddress(url) })) ??
      NAVIGATION.flatMap((kind) => {
        const url = urlOf(kind);
        return url === undefined ? [] : [{ title: DEFAULT_TITLES[kind] ?? kind, url }];
      });
    this.menuUrls = this.#navigation.map(({ url }) => url);
    this.#lists = {
      blog: urlOf("blog"),
      archive: urlOf("archive"),
      projects: urlOf("projects"),
      talks: urlOf("talks"),
      cv: urlOf("cv"),
    };
    this.#collections = {
      posts: collections.posts.map((entry) => this.#page(entry)),
      projects: collections.projects.map((entry) => this.#page(entry)),
      talks: collections.talks.map((entry) => this.#page(entry)),
      experience: collections.experience.map((entry) => this.#page(entry)),
      education: collections.education.map((entry) => this.#page(entry)),
      pages: collections.pages.map((entry) => this.#page(entry)),
      tags: collections.tags.map((tag) => this.#tag(tag)),
    };
  }

  /** Every variable is always there, so `{% if previous %}` works on every page. */
  of(route: Route): TemplateData {
    return {
      site: this.#site,
      theme: this.#theme,
      navigation: this.#navigation.map((item) => ({
        ...item,
        current: currentOf(item.url, route.url),
      })),
      lists: this.#lists,
      feed: this.#feed,
      search: this.#search,
      favicon: this.#favicon,
      analytics: this.#analytics,
      head: this.#head,
      ...this.#preview(route),
      today: this.#today,
      collections: this.#collections,
      page: this.#pageOf(route),
      pagination: "pagination" in route ? this.#pagination(route.pagination) : undefined,
      previous:
        route.kind === "post" || route.kind === "page"
          ? this.#optionalPage(route.previous)
          : undefined,
      next:
        route.kind === "post" || route.kind === "page" ? this.#optionalPage(route.next) : undefined,
      tag: route.kind === "tag" ? this.#tag(route.tag) : undefined,
      years:
        route.kind === "archive"
          ? route.years.map(({ year, posts }) => ({
              year,
              count: posts.length,
              posts: posts.map((entry) => this.#page(entry)),
            }))
          : undefined,
      section:
        route.kind === "page" && route.section !== undefined
          ? this.#section(route.section, route.page)
          : undefined,
      breadcrumbs:
        route.kind === "page" && route.section !== undefined
          ? foldersAbove(route.section, route.page).map((folder) => ({
              title: folder.title,
              url: folder.page?.url,
            }))
          : undefined,
      folder: route.kind === "page" ? this.#folder(route.section, route.page) : undefined,
    };
  }

  /**
   * The full address of the page and of its picture, for link previews: its cover, else `site.image`.
   * The page for missing pages is shown at any address, so it has neither.
   */
  #preview(route: Route): { canonical: string | undefined; previewImage: string | undefined } {
    const address = this.#address;
    if (address === undefined || route.kind === "not-found")
      return { canonical: undefined, previewImage: undefined };
    const entry = "page" in route ? route.page : undefined;
    const cover = entry !== undefined && "cover" in entry.fields ? entry.fields.cover : undefined;
    const siteImage = this.#site["image"];
    const image = cover ?? (typeof siteImage === "string" ? siteImage : undefined);
    return {
      canonical: absoluteUrl(address, route.url),
      previewImage: image === undefined ? undefined : fullAddress(address, image, route.url),
    };
  }

  /** On a folder's own page, the folder, so the page can list what is in it. */
  #folder(section: SectionFolder | undefined, page: EntryOf<"page">): TemplateData | undefined {
    const own = section === undefined ? undefined : folderOwnedBy(section, page);
    return own === undefined ? undefined : this.#section(own, page);
  }

  #pageOf(route: Route): TemplateData {
    if ("page" in route && route.page !== undefined) return this.#page(route.page);
    const title = route.kind === "tag" ? route.tag.name : DEFAULT_TITLES[route.kind];
    return { title, url: route.url };
  }

  /** The tree a sidebar shows: every folder and page, with the current page and the folders it is in marked. */
  #section(folder: SectionFolder, current: ContentEntry): TemplateData {
    const item = (entry: SectionItem): TemplateData => {
      if (entry.kind === "page") {
        return {
          title: entry.page.fields.title,
          url: entry.page.url,
          description: entry.page.fields.description,
          current: entry.page === current,
        };
      }
      const inner = entry.items.map(item);
      return {
        title: entry.title,
        url: entry.page?.url,
        description: entry.page?.fields.description,
        current: entry.page === current,
        open:
          entry.page === current ||
          inner.some((child) => child["current"] === true || child["open"] === true),
        items: inner,
      };
    };
    return item(folder);
  }

  #optionalPage(entry: ContentEntry | undefined): TemplateData | undefined {
    return entry === undefined ? undefined : this.#page(entry);
  }

  /** The fields of the entry, its custom fields, and what was worked out from its body. */
  #page(entry: ContentEntry): TemplateData {
    const known = this.#pages.get(entry);
    if (known !== undefined) return known;
    const page: TemplateData = {
      ...entry.extra,
      ...entry.fields,
      type: entry.type,
      url: entry.url,
      slug: entry.slug,
      html: new SafeHtml(entry.html),
      excerpt: new SafeHtml(entry.excerpt),
      toc: entry.tableOfContents,
      readingTime: entry.readingTime,
      // A talk after the day of the build hasn't happened yet. Without a day, none is.
      ...(entry.type === "talk"
        ? {
            upcoming: this.#today !== undefined && compareDates(entry.fields.date, this.#today) > 0,
          }
        : {}),
    };
    this.#pages.set(entry, page);
    return page;
  }

  #tag(tag: Tag): TemplateData {
    return {
      name: tag.name,
      slug: tag.slug,
      url: tag.url,
      count: tag.posts.length,
      posts: tag.posts.map((entry) => this.#page(entry)),
    };
  }

  #pagination(pagination: Pagination<ContentEntry>): TemplateData {
    return { ...pagination, items: pagination.items.map((entry) => this.#page(entry)) };
  }
}
