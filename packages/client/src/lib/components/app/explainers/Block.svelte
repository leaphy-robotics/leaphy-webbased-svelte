<svelte:options namespace="svg" />

<script lang="ts">
/** A real Blockly block outline at a place in a drawing. Half size by default: a plain block is then 98 by 24. */
import { shapes } from "./blockShapes";

interface Props {
	shape: keyof typeof shapes;
	x: number;
	y: number;
	scale?: number;
	/** The block being explained is filled in the brand colour, the blocks around it are white. */
	explained?: boolean;
}
const { shape, x, y, scale = 0.5, explained = false }: Props = $props();
</script>

<path
	d={shapes[shape]}
	transform="translate({x} {y}) scale({scale})"
	class="block-shape"
	class:explained
/>
