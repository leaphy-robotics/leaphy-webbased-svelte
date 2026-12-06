import robotsGroups from "$domain/robots.groups";
import icon from "./hand_sensor.svg";

export default {
	name: "EXAMPLE_NAME_HAND_SENSOR",
	sketch: () => import("./hand_sensor.json"),
	boards: robotsGroups.L_FLITZ_ALL,
	icon,
};
