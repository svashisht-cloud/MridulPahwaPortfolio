/**
 * Browser-only: a "Trusted by" logo becomes the two web copies under
 * `photos/site/<uuid>.<webp|jpg>` (no original, no media row). An SVG is drawn
 * to a canvas first, so no SVG is ever stored or served.
 */
import { SITE_ASSETS, uploadKey } from "@/lib/media/keys";
import { putFile } from "./api";
import { checkFile, prepareImage } from "./resize";

/** SVGs are drawn this wide (the larger web copy is never upscaled past it). */
const SVG_WIDTH = 1200;
const MAX_SVG_BYTES = 2_000_000;

async function rasterizeSvg(file: File): Promise<File> {
	if (file.size > MAX_SVG_BYTES) throw new Error("That SVG is over 2 MB.");
	const url = URL.createObjectURL(file);
	try {
		const img = new Image();
		img.src = url;
		await img.decode().catch(() => {
			throw new Error("This SVG couldn't be read.");
		});
		const ratio = img.naturalWidth && img.naturalHeight ? img.naturalHeight / img.naturalWidth : 0.4;
		const canvas = document.createElement("canvas");
		canvas.width = SVG_WIDTH;
		canvas.height = Math.max(1, Math.round(SVG_WIDTH * ratio));
		canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
		const blob = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("Couldn't draw the SVG."))), "image/png"));
		return new File([blob], file.name.replace(/\.svg$/i, ".png"), { type: "image/png" });
	} finally {
		URL.revokeObjectURL(url);
	}
}

export interface UploadedLogo {
	r2Key: string;
	width: number;
	height: number;
}

/** Makes and uploads a logo's two web copies. PNG or WebP keep transparency. */
export async function uploadLogo(input: File): Promise<UploadedLogo> {
	const file = input.type === "image/svg+xml" || /\.svg$/i.test(input.name) ? await rasterizeSvg(input) : input;
	const problem = checkFile(file);
	if (problem) throw new Error(problem.replace("photos", "images"));
	const img = await prepareImage(file);
	const key = uploadKey(SITE_ASSETS, crypto.randomUUID(), img.ext);
	for (const w of [2560, 1200] as const) await putFile({ target: String(w), key }, img.variants[w], img.contentType, file.name, () => {});
	return { r2Key: key, width: img.width, height: img.height };
}
