/**
 * The public site's data layer. Pages and components import only from here.
 *
 * Each call is one D1 round trip, deduped within a render by React `cache()`
 * (so `generateMetadata` and the page share one query). Pages render at build
 * or on first request after a revalidation, then come from the page cache;
 * steady-state requests never reach these functions.
 */
import { cache } from "react";
import { getDb } from "./db";
import * as q from "./queries";
import * as r from "./reviews";

/** One published project with media, plus its three related projects. */
export const getProject = cache(async (slug: string) => q.queryProject(await getDb(), slug));

/** Cards for every published project (`/work`). */
export const listProjects = cache(async () => q.queryProjectCards(await getDb()));

/** One category's page data, or null when it has no published projects. */
export const getCategory = cache(async (slug: string) => q.queryCategory(await getDb(), slug));

/** Categories with published work, each with a cover and project count (`/portfolios`). */
export const listCategories = cache(async () => q.queryCategories(await getDb()));

/** Home: featured projects in home order (each with a cover) and the hero panels. */
export const getHome = cache(async () => q.queryHome(await getDb()));

/** Settings and menu categories for the site frame. One round trip, shared with getSettings(). */
export const getChrome = cache(async () => q.queryChrome(await getDb()));

export const getSettings = cache(async () => (await getChrome()).settings);

/** /services: photos chosen for services and the categories (fallback covers, "See the work"). One round trip. */
export const getServicePhotos = cache(async () => q.queryServicePhotos(await getDb()));

export const getSearchIndex = cache(async () => q.querySearchIndex(await getDb()));

/** Build-time params for the dynamic segments. */
export const listProjectSlugs = cache(async () => q.queryProjectSlugs(await getDb()));
export const listCategorySlugs = cache(async () => q.queryCategorySlugs(await getDb()));

/** /reviews: every approved review. One round trip. */
export const listReviews = cache(async () => r.queryReviews(await getDb()));

/** The review page: its link (with a code; null if unknown or off) and a few projects for the thank-you. One round trip. */
export const getReviewPage = cache(async (code: string | null) => q.queryReviewPage(await getDb(), code));

export const listReviewLinkCodes = cache(async () => r.queryReviewLinkCodes(await getDb()));
export { REVIEW_PAGE_PROJECTS } from "./queries";
