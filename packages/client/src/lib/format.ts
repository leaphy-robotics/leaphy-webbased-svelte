/** "5 minutes ago", "yesterday", "3 days ago" in the user's language. */
export function relativeTime(timestamp: number, locale = "en"): string {
	const language = locale === "ua" ? "uk" : locale;
	const format = new Intl.RelativeTimeFormat(language, { numeric: "auto" });
	// Clamp to the past: saves written a moment ago can be a few ms "ahead".
	const seconds = Math.min(0, Math.round((timestamp - Date.now()) / 1000));

	const units: [Intl.RelativeTimeFormatUnit, number][] = [
		["year", 60 * 60 * 24 * 365],
		["month", 60 * 60 * 24 * 30],
		["week", 60 * 60 * 24 * 7],
		["day", 60 * 60 * 24],
		["hour", 60 * 60],
		["minute", 60],
	];
	for (const [unit, size] of units) {
		if (Math.abs(seconds) >= size) {
			return format.format(Math.round(seconds / size), unit);
		}
	}
	return format.format(0, "minute");
}
