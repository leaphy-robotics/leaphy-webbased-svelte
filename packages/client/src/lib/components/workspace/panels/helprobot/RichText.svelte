<script lang="ts">
/**
 * The help robot's words: paragraphs, simple lists and **bold**. Written out by
 * hand instead of with a markdown library, so nothing the model writes can turn
 * into HTML.
 */
interface Props {
	text: string;
}
const { text }: Props = $props();

type Block =
	| { kind: "paragraph"; lines: string[] }
	| { kind: "list"; ordered: boolean; items: string[] };

const BULLET = /^\s*(?:[-*•]|(\d+)[.)])\s+(.*)$/;

const blocks = $derived.by(() => {
	const result: Block[] = [];
	for (const line of text.split("\n")) {
		const last = result.at(-1);
		if (!line.trim()) {
			// An empty line ends the paragraph or list
			if (last && !(last.kind === "paragraph" && !last.lines.length))
				result.push({ kind: "paragraph", lines: [] });
			continue;
		}
		const bullet = BULLET.exec(line);
		if (bullet) {
			const ordered = bullet[1] !== undefined;
			if (last?.kind === "list" && last.ordered === ordered)
				last.items.push(bullet[2]);
			else {
				if (last?.kind === "paragraph" && !last.lines.length) result.pop();
				result.push({ kind: "list", ordered, items: [bullet[2]] });
			}
		} else if (last?.kind === "paragraph") {
			last.lines.push(line.replace(/^#+\s*/, ""));
		} else {
			result.push({ kind: "paragraph", lines: [line.replace(/^#+\s*/, "")] });
		}
	}
	return result.filter((block) => block.kind === "list" || block.lines.length);
});

/** Splits a line into plain and bold pieces */
function pieces(line: string) {
	return line
		.split(/(\*\*[^*]+\*\*|`[^`]+`)/g)
		.filter(Boolean)
		.map((piece) =>
			/^\*\*.+\*\*$/.test(piece) || /^`.+`$/.test(piece)
				? { bold: true, text: piece.replace(/^(\*\*|`)|(\*\*|`)$/g, "") }
				: { bold: false, text: piece.replace(/\*\*/g, "") },
		);
}
</script>

{#snippet inline(line: string)}{#each pieces(line) as piece}{#if piece.bold}<strong class="font-semibold">{piece.text}</strong>{:else}{piece.text}{/if}{/each}{/snippet}

<div class="flex flex-col gap-2 [overflow-wrap:anywhere]">
	{#each blocks as block}
		{#if block.kind === "paragraph"}
			<p class="m-0">{#each block.lines as line, index}{#if index}<br />{/if}{@render inline(line)}{/each}</p>
		{:else}
			<svelte:element this={block.ordered ? "ol" : "ul"} class="m-0 flex flex-col gap-1 pl-5 {block.ordered ? 'list-decimal' : 'list-disc'}">
				{#each block.items as item}<li>{@render inline(item)}</li>{/each}
			</svelte:element>
		{/if}
	{/each}
</div>
