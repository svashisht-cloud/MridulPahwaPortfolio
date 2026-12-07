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
	category: CategoryRef | null;
	cover: ImageMedia | null;
}

/** A category in the site menu (only those with published work). */
export type MenuCategory = Pick<Category, "slug" | "name">;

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

/** The `settings` table, parsed. Every key has a safe default. */
export interface Settings {
	whatsapp: { number: string; message: string };
	calendlyUrl: string;
	contactEmail: string;
	socials: SocialLink[];
	about: { heading: string; body: string[] };
}

/** One entry of the client-side search index. */
export interface SearchEntry {
	slug: string;
	title: string;
	category: string | null;
	description: string | null;
}
