/**
 * Strict hand-written validation of a TurnRequest body. It builds a clean copy,
 * so unknown keys never reach the model. A client can never supply a system
 * message: only user, assistant and tool roles are accepted.
 */
import type {
	AppLabels,
	ChatMessage,
	ExtensionInfo,
	HelpContext,
	Locale,
	Plan,
	ToolCall,
	TurnRequest,
	UploadInfo,
} from "./protocol.ts";
import { TOOL_NAMES } from "./protocol.ts";

export const MAX_BODY_BYTES = 400 * 1024;
export const MAX_MESSAGES = 80;
export const MAX_MESSAGE_CHARS = 20_000;
export const MAX_BIG_CHARS = 120_000;

export type Validated =
	| { ok: true; value: TurnRequest }
	| { ok: false; reason: string };

class Invalid extends Error {}

function fail(reason: string): never {
	throw new Invalid(reason);
}

function isObject(v: unknown): v is Record<string, unknown> {
	return typeof v === "object" && v !== null && !Array.isArray(v);
}

function str(v: unknown, path: string, max: number, min = 0): string {
	if (typeof v !== "string") fail(`${path} must be a string`);
	if (v.length > max) fail(`${path} is too long`);
	if (v.length < min) fail(`${path} is too short`);
	return v;
}

function bool(v: unknown, path: string): boolean {
	if (typeof v !== "boolean") fail(`${path} must be a boolean`);
	return v;
}

function arr(v: unknown, path: string, max: number): unknown[] {
	if (!Array.isArray(v)) fail(`${path} must be an array`);
	if (v.length > max) fail(`${path} has too many entries`);
	return v;
}

function obj(v: unknown, path: string): Record<string, unknown> {
	if (!isObject(v)) fail(`${path} must be an object`);
	return v;
}

function oneOf<T extends string>(
	v: unknown,
	path: string,
	allowed: readonly T[],
): T {
	if (typeof v !== "string" || !(allowed as readonly string[]).includes(v)) {
		fail(`${path} must be one of ${allowed.join(", ")}`);
	}
	return v as T;
}

const toolNames = TOOL_NAMES as readonly string[];

function toolName(v: unknown, path: string): string {
	const name = str(v, path, 64, 1);
	if (!toolNames.includes(name)) fail(`${path} is not a known tool`);
	return name;
}

function toolCall(v: unknown, path: string): ToolCall {
	const o = obj(v, path);
	const args = o.args === undefined ? {} : obj(o.args, `${path}.args`);
	if (JSON.stringify(args).length > MAX_MESSAGE_CHARS) {
		fail(`${path}.args is too large`);
	}
	return {
		id: str(o.id, `${path}.id`, 100, 1),
		name: toolName(o.name, `${path}.name`),
		args,
	};
}

function message(v: unknown, path: string): ChatMessage {
	const o = obj(v, path);
	const role = oneOf(o.role, `${path}.role`, ["user", "assistant", "tool"]);
	const content = str(o.content, `${path}.content`, MAX_MESSAGE_CHARS);
	if (role === "user") return { role, content };
	if (role === "tool") {
		return {
			role,
			content,
			toolCallId: str(o.toolCallId, `${path}.toolCallId`, 100, 1),
			name: toolName(o.name, `${path}.name`),
		};
	}
	if (o.toolCalls === undefined) return { role, content };
	const calls = arr(o.toolCalls, `${path}.toolCalls`, 10).map((c, i) =>
		toolCall(c, `${path}.toolCalls[${i}]`),
	);
	return { role, content, toolCalls: calls };
}

function stringList(
	v: unknown,
	path: string,
	maxEntries: number,
	maxChars: number,
): string[] {
	return arr(v, path, maxEntries).map((s, i) =>
		str(s, `${path}[${i}]`, maxChars),
	);
}

function extension(v: unknown, path: string): ExtensionInfo {
	const o = obj(v, path);
	const info: ExtensionInfo = {
		id: str(o.id, `${path}.id`, 100),
		name: str(o.name, `${path}.name`, 200),
		state: oneOf(o.state, `${path}.state`, [
			"enabled",
			"available",
			"needs_board",
		]),
	};
	if (o.description !== undefined) {
		info.description = str(o.description, `${path}.description`, 500);
	}
	if (o.needsBoard !== undefined) {
		info.needsBoard = str(o.needsBoard, `${path}.needsBoard`, 200);
	}
	return info;
}

