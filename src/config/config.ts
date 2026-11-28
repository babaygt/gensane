import type { Analytics, NavItem, ThemeSettings } from "../core/index.ts";
import type { MarkdownOptions } from "../markdown/index.ts";
import type { TemplateFilter } from "../template/index.ts";

/** The settings of a site, as written in `gensane.config.ts`. Every setting is optional. */
export interface GensaneConfig {
  /** What every template sees as `site`. */
  readonly site?: SiteSettings;
  /** How many posts a list shows on one page. Defaults to 10. */
  readonly perPage?: number;
  readonly markdown?: MarkdownOptions;
  /** Extra filters for templates, by the name templates use. */
  readonly filters?: Readonly<Record<string, TemplateFilter>>;
  /** The settings of the default theme: colors, font, width and layout. */
  readonly theme?: ThemeSettings;
  /** Write `llms.txt` and a Markdown copy of each page, for AI tools. Defaults to `false`. */
  readonly llms?: boolean;
  /**
   * The menu, in this order. An address on the site starts with `/`, such as `/uses/`; another site's
   * with `https://`. Without it, the menu has the blog, projects, talks and about pages the site has.
   */
  readonly nav?: readonly NavItem[];
  /** The services that count visits: `google`, `plausible` and `cloudflare`, each added to every page. */
  readonly analytics?: Analytics;
}

export interface SiteSettings {
  readonly title?: string;
  /** The full address, such as `https://example.com`. The feed, the sitemap and link previews need it. */
  readonly url?: string;
  readonly description?: string;
  readonly author?: string | Author;
  /** The picture of a link to a page without a `cover`, where it is shared, such as `/images/card.png`. */
  readonly image?: string;
  /** A GitHub user name, shown by the default theme as an icon link, as are the profiles below. */
  readonly github?: string;
  /** A GitLab user name. */
  readonly gitlab?: string;
  /** A Codeberg user name. */
  readonly codeberg?: string;
  /** The whole address of a Mastodon profile, such as `https://mastodon.social/@ada`. */
  readonly mastodon?: string;
  /** A Bluesky handle, such as `ada.example.com`. */
  readonly bluesky?: string;
  /** The name in the address of a LinkedIn profile. */
  readonly linkedin?: string;
  /** An email address. */
  readonly email?: string;
  /** Any other setting, for the templates. */
  readonly [setting: string]: unknown;
}

export interface Author {
  readonly name: string;
  readonly [field: string]: unknown;
}

/** Gives the editor the types of the settings. It returns the config as it is. */
export function defineConfig(config: GensaneConfig): GensaneConfig {
  return config;
}
