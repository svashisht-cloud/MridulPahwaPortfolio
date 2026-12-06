import type { Metadata } from "next";
import { Raleway } from "next/font/google";
import { BackToTop } from "@/components/BackToTop";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { SmoothScroll } from "@/components/SmoothScroll";
import { getSearchIndex } from "@/lib/projects";
import { SITE_NAME } from "@/lib/site-config";
import "./globals.css";

// Self-hosted at build time by next/font (no runtime request to Google).
const raleway = Raleway({
	variable: "--font-raleway",
	subsets: ["latin"],
	weight: ["300", "400", "500", "700"],
});

export const metadata: Metadata = {
	title: { default: `${SITE_NAME}: Photography & Film`, template: `%s | ${SITE_NAME}` },
	description: "Photography and videography portfolio.",
};

export default function RootLayout({
	children,
}: Readonly<{
	children: React.ReactNode;
}>) {
	return (
		<html lang="en">
			<head>
				<link rel="icon" href="/favicon.svg" type="image/svg+xml"></link>
			</head>
			<body className={`${raleway.variable} antialiased`}>
				<SmoothScroll>
					<a href="#main" className="skip-link">
						Skip to content
					</a>
					<SiteHeader searchIndex={getSearchIndex()} />
					<main id="main">{children}</main>
					<SiteFooter />
					<BackToTop />
				</SmoothScroll>
			</body>
		</html>
	);
}
