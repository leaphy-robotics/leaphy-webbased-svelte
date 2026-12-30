/** What the compiler needs for our boards and libraries, for browsers */
import type { Manifest, ObjectSet } from "@leaphy-robotics/compiler";
import manifest from "../assets/manifest.json";

const URLS = import.meta.glob<string>("../assets/**/*.bin", {
	eager: true,
	query: "?url",
	import: "default",
});

export const objects: ObjectSet = {
	manifest: manifest as unknown as Manifest,
	// Workers can't use relative URLs of the page
	url: (asset) => new URL(URLS[`../assets/${asset}.bin`], location.href).href,
};
