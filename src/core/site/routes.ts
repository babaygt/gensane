import type { EntryOf } from "../content/entries.ts";
import type { SectionFolder } from "./sections.ts";

type Post = EntryOf<"post">;

export interface Tag {
  readonly name: string;
  readonly slug: string;
  readonly url: string;
  /** Newest first. */
  readonly posts: readonly Post[];
}

/** The posts of one year, for the archive. */
export interface Year {
  readonly year: number;
  /** Newest first. */
  readonly posts: readonly Post[];
}

/** One page of a list that is split over several pages. */
export interface Pagination<Item> {
  readonly items: readonly Item[];
  /** Starting at 1. */
  readonly current: number;
  readonly total: number;
  readonly previousUrl: string | undefined;
  readonly nextUrl: string | undefined;
}

/** Every page the site has, and what its template needs. */
export type Route =
  | { readonly kind: "home"; readonly url: string; readonly page: EntryOf<"page"> | undefined }
  | {
      readonly kind: "post";
      readonly url: string;
      readonly page: Post;
      /** The post before this one in time. */
      readonly previous: Post | undefined;
      readonly next: Post | undefined;
    }
  | { readonly kind: "blog"; readonly url: string; readonly pagination: Pagination<Post> }
  /** Every post on one page, by year, newest first. */
  | { readonly kind: "archive"; readonly url: string; readonly years: readonly Year[] }
  | {
      readonly kind: "tag";
      readonly url: string;
      readonly tag: Tag;
      readonly pagination: Pagination<Post>;
    }
  | { readonly kind: "tags"; readonly url: string }
  | { readonly kind: "project"; readonly url: string; readonly page: EntryOf<"project"> }
  | { readonly kind: "projects"; readonly url: string }
  | { readonly kind: "talks"; readonly url: string }
  | { readonly kind: "search"; readonly url: string }
  | { readonly kind: "about"; readonly url: string; readonly page: EntryOf<"page"> | undefined }
  /** Experience and education laid out to print, with `pages/cv.md` as its introduction. */
  | { readonly kind: "cv"; readonly url: string; readonly page: EntryOf<"page"> | undefined }
  | {
      readonly kind: "page";
      readonly url: string;
      readonly page: EntryOf<"page">;
      /** The section the page is in, when it is in a folder of `pages/`. */
      readonly section: SectionFolder | undefined;
      /** The pages before and after it in its section's reading order. */
      readonly previous: EntryOf<"page"> | undefined;
      readonly next: EntryOf<"page"> | undefined;
    }
  | { readonly kind: "not-found"; readonly url: string };

export type RouteKind = Route["kind"];

/** The template that renders each kind of page. */
export const TEMPLATES: Readonly<Record<RouteKind, string>> = {
  home: "home.html",
  post: "post.html",
  blog: "blog.html",
  archive: "archive.html",
  tag: "tag.html",
  tags: "tags.html",
  project: "project.html",
  projects: "projects.html",
  talks: "talks.html",
  search: "search.html",
  about: "about.html",
  cv: "cv.html",
  page: "page.html",
  "not-found": "404.html",
};
