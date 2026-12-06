/**
 * Browser-only: turns a dropped photo into what we store. The two web copies
 * (1200 and 2560 wide, never upscaled), a tiny blur placeholder and the
 * original's pixel size. Nothing is resized by Cloudflare. Output is sRGB, so
 * wide-gamut (P3) files may shift slightly; export sRGB for the web.
 */
import { IMAGE_WIDTHS, type ImageWidth } from "@/lib/images";
import { MAX_ORIGINAL_BYTES, ORIGINAL_TYPES } from "@/lib/media/upload";

export const MAX_PIXELS = 100_000_000;
export const MAX_SIDE = 20_000;
const QUALITY = 0.85;

export interface PreparedImage {
	width: number;
	height: number;
	ext: "webp" | "jpg";
	contentType: "image/webp" | "image/jpeg";
	variants: Record<ImageWidth, Blob>;
	blurData: string;
}

/** A message for the user, or null if the file may be uploaded. Checks only what we know before decoding. */
export function checkFile(file: File): string | null {
	if (!(ORIGINAL_TYPES as readonly string[]).includes(file.type)) return "Only JPEG, PNG or WebP photos.";
	if (file.size > MAX_ORIGINAL_BYTES) return "Over 100 MB. Please export a smaller file.";
	if (file.size === 0) return "The file is empty.";
	return null;
}

type AnyCanvas = OffscreenCanvas | HTMLCanvasElement;

function makeCanvas(width: number, height: number): AnyCanvas {
	if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(width, height);
	const c = document.createElement("canvas");
	c.width = width;
	c.height = height;
	return c;
}

function context(canvas: AnyCanvas): CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D {
	const ctx = canvas.getContext("2d") as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
	if (!ctx) throw new Error("This browser can't process images.");
	ctx.imageSmoothingEnabled = true;
	ctx.imageSmoothingQuality = "high";
	return ctx;
}

/** Scales `source` to `width`, halving step by step first: one big jump looks soft and aliased in some browsers. */
function scaleTo(source: CanvasImageSource & { width: number; height: number }, width: number, height: number): AnyCanvas {
	let current: CanvasImageSource & { width: number; height: number } = source;
	while (current.width / 2 >= width) {
		const w = Math.round(current.width / 2);
		const h = Math.round(current.height / 2);
		const step = makeCanvas(w, h);
		context(step).drawImage(current, 0, 0, w, h);
		current = step;
	}
	const out = makeCanvas(width, height);
	context(out).drawImage(current, 0, 0, width, height);
	return out;
}

async function encode(canvas: AnyCanvas, type: string, quality: number): Promise<Blob> {
	if ("convertToBlob" in canvas) return canvas.convertToBlob({ type, quality });
	return new Promise((resolve, reject) =>
		canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't encode the image."))), type, quality),
	);
}

function blobToDataUrl(blob: Blob): Promise<string> {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => resolve(String(reader.result));
		reader.onerror = () => reject(reader.error);
		reader.readAsDataURL(blob);
	});
}

export async function prepareImage(file: File): Promise<PreparedImage> {
	let bitmap: ImageBitmap;
	try {
		// Applies the EXIF orientation, so width/height are as displayed.
		bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
	} catch {
		throw new Error("This file couldn't be read as an image.");
	}
	try {
		const { width, height } = bitmap;
		if (width * height > MAX_PIXELS) throw new Error("Over 100 megapixels. Please export a smaller file.");
		if (width > MAX_SIDE || height > MAX_SIDE) throw new Error("Over 20,000 px on a side. Please export a smaller file.");

		// WebP where the browser can encode it; otherwise JPEG. The larger copy goes first,
		// so once it falls back, the smaller one is JPEG too.
		let contentType: PreparedImage["contentType"] = "image/webp";
		const variants = {} as Record<ImageWidth, Blob>;
		for (const target of [...IMAGE_WIDTHS].sort((a, b) => b - a)) {
			const w = Math.min(target, width);
			const h = Math.max(1, Math.round((height * w) / width));
			const canvas = scaleTo(bitmap, w, h);
			let blob = await encode(canvas, contentType, QUALITY);
			if (blob.type !== contentType) {
				contentType = "image/jpeg";
				blob = await encode(canvas, contentType, QUALITY);
			}
			variants[target] = blob;
		}
		const blurW = 16;
		const blurH = Math.max(1, Math.round((height * blurW) / width));
		const blurData = await blobToDataUrl(await encode(scaleTo(bitmap, blurW, blurH), "image/jpeg", 0.5));

		return { width, height, contentType, ext: contentType === "image/webp" ? "webp" : "jpg", variants, blurData };
	} finally {
		bitmap.close();
	}
}
