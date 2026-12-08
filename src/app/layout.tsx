import type { Metadata } from "next";
import { Archivo, JetBrains_Mono, Permanent_Marker, Raleway } from "next/font/google";
import { SITE_NAME, SITE_URL } from "@/lib/site-config";
import { THEME_SCRIPT } from "@/lib/theme";
import "./globals.css";

// Self-hosted at build time by next/font (no runtime request to Google).
const raleway = Raleway({
	variable: "--font-raleway",
	subsets: ["latin"],
	weight: ["300", "400", "500", "700"],
});

// Mono accents: the home marquee, the menu's category links and the header tagline.
const mono = JetBrains_Mono({
	variable: "--font-mono",
	subsets: ["latin"],
	weight: ["500", "700"],
});

// Display: the name in the header, set extra wide (wdth 125) and heavy.
const display = Archivo({
	variable: "--font-display",
	subsets: ["latin"],
	axes: ["wdth"],
});

// Brush: one hand-lettered accent word per home section (BrushText).
const brush = Permanent_Marker({
	variable: "--font-brush",
	subsets: ["latin"],
	weight: "400",
});

export const metadata: Metadata = {
	metadataBase: new URL(SITE_URL),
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
		// suppressHydrationWarning: THEME_SCRIPT sets data-theme before React loads.
		<html lang="en" suppressHydrationWarning>
			<head>
				{/* Runs before paint so a cached page never flashes the wrong theme. */}
				<script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
				<link rel="icon" href="/favicon.svg" type="image/svg+xml"></link>
			</head>
			<body className={`${raleway.variable} ${mono.variable} ${display.variable} ${brush.variable} antialiased`}>{children}</body>
		</html>
	);
}
