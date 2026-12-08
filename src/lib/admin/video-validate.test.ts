import { describe, expect, it } from "vitest";
import { parseMediaPatch, parseNewVideo, parseYouTubeId } from "./validate";

const ID = "dQw4w9WgXcQ";

describe("parseYouTubeId", () => {
	it("reads the id from every kind of YouTube link", () => {
		for (const url of [
			ID,
			`https://www.youtube.com/watch?v=${ID}`,
			`https://youtube.com/watch?v=${ID}&t=42s&list=PL123`,
			`https://m.youtube.com/watch?v=${ID}`,
			`https://youtu.be/${ID}?si=abc`,
			`youtu.be/${ID}`,
			`https://www.youtube.com/shorts/${ID}`,
			`https://www.youtube.com/live/${ID}?feature=share`,
			`https://www.youtube.com/embed/${ID}`,
			`https://www.youtube-nocookie.com/embed/${ID}`,
			`  https://www.youtube.com/watch?v=${ID}  `,
		])
			expect(parseYouTubeId(url), url).toBe(ID);
	});

	it("rejects other sites and broken ids", () => {
		for (const url of [
			"",
			"hello",
			`https://vimeo.com/${ID}`,
			`https://evil.com/watch?v=${ID}`,
			`https://youtube.com.evil.com/watch?v=${ID}`,
			"https://www.youtube.com/watch?v=short",
			"https://www.youtube.com/@mychannel",
			"javascript:alert(1)",
		])
			expect(parseYouTubeId(url), url).toBeNull();
	});
});

describe("parseNewVideo", () => {
	it("takes a link and an optional title", () => {
		expect(parseNewVideo({ kind: "youtube", url: `https://youtu.be/${ID}`, title: "  Our film " })).toEqual({ data: { youtubeId: ID, title: "Our film" } });
		expect(parseNewVideo({ kind: "youtube", url: `https://youtu.be/${ID}` }).data?.title).toBeNull();
		expect(parseNewVideo({ kind: "youtube", url: "https://vimeo.com/1" }).error).toBeDefined();
		expect(parseNewVideo({}).error).toBeDefined();
	});

	it("lets a video's title be edited", () => {
		expect(parseMediaPatch({ title: "New title" }).data).toEqual({ title: "New title" });
		expect(parseMediaPatch({ title: "" }).data).toEqual({ title: null });
	});
});
