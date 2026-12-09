/**
 * App-side types: the D1 tables in migrations/ with snake_case columns as
 * camelCase fields. Rows become these shapes only in src/lib/data/mappers.ts.
 */

export type ProjectStatus = "draft" | "published";

/** A client or credit link shown under a project (`projects.credits`, JSON). */
export interface Credit {
	label: string;
	url: string;
}

/** Row of `categories`. */
export interface Category {
	id: string;
	slug: string;
	name: string;
	description: string | null;
	coverMediaId: string | null;
	sortOrder: number;
	createdAt: string;
}

/** The category fields a project carries with it (joined). */
export type CategoryRef = Pick<Category, "id" | "slug" | "name">;

/** Row of `projects`, with its category joined. */
export interface Project {
	id: string;
	slug: string;
	title: string;
	description: string | null;
	categoryId: string | null;
	category: CategoryRef | null;
	client: string | null;
	credits: Credit[];
	coverMediaId: string | null;
	status: ProjectStatus;
	sortOrder: number;
	/** Shown as a home slide. */
	featured: boolean;
	homeOrder: number | null;
	shootDate: string | null; // ISO date
	createdAt: string;
	updatedAt: string;
}

/** `auto`: portraits may pair two to a row. `full`: always its own full-width row. */
export type MediaLayout = "auto" | "full";

interface MediaBase {
	id: string;
	projectId: string;
	sortOrder: number;
	createdAt: string;
}

/** Row of `media` with kind = 'image'. */
export interface ImageMedia extends MediaBase {
	kind: "image";
	r2Key: string; // photos/<projectId>/<file>
	width: number; // original pixel size
	height: number;
	blurData: string | null;
	alt: string | null;
	layout: MediaLayout;
}

/** Row of `media` with kind = 'youtube'. */
export interface YouTubeMedia extends MediaBase {
	kind: "youtube";
	youtubeId: string; // 11-character id
	title: string | null;
}

export type Media = ImageMedia | YouTubeMedia;

export interface ProjectWithMedia extends Project {
	media: Media[]; // in sort_order
}

/** A project for a card or slide: just its cover, not all media. */
export interface ProjectCard {
	id: string;
	slug: string;
	title: string;
	client: string | null;
	category: CategoryRef | null;
	cover: ImageMedia | null;
	/** The shoot year (from `shoot_date`), if set. */
	year: string | null;
	/** Up to 3 more photos for the hover flip-through; filled only on /work and category grids. */
	peek: ImageMedia[];
}

/** A category in the site menu (only those with published work). */
export type MenuCategory = Pick<Category, "slug" | "name">;

/** One frame of the home film strip: a photo and the project it links to. */
export interface StripFrame {
	project: Pick<ProjectCard, "slug" | "title">;
	image: ImageMedia;
}

/** One hero panel on the home page: a photo and the project it links to. */
export interface HeroPanel {
	project: Pick<ProjectCard, "slug" | "title">;
	image: ImageMedia;
}

/** A category with the published projects in it (for /portfolios). */
export interface CategoryWithProjects extends Category {
	cover: ImageMedia | null;
	projectCount: number;
}

export interface SocialLink {
	label: string;
	url: string;
}

/** One service on /services and in the home marquee (the `services` setting). */
export interface ServiceItem {
	id: string; // URL-safe, unique: /services#<id>
	name: string;
	summary: string;
	includes: string[];
	categorySlug: string | null; // a portfolio category: "See the work" link and fallback photo
	mediaId: string | null; // its own photo, chosen in the admin
	price: string | null; // free text, e.g. "From ₹40,000"
	hidden: boolean;
}

export interface AboutContent {
	heading: string;
	body: string[];
	facts: { value: string; label: string }[];
	steps: { title: string; text: string }[];
}

/** The `settings` table, parsed. Every key has a safe default. */
/** A brand or venue in the "Trusted by" strip. The logo is a site asset (`photos/site/…`). */
export interface TrustedItem {
	id: string;
	name: string;
	url: string | null;
	logo: { r2Key: string; width: number; height: number } | null;
}

export interface TrustedContent {
	heading: string;
	items: TrustedItem[];
}

export type ReviewStatus = "new" | "approved" | "hidden";

/** The project a review is about, as the site shows it (published projects only). */
export interface ReviewProjectRef {
	slug: string;
	title: string;
	cover: ImageMedia | null;
}

