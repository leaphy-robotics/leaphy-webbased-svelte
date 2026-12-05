<script lang="ts">
/**
 * TEMPORARY component lab: a place to refine the hard "key" shadows, hover
 * states and shapes of buttons, robot cards and popups before they go into
 * the real components. Open /lab.html on the dev server. Delete src/lab and
 * lab.html when the values are settled.
 */
import {
	faArrowRight,
	faBold,
	faCheck,
	faCircleQuestion,
	faCode,
	faCopy,
	faFloppyDisk,
	faFolderOpen,
	faGear,
	faItalic,
	faMagnifyingGlass,
	faMoon,
	faPen,
	faPlay,
	faPlug,
	faRotateLeft,
	faSliders,
	faSpinner,
	faSun,
	faTrash,
	faUpload,
	faXmark,
} from "@fortawesome/free-solid-svg-icons";
import cppIcon from "$assets/robots/icons/l_c++.svg";
import flitzIcon from "$assets/robots/icons/l_flitz.svg";
import megaIcon from "$assets/robots/icons/l_mega.svg";
import microPythonIcon from "$assets/robots/icons/l_micropython.svg";
import nanoIcon from "$assets/robots/icons/l_nano.svg";
import originalIcon from "$assets/robots/icons/l_original.svg";
import starlingIcon from "$assets/robots/icons/l_starling.svg";
import unoIcon from "$assets/robots/icons/l_uno.svg";
import StatusBanner from "$components/app/StatusBanner.svelte";
import { Icon } from "$lib/components/ui/icon/index.js";
import "./lab.css";
import UploadPopup from "./UploadPopup.svelte";
import UploadRobot from "./UploadRobot.svelte";

/* ---------------- Tuner ---------------- */

type Tune = {
	keyDepth: number;
	keyDepthGiant: number;
	keyLift: number;
	keyNeutral: number;
	tileDepth: number;
	tileLift: number;
	tileRadius: number;
	tileBorder: number;
	tileNeutral: number;
	dlgDepth: number;
	dlgRadius: number;
	dlgBorder: number;
	dlgNeutral: number;
};

const defaults: Tune = {
	keyDepth: 4,
	keyDepthGiant: 7,
	keyLift: 2,
	keyNeutral: 26,
	tileDepth: 5,
	tileLift: 3,
	tileRadius: 20,
	tileBorder: 2,
	tileNeutral: 20,
	dlgDepth: 6,
	dlgRadius: 38,
	dlgBorder: 2,
	dlgNeutral: 30,
};

const STORE = "leaphy-lab-tune";
const saved = (() => {
	try {
		return JSON.parse(localStorage.getItem(STORE) ?? "{}");
	} catch {
		return {};
	}
})();
const t = $state<Tune>({ ...defaults, ...saved });
$effect(() => {
	localStorage.setItem(STORE, JSON.stringify(t));
});

type Slider = {
	key: keyof Tune;
	label: string;
	min: number;
	max: number;
	unit: string;
};
const groups: { title: string; icon: typeof faUpload; sliders: Slider[] }[] = [
	{
		title: "Buttons",
		icon: faUpload,
		sliders: [
			{ key: "keyDepth", label: "Shadow depth", min: 0, max: 8, unit: "px" },
			{
				key: "keyDepthGiant",
				label: "Giant shadow depth",
				min: 0,
				max: 12,
				unit: "px",
			},
			{ key: "keyLift", label: "Hover lift", min: 0, max: 4, unit: "px" },
			{
				key: "keyNeutral",
				label: "Outline shadow tone",
				min: 10,
				max: 60,
				unit: "%",
			},
		],
	},
	{
		title: "Robot cards",
		icon: faPlug,
		sliders: [
			{ key: "tileDepth", label: "Shadow depth", min: 0, max: 10, unit: "px" },
			{ key: "tileLift", label: "Hover lift", min: 0, max: 8, unit: "px" },
			{
				key: "tileRadius",
				label: "Corner radius",
				min: 8,
				max: 32,
				unit: "px",
			},
			{ key: "tileBorder", label: "Border", min: 0, max: 4, unit: "px" },
			{
				key: "tileNeutral",
				label: "Rest shadow tone",
				min: 8,
				max: 50,
				unit: "%",
			},
		],
	},
	{
		title: "Popups",
		icon: faFolderOpen,
		sliders: [
			{ key: "dlgDepth", label: "Shadow depth", min: 0, max: 12, unit: "px" },
			{
				key: "dlgRadius",
				label: "Corner radius",
				min: 12,
				max: 40,
				unit: "px",
			},
			{ key: "dlgBorder", label: "Border", min: 0, max: 3, unit: "px" },
			{ key: "dlgNeutral", label: "Shadow tone", min: 10, max: 60, unit: "%" },
		],
	},
];

