import schema from "./schema.svg";

/** A push button between a pin and ground */
export default {
	schema,
	mappings: {
		Out: "connector0pin",
		GND: "connector1pin",
	},
};
