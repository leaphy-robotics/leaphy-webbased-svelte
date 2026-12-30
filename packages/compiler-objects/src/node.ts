/** The same objects for Node, to use in tests */
import { fileURLToPath } from "node:url";
import type { Manifest, ObjectSet } from "@leaphy-robotics/compiler";
import manifest from "../assets/manifest.json" with { type: "json" };

export const objects: ObjectSet = {
	manifest: manifest as unknown as Manifest,
	url: (asset) =>
		fileURLToPath(new URL(`../assets/${asset}.bin`, import.meta.url)),
};
