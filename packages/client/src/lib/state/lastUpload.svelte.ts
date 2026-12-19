import WorkspaceState from "$state/workspace.svelte";

/** Where an upload went wrong, from choosing the robot to sending the program */
export type UploadFailure = "connect" | "build" | "offline" | "send";

interface UploadResult {
	ok: boolean;
	failedAt?: UploadFailure;
	/** What the student saw go wrong, with the last lines of the upload log */
	log?: string;
	/** The program as it was when it was uploaded */
	code: string;
}

const FAILURES: Record<string, UploadFailure> = {
	NO_DEVICE_SELECTED: "connect",
	COMPILATION_FAILED: "build",
	COMPILATION_OFFLINE: "offline",
};
/** Enough for the error itself; build errors can run to pages */
const MAX_LOG = 1500;

/** How the last upload went, so the help robot can help with it. Kept for as long as the page is open. */
class LastUploadState {
	last = $state<UploadResult>();
	private logStart = 0;

	/** Where in the upload log this attempt begins */
	start() {
		this.logStart = WorkspaceState.uploadLog.length;
	}

	succeeded() {
		this.last = { ok: true, code: WorkspaceState.code };
	}

	failed(state: string, error: unknown) {
		const lines = WorkspaceState.uploadLog.slice(this.logStart).slice(-12);
		const message =
			error instanceof Error ? error.message : String(error ?? "");
		this.last = {
			ok: false,
			failedAt: FAILURES[state] ?? "send",
			// The start of a message says what went wrong, the end of a log does
			log: [message.slice(0, MAX_LOG), lines.join("\n").slice(-MAX_LOG)]
				.filter(Boolean)
				.join("\n"),
			code: WorkspaceState.code,
		};
	}

	/** Whether the program is still the one of the last upload */
	get current() {
		return this.last?.code === WorkspaceState.code;
	}
}

export default new LastUploadState();
