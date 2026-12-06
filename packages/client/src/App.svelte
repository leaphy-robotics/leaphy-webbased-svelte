<script lang="ts">
import ComponentRenderer from "$components/app/ComponentRenderer.svelte";
import Header from "$components/core/header/Header.svelte";
import Renderer from "$components/core/popups/Renderer.svelte";
import { Toaster } from "$lib/components/ui/sonner/index.js";
import * as Tooltip from "$lib/components/ui/tooltip/index.js";
import AppState from "$state/app.svelte";
</script>

<Tooltip.Provider delayDuration={300}>
	<div class="min-h-screen">
		<Header />
		<main class="contents">
			<ComponentRenderer component={AppState.Screen} />
		</main>
		<Renderer />
	</div>
	<Toaster position="bottom-center" />
</Tooltip.Provider>
