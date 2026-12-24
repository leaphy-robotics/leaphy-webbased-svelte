import left from "./left.svg";
import right from "./right.svg";

const mappings = { "+": "connector0pin", "-": "connector1pin" };

/** The motors look the same, so they have the letter of their block: Motor_L and Motor_R */
export const MotorLeft = { schema: left, mappings };
export const MotorRight = { schema: right, mappings };
