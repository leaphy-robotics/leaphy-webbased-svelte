<script lang="ts" module>
export type StatusKind = "info" | "loading" | "success" | "warning" | "error";
</script>

<script lang="ts">
import {
	faCircleCheck,
	faCircleExclamation,
	faCircleInfo,
	faTriangleExclamation,
} from "@fortawesome/free-solid-svg-icons";
import type { Snippet } from "svelte";
import { faSpinner } from "@fortawesome/free-solid-svg-icons";
import { Icon } from "$lib/components/ui/icon/index.js";


interface Props {
	kind: StatusKind;
	title: string;
	message?: string;
	compact?: boolean;
	actions?: Snippet;
}
const { kind, title, message, compact = false, actions }: Props = $props();

// Tinted surfaces with a coloured icon: status never outshouts the primary colour.
const kindClasses: Record<StatusKind, string> = {
	info: "border-[color-mix(in_srgb,var(--dominant)_25%,var(--bg))] bg-[color-mix(in_srgb,var(--dominant)_7%,var(--raised))] [--status:var(--dominant)]",
	loading: "border-[color-mix(in_srgb,var(--dominant)_25%,var(--bg))] bg-[color-mix(in_srgb,var(--dominant)_7%,var(--raised))] [--status:var(--dominant)]",
	success: "border-[color-mix(in_srgb,var(--success)_30%,var(--bg))] bg-[color-mix(in_srgb,var(--success)_8%,var(--raised))] [--status:var(--success)]",
	warning: "border-[color-mix(in_srgb,var(--warning)_35%,var(--bg))] bg-warning-surface [--status:var(--warning)]",
	error: "border-[color-mix(in_srgb,var(--danger)_30%,var(--bg))] bg-[color-mix(in_srgb,var(--danger)_8%,var(--raised))] [--status:var(--danger)]",
};

const icons = {
	info: faCircleInfo,
	success: faCircleCheck,
	warning: faTriangleExclamation,
	error: faCircleExclamation,
};
</script>

<div
	class="flex items-center justify-between gap-4 border text-left text-foreground {kindClasses[kind]} {compact ? 'rounded-xl px-3 py-2 text-[13px]' : 'rounded-2xl px-4 py-3'}"
	role={kind === "error" ? "alert" : "status"}
	aria-live={kind === "error" ? "assertive" : "polite"}
>
	<div class="flex min-w-0 items-center gap-3">
		<span class="shrink-0 text-(--status)">
			{#if kind === "loading"}
				<Icon icon={faSpinner} class="animate-spin {compact ? 'size-4' : 'size-5'}" />
			{:else}
				<Icon icon={icons[kind]} class={compact ? 'size-4' : 'size-5'} />
			{/if}
		</span>
		<div class="flex min-w-0 flex-col gap-0.5">
			<div class="font-semibold">{title}</div>
			{#if message}<div class="text-[13px] text-muted-foreground">{message}</div>{/if}
		</div>
	</div>
	{#if actions}
		<div class="flex shrink-0 gap-2">{@render actions()}</div>
	{/if}
</div>
