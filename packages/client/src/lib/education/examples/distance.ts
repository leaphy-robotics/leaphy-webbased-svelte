import robotsGroups from "$domain/robots.groups";
import { RobotType } from "$domain/robots.types";
import icon from "./distance.svg";

export default {
	name: "EXAMPLE_NAME_DISTANCE",
	sketch: () => import("./distance.json"),
	boards: [...robotsGroups.ALL, -RobotType.L_FLITZ_NANO],
	icon,
};
