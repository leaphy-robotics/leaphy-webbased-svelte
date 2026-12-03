<script lang="ts">
import {
	faCode,
	faMicrochip,
	faPlug,
	faRobot,
} from "@fortawesome/free-solid-svg-icons";
import { _ } from "svelte-i18n";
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
	<nav aria-label={$_("CHOOSE_ROBOT")} class="m-auto flex flex-col items-center gap-[clamp(16px,3vh,32px)] px-6 py-10">
		{#each robotListing as row}
			<ul class="flex justify-center gap-[clamp(16px,2vw,28px)]">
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
							</span>
							<span class="name">{robot.name}</span>
						</button>
					</li>
				{/each}
			</ul>
		{/each}
	</nav>
</div>

<style>
	.robot-tile {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 10px;
		width: clamp(120px, 11vw, 168px);
		cursor: pointer;
		color: var(--foreground);
		border-radius: 20px;
	}
	.robot-tile:focus-visible {
		outline: none;
	}
	.tile {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: center;
		width: 100%;
		aspect-ratio: 1;
		border-radius: 20px;
		background: var(--raised);
		border: 2px solid transparent;
		box-shadow: 0 2px 0 0 var(--line);
		transition:
			transform 150ms ease-out,
			border-color 150ms ease-out,
			box-shadow 150ms ease-out;
	}
	.tile img {
		max-width: 76%;
		max-height: 76%;
		object-fit: contain;
	}
	.robot-tile:hover .tile,
	.robot-tile:focus-visible .tile {
		border-color: var(--primary);
		transform: translateY(-3px);
		box-shadow: 0 5px 0 0 var(--dominant-press);
	}
	.robot-tile:focus-visible .tile {
		box-shadow:
			0 5px 0 0 var(--dominant-press),
			0 0 0 4px color-mix(in srgb, var(--ring) 30%, transparent);
	}
	.robot-tile:active .tile {
		transform: translateY(0);
		box-shadow: 0 0 0 0 var(--dominant-press);
	}
	.tile.connected {
		border-color: var(--success);
	}
	.name {
		font-size: 14px;
		font-weight: 600;
		text-align: center;
		white-space: nowrap;
	}
</style>
