import "@xterm/xterm/css/xterm.css";
import "overlayscrollbars/overlayscrollbars.css";
import "./app.css";
import { mount } from "svelte";
import { addMessages, init, locale } from "svelte-i18n";
import "$domain/robots";

import { Buffer } from "buffer";
import App from "./App.svelte";
import enTranslations from "./assets/translations/en.json";
import nlTranslations from "./assets/translations/nl.json";
import uaTranslations from "./assets/translations/ua.json";
import initMatomo from "./lib/matomo";
import initSentry from "./lib/sentry";

window.Buffer = Buffer;

initSentry();

addMessages("en", enTranslations);
addMessages("nl", nlTranslations);
addMessages("ua", uaTranslations);

init({
	fallbackLocale: "en",
	initialLocale: localStorage.getItem("language"),
});

// Screen readers and hyphenation follow the chosen language ("ua" is Ukrainian: "uk").
locale.subscribe((language) => {
	if (language)
		document.documentElement.lang = language === "ua" ? "uk" : language;
});

initMatomo();

const app = mount(App, {
	target: document.getElementById("app"),
});

export default app;
