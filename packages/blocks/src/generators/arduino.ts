import {
	type Boards,
	type Component,
	ComponentBuilder,
	type Shields,
} from "@leaphy-robotics/schemas";
import * as Blockly from "blockly/core";
import {
	type Block,
	ConnectionType,
	Msg,
	type Workspace,
	type WorkspaceSvg,
} from "blockly/core";
import { Dependencies } from "./arduino/dependencies";
import { addI2CDeclarations } from "./arduino/i2c";
import { addLoopTrap, statementWrapper } from "./utils";

type BaseDebugger = {
	name: string;
	values: number;
	simulation?: string;
};

type BasicDebugger = BaseDebugger & {
	type: "basic";
	unit?: string;
	values: 1;
};

type RGBDebugger = BaseDebugger & {
	type: "rgb";
	values: 3;
};

type ServoDebugger = BaseDebugger & {
	type: "servo";
	values: 1;
};

/** Left and right wheel. The right one is reported mirrored: driving straight ahead is [100, -100] */
type MotorsDebugger = BaseDebugger & {
	type: "motors";
	values: 2;
	/** The value of full speed, 100 when left out */
	max?: number;
};

export type Debugger =
	| BasicDebugger
	| RGBDebugger
	| ServoDebugger
	| MotorsDebugger;

/** Robots that are built with other boards than a Murphy with the I2C add-on */
const ROBOT_BOARDS: Record<string, Boards> = {
	l_original: { board: "murphy", i2c: true, motors: true },
	l_flitz_nano: { board: "delphi" },
};

/** A Nano without a robot around it: it only has the shields somebody plugs in */
const LOOSE_NANOS = ["l_nano", "l_nano_esp32"];

/** The blocks that only work with a shield */
const SHIELD_BLOCKS: Record<keyof Shields, string[]> = {
	i2c: ["i2c_use_channel"],
	motors: ["leaphy_original_set_motor", "leaphy_original_move_motors"],
};

export class Arduino extends Blockly.Generator {
	public ORDER_ATOMIC = 0; // 0 "" ...
	public ORDER_UNARY_POSTFIX = 1; // expr++ expr-- () [] .
	public ORDER_UNARY_PREFIX = 2; // -expr !expr ~expr ++expr --expr
	public ORDER_MULTIPLICATIVE = 3; // * / % ~/
	public ORDER_ADDITIVE = 4; // + -
	public ORDER_SHIFT = 5; // << >>
	public ORDER_RELATIONAL = 6; // is is! >= > <= <
	public ORDER_EQUALITY = 7; // == != === !==
	public ORDER_BITWISE_AND = 8; // &
	public ORDER_BITWISE_XOR = 9; // ^
	public ORDER_BITWISE_OR = 10; // |
	public ORDER_LOGICAL_AND = 11; // &&
	public ORDER_LOGICAL_OR = 12; // ||
	public ORDER_CONDITIONAL = 13; // expr ? expr : expr
	public ORDER_ASSIGNMENT = 14; // = *= /= ~/= %= += -= <<= >>= &= ^= |=
	public ORDER_COMMA = 15; // ,
	public ORDER_UNARY_NEGATION = 16;
	public ORDER_MEMBER = 17;
	public ORDER_NONE = 99; // (...)

	public PinTypes = {
		INPUT: "INPUT",
		OUTPUT: "OUTPUT",
		PWM: "PWM",
		SERVO: "SERVO",
		STEPPER: "STEPPER",
		SERIAL: "SERIAL",
		I2C: "I2C/TWI",
		SPI: "SPI",
		LEDSTRIP: "LEDSTRIP",
	};

	public DEF_FUNC_NAME = this.FUNCTION_NAME_PLACEHOLDER_;

	public TYPES: Record<string, string> = {
		Number: "double",
		Boolean: "boolean",
		String: "String",
	};
	public DEFAULTS: Record<string, string> = {
		Number: "0",
		Boolean: "false",
		String: '""',
	};

	public pins_: Record<string, string> = {};
	public includes_: Record<string, string> = {};
	public setups_: Record<string, string | undefined> = {};
	public declarations_: Record<string, { priority: number; code: string }> = {};
	public debuggers_: Record<string, Debugger & { id: number }> = {};
	public dependencies = new Set<string>();

	public builder?: ComponentBuilder;
	/** The shields to show in the circuit of a loose Nano, also when no block needs them */
	public shields: Shields = { i2c: false, motors: false };

