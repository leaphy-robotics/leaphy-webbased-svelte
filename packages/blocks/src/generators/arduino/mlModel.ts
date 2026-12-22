export interface TrainedLayer {
	/** Weights as stored by TensorFlow.js: one row per input, one column per unit */
	kernel: number[][];
	bias: number[];
}

function literal(value: number) {
	if (!Number.isFinite(value))
		throw new Error("model contains a non-finite value");

	return `${value.toExponential(8)}f`;
}

function row(values: number[]) {
	return `{${values.map(literal).join(", ")}}`;
}

/**
 * Turns a trained network of dense layers into a C++ `ml_predict` function. Hidden layers use relu,
 * the last layer uses softmax.
 *
 * Everything is prefixed with `ml_`: Arduino defines short names such as `B0` as macros.
 */
export function generateModelCode(layers: TrainedLayer[]): string {
	const weights: string[] = [];
	const steps: string[] = [];
	let source = "ml_in";

	layers.forEach(({ kernel, bias }, index) => {
		const inputs = kernel.length;
		const units = bias.length;
		const isOutput = index === layers.length - 1;
		const target = isOutput ? "ml_out" : `ml_layer_${index}`;

		const rows = bias.map((_, unit) =>
			row(kernel.map((inputWeights) => inputWeights[unit])),
		);
		weights.push(
			`const float ml_weights_${index}[${units}][${inputs}] = {\n  ${rows.join(",\n  ")}\n};`,
			`const float ml_bias_${index}[${units}] = ${row(bias)};`,
		);

		if (!isOutput) steps.push(`  float ${target}[${units}];`);
		steps.push(
			`  for (int unit = 0; unit < ${units}; unit++) {`,
			`    float sum = ml_bias_${index}[unit];`,
			`    for (int i = 0; i < ${inputs}; i++) sum += ml_weights_${index}[unit][i] * ${source}[i];`,
			`    ${target}[unit] = ${isOutput ? "sum" : "sum > 0 ? sum : 0"};`,
			"  }",
		);
		source = target;
	});

	// Subtracting the highest value first keeps expf from overflowing
	const classes = layers[layers.length - 1].bias.length;
	steps.push(
		"  float highest = ml_out[0];",
		`  for (int i = 1; i < ${classes}; i++) if (ml_out[i] > highest) highest = ml_out[i];`,
		"  float total = 0;",
		`  for (int i = 0; i < ${classes}; i++) {`,
		"    ml_out[i] = expf(ml_out[i] - highest);",
		"    total += ml_out[i];",
		"  }",
		`  for (int i = 0; i < ${classes}; i++) ml_out[i] /= total;`,
	);

	return `${weights.join("\n")}\n\nvoid ml_predict(const float *ml_in, float *ml_out) {\n${steps.join("\n")}\n}\n`;
}

/** Projects saved before models were converted in the browser contain a TensorFlow Lite model */
export function isTensorFlowLiteModel(modelHeaders: string | null) {
	return !!modelHeaders?.includes("model_data");
}
