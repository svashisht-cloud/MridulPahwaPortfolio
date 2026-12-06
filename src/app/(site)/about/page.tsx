import type { Metadata } from "next";
import Link from "next/link";
import { getSettings } from "@/lib/data";

export const metadata: Metadata = { title: "About" };

/** Bio from the `about` setting (placeholder until the client writes it). */
export default async function AboutPage() {
	const { about } = await getSettings();
	return (
		<div className="page-column prose-page">
			<h1 className="page-title">{about.heading}</h1>
			{about.body.map((p, i) => (
				<p key={i}>{p}</p>
			))}
			<p>
				<Link href="/contact" className="underline underline-offset-4">
					Get in touch
				</Link>
			</p>
		</div>
	);
}
