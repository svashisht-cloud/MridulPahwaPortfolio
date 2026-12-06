import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
	...nextVitals,
	...nextTs,
	{
		rules: {
			// We use plain <img> on purpose: next/image would request many widths
			// and burn the Cloudflare free resize quota. See CLAUDE.md.
			"@next/next/no-img-element": "off",
		},
	},
	globalIgnores([
		".next/**",
		".open-next/**",
		".wrangler/**",
		"out/**",
		"build/**",
		"next-env.d.ts",
		"cloudflare-env.d.ts",
	]),
]);
