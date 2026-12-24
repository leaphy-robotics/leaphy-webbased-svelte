import schema from "./schema.svg";

/** The columns of the header above the Nano, from left to right */
const TOP = [
	["VIN"],
	["GND"],
	["RST"],
	["5V"],
	["A7"],
	["A6"],
	["A5", "D19", "19", "SCL"],
	["A4", "D18", "18", "SDA"],
	["A3", "D17", "17"],
	["A2", "D16", "16"],
	["A1", "D15", "15"],
	["A0", "D14", "14"],
	["REF"],
	["3V3"],
	["D13", "13"],
];

/** The columns of the header below the Nano, from left to right */
const BOTTOM = [
	["D0", "0"],
	["D1", "1"],
	["RST2"],
	["GND2"],
	...Array.from({ length: 11 }, (_, index) => [
		`D${index + 2}`,
		`${index + 2}`,
	]),
];

const mappings: Record<string, string> = {};

/** The power row is 5V on this board, it's called 3V3 so parts connect the same way as on a Murphy */
function addHeader(
	columns: string[][],
	connectors: { signal: number; power: number; ground: number },
) {
	columns.forEach((names, column) => {
		for (const name of names) {
			// The signal pins are numbered together with the socket of the Nano
			mappings[name] = `connector${connectors.signal + column * 2}pin`;
			mappings[`${name}.3V3`] = `connector${connectors.power + column}pin`;
			mappings[`${name}.GND`] = `connector${connectors.ground + column}pin`;
		}
	});
}

addHeader(TOP, { signal: 30, power: 15, ground: 0 });
addHeader(BOTTOM, { signal: 61, power: 90, ground: 105 });

/** The shield for a 5V Arduino Nano, without connectors for other boards */
export default { schema, mappings };