const vars = $derived(
	[
		`--key-depth: ${t.keyDepth}px`,
		`--key-depth-giant: ${t.keyDepthGiant}px`,
		`--key-lift: ${t.keyLift}px`,
		`--key-neutral: ${t.keyNeutral}%`,
		`--tile-depth: ${t.tileDepth}px`,
		`--tile-lift: ${t.tileLift}px`,
		`--tile-radius: ${t.tileRadius}px`,
		`--tile-border: ${t.tileBorder}px`,
		`--tile-neutral: ${t.tileNeutral}%`,
		`--dlg-depth: ${t.dlgDepth}px`,
		`--dlg-radius: ${t.dlgRadius}px`,
		`--dlg-border: ${t.dlgBorder}px`,
		`--dlg-neutral: ${t.dlgNeutral}%`,
	].join("; "),
);

// Nested corners (DESIGN.md 5): a 12px icon tile in 24px padding plus the border.
const dlgSuggested = $derived(12 + 24 + t.dlgBorder);

let copyState = $state<"idle" | "copied" | "failed">("idle");
async function copyCss() {
	try {
		await navigator.clipboard.writeText(
			`:root {\n\t${vars.split("; ").join(";\n\t")};\n}\n`,
		);
		copyState = "copied";
	} catch {
		copyState = "failed";
	}
	setTimeout(() => (copyState = "idle"), 2400);
}
function reset() {
	Object.assign(t, defaults);
}

let tunerOpen = $state(false);
// Magnifies the components (not the tuner) for close-up inspection.
let zoom = $state(Number(localStorage.getItem("leaphy-lab-zoom") ?? 1));
$effect(() => {
	localStorage.setItem("leaphy-lab-zoom", String(zoom));
});
let dark = $state(localStorage.getItem("leaphy-lab-dark") === "1");
$effect(() => {
	localStorage.setItem("leaphy-lab-dark", dark ? "1" : "0");
});

/* ---------------- Pages ---------------- */

const pages = [
	{ id: "buttons", label: "Buttons", icon: faUpload },
	{ id: "robots", label: "Robot cards", icon: faPlug },
	{ id: "popups", label: "Popups", icon: faFolderOpen },
	{ id: "surfaces", label: "Inputs & bits", icon: faPen },
] as const;
type PageId = (typeof pages)[number]["id"];
const readHash = () =>
	(pages.find((p) => `#${p.id}` === location.hash)?.id ?? "buttons") as PageId;
let page = $state<PageId>(readHash());
$effect(() => {
	const onHash = () => (page = readHash());
	window.addEventListener("hashchange", onHash);
	return () => window.removeEventListener("hashchange", onHash);
});

const states = [
	{ label: "Rest", cls: "" },
	{ label: "Hover", cls: "is-hover" },
	{ label: "Pressed", cls: "is-active" },
	{ label: "Focus", cls: "is-focus" },
	{ label: "Disabled", cls: "" },
	{ label: "Loading", cls: "" },
];

const variants = [
	{ id: "primary", label: "Primary", text: "Upload", icon: faUpload },
	{ id: "outline", label: "Outline", text: "Save", icon: faFloppyDisk },
	{ id: "danger", label: "Danger", text: "Delete", icon: faTrash },
	{ id: "ghost", label: "Ghost", text: "Open", icon: faFolderOpen },
];

let uploading = $state(false);
function fakeUpload() {
	uploading = true;
	setTimeout(() => (uploading = false), 1800);
}

