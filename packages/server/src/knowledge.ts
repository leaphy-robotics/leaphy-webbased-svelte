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
export const CIRCUIT_SYNTAX = `- "part NAME is KIND" declares a part; NAME is yours to choose (letters, digits, dashes). The main board is always there as "board". The boards that plug into it are there too: the I2C add-on as "i2c-addon" (on every robot but the Flitz) and the motor board as "motor-board" (on the Original and on a loose Arduino Nano). On a loose Arduino Nano they are only drawn when something is plugged into them.
- "cable A:PORT <-> B:PORT, A:PORT <-> B:PORT, …" is one plug: every wire of that plug on one line.
Kinds and their connectors:
- ultrasonic: VCC, TRIG, ECHO, GND
- line-sensor (draws any digital sensor): GND, 3V3, Out
- button (a push button without a resistor, read with digital_read_pullup: 0 is pressed, 1 is not pressed): Out, GND, on the pin and its own ground (D7 and D7.GND)
- light-sensor (draws any analog sensor): Out, VCC, GND
- led (anything switched by one digital pin): VCC, GND
- rgb-flitz (the RGB led): R, G, B, GND
- servo: pulse, vcc, gnd
- motor-left, motor-right (the DC motors on the motor board): +, -
- tof, temperature, gas, gesture-light (I2C parts): SDA, SCL, VCC, GND
Connectors on the board: D2 to D13 and A0 to A7. A three-wire plug uses the pin with its own power pins next to it, written D7, D7.3V3 and D7.GND (never a separate ground somewhere else). A part with one wire per pin, like the RGB led, uses the pins themselves: D11, D10, D9, D8 (D5, D6, D7, D8 on an Original).
Connectors on the i2c-addon: TRIG, ECHO, VCC, GND for the ultrasonic sensor, and for I2C parts one channel each: C0.SDA, C0.SCL, C0.VCC, C0.GND up to C7.
Connectors on the motor-board: A+ and A- for the left motor, B+ and B- for the right one.
The program must match: an I2C part on a channel is read inside i2c_use_channel(CHANNEL=0) DO { … } with that channel's number, every time. Read outside that block, the program looks for the part directly on the main board's own I2C connector (SDA, SCL, SDA.3V3, SDA.GND).
The app colours the wires, so never name a wire colour unless the diagram shows it.`;

/** Robots that can hold either an Arduino Nano or an Arduino Nano ESP32. */
export const EITHER_NANO = ["l_starling", "l_original", "l_nano"];

/**
 * Hardware facts the blocks and the wiring text don't make obvious, per robot.
 * The help robot talks about one student; for anyone else they are worded
 * without one.
 */
export function robotNotes(
	robot: string,
	forStudent: boolean,
): string | undefined {
	const student = (words: string, neutral: string) =>
		forStudent ? words : neutral;
	switch (robot) {
		case "l_starling":
			return starlingNotes(student);
		case "l_original":
			return originalNotes(student);
		case "l_nano":
			return nanoNotes(student);
		case "l_flitz_nano":
			return flitzNotes(student);
	}
	return undefined;
}

/** Picks the words for a student's help robot, or the ones for anybody else */
type Words = (words: string, neutral: string) => string;

function starlingNotes(student: Words) {
	return `The Starling drives on two continuous servos ${student("that the student wires themselves", "that are wired by hand")}: left on D12, right on D13. The servo blocks set their speed.
It follows lines with two separate line sensors ${student("that the student plugs into digital pins of their own choice", "plugged into digital pins of free choice")}. Each one is read with its own "read digital pin" block (digital_read) on the pin it is plugged into${student("; the animation for that is the line sensor one", "")}. The leaphy_spark_read block is for the Leaphy Spark board, not for these sensors: don't use it on a Starling.
Its light is an RGB led ${student("the student wires", "wired")} to D8 to D11 (red D11, green D10, blue D9, ground D8).
The ultrasonic distance sensor normally goes on the I2C add-on's own connector, with both pins of its block left on DEFAULT.
Nothing on a Starling is connected out of the box: every part the project uses needs to be plugged in first.`;
}

/** The DC motor blocks work the same on every robot that has them */
const MOTOR_BLOCKS = `There are two motor blocks. The Direction block (leaphy_original_move_motors) drives both wheels: forward, backward, or left and right, which turn on the spot because the wheels go opposite ways. Its speed goes from 0 to 255 and is never negative. The block for one motor (leaphy_original_set_motor) takes -255 to 255: a positive number is forward, a minus number backward. The motors keep going until a block gives them another speed; speed 0 stops them.
A speed typed into the block is raised a bit so that slow speeds still move the robot. A speed from a variable or a sum isn't, so below about 100 the wheels may hum without turning.`;

