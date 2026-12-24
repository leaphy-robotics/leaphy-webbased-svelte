export interface Component {
	schema: string;
	mappings: Record<string, string>;
}

export { default as Button } from "./button";
export { default as Delphi } from "./delphi";
export { default as Gas } from "./gas";
export { default as GestureLight } from "./gesture-light";
export { default as Led } from "./led";
export { default as LightSensor } from "./light-sensor";
export { default as LineSensor } from "./line-sensor";
export { default as MotorShield } from "./motor-shield";
export { default as Murphy } from "./murphy";
export { default as MurphyI2C } from "./murphy-i2c";
export { default as RGBFlitz } from "./rgb-flitz";
export { default as servo } from "./servo";
export { default as ToF } from "./ToF";
export { default as Temperature } from "./temperature";
export { MotorLeft, MotorRight } from "./tt-motor";
export { default as Ultrasonic } from "./ultrasonic";
