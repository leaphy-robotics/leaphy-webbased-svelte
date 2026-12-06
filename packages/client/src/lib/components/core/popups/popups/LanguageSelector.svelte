<script lang="ts">
import { faChevronRight } from "@fortawesome/free-solid-svg-icons";
import { getContext } from "svelte";
import { locale } from "svelte-i18n";
import leaphyLogo from "$assets/leaphy-logo-color.svg";
import english from "$assets/translations/en.svg";
import dutch from "$assets/translations/nl.svg";
import ukrainian from "$assets/translations/ua.svg";
import { Icon } from "$lib/components/ui/icon/index.js";
import type { PopupState } from "$state/popup.svelte";

const popupState = getContext<PopupState>("state");
function select(language: string) {
	locale.set(language);
	localStorage.setItem("language", language);
	popupState.close();
}

const languages = [
	{
		code: "en",
		label: "English",
		title: "Choose your language",
		flag: english,
	},
	{ code: "nl", label: "Nederlands", title: "Kies je taal", flag: dutch },
	{ code: "ua", label: "Українська", title: "Оберіть мову", flag: ukrainian },
];
</script>

<div class="flex w-[440px] flex-col gap-8 p-8">
	<img class="h-7 self-start" src={leaphyLogo} alt="Leaphy EasyBloqs" />
	<div class="flex flex-col gap-1">
		<h2 lang="en">Choose your language</h2>
		<p class="text-muted-foreground">
			<span lang="nl">Kies je taal</span> · <span lang="uk">Оберіть мову</span>
		</p>
	</div>
	<ul class="flex flex-col gap-3">
		{#each languages as language}
			<li>
				<button
					class="group flex h-16 w-full cursor-pointer items-center gap-4 rounded-2xl border border-(--key-edge) bg-raised px-3 text-left text-[17px] font-semibold shadow-key-neutral transition-[transform,box-shadow,background-color,border-color] duration-150 hover:border-primary hover:bg-surface active:translate-y-(--key-depth) active:shadow-none"
					lang={language.code === "ua" ? "uk" : language.code}
					onclick={() => select(language.code)}
				>
					<img class="h-9 w-12 rounded-lg object-cover" src={language.flag} alt="" />
					<span class="flex-1">{language.label}</span>
					<Icon icon={faChevronRight} class="text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5" />
				</button>
			</li>
		{/each}
	</ul>
</div>
