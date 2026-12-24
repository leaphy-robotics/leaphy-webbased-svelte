import { MotorLeft, MotorRight, RGBFlitz } from "@leaphy-robotics/schemas/src";
import Servo from "@leaphy-robotics/schemas/src/components/servo";
import type { Block } from "blockly/core";
import { MotorDirection } from "../../blocks/leaphy_original";
import type { Arduino } from "../arduino";

const ORIGINAL_MOTOR_CODE = `void setMotorSpeed(int pinDIR, int pinPWM, uint8_t direction, int speed)
{
    digitalWrite(pinDIR, direction);
    analogWrite(pinPWM, speed);
}

void setMotorSpeed(int pinDIR, int pinPWM, int fpSpeed)
{
    setMotorSpeed(pinDIR, pinPWM, fpSpeed > 0 ? 1 : 0, abs(fpSpeed));
}`;

function getOriginalMotorPins(boardType: string) {
	return boardType.includes("nano")
		? {
				left: { direction: 2, pwm: 3 },
				right: { direction: 4, pwm: 11 },
			}
		: {
				left: { direction: 12, pwm: 10 },
				right: { direction: 13, pwm: 11 },
			};
}

function getCodeGenerators(arduino: Arduino) {
	function addOriginalMotorsToSchema() {
		if (!arduino.builder?.motors) return;

		const { motors } = arduino.builder;
		const left = arduino.builder.add("motor-left", MotorLeft);
		const right = arduino.builder.add("motor-right", MotorRight);
		// The motors come first, so they're drawn on the side of the board they plug into
		arduino.builder.connectCable(
			[left.port("+"), motors.port("A+")],
			[left.port("-"), motors.port("A-")],
		);
		arduino.builder.connectCable(
			[right.port("+"), motors.port("B+")],
			[right.port("-"), motors.port("B-")],
		);
	}

	/**
	 * Shows the speed of a wheel in the debugger, as the student wrote it (-255 to 255).
	 * The code it returns still has the speed as its value.
	 */
	function debugMotor(motor: "left" | "right", speed: string, forward = true) {
		if (!arduino.debugging) return speed;

		const debug = arduino.createDebug("original-motors", {
			type: "motors",
			values: 2,
			max: 255,
			name: arduino.debugName("DEBUG_MOTORS"),
		});
		// The debugger expects the right wheel mirrored, like the servos of the Starling
		if (motor === "left") {
			return forward ? debug(speed, 0) : `-${debug(`-(${speed})`, 0)}`;
		}
		return forward ? `-${debug(`-(${speed})`, 1)}` : debug(speed, 1);
	}

	/** Compensates for the low voltage of slow PWM signals on the Nano */
	function compensateSpeed(literal: string, speed: string) {
		if (!arduino.boardType.includes("nano")) return speed;
		if (!(Number.parseInt(literal) > 0)) return speed;
		return `map(${speed}, 0, 255, 100, 255)`;
	}

	function addOriginalMotorCode() {
		addOriginalMotorsToSchema();
		const motorPins = getOriginalMotorPins(arduino.boardType);
		arduino.addDeclaration("leaphy_original_motor_code", ORIGINAL_MOTOR_CODE);
		for (const { direction, pwm } of [motorPins.left, motorPins.right]) {
			for (const pin of [direction, pwm]) {
				arduino.addSetup(`io_${pin}`, `pinMode(${pin}, OUTPUT);`);
			}
		}
	}

	function setupStarlingServos(block: Block) {
		arduino.includeServoHeader();
		arduino.addDeclaration("servo_left", "Servo servo_left;");
		arduino.addDeclaration("servo_right", "Servo servo_right;");
		arduino.addSetup("servo_left", "servo_left.attach(12);", false);
		arduino.addSetup("servo_right", "servo_right.attach(13);", false);
		arduino.reservePin(block, "12", arduino.PinTypes.SERVO, "Servo Set");
		arduino.reservePin(block, "13", arduino.PinTypes.SERVO, "Servo Set");

		if (arduino.builder) {
			const servoLeft = arduino.builder.add("servo_left", Servo);
			arduino.builder.connectCable(
				[arduino.builder.board.port("D12"), servoLeft.port("pulse")],
				[arduino.builder.board.port("D12.3V3"), servoLeft.port("vcc")],
				[arduino.builder.board.port("D12.GND"), servoLeft.port("gnd")],
			);
			const servoRight = arduino.builder.add("servo_right", Servo);
			arduino.builder.connectCable(
				[arduino.builder.board.port("D13"), servoRight.port("pulse")],
				[arduino.builder.board.port("D13.3V3"), servoRight.port("vcc")],
				[arduino.builder.board.port("D13.GND"), servoRight.port("gnd")],
			);
		}
	}

	arduino.forBlock.leaphy_original_set_led = (block) => {
		const red =
			arduino.valueToCode(block, "LED_RED", arduino.ORDER_ATOMIC) || "0";
		const green =
			arduino.valueToCode(block, "LED_GREEN", arduino.ORDER_ATOMIC) || "0";
		const blue =
			arduino.valueToCode(block, "LED_BLUE", arduino.ORDER_ATOMIC) || "0";

		let pin_red: number;
		let pin_blue: number;
		let pin_green: number;
		if (arduino.boardType.includes("nano")) {
			// Use different pins for the original nano since they conflict with the motors
			if (arduino.robotType.includes("original")) {
				pin_red = 5;
				pin_green = 6;
				pin_blue = 7;
			} else {
				pin_red = 11;
				pin_green = 10;
				pin_blue = 9;
			}

			if (arduino.builder) {
				const led = arduino.builder.add("rgb", RGBFlitz);
				arduino.builder.connectCable(
					[arduino.builder.board.port(pin_red.toString()), led.port("R")],
					[arduino.builder.board.port(pin_green.toString()), led.port("G")],
					[arduino.builder.board.port(pin_blue.toString()), led.port("B")],
					[arduino.builder.board.port("D8"), led.port("GND")],
				);
			}

			// Ground is connected to pin 8 on the nano, so it needs to be pulled LOW
			arduino.addSetup(
				"setup_nano_rgb",
				"pinMode(8, OUTPUT);\n  digitalWrite(8, LOW);",
				false,
			);
		} else {
			pin_red = 6;
			pin_green = 5;
			pin_blue = 3;
		}

		const debug = arduino.createDebug("rgb-led", {
			type: "rgb",
			values: 3,
			name: arduino.debugName("DEBUG_RGB_LED"),
		});

		return (
			`analogWrite(${pin_red}, ${debug(red, 0)});\n` +
			`analogWrite(${pin_green}, ${debug(green, 1)});\n` +
			`analogWrite(${pin_blue}, ${debug(blue, 2)});\n`
		);
	};

	arduino.forBlock.leaphy_original_set_motor = (block) => {
		const dropdown_Type = block.getFieldValue("MOTOR_TYPE");
		const speed =
			arduino.valueToCode(block, "MOTOR_SPEED", arduino.ORDER_ATOMIC) || "100";
		const motor = dropdown_Type === "9" ? "left" : "right";
		const pins = getOriginalMotorPins(arduino.boardType)[motor];

		addOriginalMotorCode();

		return `setMotorSpeed(${pins.direction}, ${pins.pwm}, ${compensateSpeed(speed, debugMotor(motor, speed))});\n`;
	};

	arduino.forBlock.leaphy_click_set_motor =
		arduino.forBlock.leaphy_original_set_motor;

	arduino.forBlock.leaphy_original_move_motors = (block) => {
		const direction = block.getFieldValue("MOTOR_DIRECTION") as MotorDirection;
		const speed =
			arduino.valueToCode(block, "MOTOR_SPEED", arduino.ORDER_ATOMIC) || "100";
		const motorPins = getOriginalMotorPins(arduino.boardType);

		addOriginalMotorCode();

		// 1 is forward, the same as a positive speed in the block for a single motor
		const motorDirections: Record<MotorDirection, [number, number]> = {
			[MotorDirection.FORWARD]: [1, 1],
			[MotorDirection.BACKWARD]: [0, 0],
			[MotorDirection.LEFT]: [0, 1],
			[MotorDirection.RIGHT]: [1, 0],
		};
		const [left, right] = motorDirections[direction];
		const leftSpeed = debugMotor("left", speed, !!left);
		const rightSpeed = debugMotor("right", speed, !!right);

		return (
			`setMotorSpeed(${motorPins.left.direction}, ${motorPins.left.pwm}, ${left}, ${compensateSpeed(speed, leftSpeed)});\n` +
			`setMotorSpeed(${motorPins.right.direction}, ${motorPins.right.pwm}, ${right}, ${compensateSpeed(speed, rightSpeed)});\n`
		);
	};

	arduino.forBlock.leaphy_original_buzz = (block) => {
		arduino.addInclude("arduino", "#include <Arduino.h>");
		const pin = arduino.getPinMapping(block, "PIN", "4");
		arduino.reservePin(block, pin, arduino.PinTypes.OUTPUT, "Buzzer");
		arduino.addSetup(`io_${pin}`, `pinMode(${pin}, OUTPUT);`, false);
		const frequency =
			arduino.valueToCode(block, "FREQUENCY", arduino.ORDER_ATOMIC) || "0";
		const duration =
			arduino.valueToCode(block, "DURATION", arduino.ORDER_ATOMIC) || "0";
		return `tone(${pin}, ${frequency}, ${duration});\n`;
	};

	arduino.forBlock.leaphy_original_servo_set = (block) => {
		setupStarlingServos(block);

		const motor = block.getFieldValue("MOTOR");
		const speed =
			arduino.valueToCode(block, "SPEED", arduino.ORDER_ATOMIC) || "100";
		const direction = motor === "left" ? 1 : -1;

		const debug = arduino.createDebug("original-servo", {
			type: "motors",
			values: 2,
			name: arduino.debugName("DEBUG_STARLING_MOTORS"),
		});
		return `servo_${motor}.write(90 + 90*${debug(`${speed}*${direction}`, motor === "left" ? 0 : 1)}/100);\n`;
	};

	arduino.forBlock.leaphy_original_servo_move = (block) => {
		setupStarlingServos(block);

		const MOTOR_SPEEDS: Record<string, [number, number]> = {
			forward: [1, -1],
			backward: [-1, 1],
			left: [-1, -1],
			right: [1, 1],
		};
		const direction = block.getFieldValue("DIRECTION");
		const speed =
			arduino.valueToCode(block, "SPEED", arduino.ORDER_ATOMIC) || "100";
		const motor_left = MOTOR_SPEEDS[direction][0];
		const motor_right = MOTOR_SPEEDS[direction][1];

		const debug = arduino.createDebug("original-servo", {
			type: "motors",
			values: 2,
			name: arduino.debugName("DEBUG_STARLING_MOTORS"),
		});
		return (
			`servo_left.write(90 + 90*${debug(`${speed}*${motor_left}`, 0)}/100);\n` +
			`servo_right.write(90 + 90*${debug(`${speed}*${motor_right}`, 1)}/100);\n`
		);
	};
}

export default getCodeGenerators;
