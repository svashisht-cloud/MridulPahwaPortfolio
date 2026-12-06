import Link from "next/link";
import { SiteChrome } from "@/components/SiteChrome";

/** 404 for unknown URLs and for notFound() anywhere, inside the public site's frame. */
export default function NotFound() {
	return (
		<SiteChrome>
			<div className="not-found">
				<h1>Page not found</h1>
				<p>
					<Link href="/">Back to the home page</Link>
				</p>
			</div>
		</SiteChrome>
	);
}
