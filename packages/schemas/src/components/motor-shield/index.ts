import schema from "./schema.svg";

/** Plugs into the left side of a Murphy, which connects its inputs */
export default {
	schema,
	mappings: {
		"A+": "connector0pin",
		"A-": "connector1pin",
		"B+": "connector2pin",
		"B-": "connector3pin",
	},
};
