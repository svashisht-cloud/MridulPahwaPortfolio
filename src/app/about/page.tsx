import type { Metadata } from "next";
import Link from "next/link";
import { SITE_NAME } from "@/lib/site-config";

export const metadata: Metadata = { title: "About" };

/** Placeholder until the bio and portrait come from settings (phase 4). */
export default function AboutPage() {
	return (
		<div className="page-column prose-page">
			<h1 className="page-title">About</h1>
			<p>
				{SITE_NAME} is a photographer and filmmaker working across weddings, portraits and commercial projects. This is
				placeholder text: the real bio and portrait will be edited from the admin dashboard.
			</p>
			<p>
				<Link href="/contact" className="underline underline-offset-4">
					Get in touch
				</Link>
			</p>
		</div>
	);
}
