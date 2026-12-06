/**
 * App-side types. These mirror the PLANNED D1 tables in docs/spec.md
 * (snake_case columns -> camelCase fields). When D1 lands, the query layer
 * maps rows to these shapes and nothing above it changes.
 */

export type ProjectStatus = "draft" | "published";

/** Optional client / credit link shown under a project. Not in the D1 schema yet (proposed). */
export interface ProjectLink {
	label: string;
	href: string;
}

/** Row of `projects`. */
export interface Project {
	id: string;
	slug: string;
	title: string;
	description: string | null;
	category: string | null;
	coverMediaId: string | null;
	status: ProjectStatus;
	sortOrder: number;
	shootDate: string | null; // ISO date
	createdAt: string;
	updatedAt: string;
	/** Proposed extra column (JSON). Needs approval before it goes into the schema. */
	links?: ProjectLink[];
}

interface MediaBase {
	id: string;
	projectId: string;
	sortOrder: number;
	createdAt: string;
}

/** Row of `media` with kind = 'image'. */
export interface ImageMedia extends MediaBase {
	kind: "image";
	r2Key: string; // photos/<projectId>/<mediaId>.<ext>
	width: number; // original pixel size
	height: number;
	blurData: string | null;
	alt: string | null;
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
