import { IMAGE_SIZES, buildSrcSet, imageUrl } from "@/lib/images";
import type { ImageMedia } from "@/lib/types";

interface Props {
	media: ImageMedia;
	priority?: boolean;
	/** `sizes` attribute; defaults to the project column. Use the constants in lib/images. */
	sizes?: string;
	className?: string;
	/** Override alt (e.g. "" for decorative covers next to a visible title). */
	alt?: string;
}

/**
 * The only <img> for stored photos (never next/image). width/height reserve
 * space before load; --ar lets CSS cap the height without a layout jump.
 */
export function MediaImage({ media, priority = false, sizes = IMAGE_SIZES, className = "media-image", alt }: Props) {
	return (
		<img
			className={className}
			data-media-id={media.id}
			src={imageUrl(media.r2Key, 1200)}
			srcSet={buildSrcSet(media.r2Key)}
			sizes={sizes}
			width={media.width}
			height={media.height}
			alt={alt ?? media.alt ?? ""}
			loading={priority ? "eager" : "lazy"}
			fetchPriority={priority ? "high" : "auto"}
			decoding={priority ? "sync" : "async"}
			style={{ "--ar": `${media.width} / ${media.height}` } as React.CSSProperties}
		/>
	);
}