/* Robot data copied from src/lib/domain/robots.ts (icons and names only). */
const robotRows = [
	[
		{ id: "l_flitz_nano", name: "Leaphy Flitz", icon: flitzIcon },
		{ id: "l_original", name: "Leaphy Original", icon: originalIcon },
		{ id: "l_starling", name: "Leaphy Starling", icon: starlingIcon },
	],
	[
		{ id: "l_uno", name: "Arduino Uno", icon: unoIcon },
		{ id: "l_nano", name: "Arduino Nano", icon: nanoIcon },
		{ id: "l_mega", name: "Arduino Mega", icon: megaIcon },
	],
	[
		{ id: "l_cpp", name: "C++", icon: cppIcon },
		{ id: "l_micropython", name: "MicroPython", icon: microPythonIcon },
	],
];
let tileStyle = $state<"below" | "inside">("below");
let selectedRobot = $state("l_original");
const connectedRobot = "l_flitz_nano";

/* Real modal, using <dialog> for focus trap, Escape and focus return. */
let modal = $state<HTMLDialogElement | null>(null);
let deleting = $state(false);
let deleted = $state(false);
function confirmDelete() {
	deleting = true;
	setTimeout(() => {
		deleting = false;
		deleted = true;
		modal?.close();
	}, 1200);
}

type Scene =
	| "connecting"
	| "compiling"
	| "ready"
	| "uploading"
	| "done"
	| "error";
const scenes: { id: Scene; label: string }[] = [
	{ id: "connecting", label: "Connect" },
	{ id: "compiling", label: "Compile" },
	{ id: "ready", label: "Ready" },
	{ id: "uploading", label: "Send" },
	{ id: "done", label: "Done" },
	{ id: "error", label: "Failed" },
];
let scene = $state<Scene>("uploading");
let failedStep = $state(3);
let playing = $state(false);
let timers: ReturnType<typeof setTimeout>[] = [];
function stopPlay() {
	for (const t of timers) clearTimeout(t);
	timers = [];
	playing = false;
}
// Roughly the real timings of an upload to an Arduino Nano.
function playUpload() {
	stopPlay();
	playing = true;
	const plan: [Scene, number][] = [
		["connecting", 0],
		["compiling", 1600],
		["ready", 5200],
		["uploading", 6400],
		["done", 10400],
	];
	for (const [s, at] of plan) timers.push(setTimeout(() => (scene = s), at));
	timers.push(setTimeout(() => (playing = false), 10400));
}

const uploadSteps = [
	{ label: "Connect to your robot", done: true },
	{ label: "Turn your program into robot code", done: true },
	{ label: "Get the robot ready", done: false, active: true },
	{ label: "Send the program to your robot", done: false },
];

let segment = $state("blocks");
let projectName = $state("Line follower");
let nameError = $state("");
function validateName() {
	nameError = projectName.trim()
		? ""
		: "Give your project a name so you can find it again.";
}
</script>

