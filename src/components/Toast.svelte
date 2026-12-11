<script lang="ts">
  import { t } from "$lib/i18n/index.svelte";
  import Icon from "./Icon.svelte";

  let {
    message,
    error = false,
    undo,
    dismiss,
  }: {
    message: string;
    error?: boolean;
    undo?: () => void;
    dismiss: () => void;
  } = $props();
</script>

<div class="toast">
  <span role={error ? "alert" : "status"}>{message}</span>
  {#if undo}
    <span aria-hidden="true">·</span>
    <button type="button" class="undo" onclick={undo}>{t("toast.undo")}</button>
  {/if}
  <button
    type="button"
    class="close"
    aria-label={t("toast.close")}
    onclick={dismiss}
  >
    <Icon name="cancel-01" size={16} />
  </button>
</div>

<style>
  .toast {
    width: fit-content;
    max-inline-size: min(28rem, 100%);
    display: flex;
    align-items: center;
    gap: var(--sp-8);
    padding: var(--sp-8) var(--sp-12);
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-md);
    background: var(--bg-level2);
    color: var(--text-secondary);
    box-shadow: 0 0.5rem 1rem rgb(0 0 0 / 0.18);
    pointer-events: auto;
  }

  .toast > [role] {
    max-height: min(14rem, 30dvh);
    overflow: auto;
    overflow-wrap: anywhere;
  }

  button {
    flex: none;
    min-height: 2rem;
    border: 0;
    border-radius: var(--radius-sm);
    background: transparent;
  }

  .undo {
    color: var(--accent-soft-text);
    text-decoration: underline;
  }

  .close {
    display: grid;
    place-items: center;
    min-width: 2rem;
  }
  @media screen and (width < 768px) {
    button {
      min-height: 44px;
      min-width: 44px;
    }
  }
</style>
