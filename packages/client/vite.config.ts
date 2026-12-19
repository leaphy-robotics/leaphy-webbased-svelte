import path from "node:path";
import { sentryVitePlugin } from "@sentry/vite-plugin";
import { svelte, vitePreprocess } from "@sveltejs/vite-plugin-svelte";
import tailwindcss from "@tailwindcss/vite";
import type { PreprocessorGroup } from "svelte/compiler";
import { defineConfig } from "vite";
import topLevelAwait from "vite-plugin-top-level-await";

/**
 * Our components use TypeScript that Svelte can't strip by itself (parameter
 * properties), so their scripts are transpiled. Library components (bits-ui for
 * shadcn-svelte) must be left alone: the transpile drops imports that are only
 * used in markup, which leaves components like FloatingLayer undefined.
 */
function appScriptsOnly(preprocessor: PreprocessorGroup): PreprocessorGroup {
	return {
		...preprocessor,
		script: (options) =>
			options.filename?.includes("node_modules")
				? undefined
				: preprocessor.script?.(options),
	};
}

// https://vitejs.dev/config/
export default defineConfig({
	plugins: [
		tailwindcss(),
		svelte({
			preprocess: appScriptsOnly(vitePreprocess({ script: true })),
		}),
		topLevelAwait(),
		// Upload source maps to Sentry
		sentryVitePlugin({
			url: "https://leaphyeasybloqs.com:8443",
			project: "leaphy-webbased-svelte",
			org: "leaphy",
			authToken: process.env.SENTRY_AUTH_TOKEN,
		}),
	],
	resolve: {
		alias: {
			$lib: path.resolve(__dirname, "./src/lib"),
			$components: path.resolve(__dirname, "./src/lib/components"),
			$assets: path.resolve(__dirname, "./src/assets"),
			$domain: path.resolve(__dirname, "./src/lib/domain"),
			$state: path.resolve(__dirname, "./src/lib/state"),
			$education: path.resolve(__dirname, "./src/lib/education"),
		},
	},
	server: {
		proxy: {
			"/help-api": {
				// The help robot server (pnpm dev:server). Point it elsewhere to run a second one.
				target: process.env.HELP_ROBOT_PROXY ?? "http://localhost:8787",
				changeOrigin: true,
				rewrite: (path) => path.replace(/^\/help-api/, ""),
			},
		},
		headers: {
			"Cross-Origin-Embedder-Policy": "require-corp",
			"Cross-Origin-Opener-Policy": "same-origin",
		},
	},
	build: {
		sourcemap: true,
		target: "esnext",
	},
});