function originalNotes(student: Words) {
	return `The Original drives on two DC motors ${student("that the student wires themselves", "that are wired by hand")}. They go on the motor board, the small board on the left of the main board: the left motor on A+ and A-, the right motor on B+ and B-. The motor board uses D2 and D3 for the left motor and D4 and D11 for the right one, so nothing else can go on D2, D3, D4 or D11.
Nothing on an Original is connected out of the box: every part the project uses, the motors too, needs to be plugged in first.
${MOTOR_BLOCKS}
If the wheels don't turn at all, check the batteries, and the ON/OFF switches on the main board and on the motor board. If one wheel turns the wrong way in every program, its two wires are swapped in the screw terminal.
Its light is an RGB led ${student("the student wires", "wired")} to D5 to D8 (red D5, green D6, blue D7, ground D8). On an Arduino Nano blue can't be dimmed: from 128 it is fully on, below that it is off.
It follows lines with separate line sensors. Each one is read with its own "read digital pin" block (digital_read) on the pin it is plugged into${student("; the animation for that is the line sensor one", "")}. Light sensors are read with "read analog pin" (analog_read). ${student("The student chooses the pins", "The pins are free to choose")}: D9, D10, D12 and D13 are free for line sensors, and A0, A1, A6 and A7 for light sensors. The leaphy_spark_read block is for the Leaphy Spark board, not for these sensors: don't use it on an Original.
The ultrasonic distance sensor goes on the I2C add-on's own connector, with both pins of its block left on DEFAULT. It uses A2 and A3.
On an Arduino Nano the buzzer block disturbs the motors while it sounds, so stop the robot before it beeps.
All of this is for an Original with a Nano. ${student("If the board inside is an Arduino Uno, it is an older model with other pins: say that you only know the newer one, don't show wiring, and suggest asking their teacher.", "Older ones with an Arduino Uno use other pins.")}`;
}

function nanoNotes(student: Words) {
	return `This is a loose Arduino Nano on the main board, not a ready-made robot: ${student("the student picks the parts and plugs them all in", "every part is a free choice and has to be plugged in")}.
Two small boards can plug into the main board. The app calls them shields, and draws one when the blocks need it: the I2C add-on (I2C shield) for the i2c_use_channel block, and the motor board (Motor shield) for the motor blocks. ${student("The student can also switch them on in the app: open the help tools and click the circuit to enlarge it, the switches are at the top.", "They can also be switched on in the app: open the help tools and click the circuit to enlarge it, the switches are at the top.")}
The ultrasonic distance sensor with both pins of its block left on DEFAULT uses A3 (Trig) and A2 (Echo), written 17 and 16 in the wiring text. With the I2C add-on it goes on the add-on's own connector, without it straight on A3 and A2 of the main board. The blocks are the same: look at the wiring to see which one it is.
DC motors go on the motor board: the left motor on A+ and A-, the right motor on B+ and B-. They use D2, D3, D4 and D11, so nothing else can go on those pins.
${MOTOR_BLOCKS}
The RGB led block (leaphy_original_set_led) uses D8 to D11 (red D11, green D10, blue D9, ground D8). Red shares D11 with the right motor, so that block and the motor blocks can't be used together here.`;
}

function flitzNotes(student: Words) {
	return `The Flitz is a robot with a face, a belly and an arm. It stands still: it has no wheels or motors to drive with.
Use the names that are on its blocks for its parts: the nose light (Dutch: neuslampje), the belly sensor (Dutch: buiksensor) and the hand sensor (Dutch: handsensor).
- The nose light is an RGB led on D8 to D11 (red D11, green D10, blue D9, ground D8), set with leaphy_flitz_led. Each colour goes from 0 to 255 and all three at 0 is off. It keeps its colour until a block changes it.
- The belly sensor is an infrared sensor on D2, read with leaphy_flitz_nano_read_stomach_sensor. It works like a switch: 1 when something is right in front of it, such as a finger, and 0 when there is nothing.
- The hand sensor is a light sensor on A0, read with leaphy_flitz_nano_read_hand_sensor. It gives a number from 0 to 1023 that changes with the light. Which numbers mean light or dark depends on the room, so ${student("have the student measure them first with a Show on screen block, once in the light and once with something over the sensor, and pick a number in between", "they have to be measured first with a Show on screen block, in the light and in the dark")}.
- The arm is a servo that turns to an angle from 0 to 180, set with leaphy_servo_write. It normally goes on D3, and the pin in the block has to be 3 as well.
While a program uses the arm, green and blue of the nose light can't be dimmed: use 0 or 255 for them. Red can still be dimmed.
All these parts are already connected: the building video of the Flitz covers all the wiring${student(", and students aren't expected to read circuits. So skip plugging in: don't give it a step in a plan and don't show wiring for it. Only show wiring when a part doesn't do anything, when the student asks for it, or for a part that isn't in this list", "")}.
The gesture sensor and the colour sensor are extra parts. They go straight on the main board: SDA, SCL, SDA.3V3 and SDA.GND. The power row of this board is marked 5V, but in a wiring diagram it is written as 3V3, like on the other robots.
The Flitz has no I2C add-on and no motor board, and it can't be extended: there are no extensions for it, and it only works with a regular Arduino Nano.`;
}

/** What blocks give back, checked against their code. Wrong guesses about these send a program the wrong way. */
export const NUMBER_FACTS = `Numbers:
- Get distance (ultrasonic) gives centimetres. When no echo comes back it gives 1313, so "nothing in front" is a big number.
- Get ToF gives millimetres (100 is 10 cm). When nothing is in range it gives -1. That is smaller than any limit, so "ToF smaller than 100" is also true with nothing in front: the check needs "and bigger than 0" too.
- Read digital pin gives 0 or 1. Read analog pin goes from 0 to 1023 on an Arduino Nano.
- A line sensor read with Read digital pin gives 1 on white (a light floor) and 0 on black (the line).
- The gesture sensor gives 0 up, 1 down, 2 left, 3 right. The colour sensor gives 0 to 255 for each colour.
- The Starling's servo blocks take a speed from -100 to 100; a minus number drives the other way. The wheels are mirrored, but the block for one servo already takes care of that: the same number left and right drives straight ahead, the same minus number straight back. Led colours and PWM go from 0 to 255. Set Servo Pin takes an angle from 0 to 180.`;