<div class="lab" data-color-scheme={dark ? "dark" : "light"} style={vars}>
	<header class="lab-band">
		<div class="flex items-center gap-3">
			<span class="lab-badge">Temporary</span>
			<h1 class="text-[22px] text-white">Component lab</h1>
		</div>
		<nav aria-label="Lab pages" class="flex flex-wrap gap-2">
			{#each pages as p}
				<a
					href="#{p.id}"
					class="band-tab"
					aria-current={page === p.id ? "page" : undefined}
				>
					<Icon icon={p.icon} class="size-4" />
					{p.label}
				</a>
			{/each}
		</nav>
	</header>

	<div class="lab-body">
		<!-- ================= Tuner ================= -->
		<aside class="tuner" aria-label="Shadow and shape tuner">
			<div class="flex items-center justify-between gap-3">
				<h2 class="text-[18px]">Tune</h2>
				<button
					class="key key-outline key-sm tuner-toggle"
					aria-expanded={tunerOpen}
					aria-controls="tuner-body"
					onclick={() => (tunerOpen = !tunerOpen)}
				>
					<Icon icon={faSliders} />{tunerOpen ? "Hide sliders" : "Show sliders"}
				</button>
				<button
					class="key key-ghost key-icon key-sm"
					aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
					data-tip={dark ? "Light theme" : "Dark theme"}
					onclick={() => (dark = !dark)}
				>
					<Icon icon={dark ? faSun : faMoon} />
				</button>
			</div>
			<div id="tuner-body" class="tuner-body" class:open={tunerOpen}>
			<label class="flex flex-col gap-2">
				<span class="flex justify-between text-[13px] font-semibold">
					<span>Magnify components</span>
					<span class="tabular-nums">{zoom}×</span>
				</span>
				<input type="range" min="1" max="4" step="0.5" bind:value={zoom} />
			</label>
			<div class="tuner-groups">
				{#each groups as g}
					<fieldset class="flex flex-col gap-4">
						<legend class="mb-3 flex items-center gap-2 text-[13px] font-semibold text-muted-foreground uppercase tracking-wide">
							<Icon icon={g.icon} class="size-4" />{g.title}
						</legend>
						{#each g.sliders as s}
							<label class="flex flex-col gap-2">
								<span class="flex justify-between text-[13px]">
									<span>{s.label}</span>
									<span class="tabular-nums font-semibold">{t[s.key]}{s.unit}</span>
								</span>
								<input type="range" min={s.min} max={s.max} step="1" bind:value={t[s.key]} />
							</label>
						{/each}
						{#if g.title === "Popups"}
							<p class="text-[13px] text-muted-foreground">
								Nested-corner rule: a 12px icon tile in 24px padding wants
								<button class="lab-link" onclick={() => (t.dlgRadius = dlgSuggested)}>{dlgSuggested}px</button>.
							</p>
						{/if}
					</fieldset>
				{/each}
			</div>
			<div class="flex flex-wrap gap-3">
				<button class="key key-primary key-sm grow" onclick={copyCss}>
					<Icon icon={copyState === "copied" ? faCheck : faCopy} />
					{copyState === "copied" ? "Copied" : "Copy CSS"}
				</button>
				<button class="key key-outline key-sm" onclick={reset}>
					<Icon icon={faRotateLeft} />Reset
				</button>
			</div>
			<p role="status" class="min-h-5 text-[13px] text-muted-foreground">
				{#if copyState === "copied"}The values are on your clipboard as CSS variables.{/if}
				{#if copyState === "failed"}We couldn't reach the clipboard. Select the values above and copy them by hand.{/if}
			</p>
			</div>
		</aside>

		<!-- ================= Pages ================= -->
		<main class="lab-main" style="zoom: {zoom}">
			{#if page === "buttons"}
				<section class="flex flex-col gap-6">
					<h2 class="lab-h">Giant buttons</h2>
					<div class="panel flex flex-wrap items-end gap-8">
						<button class="key key-primary key-giant" onclick={fakeUpload} disabled={uploading} aria-busy={uploading}>
							{#if uploading}
								<span class="key-spinner"><Icon icon={faSpinner} class="animate-spin" /></span>
							{/if}
							<span class="key-label" class:invisible={uploading}><Icon icon={faUpload} />Upload to robot</span>
						</button>
						<button class="key key-outline key-giant">
							<Icon icon={faCode} />Show code
						</button>
						<button class="key key-primary key-giant key-icon" aria-label="Upload to robot" data-tip="Upload to robot">
							<Icon icon={faUpload} />
						</button>
					</div>
					<p class="text-[13px] text-muted-foreground">Click the first one: it shows the loading state for a moment, with no width jump.</p>
				</section>

				<section class="flex flex-col gap-6">
					<h2 class="lab-h">Every state, side by side</h2>
					<div class="panel overflow-x-auto">
						<table class="states">
							<thead>
								<tr>
									<th scope="col"><span class="sr-only">State</span></th>
									{#each variants as v}<th scope="col">{v.label}</th>{/each}
								</tr>
							</thead>
							<tbody>
								{#each states as s}
									<tr>
										<th scope="row">{s.label}</th>
										{#each variants as v}
											<td>
												<button
													class="key key-{v.id} {s.cls}"
													disabled={s.label === "Disabled" || s.label === "Loading"}
													aria-busy={s.label === "Loading" || undefined}
													tabindex="-1"
												>
													{#if s.label === "Loading"}
														<span class="key-spinner"><Icon icon={faSpinner} class="animate-spin" /></span>
													{/if}
													<span class="key-label" class:invisible={s.label === "Loading"}><Icon icon={v.icon} />{v.text}</span>
												</button>
											</td>
										{/each}
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
					<p class="text-[13px] text-muted-foreground">These are frozen copies. Hover, press and tab through the live ones below to feel the motion.</p>
				</section>

				<section class="flex flex-col gap-6">
					<h2 class="lab-h">Sizes</h2>
					<div class="panel flex flex-wrap items-end gap-6">
						<button class="key key-primary key-giant"><Icon icon={faUpload} />Giant 72</button>
						<button class="key key-primary key-lg"><Icon icon={faUpload} />Large 48</button>
						<button class="key key-primary"><Icon icon={faUpload} />Default 40</button>
						<button class="key key-primary key-sm"><Icon icon={faUpload} />Header 36</button>
						<button class="key key-outline key-icon" aria-label="Settings" data-tip="Settings"><Icon icon={faGear} /></button>
						<button class="key key-outline key-icon key-sm" aria-label="Search blocks" data-tip="Search blocks"><Icon icon={faMagnifyingGlass} /></button>
					</div>
				</section>

				<section class="flex flex-col gap-6">
					<h2 class="lab-h">On the header band</h2>
					<div class="band-demo">
						<div class="flex items-center gap-2">
							<button class="key key-band-ghost key-sm"><Icon icon={faFolderOpen} />Project</button>
							<button class="key key-band-ghost key-sm"><Icon icon={faPen} />Edit</button>
							<button class="key key-band-ghost key-sm"><Icon icon={faCircleQuestion} />Help</button>
						</div>
						<div class="flex items-center gap-2">
							<button class="key key-band-ghost key-sm key-icon" aria-label="Undo" data-tip="Undo"><Icon icon={faRotateLeft} /></button>
							<button class="key key-band key-sm"><Icon icon={faPlug} />Connect</button>
							<button class="key key-band key-sm"><Icon icon={faUpload} />Upload to robot</button>
						</div>
					</div>
				</section>
			{:else if page === "robots"}
				<section class="flex flex-col gap-6">
					<div class="flex flex-wrap items-center justify-between gap-4">
						<h2 class="lab-h">Pick your robot</h2>
						<div class="segmented" role="radiogroup" aria-label="Label position">
							<button role="radio" aria-checked={tileStyle === "below"} onclick={() => (tileStyle = "below")}>Name below</button>
							<button role="radio" aria-checked={tileStyle === "inside"} onclick={() => (tileStyle = "inside")}>Name inside</button>
						</div>
					</div>
					<div class="robot-stage">
						{#each robotRows as row}
							<ul class="flex flex-wrap justify-center gap-6">
								{#each row as r (r.id)}
									<li>
										<button
											class="robot {tileStyle}"
											class:connected={r.id === connectedRobot}
											aria-pressed={selectedRobot === r.id}
											onclick={() => (selectedRobot = r.id)}
										>
											<span class="robot-face">
												<img src={r.icon} alt="" />
												{#if r.id === connectedRobot}
													<span class="robot-badge badge-on"><Icon icon={faPlug} class="size-3" label="Connected" /></span>
												{:else if selectedRobot === r.id}
													<span class="robot-badge badge-picked"><Icon icon={faCheck} class="size-3" label="Selected" /></span>
												{/if}
												{#if tileStyle === "inside"}<span class="robot-name">{r.name}</span>{/if}
											</span>
											{#if tileStyle === "below"}<span class="robot-name">{r.name}</span>{/if}
										</button>
									</li>
								{/each}
							</ul>
						{/each}
					</div>
				</section>

				<section class="flex flex-col gap-6">
					<h2 class="lab-h">Frozen states</h2>
					<div class="robot-stage frozen">
						{#each [{ l: "Rest", c: "" }, { l: "Hover", c: "is-hover" }, { l: "Pressed", c: "is-active" }, { l: "Focus", c: "is-focus" }, { l: "Selected", c: "" }, { l: "Connected", c: "connected" }] as s}
							<div class="flex flex-col items-center gap-3">
								<button class="robot {tileStyle} {s.c}" tabindex="-1" aria-pressed={s.l === "Selected"}>
									<span class="robot-face">
										<img src={originalIcon} alt="" />
										{#if s.l === "Connected"}<span class="robot-badge badge-on"><Icon icon={faPlug} class="size-3" /></span>{/if}
										{#if s.l === "Selected"}<span class="robot-badge badge-picked"><Icon icon={faCheck} class="size-3" /></span>{/if}
										{#if tileStyle === "inside"}<span class="robot-name">Leaphy Original</span>{/if}
									</span>
									{#if tileStyle === "below"}<span class="robot-name">Leaphy Original</span>{/if}
								</button>
								<span class="text-[13px] text-muted-foreground">{s.l}</span>
							</div>
						{/each}
					</div>
				</section>
			{:else if page === "popups"}
				<section class="flex flex-col gap-6">
					<div class="flex flex-wrap items-center justify-between gap-4">
						<h2 class="lab-h">Upload</h2>
						<button class="key key-primary" onclick={playUpload} disabled={playing} aria-busy={playing}>
							{#if playing}<span class="key-spinner"><Icon icon={faSpinner} class="animate-spin" /></span>{/if}
							<span class="key-label" class:invisible={playing}><Icon icon={faPlay} />Play a whole upload</span>
						</button>
					</div>
					<div class="flex flex-wrap items-center gap-4">
						<div class="segmented" role="radiogroup" aria-label="Upload step">
							{#each scenes as sc}
								<button role="radio" aria-checked={scene === sc.id} onclick={() => { stopPlay(); scene = sc.id; }}>{sc.label}</button>
							{/each}
						</div>
						{#if scene === "error"}
							<div class="segmented" role="radiogroup" aria-label="Failed while">
								<button role="radio" aria-checked={failedStep === 1} onclick={() => (failedStep = 1)}>Code error</button>
								<button role="radio" aria-checked={failedStep === 3} onclick={() => (failedStep = 3)}>Robot error</button>
							</div>
						{/if}
					</div>
					<div class="upload-stage-wrap">
						<UploadPopup {scene} {failedStep} onretry={playUpload} onclose={() => { stopPlay(); scene = "connecting"; }} />
					</div>
				</section>

				<section class="flex flex-col gap-6">
					<h2 class="lab-h">The robot, every scene</h2>
					<ul class="scene-grid">
						{#each scenes as sc}
							<li class="scene-tile" class:bad={sc.id === "error"}>
								<UploadRobot scene={sc.id} />
								<span class="text-[13px] font-semibold text-muted-foreground">{sc.label}</span>
							</li>
						{/each}
					</ul>
				</section>

				<section class="flex flex-col gap-6">
					<div class="flex flex-wrap items-center justify-between gap-4">
						<h2 class="lab-h">Other popups</h2>
						<button class="key key-outline" onclick={() => { deleted = false; modal?.showModal(); }}>
							<Icon icon={faTrash} />Open the delete dialog for real
						</button>
					</div>
					{#if deleted}
						<StatusBanner kind="success" title="Line follower is gone" message="Nothing was really deleted: this is the lab." />
					{/if}
					<div class="popup-grid">
<div class="dlg">
							<div class="dlg-icon tone-danger"><Icon icon={faTrash} class="size-5" /></div>
							<div class="flex flex-col gap-2">
								<h3 class="text-[20px]">Delete Line follower?</h3>
								<p class="text-muted-foreground">The blocks and the saved copy on this laptop are gone for good.</p>
							</div>
							<div class="flex flex-wrap justify-end gap-3">
								<button class="key key-outline">Keep it</button>
								<button class="key key-danger"><Icon icon={faTrash} />Delete project</button>
							</div>
						</div>

						<div class="dlg">
							<div class="flex items-start justify-between gap-4">
								<h3 class="text-[20px]">Save your project</h3>
								<button class="key key-ghost key-icon key-sm -mt-1 -mr-2" aria-label="Close" data-tip="Close"><Icon icon={faXmark} /></button>
							</div>
							<div class="flex flex-col gap-2">
								<label for="lab-name" class="text-[13px] font-semibold">Project name</label>
								<input
									id="lab-name"
									class="field"
									bind:value={projectName}
									onblur={validateName}
									aria-invalid={!!nameError}
									aria-describedby={nameError ? "lab-name-error" : undefined}
								/>
								{#if nameError}<p id="lab-name-error" class="text-[13px] text-danger">{nameError}</p>{/if}
							</div>
							<div class="flex flex-wrap justify-end gap-3">
								<button class="key key-ghost">Cancel</button>
								<button class="key key-primary" onclick={validateName}><Icon icon={faFloppyDisk} />Save</button>
							</div>
						</div>
					</div>
				</section>
			{:else}
				<section class="flex flex-col gap-6">
					<h2 class="lab-h">Toolbar and tooltips</h2>
					<div class="panel flex flex-wrap items-center gap-6">
						<div class="toolbar" role="toolbar" aria-label="Code editor">
							<button class="key key-ghost key-icon key-sm" aria-label="Bold" data-tip="Bold"><Icon icon={faBold} /></button>
							<button class="key key-ghost key-icon key-sm" aria-label="Italic" data-tip="Italic"><Icon icon={faItalic} /></button>
							<button class="key key-ghost key-icon key-sm is-current" aria-label="Search" aria-pressed="true" data-tip="Search"><Icon icon={faMagnifyingGlass} /></button>
							<button class="key key-ghost key-icon key-sm" aria-label="Settings" data-tip="Settings"><Icon icon={faGear} /></button>
						</div>
						<div class="segmented" role="radiogroup" aria-label="Editor mode">
							{#each [["blocks", "Blocks"], ["cpp", "C++"], ["python", "Python"]] as [id, label]}
								<button role="radio" aria-checked={segment === id} onclick={() => (segment = id)}>{label}</button>
							{/each}
						</div>
					</div>
				</section>

				<section class="flex flex-col gap-6">
					<h2 class="lab-h">Fields</h2>
					<div class="panel field-grid">
						<div class="flex flex-col gap-2">
							<label for="f1" class="text-[13px] font-semibold">Rest</label>
							<input id="f1" class="field" placeholder="Search blocks" />
						</div>
						<div class="flex flex-col gap-2">
							<label for="f2" class="text-[13px] font-semibold">Hover</label>
							<input id="f2" class="field is-hover" value="Motor speed" />
						</div>
						<div class="flex flex-col gap-2">
							<label for="f3" class="text-[13px] font-semibold">Focus</label>
							<input id="f3" class="field is-focus" value="Line follower" />
						</div>
						<div class="flex flex-col gap-2">
							<label for="f4" class="text-[13px] font-semibold">Error</label>
							<input id="f4" class="field" aria-invalid="true" aria-describedby="f4e" value="" />
							<p id="f4e" class="text-[13px] text-danger">Give your project a name so you can find it again.</p>
						</div>
					</div>
				</section>

				<section class="flex flex-col gap-6">
					<h2 class="lab-h">Status</h2>
					<div class="flex flex-col gap-3">
						<StatusBanner kind="success" title="Uploaded to Leaphy Flitz" message="Your robot is running the new program." />
						<StatusBanner kind="error" title="We couldn't reach your robot" message="Check the cable and pick the port again.">
							{#snippet actions()}<button class="key key-outline key-sm"><Icon icon={faArrowRight} />Try again</button>{/snippet}
						</StatusBanner>
						<StatusBanner kind="warning" title="This block needs a sensor" message="Add the distance sensor block first." />
					</div>
				</section>
			{/if}
		</main>
	</div>

	<dialog bind:this={modal} class="dlg dlg-modal" aria-labelledby="modal-title">
		<div class="dlg-icon tone-danger"><Icon icon={faTrash} class="size-5" /></div>
		<div class="flex flex-col gap-2">
			<h2 id="modal-title" class="text-[20px]">Delete Line follower?</h2>
			<p class="text-muted-foreground">The blocks and the saved copy on this laptop are gone for good.</p>
		</div>
		<div class="flex flex-wrap justify-end gap-3">
			<button class="key key-outline" onclick={() => modal?.close()} disabled={deleting}>Keep it</button>
			<button class="key key-danger" onclick={confirmDelete} disabled={deleting} aria-busy={deleting}>
				{#if deleting}<span class="key-spinner"><Icon icon={faSpinner} class="animate-spin" /></span>{/if}
				<span class="key-label" class:invisible={deleting}><Icon icon={faTrash} />Delete project</span>
			</button>
		</div>
	</dialog>
</div>
