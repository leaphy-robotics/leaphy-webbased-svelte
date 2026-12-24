<script lang="ts">
import { onMount } from "svelte";
import { _ } from "svelte-i18n";
import { motorSpeeds } from "$domain/motors";
import SerialState from "$state/serial.svelte.js";

let date = $state(Date.now());
onMount(() => {
	setInterval(() => {
		date = Date.now();
	}, 1);
});

// Whole numbers (pins, gestures, distances in mm) without decimals, measurements with two
function format(value: number) {
	return Number.isInteger(value) ? `${value}` : value.toFixed(2);
}

function motorState(left: number, right: number) {
	if (left === 0 && right === 0) return "Stationary";
	if (left === right) return left > 0 ? "Forward" : "Backward";
	if (left === -right) return left > right ? "Right" : "Left";
	if (left > right) return "Curving right";
	return "Curving left";
}
</script>

{#if SerialState.log.debugger.debuggers?.length}
	<!-- As many columns of at least 200px as fit; shrink-0 keeps long lists scrollable from the top -->
	<div class="grid shrink-0 grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-3 p-3 content-center min-h-full w-full">
		{#each SerialState.log.debugger.debuggers as sensor}
			<div class="flex w-full min-w-0 flex-col gap-2 rounded-xl border border-line bg-surface p-3">
				<div class="flex justify-between items-start gap-2 text-[15px] font-semibold">
					<div class="min-w-0">{sensor.type.name}</div>
					<div class="pulse shrink-0" style:opacity={`${Math.max(sensor.lastSignal - date + 1000, 0)}%`}></div>
				</div>
				<div class="flex flex-1 items-end gap-2">
					{#if sensor.lastSignal === 0}
						<!-- Nothing from this one since the program started: no number is better than an old one -->
						<div class="text-[13px] text-muted-foreground">{$_("DEBUGGER_VALUE_WAITING")}</div>
					{:else if sensor.type.type === "basic"}
						<div class="value">{format(sensor.values[0] ?? 0)}{#if sensor.type.unit}<span class="unit">{sensor.type.unit}</span>{/if}</div>
					{:else if sensor.type.type === "rgb"}
						{#if sensor.values.every((value) => value !== null)}
							<div class="rgb w-4 h-4 rounded-full scale-150 mr-2" style:--color={`rgb(${sensor.values.join(', ')})`}></div>
						{/if}
						<div class="value">{sensor.values.map((value) => value === null ? "–" : format(value)).join(', ')}</div>
					{/if}
					{#if sensor.lastSignal !== 0 && sensor.type.type === "servo"}
						<div class="servo" style:--angle={`${sensor.values[0]}deg`}>
							<div class="servo-pointer"></div>
						</div>
						<div class="value">{sensor.values[0]}°</div>
					{/if}
					{#if sensor.lastSignal !== 0 && sensor.type.type === "motors"}
						{@const { left, right } = motorSpeeds(sensor)}
						<div class="flex flex-wrap gap-1 text-[13px]">
							<div class="rounded-lg bg-surface-strong px-2 py-1">L: {left}%</div>
							<div class="rounded-lg bg-surface-strong px-2 py-1">R: {right}%</div>
							<div class="rounded-lg bg-surface-strong px-2 py-1">{motorState(left, right)}</div>
						</div>
					{/if}
				</div>
			</div>
		{/each}
	</div>
{/if}

<style>
	@property --color {
		syntax: '<color>';
		inherits: false;
		initial-value: black;
	}

	/* The number is what the student reads, so it's the biggest thing on the card */
	.value {
		font-size: 20px;
		font-weight: 600;
		line-height: 1.2;
		font-variant-numeric: tabular-nums;
	}

	.unit {
		margin-left: 4px;
		font-size: 13px;
		color: var(--muted-foreground);
	}

	.pulse {
		background: radial-gradient(circle, var(--info) 8%, transparent 100%);
		width: 16px;
		height: 16px;
		border-radius: 100%;
		animation: pulse 2s infinite;
		transition: .3s ease;
	}

	.rgb {
		--color: black;
		background: radial-gradient(circle, var(--color) 8%, transparent 100%);
		transition: --color .3s ease;
	}

	.servo {
		--angle: 0deg;
		--size: 24px;
		width: var(--size);
		height: var(--size);
		position: relative;
		display: inline-block;
	}

	.servo::before {
		content: '';
		position: absolute;
		inset: 0;
		border: 3px solid var(--line);
		border-radius: 50%;
	}

	.servo::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: 50%;
		background: conic-gradient(var(--brand-accent) 0deg, var(--brand-accent) var(--angle), transparent var(--angle));
		mask: radial-gradient(circle, transparent calc(var(--size) / 2 - 4px), black calc(var(--size) / 2 - 4px));
		transition: background 0.3s ease-out;
	}

	.servo-pointer {
		position: absolute;
		top: 50%;
		left: 50%;
		width: 50%;
		height: 4px;
		background: var(--foreground);
		transform-origin: left center;
		transform: translateY(-50%) rotate(calc(var(--angle) - 90deg));
		border-radius: 0 5px 5px 0;
		z-index: 10;
		transition: transform 0.3s ease-out;
	}

	.servo-pointer::after {
		content: '';
		position: absolute;
		left: 0;
		top: 50%;
		transform: translate(-50%, -50%);
		width: 8px;
		height: 8px;
		background: var(--foreground);
		border-radius: 50%;
	}

	@keyframes pulse {
		0% { transform: scale(1); }
		50% { transform: scale(1.3); }
		100% { transform: scale(1); }
	}
</style>
