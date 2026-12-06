/**
 * The clock behind a sensor animation: a looping timeline that the drawing is
 * derived from, so it can be paused and shown as a still frame.
 */
interface LoopOptions {
	/** Length of a cycle in ms; cycles may differ (a nearer wall is a shorter trip). */
	duration: (cycle: number) => number;
	/** The moment to show while paused before the first play: the finished measurement. */
	still: number;
	playing: () => boolean;
}

export class Loop {
	cycle = $state(0);
	t = $state(0);

	constructor({ duration, still, playing }: LoopOptions) {
		if (!playing()) this.t = still;

		$effect(() => {
			if (!playing()) return;

			let last = performance.now();
			let frame: number;
			const tick = (now: number) => {
				// A background tab pauses frames; don't jump ahead when it returns.
				let t = this.t + Math.min(now - last, 100);
				last = now;

				const length = duration(this.cycle);
				if (t >= length) {
					t -= length;
					this.cycle++;
				}
				this.t = t;

				frame = requestAnimationFrame(tick);
			};
			frame = requestAnimationFrame(tick);

			return () => cancelAnimationFrame(frame);
		});
	}
}

export const clamp = (value: number) => Math.min(1, Math.max(0, value));
export const ease = (value: number) => {
	const k = clamp(value);
	return k * k * (3 - 2 * k);
};

/** Which part of a timeline `t` falls in, given the length of each part, and how far through it. */
export function partAt(t: number, parts: number[]) {
	let index = 0;
	let elapsed = t;
	while (index < parts.length - 1 && elapsed >= parts[index]) {
		elapsed -= parts[index];
		index++;
	}
	return { index, elapsed, progress: clamp(elapsed / parts[index]) };
}

export const sum = (parts: number[]) => parts.reduce((a, b) => a + b, 0);

export const lerp = (from: number, to: number, k: number) =>
	from + (to - from) * k;

/** Drawn at 0,0: a tick for yes and a cross for no. */
export const TICK = "M-6 0 l4 5 l8 -10";
export const CROSS = "M-5 -5 l10 10 M5 -5 l-10 10";
