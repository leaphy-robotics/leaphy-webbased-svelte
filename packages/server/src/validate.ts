/**
 * Strict validation of a TurnRequest body. It builds a clean copy, so unknown
 * keys never reach the model. A client can never supply a system message: only
 * user, assistant and tool roles are accepted.
 */
import { z } from "zod";
import type { TurnRequest } from "./protocol.ts";
import { TOOL_NAMES } from "./protocol.ts";

export const MAX_BODY_BYTES = 400 * 1024;
const MAX_MESSAGES = 80;
const MAX_MESSAGE_CHARS = 20_000;
const MAX_BIG_CHARS = 120_000;

const text = (max: number) => z.string().max(max);
const texts = (maxEntries: number, maxChars: number) =>
	z.array(text(maxChars)).max(maxEntries);
const id = text(100).min(1);
const toolName = z.enum(TOOL_NAMES);
const content = text(MAX_MESSAGE_CHARS);
const label = text(100);

const toolCall = z.object({
	id,
	name: toolName,
	args: z
		.record(z.string(), z.unknown())
		.default({})
		.refine((args) => JSON.stringify(args).length <= MAX_MESSAGE_CHARS),
});

const message = z.discriminatedUnion("role", [
	z.object({ role: z.literal("user"), content }),
	z.object({
		role: z.literal("assistant"),
		content,
		toolCalls: z.array(toolCall).max(10).optional(),
	}),
	z.object({
		role: z.literal("tool"),
		content,
		toolCallId: id,
		name: toolName,
	}),
]);

const context = z.object({
	locale: z.enum(["en", "nl", "ua"]),
	robot: z.object({ id: text(100), name: text(200) }),
	board: text(200).optional(),
	connected: z.boolean(),
	program: text(MAX_BIG_CHARS),
	programChanges: text(20_000).optional(),
	variables: texts(200, 100),
	wiring: text(20_000),
	warnings: texts(50, 500),
	catalog: text(MAX_BIG_CHARS),
	extensions: z
		.array(
			z.object({
				id: text(100),
				name: text(200),
				description: text(500).optional(),
				state: z.enum(["enabled", "available", "needs_board"]),
				needsBoard: text(200).optional(),
			}),
		)
		.max(100),
	animations: z
		.array(
			z.object({
				id: text(100),
				title: text(200),
				parts: texts(5, 400),
				folded: z.boolean(),
			}),
		)
		.max(100),
	labels: z.object({
		upload: label,
		connect: label,
		save: label,
		saveAs: label,
		projects: label,
		open: label,
		undo: label,
		output: label,
		tips: label,
		drivers: label,
		examples: label,
		addExtension: label,
		bluetoothConnect: label,
		bluetoothOpen: label,
	}),
	upload: z
		.object({
			ok: z.boolean(),
			current: z.boolean(),
			failedAt: z.enum(["connect", "build", "offline", "send"]).optional(),
			log: text(4000).optional(),
		})
		.optional(),
	plan: z
		.object({
			title: text(300),
			steps: z
				.array(
					z.object({
						title: text(300),
						task: text(600),
						check: z.enum(["blocks", "self"]),
						done: z.boolean(),
					}),
				)
				.max(50),
		})
		.optional(),
});

const turnRequest: z.ZodType<TurnRequest> = z.object({
	session: text(64).min(1),
	context,
	messages: z
		.array(message)
		.min(1)
		.max(MAX_MESSAGES)
		// The last one is what the model answers
		.refine((messages) => messages.at(-1)?.role !== "assistant"),
});

export type Validated = { ok: true; value: TurnRequest } | { ok: false };

export function validateTurnRequest(body: unknown): Validated {
	const result = turnRequest.safeParse(body);
	return result.success ? { ok: true, value: result.data } : { ok: false };
}
