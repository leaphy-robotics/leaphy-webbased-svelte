<script lang="ts">
import {
	faCode,
	faMicrochip,
	faPlug,
	faRobot,
} from "@fortawesome/free-solid-svg-icons";
import { _ } from "svelte-i18n";
import leaphyLogo from "$assets/leaphy-logo-color.svg";
import { type Robot, robotListing, robots } from "$domain/robots";
import { projectDB } from "$domain/storage";
import { Icon } from "$lib/components/ui/icon/index.js";
import AppState, { Screen } from "$state/app.svelte";
import BlocklyState from "$state/blockly.svelte";
import SerialState from "$state/serial.svelte";
import WorkspaceState, { getModeID, Mode } from "$state/workspace.svelte";

function isConnected(robot: Robot) {
	return "board" in robot && SerialState.board?.id === robot.board;
}

async function onselect(type: Robot) {
	if ("robot" in type) {
		const tempSave = await projectDB.tempSaves
			.where("mode")
			.equals(getModeID(type.mode || Mode.BLOCKS))
			.first();

		WorkspaceState.robot =
			SerialState.board || robots[tempSave?.robot] || type.robot;
		WorkspaceState.Mode = type.mode || Mode.BLOCKS;
		WorkspaceState.code =
			(BlocklyState.willRestore && tempSave?.content) || type.defaultProgram;
	} else {
		const tempSave = await projectDB.tempSaves
			.where("mode")
			.equals("BLOCKS")
			.and((save) => save.robot === type.id)
			.first();

		WorkspaceState.robot = type;
		WorkspaceState.Mode = Mode.BLOCKS;
		BlocklyState.restore = JSON.parse(tempSave?.content || null);
	}

	WorkspaceState.saveState = true;
	AppState.Screen = Screen.WORKSPACE;
}
</script>

<div class="flex h-(--full-height) overflow-y-auto">
	<div class="start m-auto flex flex-col items-center px-6">
	<div class="flex flex-col items-center gap-4 text-center">
		<h1>
			<img class="h-[clamp(32px,5vh,48px)] w-auto" src={leaphyLogo} alt="Leaphy EasyBloqs" />
		</h1>
		<p id="start-prompt" class="text-[clamp(17px,1.6vw,23px)] font-medium text-foreground">{$_("START_PROMPT")}</p>
	</div>
	<nav aria-labelledby="start-prompt" class="robot-grid flex flex-col items-center">
		{#each robotListing as row}
			<ul class="flex justify-center">
				{#each row as robot (robot.id)}
					<li>
						<button class="robot-tile group" onclick={() => onselect(robot)}>
							<span class="tile" class:connected={isConnected(robot)}>
								<img src={robot.icon} alt="" />
								{#if isConnected(robot)}
									<span class="absolute top-2 right-2 flex size-6 items-center justify-center rounded-full bg-success text-white">
										<Icon icon={faPlug} class="size-3" label={$_("CONNECTED")} />
									</span>
								{/if}
								<span class="name">{robot.name}</span>
							</span>
						</button>
					</li>
				{/each}
			</ul>
		{/each}
	</nav>
	</div>
</div>

<style>
	/* Spacing from the scale; one step tighter on short screens so everything fits. */
	.start {
		--grid-gap: 24px;
		--start-chrome: 272px; /* padding, logo, prompt and gaps around the three rows */
		gap: 32px;
		padding-block: 40px;
	}
	@media (max-height: 760px) {
		.start {
			--grid-gap: 16px;
			--start-chrome: 200px;
			gap: 24px;
			padding-block: 24px;
		}
	}
	.robot-grid,
	.robot-grid ul {
		gap: var(--grid-gap);
	}
	.robot-tile {
		display: flex;
		/*
		 * As big as the screen allows: three across with room to spare, and three
		 * rows plus the logo, prompt, gaps and padding (--start-chrome) within the height.
		 */
		width: clamp(112px, min(18vw, calc((var(--full-height) - var(--start-chrome)) / 3)), 180px);
		cursor: pointer;
		color: var(--foreground);
		border-radius: 20px;
	}
	.robot-tile:focus-visible {
		outline: none;
	}
	/* One solid object: border and shadow share a tone (tuned in the component lab). */
	.tile {
		--edge: var(--tile-edge);
		--under: var(--tile-edge);
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: flex-end;
		gap: 4px;
		padding: 16px 8px 8px;
		width: 100%;
		aspect-ratio: 1;
		border-radius: 20px;
		background: var(--raised);
		border: 2px solid var(--edge);
		box-shadow: 0 var(--tile-depth) 0 0 var(--under);
		transition:
			transform 150ms ease-out,
			border-color 150ms ease-out,
			box-shadow 150ms ease-out,
			background-color 150ms ease-out;
	}
	.tile img {
		flex: 1;
		min-height: 0;
		max-width: 72%;
		object-fit: contain;
	}
	.robot-tile:hover .tile,
	.robot-tile:focus-visible .tile {
		--edge: var(--primary);
		--under: var(--dominant-press);
		transform: translateY(calc(var(--tile-lift) * -1));
		box-shadow: 0 calc(var(--tile-depth) + var(--tile-lift)) 0 0 var(--under);
	}
	.robot-tile:focus-visible .tile {
		outline: 3px solid var(--ring);
		outline-offset: 3px;
	}
	.robot-tile:active .tile {
		--edge: var(--primary);
		--under: var(--dominant-press);
		background: color-mix(in srgb, var(--dominant) 6%, var(--raised));
		transform: translateY(var(--tile-depth));
		box-shadow: 0 0 0 0 var(--under);
		transition-duration: 60ms;
	}
	.tile.connected {
		--edge: var(--success);
		--under: color-mix(in srgb, var(--success), black 40%);
	}
	.name {
		font-size: clamp(13px, 1vw, 15px);
		font-weight: 600;
		line-height: 1.2;
		text-align: center;
		/* Room for two lines on every card, so icons stay the same size when a name wraps. */
		display: flex;
		align-items: center;
		min-height: 2.4em;
	}
</style>
