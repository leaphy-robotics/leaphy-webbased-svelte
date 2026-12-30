import { loadTool } from "./browser-tools.ts";
import { fetchAsset } from "./fetch-asset.ts";
import { type Request, RequestHandler, type Result } from "./handler.ts";
import { CompileError } from "./tools.ts";

export type WorkerRequest = { id: number; request: Request };

export type WorkerResponse = { id: number } & (
	| { result: Result }
	| { error: string; isCompileError: boolean }
);

const handler = new RequestHandler(fetchAsset, loadTool);

self.addEventListener(
	"message",
	async ({ data: { id, request } }: MessageEvent<WorkerRequest>) => {
		let response: WorkerResponse;
		try {
			response = { id, result: await handler.handle(request) };
		} catch (error) {
			response = {
				id,
				error: error instanceof Error ? error.message : String(error),
				isCompileError: error instanceof CompileError,
			};
		}
		self.postMessage(response);
	},
);
