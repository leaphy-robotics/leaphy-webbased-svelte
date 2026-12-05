// TEMPORARY: component lab for refining shadows and shapes. Delete src/lab and lab.html when done.
import "../app.css";
import { mount } from "svelte";
import Lab from "./Lab.svelte";

export default mount(Lab, { target: document.getElementById("lab") });
