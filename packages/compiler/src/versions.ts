export const compareVersions = (a: string, b: string) =>
	a.localeCompare(b, undefined, { numeric: true });

function satisfiesOne(version: string, constraint: string): boolean {
	const [, operator, wanted] = constraint.match(/^([<>=^~]*)\s*(.*)$/) ?? [];
	const order = compareVersions(version, wanted);
	switch (operator) {
		case ">=":
			return order >= 0;
		case ">":
			return order > 0;
		case "<=":
			return order <= 0;
		case "<":
			return order < 0;
		case "^":
			return order >= 0 && version.split(".")[0] === wanted.split(".")[0];
		default:
			// 2.5 is any 2.5.x
			return `${version}.`.startsWith(`${wanted}.`);
	}
}

/** Whether a version is allowed by something like 2.5, or ">=1.2.0 && <2.0.0" */
export function satisfies(version: string, constraint?: string): boolean {
	if (!constraint) return true;
	return constraint
		.replace(/[()]/g, " ")
		.split(/&&|\s+(?=[<>=^~])/)
		.map((part) => part.trim())
		.filter(Boolean)
		.every((part) => satisfiesOne(version, part));
}
