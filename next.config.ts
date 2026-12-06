import type { NextConfig } from "next";

const nextConfig: NextConfig = {
	// Booking lives on the contact page (spec's /book route).
	async redirects() {
		return [{ source: "/book", destination: "/contact#book", permanent: false }];
	},
};

export default nextConfig;

// Enable calling `getCloudflareContext()` in `next dev`.
// See https://opennext.js.org/cloudflare/bindings#local-access-to-bindings.
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";
initOpenNextCloudflareForDev();
