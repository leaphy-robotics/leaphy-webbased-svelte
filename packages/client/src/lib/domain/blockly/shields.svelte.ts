import { arduino } from "@leaphy-robotics/leaphy-blocks";
import type { Shields } from "@leaphy-robotics/schemas";
import * as Blockly from "blockly";
import type { ISerializer } from "blockly/core/interfaces/i_serializer";
import BlocklyState from "$state/blockly.svelte";

const NONE: Shields = { i2c: false, motors: false };

/** Tells everything that follows the project (the circuit, saving, embeds) to look again */
class ShieldsChange extends Blockly.Events.Abstract {
	isBlank = false;
	type = "shields_change";
}

/**
 * The shields the user added to the circuit of a loose Nano, on top of the ones
 * the blocks need. Saved with the project.
 */
class ShieldsSerializer implements ISerializer {
	private chosen = $state<Shields>(NONE);

	priority = 100;

	get current() {
		return this.chosen;
	}

	private set(shields: Shields) {
		this.chosen = shields;
		arduino.shields = shields;
	}

	toggle(shield: keyof Shields, shown: boolean) {
		this.set({ ...this.chosen, [shield]: shown });
		// Straight to the listeners: there is nothing in the workspace to undo
		BlocklyState.workspace?.fireChangeListener(new ShieldsChange());
	}

	save(): object | null {
		const { i2c, motors } = this.chosen;
		return i2c || motors ? { i2c, motors } : null;
	}

	load(state: object): void {
		this.set(readShields(state));
	}

	clear(): void {
		this.set(NONE);
	}
}

/** The shields in a saved project */
export function readShields(state: unknown): Shields {
	const { i2c, motors } = (state ?? {}) as Partial<Shields>;
	return { i2c: i2c === true, motors: motors === true };
}

export default new ShieldsSerializer();
