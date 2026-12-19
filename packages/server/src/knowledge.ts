/**
 * What anyone writing blocks or wiring for EasyBloqs has to know: the
 * pseudocode, the parts that can be drawn, notes per robot and how numbers
 * behave. The help robot's prompt and the guide the editor gives an embedding
 * page (packages/client/src/lib/domain/embed) are both built from it. No
 * imports, so the client can use it as it is.
 */

/** The pseudocode rules that hold for every reader and writer. */
export const PSEUDOCODE_SYNTAX = `- A block is its type with named arguments: type(NAME=value, NAME=value). The names and allowed values are in the list of available blocks.
- A value can be: another block, a number (10), text ("hello"), true or false, $name to read a variable, or a setting such as LT or A0 for the block's own menus.
- Blocks that hold other blocks list them in named braces after the arguments: controls_if(IF0=…) DO0 { … } ELSE { … }. All arguments come first, then all braces: controls_if(IF0=…, IF1=…) DO0 { … } DO1 { … } ELSE { … } is one block with an else-if. A separate if starts again with IF0 and DO0.
- Blocks under each other go on separate lines. A blank line starts a separate stack.`;

/** How a wiring diagram is written, with the parts and connectors that can be drawn. */
export const CIRCUIT_SYNTAX = `- "part NAME is KIND" declares a part; NAME is yours to choose (letters, digits, dashes). The main board is always there as "board" and the I2C add-on as "i2c-addon".
- "cable A:PORT <-> B:PORT, A:PORT <-> B:PORT, …" is one plug: every wire of that plug on one line.
Kinds and their connectors:
- ultrasonic: VCC, TRIG, ECHO, GND
- line-sensor (draws any digital sensor): GND, 3V3, Out
- light-sensor (draws any analog sensor): Out, VCC, GND
- led (anything switched by one digital pin): VCC, GND
- rgb-flitz (the RGB led): R, G, B, GND
- servo: pulse, vcc, gnd
- tof, temperature, gas, gesture-light (I2C parts): SDA, SCL, VCC, GND
Connectors on the board: D2 to D13 and A0 to A7. A three-wire plug uses the pin with its own power pins next to it, written D7, D7.3V3 and D7.GND (never a separate ground somewhere else). A part with one wire per pin, like the RGB led, uses the pins themselves: D11, D10, D9, D8.
Connectors on the i2c-addon: TRIG, ECHO, VCC, GND for the ultrasonic sensor, and for I2C parts one channel each: C0.SDA, C0.SCL, C0.VCC, C0.GND up to C7.
The program must match: an I2C part on a channel is read inside i2c_use_channel(CHANNEL=0) DO { … } with that channel's number, every time. Read outside that block, the program looks for the part directly on the main board's own I2C connector (SDA, SCL, SDA.3V3, SDA.GND).
The app colours the wires, so never name a wire colour unless the diagram shows it.`;

/** Robots that can hold either an Arduino Nano or an Arduino Nano ESP32. */
export const EITHER_NANO = ["l_starling", "l_nano"];

/**
 * Hardware facts the blocks and the wiring text don't make obvious, per robot.
 * The help robot talks about one student; for anyone else they are worded
 * without one.
 */
export function robotNotes(
	robot: string,
	forStudent: boolean,
): string | undefined {
	if (robot !== "l_starling") return undefined;
	const student = (words: string, neutral: string) =>
		forStudent ? words : neutral;
	return `The Starling drives on two continuous servos ${student("that the student wires themselves", "that are wired by hand")}: left on D12, right on D13. The servo blocks set their speed.
It follows lines with two separate line sensors ${student("that the student plugs into digital pins of their own choice", "plugged into digital pins of free choice")}. Each one is read with its own "read digital pin" block (digital_read) on the pin it is plugged into${student("; the animation for that is the line sensor one", "")}. The leaphy_spark_read block is for the Leaphy Spark board, not for these sensors: don't use it on a Starling.
Its light is an RGB led ${student("the student wires", "wired")} to D8 to D11 (red D11, green D10, blue D9, ground D8).
The ultrasonic distance sensor normally goes on the I2C add-on's own connector, with both pins of its block left on DEFAULT.
Nothing on a Starling is connected out of the box: every part the project uses needs to be plugged in first.`;
}

/** What blocks give back, checked against their code. Wrong guesses about these send a program the wrong way. */
export const NUMBER_FACTS = `Numbers:
- Get distance (ultrasonic) gives centimetres. When no echo comes back it gives 1313, so "nothing in front" is a big number.
- Get ToF gives millimetres (100 is 10 cm). When nothing is in range it gives -1. That is smaller than any limit, so "ToF smaller than 100" is also true with nothing in front: the check needs "and bigger than 0" too.
- Read digital pin gives 0 or 1. Read analog pin goes from 0 to 1023 on an Arduino Nano.
- A line sensor read with Read digital pin gives 1 on white (a light floor) and 0 on black (the line).
- The gesture sensor gives 0 up, 1 down, 2 left, 3 right. The colour sensor gives 0 to 255 for each colour.
- The Starling's servo blocks take a speed from -100 to 100; a minus number drives the other way. The wheels are mirrored, but the block for one servo already takes care of that: the same number left and right drives straight ahead, the same minus number straight back. Led colours and PWM go from 0 to 255. Set Servo Pin takes an angle from 0 to 180.`;
