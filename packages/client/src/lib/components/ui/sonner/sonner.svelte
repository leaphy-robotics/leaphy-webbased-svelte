<script lang="ts">
import {
	faCircleCheck,
	faCircleInfo,
	faCircleXmark,
	faSpinner,
	faTriangleExclamation,
} from "@fortawesome/free-solid-svg-icons";
import {
	Toaster as Sonner,
	type ToasterProps as SonnerProps,
} from "svelte-sonner";
import { Icon } from "$lib/components/ui/icon/index.js";
import AppState from "$state/app.svelte";

let { ...restProps }: SonnerProps = $props();
</script>

<Sonner
	theme={AppState.theme}
	class="toaster group"
	style="--normal-bg: var(--color-popover); --normal-text: var(--color-popover-foreground); --normal-border: var(--color-border);"
	toastOptions={{
		classes: {
			toast: "cn-toast font-sans! rounded-2xl! border-line! text-[15px]! gap-3! px-5! py-4! shadow-modal!",
			title: "font-semibold!",
			description: "text-muted-foreground! text-[13px]!",
		},
	}}
	{...restProps}
>
	{#snippet loadingIcon()}
		<Icon icon={faSpinner} class="size-4 animate-spin" />
	{/snippet}
	{#snippet successIcon()}
		<Icon icon={faCircleCheck} class="size-4" />
	{/snippet}
	{#snippet errorIcon()}
		<Icon icon={faCircleXmark} class="size-4" />
	{/snippet}
	{#snippet infoIcon()}
		<Icon icon={faCircleInfo} class="size-4" />
	{/snippet}
	{#snippet warningIcon()}
		<Icon icon={faTriangleExclamation} class="size-4" />
	{/snippet}
</Sonner>
