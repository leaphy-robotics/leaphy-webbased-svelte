/**
 * A scripted stand-in for the model, used when no key is configured and in the
 * client's tests. It reacts to a few keywords so every kind of answer can be
 * tried without an AI: hints, blocks with gaps, wiring, animations, extension
 * cards, a guided project, and a snippet that fails its check
 * first. It is not a teacher; it only says what a teacher might.
 */
import type { ToolCall, TurnEvent, TurnRequest } from "./protocol.ts";

const ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";

/** Nine alphanumeric characters, the id shape Mistral itself uses. */
function callId(): string {
	let id = "";
	for (let i = 0; i < 9; i++) {
		id += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
	}
	return id;
}

function say(text: string): TurnEvent[] {
	return (text.match(/\S+\s*/g) ?? []).map((delta) => ({
		type: "text",
		delta,
	}));
}

function call(name: ToolCall["name"], args: ToolCall["args"]): TurnEvent {
	return { type: "tool_call", call: { id: callId(), name, args } };
}

const replies = (...options: string[]) =>
	call("suggest_replies", { replies: options });

const SONAR = "leaphy_sonar_read(TRIG_PIN=7, ECHO_PIN=8)";

const READ_SENSOR = `leaphy_serial_print_value(NAME="distance", VALUE=${SONAR})`;

const DECIDE = `controls_if(IF0=logic_compare(OP=LT, A=${SONAR}, B=___)) DO0 {
  ___
}`;

const REACT = `controls_repeat_forever() DO {
  controls_if(IF0=logic_compare(OP=LT, A=${SONAR}, B=10)) DO0 {
    leaphy_original_servo_move(DIRECTION=___, SPEED=___)
  } ELSE {
    ___
  }
}`;

/** What the mock says when a step of its project starts, by step number (from 1). */
function introduce(step: number): TurnEvent[] {
	switch (step) {
		case 1:
			return [
				...say(
					"Your distance sensor sees with sound. Watch how:\n[[show]]\nNow plug it in, like this:\n[[show]]\nPress **I did this** when it's in.",
				),
				call("show_animation", {
					id: "leaphy_sonar_read",
					steps: [
						"Trig on pin 7 sends out a click of sound.",
						"The sound bounces off the wall in front of your robot.",
						"Echo on pin 8 hears it return: the longer it took, the further the wall.",
					],
				}),
				call("show_wiring", { code: SONAR }),
			];
		case 2:
			return [
				...say(
					"Now let's read the sensor. Put this in your program:\n[[show]]\nYou choose what it says in front of the number.",
				),
				call("show_blocks", { code: READ_SENSOR }),
				replies("What is Trig and Echo?", "I'm stuck"),
			];
		case 3:
			return [
				...say(
					"Time to decide. When is the wall close?\n[[show]]\nYou pick the number and what happens then.",
				),
				call("show_blocks", { code: DECIDE }),
				replies("What number is close?", "I'm stuck"),
			];
		case 4:
			return [
				...say(
					"Almost there. Make the robot react, again and again:\n[[show]]\nThe gaps are yours.",
				),
				call("show_blocks", { code: REACT }),
				replies("Why repeat forever?", "I'm stuck"),
			];
		default:
			return [
				...say(
					"Last step: press **Upload to robot** and put your robot in front of a wall.",
				),
				replies("It works!", "It doesn't stop"),
			];
	}
}

function afterTool(request: TurnRequest): TurnEvent[] | undefined {
	const last = request.messages.at(-1);
	if (last?.role !== "tool") return undefined;

	if (last.content.startsWith("ERROR")) {
		const question = request.messages.findLast(({ role }) => role === "user");
		const rewrite = question?.content.includes("rewrite");
		if (last.name === "show_blocks")
			return [
				...(rewrite ? say("Second try:\n[[show]]") : []),
				call("show_blocks", { code: DECIDE }),
				replies("I'm stuck"),
			];
		return say("Let me explain that in words instead.");
	}

	const plan = request.context.plan;
	const current = plan ? plan.steps.findIndex((step) => !step.done) + 1 : 0;
	switch (last.name) {
		case "set_plan":
			return introduce(1);
		case "complete_step":
			return current
				? [...say("Nice work, that's exactly right. "), ...introduce(current)]
				: say(
						"You did it! Upload your program and watch your robot do the work.",
					);
		default:
			return [];
	}
}

