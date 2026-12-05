<script lang="ts">
/**
 * Upload popup redesign. The illustration acts out the step, the title says it
 * in words, and the stepper shows what's done and what's next. Copy here is
 * new: the real popup needs translation keys for it before this moves over.
 */
import {
	faArrowRotateRight,
	faCheck,
	faDownload,
	faXmark,
} from "@fortawesome/free-solid-svg-icons";
import { Icon } from "$lib/components/ui/icon/index.js";
import UploadRobot, { type UploadScene } from "./UploadRobot.svelte";

interface Props {
	scene: UploadScene;
	/** Which step failed, when scene is "error" */
	failedStep?: number;
	onretry?: () => void;
	onclose?: () => void;
}
const { scene, failedStep = 3, onretry, onclose }: Props = $props();

const steps = [
	"Connect to your robot",
	"Turn your blocks into robot code",
	"Get the robot ready",
	"Send the program to your robot",
];
const sceneStep: Record<Exclude<UploadScene, "error">, number> = {
	connecting: 0,
	compiling: 1,
	ready: 2,
	uploading: 3,
	done: 4,
};
const active = $derived(scene === "error" ? failedStep : sceneStep[scene]);

const copy: Record<UploadScene, { title: string; hint: string }> = {
	connecting: {
		title: "Connecting to your robot",
		hint: "Pick your robot in the window that pops up.",
	},
	compiling: {
		title: "Turning your blocks into robot code",
		hint: "This happens online and takes a few seconds.",
	},
	ready: {
		title: "Getting your robot ready",
		hint: "Keep the cable plugged in.",
	},
	uploading: {
		title: "Sending your program",
		hint: "Almost there! Keep the cable plugged in.",
	},
	done: {
		title: "Your robot has the new program",
		hint: "Watch it go, or head back and keep building.",
	},
	error: {
		title: "We couldn't reach your robot",
		hint: "Check that the cable is pushed in all the way, then try again. Your program is safe.",
	},
};
const errorCopy = [
	copy.error,
	{
		title: "Your blocks didn't turn into code",
		hint: "Something in the program needs fixing. Check the details below; your blocks are safe.",
	},
	copy.error,
	copy.error,
];
const text = $derived(scene === "error" ? errorCopy[failedStep] : copy[scene]);

function status(i: number) {
	if (i < active) return "done";
	if (i > active) return "pending";
	return scene === "error" ? "failed" : "active";
}
</script>