	public robotType = "l_original";
	public boardType = "l_nano";
	public program: Uint8Array | null = null;
	public debugging = false;
	public teachableMachineModelHeaders: string | null = null;

	constructor() {
		super("Arduino");
		this.addReservedWords(
			"Blockly," + // In case JS is evaled in the current window.
				"setup,loop,if,else,for,switch,case,while,do,break,continue,return,goto," +
				"define,include,HIGH,LOW,INPUT,OUTPUT,INPUT_PULLUP,true,false,integer," +
				"constants,floating,point,void,boolean,char,unsigned,byte,int,word,long," +
				"float,double,string,String,array,static,volatile,const,sizeof,pinMode," +
				"digitalWrite,digitalRead,analogReference,analogRead,analogWrite,tone," +
				"noTone,shiftOut,shitIn,pulseIn,millis,micros,delay,delayMicroseconds," +
				"min,max,abs,constrain,map,pow,sqrt,sin,cos,tan,randomSeed,random," +
				"lowByte,highByte,bitRead,bitWrite,bitSet,bitClear,bit,attachInterrupt," +
				"detachInterrupt,interrupts,noInterrupts",
		);
	}

	public getRawPinMapping(pin: string) {
		if (this.boardType.includes("esp32") && Number.parseInt(pin) > 13) {
			return `A${Number.parseInt(pin) - 14}`;
		}

		return pin;
	}

	public getPinMapping(block: Block, field: string, defaultValue?: string) {
		let pin = block.getFieldValue(field);
		if (pin === "DEFAULT" && defaultValue) {
			pin = defaultValue;
		}

		return this.getRawPinMapping(pin);
	}

	/** Whether the shields depend on the program and the user, instead of on the robot */
	public get hasOptionalShields() {
		return LOOSE_NANOS.includes(this.robotType);
	}

	/** The shields that the blocks in a workspace can't do without */
	public requiredShields(workspace: Workspace): Shields {
		const uses = (types: string[]) =>
			types.some((type) =>
				// Blocks that aren't part of the program are disabled, and draw nothing
				workspace
					.getBlocksByType(type)
					.some((block) => block.isEnabled() && !block.getInheritedDisabled()),
			);

		return {
			i2c: uses(SHIELD_BLOCKS.i2c),
			motors: uses(SHIELD_BLOCKS.motors),
		};
	}

	/** The shields a loose Nano has with these blocks: the ones they need and the chosen ones */
	public shieldsFor(workspace: Workspace): Shields {
		const required = this.requiredShields(workspace);
		return {
			i2c: required.i2c || this.shields.i2c,
			motors: required.motors || this.shields.motors,
		};
	}

	/** A circuit with only the boards of the current robot. The shields are for a loose Nano. */
	public createCircuit(shields: Shields) {
		if (this.hasOptionalShields) {
			return new ComponentBuilder({ board: "murphy", ...shields });
		}
		return new ComponentBuilder(
			ROBOT_BOARDS[this.robotType] ?? {
				board: "murphy",
				i2c: true,
				motors: false,
			},
		);
	}

	public createSchemaBuilder(workspace: Workspace) {
		this.builder = undefined;
		// Robots with their own boards always have a circuit: it's the one with a Nano,
		// also when there still is an Uno in it
		if (this.boardType.includes("nano") || this.robotType in ROBOT_BOARDS) {
			this.builder = this.createCircuit(this.shieldsFor(workspace));
		}
	}

