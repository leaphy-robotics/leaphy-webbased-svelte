import type { Runner } from "./arduino-compiler.ts";
import type { Request, Result } from "./handler.ts";
import { CompileError } from "./tools.ts";
import type { WorkerRequest, WorkerResponse } from "./worker.ts";

/** Runs requests in a web worker */
export class WorkerRunner implements Runner {
	private worker?: Worker;
	private lastId = 0;
	private pending = new Map<
		number,
		{ resolve: (result: Result) => void; reject: (error: Error) => void }
	>();

	send(request: Request): Promise<Result> {
		return new Promise((resolve, reject) => {
			const id = ++this.lastId;
			this.pending.set(id, { resolve, reject });
			const message: WorkerRequest = { id, request };
			this.getWorker().postMessage(message);
		});
	}

	stop(message = "The compiler was stopped") {
		this.worker?.terminate();
		this.worker = undefined;
		for (const { reject } of this.pending.values()) reject(new Error(message));
		this.pending.clear();
	}

	private getWorker(): Worker {
		if (this.worker) return this.worker;

		this.worker = new Worker(new URL("./worker.ts", import.meta.url), {
			type: "module",
			name: "compiler",
		});
		this.worker.addEventListener(
			"message",
			({ data }: MessageEvent<WorkerResponse>) => {
				const request = this.pending.get(data.id);
				this.pending.delete(data.id);
				if ("result" in data) return request?.resolve(data.result);

				const { error, isCompileError } = data;
				request?.reject(
					isCompileError ? new CompileError(error) : new Error(error),
				);
			},
		);
		// It could not start or crashed, the next request gets a new one
		this.worker.addEventListener("error", ({ message }) =>
			this.stop(message || "The compiler could not start"),
		);
		return this.worker;
	}
}