function plan(v: unknown, path: string): Plan {
	const o = obj(v, path);
	return {
		title: str(o.title, `${path}.title`, 300),
		steps: arr(o.steps, `${path}.steps`, 50).map((s, i) => {
			const p = `${path}.steps[${i}]`;
			const step = obj(s, p);
			return {
				title: str(step.title, `${p}.title`, 300),
				task: str(step.task, `${p}.task`, 600),
				check: oneOf(step.check, `${p}.check`, ["blocks", "self"]),
				done: bool(step.done, `${p}.done`),
			};
		}),
	};
}

const LABELS = [
	"upload",
	"connect",
	"save",
	"saveAs",
	"projects",
	"open",
	"undo",
	"output",
	"tips",
	"drivers",
	"examples",
	"addExtension",
	"bluetoothConnect",
	"bluetoothOpen",
] as const satisfies (keyof AppLabels)[];

function labels(v: unknown, path: string): AppLabels {
	const o = obj(v, path);
	return Object.fromEntries(
		LABELS.map((key) => [key, str(o[key], `${path}.${key}`, 100)]),
	) as unknown as AppLabels;
}

function upload(v: unknown, path: string): UploadInfo {
	const o = obj(v, path);
	return {
		ok: bool(o.ok, `${path}.ok`),
		current: bool(o.current, `${path}.current`),
		...(o.failedAt === undefined
			? {}
			: {
					failedAt: oneOf<NonNullable<UploadInfo["failedAt"]>>(
						o.failedAt,
						`${path}.failedAt`,
						["connect", "build", "offline", "send"],
					),
				}),
		...(o.log === undefined ? {} : { log: str(o.log, `${path}.log`, 4000) }),
	};
}

function context(v: unknown): HelpContext {
	const o = obj(v, "context");
	const robot = obj(o.robot, "context.robot");
	const ctx: HelpContext = {
		locale: oneOf<Locale>(o.locale, "context.locale", ["en", "nl", "ua"]),
		robot: {
			id: str(robot.id, "context.robot.id", 100),
			name: str(robot.name, "context.robot.name", 200),
		},
		...(o.board === undefined
			? {}
			: { board: str(o.board, "context.board", 200) }),
		connected: bool(o.connected, "context.connected"),
		program: str(o.program, "context.program", MAX_BIG_CHARS),
		variables: stringList(o.variables, "context.variables", 200, 100),
		wiring: str(o.wiring, "context.wiring", 20_000),
		warnings: stringList(o.warnings, "context.warnings", 50, 500),
		catalog: str(o.catalog, "context.catalog", MAX_BIG_CHARS),
		extensions: arr(o.extensions, "context.extensions", 100).map((e, i) =>
			extension(e, `context.extensions[${i}]`),
		),
		animations: arr(o.animations, "context.animations", 100).map((a, i) => {
			const p = `context.animations[${i}]`;
			const anim = obj(a, p);
			return {
				id: str(anim.id, `${p}.id`, 100),
				title: str(anim.title, `${p}.title`, 200),
				parts: stringList(anim.parts, `${p}.parts`, 5, 400),
				folded: bool(anim.folded, `${p}.folded`),
			};
		}),
		labels: labels(o.labels, "context.labels"),
	};
	if (o.programChanges !== undefined) {
		ctx.programChanges = str(
			o.programChanges,
			"context.programChanges",
			20_000,
		);
	}
	if (o.upload !== undefined) ctx.upload = upload(o.upload, "context.upload");
	if (o.plan !== undefined) ctx.plan = plan(o.plan, "context.plan");
	return ctx;
}

export function validateTurnRequest(body: unknown): Validated {
	try {
		const o = obj(body, "body");
		const messages = arr(o.messages, "messages", MAX_MESSAGES).map((m, i) =>
			message(m, `messages[${i}]`),
		);
		const last = messages[messages.length - 1];
		if (!last) fail("messages must not be empty");
		if (last.role === "assistant") {
			fail("the last message must be from the user or a tool");
		}
		return {
			ok: true,
			value: {
				session: str(o.session, "session", 64, 1),
				context: context(o.context),
				messages,
			},
		};
	} catch (e) {
		if (e instanceof Invalid) return { ok: false, reason: e.message };
		throw e;
	}
}
