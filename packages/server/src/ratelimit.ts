/** In-memory sliding-window rate limiting. */

export class SlidingWindowLimiter {
	private hits = new Map<string, number[]>();
	private lastSweep = 0;

	private limit: number;
	private windowMs: number;

	constructor(limit: number, windowMs: number) {
		this.limit = limit;
		this.windowMs = windowMs;
	}

	/** Hits for `key` still inside the window (also prunes that key). */
	private live(key: string, now: number): number[] {
		const all = this.hits.get(key);
		if (!all) return [];
		const cutoff = now - this.windowMs;
		const live = all.filter((t) => t > cutoff);
		if (live.length) this.hits.set(key, live);
		else this.hits.delete(key);
		return live;
	}

	allows(key: string, now = Date.now()): boolean {
		return this.live(key, now).length < this.limit;
	}

	record(key: string, now = Date.now()): void {
		const live = this.live(key, now);
		live.push(now);
		this.hits.set(key, live);
		this.sweep(now);
	}

	/** Drop every key whose hits have all expired, at most once per window. */
	sweep(now = Date.now()): void {
		if (now - this.lastSweep < this.windowMs) return;
		this.lastSweep = now;
		for (const key of [...this.hits.keys()]) this.live(key, now);
	}

	get size(): number {
		return this.hits.size;
	}
}

/** Limits per session id and per client IP; a turn must pass both to count. */
export class FairUse {
	private sessions: SlidingWindowLimiter;
	private ips: SlidingWindowLimiter;

	constructor(perSession: number, perIp: number, windowMs: number) {
		this.sessions = new SlidingWindowLimiter(perSession, windowMs);
		this.ips = new SlidingWindowLimiter(perIp, windowMs);
	}

	/** Returns false (and records nothing) when either limit is used up. */
	take(session: string, ip: string, now = Date.now()): boolean {
		if (!this.sessions.allows(session, now) || !this.ips.allows(ip, now)) {
			return false;
		}
		this.sessions.record(session, now);
		this.ips.record(ip, now);
		return true;
	}

	get size(): number {
		return this.sessions.size + this.ips.size;
	}
}
