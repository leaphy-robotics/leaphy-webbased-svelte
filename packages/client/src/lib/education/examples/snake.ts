import robotsGroups from "$domain/robots.groups";
import icon from "./snake.svg";

export default {
	name: "EXAMPLE_NAME_SNAKE",
	sketch: () => import("./snake.json"),
	boards: robotsGroups.L_ARDUINO_ALL,
	icon,
};
