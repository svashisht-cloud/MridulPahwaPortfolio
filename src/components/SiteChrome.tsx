import { AdminPill } from "@/components/AdminPill";
import { BackToTop } from "@/components/BackToTop";
import { HoverLetters } from "@/components/fx/HoverLetters";
import { PointerFx } from "@/components/fx/PointerFx";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { SmoothScroll } from "@/components/SmoothScroll";
import { getChrome } from "@/lib/data";

/** The public site's frame: smooth scroll, skip link, header, footer. Used by the (site) layout and the 404 page. */
export async function SiteChrome({ children }: { children: React.ReactNode }) {
	const { settings, menuCategories } = await getChrome();
	return (
		<SmoothScroll>
			<a href="#main" className="skip-link">
				Skip to content
			</a>
			<SiteHeader settings={settings} menuCategories={menuCategories} />
			<main id="main">{children}</main>
			<SiteFooter settings={settings} />
			<BackToTop />
			<AdminPill />
			<PointerFx style={settings.cursor} />
			<HoverLetters />
		</SmoothScroll>
	);
}
