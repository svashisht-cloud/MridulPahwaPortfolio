import type { Metadata } from "next";
import { Raleway } from "next/font/google";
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

/** Shared by the public site ((site)/layout.tsx) and the admin (admin/layout.tsx). */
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
			<body className={`${raleway.variable} antialiased`}>{children}</body>
		</html>
	);
}
