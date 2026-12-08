import { describe, expect, it } from "vitest";
import { ctaKeyframes } from "@/components/home/HomeCta";
import { isServableKey } from "./media/keys";
import { DEFAULT_SERVICES, serviceLinks } from "./services";
import { HOME_CTA, MRIDUL_PHOTO, NAV } from "./site-config";

describe("home and services config", () => {
	it("has unique, URL-safe service ids, each with something listed", () => {
		const ids = DEFAULT_SERVICES.map((s) => s.id);
		expect(new Set(ids).size).toBe(ids.length);
		for (const s of DEFAULT_SERVICES) {
			expect(s.id).toMatch(/^[a-z0-9-]+$/);
			expect(s.includes.length).toBeGreaterThan(0);
		}
		expect(serviceLinks(DEFAULT_SERVICES).map((l) => l.href)).toEqual(ids.map((id) => `/services#${id}`));
		expect(serviceLinks([{ ...DEFAULT_SERVICES[0], hidden: true }])).toEqual([]);
		expect(NAV.some((n) => n.href === "/services")).toBe(true);
	});

	it("serves Mridul's photo from a valid media key", () => {
		expect(isServableKey(MRIDUL_PHOTO.r2Key)).toBe(true);
		expect(MRIDUL_PHOTO.width).toBeGreaterThan(0);
		expect(MRIDUL_PHOTO.height).toBeGreaterThan(0);
	});

	it("loops the CTA word roll back to the (repeated) first word", () => {
		expect(HOME_CTA.words.length).toBeGreaterThan(1);
		expect(ctaKeyframes(4)).toBe(
			"@keyframes cta-roll{" +
				"0%,17.5%{transform:translateY(calc(0 * var(--slot-h)))}" +
				"25%,42.5%{transform:translateY(calc(-1 * var(--slot-h)))}" +
				"50%,67.5%{transform:translateY(calc(-2 * var(--slot-h)))}" +
				"75%,92.5%{transform:translateY(calc(-3 * var(--slot-h)))}" +
				"100%{transform:translateY(calc(-4 * var(--slot-h)))}}",
		);
		expect(ctaKeyframes(1)).toBe("");
	});
});
