/** Reads server-sent events: the model's in the server, the server's in the browser. */

/**
 * Incremental parser for an SSE byte stream already decoded to text. Chunks may
 * be split anywhere (even between "\r" and "\n"). Returns the `data` payload of
 * each complete event.
 */
export class SseParser {
	private buffer = "";
	private data: string[] = [];

	push(chunk: string): string[] {
		this.buffer += chunk;
		const out: string[] = [];
		// A trailing "\r" might be the first half of "\r\n", so leave it pending.
		for (;;) {
			const match = /\r\n|\n|\r(?!$)/.exec(this.buffer);
			if (!match) break;
			const line = this.buffer.slice(0, match.index);
			this.buffer = this.buffer.slice(match.index + match[0].length);
			this.line(line, out);
		}
		return out;
	}

	/** Call when the stream ends: dispatches a final event that lacked its blank line. */
	flush(): string[] {
		const out: string[] = [];
		if (this.buffer) {
			this.line(this.buffer.replace(/\r$/, ""), out);
			this.buffer = "";
		}
		this.line("", out);
		return out;
	}

	private line(line: string, out: string[]): void {
		if (line === "") {
			if (this.data.length) out.push(this.data.join("\n"));
			this.data = [];
		} else if (line.startsWith(":")) {
			// comment / keep-alive
		} else if (line.startsWith("data:")) {
			const value = line.slice(5);
			this.data.push(value.startsWith(" ") ? value.slice(1) : value);
		}
		// other fields (event:, id:, retry:) are not used by the model API
	}
}
