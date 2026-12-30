import { createCompiler } from "@leaphy-robotics/compiler";
import { objects } from "@leaphy-robotics/compiler-objects";
import { Dependencies } from "@leaphy-robotics/leaphy-blocks";
import AppState from "$state/app.svelte";
import SerialState from "$state/serial.svelte";
import WorkspaceState, { Mode } from "$state/workspace.svelte";

export { CompileError, type Program } from "@leaphy-robotics/compiler";

/** Compiles sketches and libraries in the browser */
export const compiler = createCompiler(objects, {
	getIndex: () => AppState.libraries.getIndex(),
});

/** The connected board, which can be another one than the robot normally has */
export const getBoard = () => SerialState.board ?? WorkspaceState.robot;

/** The libraries that the program can use, like Servo@1.2.2 */
export function getLibraries(): string[] {
	return [
		...(WorkspaceState.Mode === Mode.ADVANCED
			? [Dependencies.LEAPHY_EXTENSIONS]
			: []),
		...AppState.libraries.installed.map(([name, version]) =>
			version === undefined ? name : `${name}@${version}`,
		),
	];
}

/** Loads what a program needs in the background. Uploading is faster then, and keeps working offline. */
export function prepareCompiler(board: string, libraries: string[]) {
	if (!compiler.supports(board)) return;

	compiler
		.prepare({ board, libraries })
		.catch((error) =>
			console.warn("Could not load the compiler ahead of time", error),
		);
}