export function mockTurn(request: TurnRequest): TurnEvent[] {
	const followUp = afterTool(request);
	if (followUp) return [...followUp, { type: "done" }];

	const last = request.messages.at(-1);
	const text = (last?.role === "user" ? last.content : "").toLowerCase();
	const { context } = request;
	const has = (...words: string[]) => words.some((word) => text.includes(word));

	let events: TurnEvent[];
	if (has("pressed add on the")) {
		events = [
			...say("Great, the new blocks are in your toolbox. Let's use them."),
			replies("What can they do?"),
		];
	} else if (has('pressed "give me a hint"')) {
		events = [
			...say(
				"Look at the blocks in the picture one by one, and find the first one that isn't in your program yet.",
			),
			replies("I'm still stuck"),
		];
	} else if (has('pressed "check my blocks"')) {
		const step = (context.plan?.steps.findIndex((s) => !s.done) ?? -1) + 1;
		const needs = [/./, /leaphy_sonar_read/, /controls_if/, /controls_repeat/];
		events = needs[step - 1]?.test(context.program)
			? [call("complete_step", {})]
			: [
					...say(
						"Not quite yet. Look at the blocks I showed for this step: one of them is still missing from your program.",
					),
					replies("Show me again", "I'm stuck"),
				];
	} else if (has('pressed "i did this"')) {
		const step = (context.plan?.steps.findIndex((s) => !s.done) ?? -1) + 1;
		events = step
			? introduce(step)
			: say(
					"You did it! Upload your program and watch your robot do the work.",
				);
	} else if (has("pressed explain", "explain my program")) {
		events = [
			...say(
				"This block keeps doing everything inside it, over and over, for as long as your robot is on.\n[[show]]",
			),
			call("show_animation", {
				id: "controls_repeat_forever",
				steps: [
					"Your robot starts at the top of the loop.",
					"It runs each block inside, one after the other.",
					"At the bottom it jumps back up and starts again.",
				],
			}),
			replies("Why forever?", "What goes inside?"),
		];
	} else if (has("how this works")) {
		events = [
			...say(
				"You just saw how the sensor measures. In your program that number goes into a comparison. What would you like to know about it?",
			),
			replies("What number is close?", "Why does it jump around?"),
		];
	} else if (has("project", "wall", "avoid", "muur")) {
		events = [
			...say(
				"Good plan. Let's build a wall stopper together, one step at a time. ",
			),
			call("set_plan", {
				title: "Stop before the wall",
				steps: [
					{
						title: "Plug in the distance sensor",
						task: "Plug the distance sensor into the connector in the picture.",
						check: "self",
					},
					{
						title: "Read the distance",
						task: "Show the distance on the screen with the two blocks below.",
						check: "blocks",
					},
					{
						title: "Decide when the wall is close",
						task: "Add an if block that compares the distance with a number you choose.",
						check: "blocks",
					},
					{
						title: "Make the robot react, forever",
						task: "Put your if inside repeat forever and make the robot stop or drive.",
						check: "blocks",
					},
					{
						title: "Upload and try it",
						task: "Press Upload to robot and put your robot in front of a wall.",
						check: "self",
					},
				],
			}),
		];
	} else if (has("phone", "bluetooth")) {
		events = [
			...say(
				"There is no phone control, but Bluetooth lets you steer your robot from your keyboard. It runs on the Arduino Nano ESP32 board, and your robot can hold either board:\n[[show]]\nThe name is printed on the board.",
			),
			call("suggest_extension", { id: "l_ble" }),
		];
	} else if (has("list")) {
		events = [
			...say(
				"For that you need lists. They're an extra you can add:\n[[show]]",
			),
			call("suggest_extension", { id: "l_lists" }),
			replies("What is a list?"),
		];
	} else if (has("leak")) {
		// A model that writes its blocks as text: the student must never see the code
		events = [
			...say(
				"Put this under your loop:\n\nleaphy_original_servo_move(DIRECTION=forward, SPEED=___)\n\nYou choose the speed.",
			),
		];
	} else if (has("wiring", "plug", "aansluit")) {
		events = [
			...say(
				"Here is where the distance sensor goes:\n[[show]]\nPush the plug in until it clicks.",
			),
			call("show_wiring", { code: SONAR }),
		];
	} else if (has("invalid")) {
		// A snippet that fails its check: the student must never see this one
		events = [
			...say("Try it like this:\n[[show]]"),
			call("show_blocks", { code: "robot_stop_at_wall(DISTANCE=10)" }),
		];
	} else if (has("stuck", "show me")) {
		events = [
			...say(
				"Here it is with one gap left for you:\n[[show]]\nWhat goes in the gap?",
			),
			call("show_blocks", { code: DECIDE }),
			replies("What goes in the gap?"),
		];
	} else if (has("expect", "wrong", "doesn't", "drives")) {
		events = [
			...say(
				"Let's find out together. What did you expect your robot to do, and what does it do instead?",
			),
			replies("It should stop, but it drives on", "Nothing happens"),
		];
	} else {
		events = [
			...say(
				`I'm the practice help robot, so no real AI is answering. I can see your ${context.robot.name}. Try asking for a project, the wiring, or say that you're stuck.`,
			),
			replies("Make my robot avoid walls", "Show the wiring", "I'm stuck"),
		];
	}

	return [...events, { type: "done" }];
}
