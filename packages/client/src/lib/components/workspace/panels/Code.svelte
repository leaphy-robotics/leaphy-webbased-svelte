<script lang="ts">
import { faCode } from "@fortawesome/free-solid-svg-icons";
import { _ } from "svelte-i18n";
import CodeEditor from "$components/app/CodeEditor.svelte";
import PanelHeader from "$components/app/PanelHeader.svelte";
import WorkspaceState from "$state/workspace.svelte";
import Code from "./Code.svelte";
</script>

<div class="flex h-full flex-col">
	<PanelHeader title={$_("CODE")} icon={faCode} onclose={() => WorkspaceState.toggleSidePanel(Code)} />
	<div class="min-h-0 flex-1">
		<CodeEditor bind:editor={WorkspaceState.codeEditor} value={WorkspaceState.code} editable={false} language="cpp" />
	</div>
</div>
