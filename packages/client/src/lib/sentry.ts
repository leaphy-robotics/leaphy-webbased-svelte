import * as Sentry from "@sentry/svelte";

/**
 * Nothing a student reads or types may end up in Sentry: many of them are
 * minors, and the chat with the help robot can hold anything. So recordings show
 * the layout only, with every text masked; the help robot isn't recorded at all;
 * and what is left of an error report is stripped of quoted text.
 */

/** Everything the help robot shows. Marked in the components with data-sentry-block. */
const NEVER_RECORD = ["[data-sentry-block]"];

/** Attributes with words in them, which masking would otherwise leave readable */
const TEXT_ATTRIBUTES = ["title", "placeholder", "aria-label", "alt", "value"];

/** Error messages can quote what was being read, such as a line of a chat or a block */
export function withoutQuotes(text: string) {
	return text
		.replace(/"(?:[^"\\]|\\.)*"?|“[^”]*”?|`[^`]*`?/g, '"…"')
		.slice(0, 300);
}

function initSentry() {
	if (!import.meta.env.VITE_SENTRY_DSN) return;

	Sentry.init({
		dsn: import.meta.env.VITE_SENTRY_DSN,
		sendDefaultPii: false,
		// Monaco cancels its own pending clipboard writes on WebKit and doesn't handle the rejection
		ignoreErrors: [/^Canceled: Canceled$/],
		integrations: [
			Sentry.browserTracingIntegration(),
			Sentry.replayIntegration({
				maskAllText: true,
				maskAllInputs: true,
				blockAllMedia: true,
				block: NEVER_RECORD,
				maskAttributes: TEXT_ATTRIBUTES,
			}),
		],
		beforeBreadcrumb(breadcrumb) {
			// Logged values and clicked elements can hold a student's own words
			if (breadcrumb.category === "console") return null;
			if (breadcrumb.category?.startsWith("ui."))
				return { ...breadcrumb, message: undefined, data: undefined };
			return breadcrumb;
		},
		beforeSend(event) {
			for (const exception of event.exception?.values ?? [])
				if (exception.value) exception.value = withoutQuotes(exception.value);
			if (event.message) event.message = withoutQuotes(event.message);
			// Whatever was thrown along with the error, as it was
			event.extra = undefined;
			return event;
		},
		// Performance Monitoring
		tracesSampleRate: Number.parseFloat(
			import.meta.env.VITE_SENTRY_SAMPLE_RATE,
		),
		// Session Replay: only the last moments before an error
		replaysSessionSampleRate: 0.0,
		replaysOnErrorSampleRate: 1.0,
	});
}

export default initSentry;