	public addSerial() {
		if (!this.program) {
			return this.addSetup("serial", "Serial.begin(115200);");
		}

		const programCode = Array.from(this.program)
			.map((b) => `0x${b.toString(16).padStart(2, "0")}`)
			.join(", ");
		this.addDeclaration(
			"program",
			`const unsigned char program[] PROGMEM = { ${programCode} };`,
		);

		this.addDeclaration(
			"serial-check",
			`bool checkSerial() {\n  if (Serial.available() == 0) return true;\n  if (Serial.peek() != 0xff) return false;\n\n  Serial.print(F("leaphy_program [${this.robotType}] (")); // F() macro also saves RAM\n  Serial.print(sizeof(program));\n  Serial.println(F(")"));\n  while (Serial.available() > 0) {\n    Serial.read();\n  }\n  delay(10);\n  \n  // Read from flash and send in chunks to avoid buffer overflow\n  const size_t CHUNK_SIZE = 64;\n  size_t programSize = sizeof(program);\n  \n  for (size_t i = 0; i < programSize; i += CHUNK_SIZE) {\n    size_t chunkSize = min(CHUNK_SIZE, programSize - i);\n    for (size_t j = 0; j < chunkSize; j++) {\n      Serial.write(pgm_read_byte(&program[i + j]));\n    }\n  }\n  return false;\n}`,
		);

		if (this.boardType.includes("esp32")) {
			// ESP32 doesn't reset when a serial connection happens, furthermore the nano esp32 doesn't provide reset signals so we can't manually reset it either
			// Here's some magic to make the ESP32 listen to when a request happens using interrupts

			// We need to break out of the interrupt context in order to be able to send back serial data
			this.addDeclaration(
				"serial-task",
				"TaskHandle_t serialTaskHandle = NULL;\n" +
					"void updateSerial(void* parameter) {\n" +
					"  while (true) {\n" +
					"    ulTaskNotifyTake(pdTRUE, portMAX_DELAY);  // Wait\n" +
					"    checkSerial();  // Runs in normal mode!\n" +
					"  }\n" +
					"}",
			);

			this.addDeclaration(
				"serial-event",
				"void onSerialEvent(void* event_handler_arg, esp_event_base_t event_base, int32_t event_id, void* event_data) {\n" +
					"  if (event_id != ARDUINO_USB_CDC_RX_EVENT) return;\n\n" +
					"  xTaskNotifyFromISR(serialTaskHandle, 0, eNoAction, NULL);\n" +
					"}",
			);

			this.addSetup(
				"serial",
				"Serial.begin(115200);\n" +
					'  xTaskCreate(updateSerial, "Task", 2048, NULL, 1, &serialTaskHandle);\n' +
					"  Serial.onEvent(onSerialEvent);\n",
			);
		} else {
			this.addSetup(
				"serial",
				"Serial.begin(115200);\n" +
					"  while (millis() < 100 && checkSerial()) {};\n",
			);
		}
	}

	public addDebugging() {
		if (!this.debugging) return;

		this.addSetup("serial", "Serial.begin(115200);");
		this.addSetup("debug", "debugStart();");

		const descriptors = JSON.stringify(Object.values(this.debuggers_))
			.replaceAll("\\", "\\\\")
			.replaceAll('"', '\\"');
		// F() keeps the (long) descriptor list in flash instead of RAM on AVR; on ESP32 it's a no-op
		let code = `void debugStart() {\n  Serial.println(F("\\n_debug_start_${descriptors}"));\n}\n`;

		// The Nano ESP32 has native USB and doesn't reset when the port opens, so the
		// announcement from setup() is gone by the time the browser listens. Repeat it
		// every second while values are logged so the debugger can pick it up.
		const esp32 = this.boardType.includes("esp32");
		if (esp32) {
			code +=
				"void debugAnnounce() {\n" +
				"  static unsigned long lastAnnounce = 0;\n" +
				"  if (millis() - lastAnnounce < 1000) return;\n" +
				"  lastAnnounce = millis();\n" +
				"  debugStart();\n" +
				"}\n";
		}

		// A function, not a macro: a value can contain other values that are logged, such as
		// a motor speed that comes from a sensor
		code += `template <typename T> T DEBUG_VAL(int id, int idx, T val) {
${esp32 ? "  debugAnnounce();\n" : ""}  Serial.print(F("_debug_log_"));
  Serial.print(id);
  Serial.print('_');
  Serial.print(idx);
  Serial.print('_');
  Serial.println(val);
  return val;
}
`;

		this.addDefinition("debug", code);
	}

	/**
	 * A debugger name in the language the blocks are shown in, from a block message.
	 * %1, %2... are replaced by the given values.
	 */
	public debugName(key: string, ...values: (string | number)[]) {
		return values.reduce<string>(
			(name, value, index) => name.replace(`%${index + 1}`, `${value}`),
			Msg[key] ?? key,
		);
	}

	/**
	 * Id and name for the debugger of an I2C sensor. A sensor behind a multiplexer
	 * channel gets the channel in both, so the same sensor on two channels shows twice.
	 */
	public debugI2C(block: Block, id: string, name: string) {
		const channel = this.getI2CChannel(block);
		if (channel === null) return { id, name };

		return {
			id: `${id}-channel-${channel}`,
			name: this.debugName("DEBUG_I2C_CHANNEL", name, channel),
		};
	}

