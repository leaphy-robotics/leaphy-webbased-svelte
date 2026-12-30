declare module "*.mjs" {
	const create: import("./tools.ts").ToolFactory;
	export default create;
}