<div class="upload" class:failed={scene === "error"} class:done={scene === "done"}>
	<div class="upload-stage">
		<UploadRobot {scene} cause={failedStep === 1 ? "code" : "robot"} />
	</div>

	<div class="upload-body">
		<div class="flex flex-col gap-2" role={scene === "error" ? "alert" : "status"}>
			<h2 class="upload-title">{text.title}</h2>
			<p class="text-muted-foreground">{text.hint}</p>
		</div>

		<ol class="steps" aria-label="Upload steps" style="--done: {Math.min(active, steps.length - 1)}">
			{#each steps as label, i}
				{@const s = status(i)}
				<li class="step {s}" aria-current={s === "active" ? "step" : undefined}>
					<span class="dot" aria-hidden="true">
						{#if s === "done"}<Icon icon={faCheck} class="size-3" />
						{:else if s === "failed"}<Icon icon={faXmark} class="size-3" />
						{:else if s === "active"}<span class="pulse"></span>
						{:else}{i + 1}{/if}
					</span>
					<span class="step-label">{label}</span>
					<span class="sr-only">{s === "done" ? "done" : s === "failed" ? "failed" : s === "active" ? "in progress" : ""}</span>
				</li>
			{/each}
		</ol>

		{#if scene === "error"}
			<details class="details">
				<summary>Show technical details</summary>
				<pre>{failedStep === 1
						? "sketch.ino:14:3: error: 'motor' was not declared in this scope"
						: "Failed to execute 'open' on 'SerialPort': Failed to open serial port."}</pre>
			</details>
		{/if}

		{#if scene === "done" || scene === "error"}
			<div class="footer">
				{#if scene === "error"}
					{#if failedStep === 1}<span></span>{:else}
						<button class="text-link"><Icon icon={faDownload} />Windows drivers</button>
					{/if}
					<div class="flex gap-3">
						<button class="key key-outline" onclick={onclose}>Close</button>
						<button class="key key-primary" onclick={onretry}><Icon icon={faArrowRotateRight} />Try again</button>
					</div>
				{:else}
					<span></span>
					<button class="key key-primary" onclick={onclose}>Back to the editor</button>
				{/if}
			</div>
		{/if}
	</div>
</div>

<style>
	.upload {
		width: 480px;
		max-width: 100%;
		overflow: hidden;
		border-radius: var(--dlg-radius, 24px);
		border: var(--dlg-border, 2px) solid var(--line);
		background: var(--raised);
		box-shadow: 0 var(--dlg-depth, 6px) 0 0
			color-mix(in srgb, var(--ink) var(--dlg-neutral, 30%), transparent);
	}
	/* The stage runs edge to edge, so it takes the popup's corners via overflow. */
	.upload-stage {
		padding: 32px 48px 16px;
		background: color-mix(in srgb, var(--dominant) 7%, var(--raised));
		border-bottom: 1px solid var(--line);
		transition: background-color 200ms ease-out;
	}
	.upload.failed .upload-stage {
		background: color-mix(in srgb, var(--danger) 7%, var(--raised));
	}
	.upload-body {
		display: flex;
		flex-direction: column;
		gap: 24px;
		padding: 24px 32px 32px;
	}
	.upload-title {
		font-size: var(--text-lead);
		line-height: 1.15;
	}
	.footer {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px 24px;
	}
	.text-link {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		min-height: 40px;
		font-size: 14px;
		font-weight: 600;
		color: var(--dominant);
		text-decoration: underline;
		text-decoration-color: var(--brand-accent);
		text-decoration-thickness: 2px;
		text-underline-offset: 4px;
		cursor: pointer;
		border-radius: 8px;
		transition: color 150ms ease-out;
	}
	.text-link:hover {
		color: color-mix(in srgb, var(--dominant), black 25%);
		text-decoration-color: currentColor;
	}
	.text-link:focus-visible {
		outline: 3px solid var(--ring);
		outline-offset: 2px;
	}
	.text-link :global(svg) {
		width: 16px;
		height: 16px;
	}

	/* Stepper: dots on a rail that fills as steps finish. */
	.steps {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.steps::before,
	.steps::after {
		content: "";
		position: absolute;
		left: 11px;
		top: 12px;
		width: 2px;
		border-radius: 1px;
	}
	.steps::before {
		bottom: 12px;
		background: var(--line);
	}
	/* Each row is 24px plus a 12px gap. */
	.steps::after {
		height: calc(var(--done) * 36px);
		background: var(--success);
		transition: height 300ms ease-out;
	}
	.step {
		position: relative;
		z-index: 1;
		display: flex;
		align-items: center;
		gap: 12px;
		min-height: 24px;
	}
	.dot {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 24px;
		height: 24px;
		flex-shrink: 0;
		border-radius: 9999px;
		border: 2px solid var(--line);
		background: var(--raised);
		font-size: 12px;
		font-weight: 600;
		color: var(--muted-ink);
		transition:
			background-color 200ms ease-out,
			border-color 200ms ease-out;
	}
	.step.done .dot {
		border-color: var(--success);
		background: var(--success);
		color: #fff;
	}
	.step.active .dot {
		border-color: var(--dominant);
	}
	.step.failed .dot {
		border-color: var(--danger);
		background: var(--danger);
		color: #fff;
	}
	.pulse {
		width: 8px;
		height: 8px;
		border-radius: 9999px;
		background: var(--dominant);
		animation: pulse 1s ease-in-out infinite alternate;
	}
	@keyframes pulse {
		to {
			transform: scale(0.5);
			opacity: 0.6;
		}
	}
	.step-label {
		color: var(--muted-ink);
	}
	.step.done .step-label {
		color: var(--ink);
	}
	.step.active .step-label,
	.step.failed .step-label {
		color: var(--ink);
		font-weight: 600;
	}

	.details summary {
		cursor: pointer;
		font-weight: 600;
		font-size: 13px;
		color: var(--muted-ink);
		border-radius: 8px;
	}
	.details summary:focus-visible {
		outline: 3px solid var(--ring);
		outline-offset: 2px;
	}
	.details pre {
		margin-top: 12px;
		padding: 12px 16px;
		border-radius: 12px;
		background: var(--surface);
		border: 1px solid var(--line);
		font-size: 12px;
		white-space: pre-wrap;
		max-height: 160px;
		overflow: auto;
	}
</style>