	public createDebug(
		id: string,
		debug: Debugger,
		asStatement = false,
	): (value: string, index?: number) => string {
		if (!this.debugging) {
			if (asStatement) return () => "";

			return (value) => value;
		}

		if (!this.debuggers_[id]) {
			const set = new Set(Object.values(this.debuggers_).map((e) => e.id));

			let i = 0;
			while (set.has(i)) {
				i++;
			}

			this.debuggers_[id] = {
				id: i,
				...debug,
			};
		}

		return (value, index = 0) =>
			`DEBUG_VAL(${this.debuggers_[id].id}, ${index}, ${value})${asStatement ? ";\n" : ""}`;
	}

	public init(workspace: WorkspaceSvg) {
		this.pins_ = Object.create(null);
		this.functionNames_ = Object.create(null);
		this.declarations_ = Object.create(null);
		this.debuggers_ = Object.create(null);
		this.createSchemaBuilder(workspace);

		super.init(workspace);

		if (!this.nameDB_) {
			this.nameDB_ = new Blockly.Names(this.RESERVED_WORDS_);
		} else {
			this.nameDB_.reset();
		}

		this.nameDB_.setVariableMap(workspace.getVariableMap());
		this.nameDB_.populateVariables(workspace);
		this.nameDB_.populateProcedures(workspace);

		const defvars = [];
		// Add developer Blockly.Variables (not created or named by the user).
		const devVarList = Blockly.Variables.allDeveloperVariables(workspace);
		for (let i = 0; i < devVarList.length; i++) {
			defvars.push(
				this.nameDB_.getName(
					devVarList[i],
					Blockly.Names.NameType.DEVELOPER_VARIABLE,
				),
			);
		}

		// Add user Blockly.Variables, but only ones that are being used.
		const variables = Blockly.Variables.allUsedVarModels(workspace);
		const variableSetters = workspace.getBlocksByType("variables_set");
		const variableGetters = workspace.getBlocksByType("variables_get");
		for (let i = 0; i < variables.length; i++) {
			const setters = variableSetters.filter(
				(block) => block.getFieldValue("VAR") === variables[i].getId(),
			);
			const types = setters.map((block) => {
				const output = block.getChildren(true)[0];
				return {
					block,
					type: output?.outputConnection
						? output.outputConnection.getCheck()?.[0]
						: undefined,
				};
			});
			// check for mismatch
			if (
				types.some(({ type }) => type !== types[0].type && type !== undefined)
			) {
				types.forEach(({ block }) => {
					block.setWarningText(
						`Variable has conflicting types: ${types
							.map(({ type }) => type)
							.join(", ")}`,
					);
				});
			} else {
				types.forEach(({ block }) => {
					block.setWarningText(null);
				});
			}

			const type = types[0]?.type || "Number";
			variableGetters.forEach((block) => {
				if (block.getFieldValue("VAR") === variables[i].getId()) {
					block.outputConnection?.setCheck(type);
				}
			});

			const arduinoType = this.TYPES[type];
			const defaultValue = this.DEFAULTS[type];
			const name = this.nameDB_.getName(
				variables[i].getId(),
				Blockly.Names.NameType.VARIABLE,
			);

			defvars.push(`${arduinoType} ${name} = ${defaultValue}`);
		}

		// Declare all of the variables.
		if (defvars.length) {
			this.definitions_.variables = `${defvars.join(";\n")};\n`;
		}

		// Type inference for procedures
		const definitions = workspace.getBlocksByType("procedures_defreturn");
		const usages = workspace.getBlocksByType("procedures_callreturn");
		const returns = workspace.getBlocksByType("procedures_ifreturn");
		definitions.forEach((definition) => {
			const input = definition.getInput("RETURN");
			if (!input) return;

			const check = input.connection?.targetConnection?.getCheck();
			const type = (check ? check[0] : "Number") || "Number";

			usages.forEach((block) => {
				block.outputConnection?.setCheck(type);
			});

			returns.forEach((block) => {
				if (block.getRootBlock().id !== definition.id) return;

				block.getInput("VALUE")?.setCheck(type);
			});
		});

		// Create a dictionary of definitions to be printed at the top of the sketch
		this.includes_ = Object.create(null);
		this.dependencies = new Set();
		// Create a dictionary of setups to be printed in the setup() function
		this.setups_ = Object.create(null);
		// Create a dictionary of pins to check if their use conflicts
		this.pins_ = Object.create(null);

		this.addSerial();

		// Define all user lists
		const lists = listManager.getItems();
		const types = Object.fromEntries(
			lists.map((list) => [list.id, [] as string[]]),
		);
		const setters = [
			...workspace.getBlocksByType("lists_add"),
			...workspace.getBlocksByType("lists_insert"),
			...workspace.getBlocksByType("lists_replace"),
		];

		const typedSetters = setters
			.map((block) => {
				const list = block.getFieldValue("LIST");
				const input = block.getInput("VALUE");
				if (!input) return null;

				const check = input.connection?.targetConnection?.getCheck();
				const type = check ? check[0] : undefined;

				if (type) types[list].push(type);
				return [block, list, type];
			})
			.filter((e) => e) as [Blockly.Block, string, string][];
		typedSetters.forEach(([block, list, type]) => {
			if (type === types[list]?.[0] || !type) {
				block.setWarningText(null);
			} else {
				block.setWarningText("List has conflicting types");
			}
		});

		const getters = workspace.getBlocksByType("lists_get");
		getters.forEach((block) => {
			const list = block.getFieldValue("LIST");
			const type = types[list][0] || "Number";

			block.outputConnection?.setCheck(type);
		});

		const defLists: string[] = [];
		lists.forEach((list) => {
			const type = this.TYPES[types[list.id][0] || "Number"];

			const name = list.name.replaceAll(" ", "_");
			defLists.push(`List<${type}> ${name}`);
		});

		if (defLists.length) {
			this.definitions_.lists = `${defLists.join(";\n")};\n`;
			this.includes_.lists = "#include <List.hpp>";
		}

		this.isInitialized = true;
	}

