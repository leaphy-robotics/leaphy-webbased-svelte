import { LibraryIndex } from "@leaphy-robotics/compiler";
import type { Component } from "svelte";
import { SvelteMap } from "svelte/reactivity";
import Start from "$components/start/Start.svelte";
import Workspace from "$components/workspace/Workspace.svelte";
import { compiler } from "$domain/compile";

export const Screen = {
	START: Start as Component,
	WORKSPACE: Workspace as Component,
};

export enum Theme {
	LIGHT = "light",
	DARK = "dark",
}

export interface Library {
	name: string;
	author: string;
	paragraph: string;
	versions: string[];
}

if (!["light", "dark"].includes(localStorage.getItem("theme"))) {
	localStorage.setItem("theme", Theme.LIGHT);
}

export interface InstallProgress {
	compiled: number;
	/** 0 when it is still downloading */
	total: number;
}

class LibraryState {
	libraries = $state.raw<Library[]>([]);
	installed = $state<[string, string | undefined][]>([]);
	/** The libraries that are being installed, and the ones where that failed, by name */
	installing = new SvelteMap<string, InstallProgress>();
	failed = new SvelteMap<string, Error>();
	private index?: Promise<LibraryIndex>;

	getIndex(): Promise<LibraryIndex> {
		this.index ??= LibraryIndex.download();
		this.index.catch(() => {
			this.index = undefined;
		});
		return this.index;
	}

	async query() {
		const { releases } = await this.getIndex();
		this.libraries = [...releases].map(([name, versions]) => ({
			name,
			author: versions[0].author,
			paragraph: versions[0].paragraph?.replace(/<\/?br ?\/?>/g, "\n"),
			versions: versions.map(({ version }) => version),
		}));
	}

	/** Compiles a library for this board the first time, so programs can use it right away */
	async add(name: string, version: string, board: string) {
		const others = this.installed.map(([name, version]) =>
			version === undefined ? name : `${name}@${version}`,
		);
		this.failed.delete(name);
		this.installing.set(name, { compiled: 0, total: 0 });
		try {
			await compiler.install(
				{ board, libraries: [...others, `${name}@${version}`] },
				(compiled, total) => this.installing.set(name, { compiled, total }),
			);
			this.installed.push([name, version]);
		} catch (error) {
			console.warn(`Could not install ${name}`, error);
			this.failed.set(name, error);
		} finally {
			this.installing.delete(name);
		}
	}

	remove(name: string) {
		this.installed = this.installed.filter(([other]) => other !== name);
	}

	install(...libraries: string[]) {
		libraries.forEach((library) => {
			const [name, version] = library.split("@");
			if (!version) {
				console.warn(
					`Library ${name} doesn't have a version pinned, this is recommended for production purposes!`,
				);
			}

			this.installed.push([name, version]);
		});
	}

	clear() {
		this.installed = [];
	}
}

class AppState {
	Screen = $state(Screen.START);
	theme = $state(localStorage.getItem("theme") as Theme);
	libraries = new LibraryState();

	constructor() {
		$effect.root(() => {
			$effect(() => {
				document.body.setAttribute("data-color-scheme", this.theme);
				localStorage.setItem("theme", this.theme);
			});
		});
	}
}

export default new AppState();
