<script lang="ts">
  import contextTemplate from "virtual:corto-context";
  import { store } from "$lib/store.svelte";
  import { projectBase, readableLink } from "$lib/url/share";
  import { openProjectLink } from "$lib/url/sync.svelte";
  import Button from "../ui/Button.svelte";
  import Input from "../ui/Input.svelte";
  import Modal from "../ui/Modal.svelte";

  let { close }: { close: () => void } = $props();
  const id = $props.id();
  const base = projectBase();
  const context = contextTemplate.replaceAll("{BASE}", () => base);
  const contextLink = new URL("llms.txt", base).href;
  let link = $state("");
  let opening = $state(false);
  let error = $state("");
  let status = $state("");

  async function copy(text: () => string, message: string) {
    status = "";
    error = "";
    try {
      const value = text();
      try {
        await navigator.clipboard.writeText(value);
      } catch {
        throw new Error(
          "No se pudo copiar. Revisa el permiso del portapapeles.",
        );
      }
      status = message;
    } catch (problem) {
      error = problem instanceof Error ? problem.message : "No se pudo copiar.";
    }
  }

  async function open(event: SubmitEvent) {
    event.preventDefault();
    if (opening) return;
    opening = true;
    status = "";
    error = "";
    try {
      await openProjectLink(link);
      close();
    } catch (problem) {
      error =
        problem instanceof Error
          ? problem.message
          : "No se pudo abrir el enlace.";
    } finally {
      opening = false;
    }
  }
</script>

<Modal open onClose={close} title="IA" width="modal-panel-width-lg">
  <p>
    Comparte este contexto para pedir a una IA que prepare un proyecto de Corto.
  </p>
  <p>
    Abre aquí el enlace que te entregue para revisar las piezas y calcular el
    plano.
  </p>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex (Permite desplazar el contexto con el teclado.) -->
  <pre tabindex="0" aria-label="Contexto para IA">{context}</pre>
  <div class="copy-actions">
    <Button onclick={() => copy(() => context, "Contexto copiado")}
      >Copiar contexto para IA</Button
    >
    <Button
      onclick={() => copy(() => contextLink, "Enlace al contexto copiado")}
      >Copiar enlace al contexto</Button
    >
    <Button
      onclick={() =>
        copy(() => readableLink(store.project), "Enlace del proyecto copiado")}
      >Copiar link legible del proyecto actual</Button
    >
  </div>
  <form onsubmit={open}>
    <label for={id}>Pega aquí el enlace que te dio la IA</label>
    <div class="link-field">
      <Input
        {id}
        bind:value={link}
        inputmode="url"
        autocomplete="off"
        spellcheck={false}
      />
      <Button
        type="submit"
        variant="secondary"
        disabled={!link.trim() || opening}>Abrir</Button
      >
    </div>
  </form>
  {#if status}<p role="status">{status}</p>{/if}
  {#if error}<p role="alert">{error}</p>{/if}
</Modal>

<style>
  pre {
    max-height: min(38dvh, 20rem);
    overflow: auto;
    margin: var(--sp-12) 0;
    padding: var(--sp-12);
    border: 1px solid var(--border);
    border-radius: var(--radius-sm);
    background: var(--bg-field);
    font: var(--text-xs) / 1.55 var(--font-mono);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .copy-actions,
  .link-field {
    display: flex;
    gap: var(--sp-8);
  }
  .copy-actions {
    flex-wrap: wrap;
    margin-block-end: var(--sp-16);
  }
  .link-field {
    margin-block-start: var(--sp-4);
  }
  .link-field :global(input) {
    min-width: 0;
  }
  form + p {
    margin-block-start: var(--sp-8);
  }
  [role="alert"] {
    color: var(--danger);
  }
</style>