	public finish(code: string) {
		this.addDebugging();

		// Convert the includes, definitions, and functions dictionaries into lists
		const includes = Object.values(this.includes_);
		const definitions: string[] = Object.values(this.definitions_);
		const declarations = Object.values(this.declarations_)
			.sort((a, b) => b.priority - a.priority)
			.map(({ code }) => code);

		if (includes.length) includes.push("\n");
		if (definitions.length) definitions.push("\n");

		// userSetupCode is always added at the very end of the setup function
		const userSetup = this.setups_.userSetupCode || "";
		this.setups_.userSetupCode = undefined;
		const setups = Object.values(this.setups_);

		this.nameDB_?.reset();

		const allDefs =
			includes.join("\n") + definitions.join("\n") + declarations.join("\n");
		const setup = `void setup() {\n\t${setups.join("\n  ")}\n  ${userSetup}\n}`;
		const loop = "void loop() {\n}";

		return `${[allDefs, code, setup, loop]
			.map((e) => e.trim())
			.filter((e) => !!e)
			.join("\n\n")}\n`;
	}

	public statementToCode(block: Block, name: string): string {
		const branch = super.statementToCode(block, name);
		return statementWrapper(this, branch, block);
	}

	public addLoopTrap(branch: string, block: Block): string {
		return addLoopTrap(this, branch, block);
	}

	public addInclude(includeTag: string, code: string) {
		if (!this.includes_[includeTag]) {
			this.includes_[includeTag] = code;
		}
	}

	public addDependency(...dependencies: string[]) {
		dependencies.forEach((dependency) => {
			this.dependencies.add(dependency);
		});
	}

	public getDependencies() {
		return Array.from(this.dependencies.values());
	}

	/*
       Includes the right header file for Servo functions
       for the current robotType
     */
	public includeServoHeader() {
		if (this.boardType.includes("esp32")) {
			this.addDependency(Dependencies.ESP_SERVO);
			this.addInclude("servo", "#include <ESP32Servo.h>");
		} else {
			this.addDependency(Dependencies.SERVO);
			this.addInclude("servo", "#include <Servo.h>");
		}
	}

	public addDefinition(definitionTag: string, code: string, overwrite = false) {
		if (this.definitions_[definitionTag] === undefined || overwrite) {
			this.definitions_[definitionTag] = code;
		}
	}

	public addDeclaration(
		declarationTag: string,
		code: string,
		overwrite = false,
		priority = 0,
	) {
		if (this.declarations_[declarationTag] === undefined || overwrite) {
			this.declarations_[declarationTag] = {
				priority,
				code,
			};
		}
	}

	public addSetup(setupTag: string, code: string, overwrite = false) {
		let overwritten = false;
		if (overwrite || this.setups_[setupTag] === undefined) {
			this.setups_[setupTag] = code;
			overwritten = true;
		}

		return overwritten;
	}

