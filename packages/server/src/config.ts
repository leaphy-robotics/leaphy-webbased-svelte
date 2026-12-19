/** Server configuration, read once from environment variables. */

export interface Config {
	apiKey: string | undefined;
	model: string;
	/** How long the model thinks before it answers: low, high or max. High finds the real problem reliably and still starts answering within a few seconds. */
	reasoningEffort: string;
	/** Room for the thinking plus the answer */
	maxTokens: number;
	baseUrl: string;
	port: number;
	allowedOrigins: string[];
	/** True when turns are answered from mock.ts and the model is never called */
	mock: boolean;
	/** Why mock is on, for the startup log */
	mockReason: string | undefined;
	production: boolean;
	rateLimitSession: number;
	rateLimitIp: number;
	rateLimitWindowMs: number;
	/** Pause between mock events so the UI visibly streams */
	mockDelayMs: number;
	/** Abort the upstream model call after this long */
	upstreamTimeoutMs: number;
}

type Env = Record<string, string | undefined>;

function int(value: string | undefined, fallback: number): number {
	const n = Number.parseInt(value ?? "", 10);
	return Number.isFinite(n) && n > 0 ? n : fallback;
}

export function loadConfig(env: Env = process.env): Config {
	const apiKey = env.MISTRAL_API_KEY?.trim() || undefined;
	const production = env.NODE_ENV === "production";

	let mock = false;
	let mockReason: string | undefined;
	if (env.HELP_ROBOT_MOCK === "1") {
		mock = true;
		mockReason = "HELP_ROBOT_MOCK=1";
	} else if (!apiKey && !production) {
		mock = true;
		mockReason = "no MISTRAL_API_KEY set and NODE_ENV is not production";
	}

	const origins = (env.ALLOWED_ORIGINS ?? "http://localhost:5173")
		.split(",")
		.map((o) => o.trim().replace(/\/$/, ""))
		.filter(Boolean);

	return {
		apiKey,
		model: env.HELP_ROBOT_MODEL?.trim() || "zai-glm-5-3",
		reasoningEffort: env.HELP_ROBOT_REASONING?.trim() || "high",
		maxTokens: int(env.HELP_ROBOT_MAX_TOKENS, 6000),
		baseUrl: (
			env.MISTRAL_BASE_URL?.trim() || "https://api.mistral.ai/v1"
		).replace(/\/$/, ""),
		port: int(env.PORT, 8787),
		allowedOrigins: origins,
		mock,
		mockReason,
		production,
		rateLimitSession: int(env.RATE_LIMIT_SESSION, 60),
		rateLimitIp: int(env.RATE_LIMIT_IP, 1500),
		rateLimitWindowMs: int(env.RATE_LIMIT_WINDOW_MS, 5 * 60_000),
		mockDelayMs: 40,
		upstreamTimeoutMs: 60_000,
	};
}
