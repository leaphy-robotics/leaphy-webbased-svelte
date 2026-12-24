<script lang="ts">
import {
	faBook,
	faBug,
	faList,
	faProjectDiagram,
} from "@fortawesome/free-solid-svg-icons";
import { getContext } from "svelte";
import { _ } from "svelte-i18n";
import Debugger from "$components/core/popups/popups/debugger/Debugger.svelte";
import { inFilter } from "$domain/robots";
import robotsGroups from "$domain/robots.groups";
import { Button } from "$lib/components/ui/button/index.js";
import { Icon } from "$lib/components/ui/icon/index.js";
import PopupsState, { type PopupState } from "$state/popup.svelte";
import WorkspaceState from "$state/workspace.svelte";
import Windowed from "../../Windowed.svelte";
import Tutorials from "../tutorials/Tutorials.svelte";
import Circuit from "./Circuit.svelte";
import Container from "./Container.svelte";
import Videos from "./Videos.svelte";

let popupState = getContext<PopupState>("state");
const hasDebugger = $derived(
	inFilter(WorkspaceState.robot, robotsGroups.DEBUGGER),
);

function openTutorials() {
	PopupsState.open({
		component: Tutorials,
		data: {},
		allowInteraction: true,
		allowOverflow: true,
		position: {
			x: window.innerWidth / 2 - 320,
			y: window.innerHeight / 2 - 210,
		},
	});
	popupState.close();
}

function openDebugger() {
	PopupsState.open({ component: Debugger, data: {}, allowInteraction: true });
	popupState.close();
}
</script>

<Windowed title={$_("HELP_TOOLS")}>
	<div class="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-4 bg-surface p-4 w-[92vw] max-w-[1000px]">
		<Container title={$_("CIRCUIT")} icon={faProjectDiagram}>
			<Circuit />
		</Container>
		<div class="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 {hasDebugger ? 'grid-rows-[auto_1fr]' : ''}">
			{#if hasDebugger}
				<Container title={$_("DEBUGGER")} icon={faBug}>
					<p class="text-[13px] text-muted-foreground">{$_("DEBUGGER_DESCRIPTION")}</p>
					<Button variant="outline" class="self-start" onclick={openDebugger}><Icon icon={faBug} />{$_("DEBUG")}</Button>
				</Container>
			{/if}
			<Container title={$_("TUTORIALS")} icon={faBook}>
				<p class="text-[13px] text-muted-foreground">{$_("TUTORIALS_DESCRIPTION")}</p>
				<Videos stacked={!hasDebugger} />
				<Button variant="outline" class="self-start" onclick={openTutorials}><Icon icon={faList} />{$_("SEE_ALL")}</Button>
			</Container>
		</div>
	</div>
</Windowed>