/** A review as the public site shows it (approved only; never the email). */
export interface Review {
	id: string;
	name: string;
	event: string | null;
	city: string | null;
	rating: number | null;
	body: string;
	project: ReviewProjectRef | null;
	createdAt: string;
}

/** A review in the admin: every field, any status. */
export interface AdminReview extends Omit<Review, "project"> {
	email: string | null;
	status: ReviewStatus;
	featured: boolean;
	sortOrder: number;
	consent: boolean;
	source: "form" | "admin";
	projectId: string | null;
	projectTitle: string | null;
	linkId: string | null;
	updatedAt: string;
}

/** A link Mridul sends a customer: /review/<code>, optionally tied to a project. */
export interface ReviewLink {
	id: string;
	code: string;
	projectId: string | null;
	projectTitle: string | null;
	label: string | null;
	active: boolean;
	createdAt: string;
	reviewCount: number;
}

/** The site's pointer styles (chosen in the admin). `classic` is the system cursor. */
export const CURSOR_STYLES = ["viewfinder", "crosshair", "ring", "blob", "classic"] as const;
export type CursorStyle = (typeof CURSOR_STYLES)[number];

/** Sizes for the home hero headline (chosen in the admin's Home hero tab). */
export const HERO_TEXT_SIZES = ["small", "medium", "large"] as const;
export type HeroTextSize = (typeof HERO_TEXT_SIZES)[number];
export const isHeroTextSize = (v: unknown): v is HeroTextSize => (HERO_TEXT_SIZES as readonly unknown[]).includes(v);

/** A word in the home page's moving band; `serviceId` links it to that service on /services. */
export interface StripWord {
	text: string;
	serviceId: string | null;
}

/**
 * The home page video section (under the hero): an MP4 of 10–30 s and its still
 * frame. Both live under `photos/site/` (the MP4 at `video/<key>` in the media
 * bucket, the poster as the usual two web copies). `enabled` hides it without deleting.
 */
export interface HomeVideo {
	video: { r2Key: string; width: number; height: number; duration: number };
	poster: { r2Key: string; width: number; height: number };
	/** The small mono line over the video (above the headline). */
	caption: string;
	/** The headline over the video; `*word*` is brushed. Empty = none. */
	heading: string;
	/** A sentence under the headline. Empty = none. */
	text: string;
	/** Show a sound button (the clip has audio worth hearing). */
	sound: boolean;
	enabled: boolean;
}

/** Home video limits, checked in the admin's browser and again on save. */
export const HOME_VIDEO_LIMITS = { minSeconds: 10, maxSeconds: 30, maxBytes: 40 * 1024 * 1024 } as const;

/** Lines in the home hero headline (the first is in the accent colour). */
export const HERO_HEADLINE_LINES = 2;

export interface Settings {
	/** The name in the header (and the footer). */
	siteName: string;
	/** The line under the name in the header; empty hides it. */
	tagline: string;
	/** The home hero headline, one entry per line (1 or 2); the first is in the accent colour. */
	heroHeadline: string[];
	/** The home page's moving band of words; null = one per visible service. */
	strip: StripWord[] | null;
	/** The video section under the home hero; null = none. */
	homeVideo: HomeVideo | null;
	whatsapp: { number: string; message: string };
	calendlyUrl: string;
	contactEmail: string;
	socials: SocialLink[];
	about: AboutContent;
	services: ServiceItem[];
	cursor: CursorStyle;
	/** The home hero headline size. */
	heroText: HeroTextSize;
	trusted: TrustedContent;
	/** Where the review form's thank-you points for a Google review (optional). */
	googleReviewUrl: string;
	/** Mridul's photo on About and the home "It's me" section; null = the built-in one (MRIDUL_PHOTO). */
	aboutPhoto: AboutPhoto | null;
}

/**
 * The About photo: an uploaded photo (`photos/site/…`) or any project photo,
 * with the point (0–100 %, left/top) the crops centre on.
 */
export interface AboutPhoto {
	r2Key: string;
	width: number;
	height: number;
	focusX: number;
	focusY: number;
}

/** One entry of the client-side search index. */
export interface SearchEntry {
	slug: string;
	title: string;
	category: string | null;
	description: string | null;
}
