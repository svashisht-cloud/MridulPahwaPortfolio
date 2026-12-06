import { SiteChrome } from "@/components/SiteChrome";

/** Every public page. The admin (src/app/admin) has its own plain layout. */
export default function SiteLayout({ children }: Readonly<{ children: React.ReactNode }>) {
	return <SiteChrome>{children}</SiteChrome>;
}