	public addI2CSetup(sensorName: string, setupCode: string) {
		addI2CDeclarations();

		this.addDeclaration(
			`setup_${sensorName}`,
			`bool ${sensorName}Setup[8];\nvoid setup${sensorName}() {\n    uint8_t channel = i2cGetChannel();\n    if (!${sensorName}Setup[channel]) {\n      ${setupCode}      ${sensorName}Setup[channel] = true;\n    }\n}\n`,
		);
		return `setup${sensorName}();\n`;
	}

	// Utility to find the I2C channel associated with a given block
	public getI2CChannel(block: Block) {
		let current = block.getSurroundParent();
		while (current) {
			if (current.type === "i2c_use_channel") {
				return Number.parseInt(current.getFieldValue("CHANNEL"));
			}
			current = current.getSurroundParent();
		}

		return null;
	}

	// Utility to add an I2C peripheral to the circuit schematic
	public addI2CDeviceToSchema(
		prefix: string,
		block: Block,
		component: Component,
	) {
		if (!this.builder) return;
		const channel = this.getI2CChannel(block);
		const sensor = this.builder.add(`${prefix}-${channel}`, component);
		if (channel === null || !this.builder.i2c) {
			this.builder.connectI2C(this.builder.board, sensor);
		} else {
			this.builder.connectI2C(this.builder.i2c, sensor, channel);
		}
	}

	public reservePin(
		block: Blockly.Block,
		pin: string,
		pinType: string,
		warningTag: string,
	) {
		if (this.pins_[pin] && this.pins_[pin] !== pinType) {
			block.setWarningText(
				Msg.ARD_PIN_WARN1.replace("%1", pin)
					.replace("%2", warningTag)
					.replace("%3", pinType)
					.replace("%4", this.pins_[pin]),
				warningTag,
			);
		} else {
			this.pins_[pin] = pinType;
			block.setWarningText(null);
		}
	}

	public scrubNakedValue(line: string): string {
		return `${line};\n`;
	}

	public quote_(string: string) {
		const formattedString = string
			.replace(/\\/g, "\\\\")
			.replace(/\n/g, "\\\n")
			.replace(/\$/g, "\\$")
			.replace(/"/g, '\\"')
			.replace(/'/g, "\\'");
		return `"${formattedString}"`;
	}

	public scrub_(block: Blockly.Block, code: string) {
		if (code === null) {
			return "";
		}

		let commentCode = "";
		// Only collect comments for blocks that aren't inline.
		if (!block.outputConnection?.targetConnection) {
			// Collect comment for this block.
			let comment = block.getCommentText();
			if (comment) {
				commentCode += `${this.prefixLines(comment, "// ")}\n`;
			}
			// Collect comments for all value arguments.
			// Don't collect comments for nested statements.
			for (let x = 0; x < block.inputList.length; x++) {
				if (
					(block.inputList[x].type as number) ===
					(ConnectionType.INPUT_VALUE as number)
				) {
					const childBlock = block.inputList[x].connection?.targetBlock();
					if (childBlock) {
						comment = this.allNestedComments(childBlock);
						if (comment) {
							commentCode += this.prefixLines(comment, "// ");
						}
					}
				}
			}
		}

		const nextBlock = block.nextConnection?.targetBlock();
		const nextCode = this.blockToCode(nextBlock as Block);
		return commentCode + code + nextCode;
	}

	public workspaceToCode(workspace: Workspace): string {
		return super.workspaceToCode(workspace);
	}
}

const generator = new Arduino();

import { listManager } from "../categories/lists";
import actuators from "./arduino/actuators";
import * as bluetooth from "./arduino/bluetooth";
import * as leaphy_flitz from "./arduino/leaphy_flitz";
import * as leaphy_original from "./arduino/leaphy_original";
import * as spark from "./arduino/leaphy_spark";
import * as lists from "./arduino/lists";
import * as mesh from "./arduino/mesh";
import * as ml from "./arduino/ml";
import operators from "./arduino/operators";
import * as procedures from "./arduino/procedures";
import * as rtc from "./arduino/rtc";
import sensors from "./arduino/sensors";
import situation from "./arduino/situation";
import * as teachable from "./arduino/teachable";
import * as variables from "./arduino/variables";

sensors(generator);
actuators(generator);
situation(generator);
operators(generator);
leaphy_original.default(generator);
leaphy_flitz.default(generator);
procedures.default(generator);
variables.default(generator);
lists.default(generator);
mesh.default(generator);
rtc.default(generator);
ml.default(generator);
teachable.default(generator);
bluetooth.default(generator);
spark.default(generator);

export default generator;
