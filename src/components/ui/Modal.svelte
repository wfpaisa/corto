<script lang="ts">
  import { t } from "$lib/i18n/index.svelte";
  import type { Snippet } from "svelte";

  import { cx } from "$lib/cx";
  import { surfaceIn, surfaceOut, veilIn, veilOut } from "$lib/motion";
  import Icon from "../Icon.svelte";

  let {
    id,
    open,
    onClose,
    title,
    icon,
    description,
    width = "modal-panel-width-default",
    height,
    fill = false,
    class: className,
    children,
    footer,
  }: {
    id?: string;
    open: boolean;
    onClose: () => void;
    title: string;

    icon?: string;
    description?: string;
    width?: string;

    height?: string;

    fill?: boolean;

    class?: string;
    children?: Snippet;
    footer?: Snippet;
  } = $props();

  let dialog = $state<HTMLDialogElement | null>(null);

  $effect(() => {
    const element = dialog;
    if (!open || !element) return;
    element.showModal();
    return () => element.close();
  });
</script>

{#if open}
  <dialog
    bind:this={dialog}
    {id}
    aria-label={title}
    class="dialog-modal"
    oncancel={(event) => {
      event.preventDefault();
      onClose();
    }}
  >
    <button
      type="button"
      aria-label={t("common.close")}
      tabindex="-1"
      onclick={onClose}
      class="plane-backdrop"
      in:veilIn|global
      out:veilOut|global
    ></button>
    <div
      in:surfaceIn|global
      out:surfaceOut|global
      class={cx(
        "modal-panel plane-card",
        width,
        height,
        !height && fill && "modal-panel-fill",
        className,
      )}
    >
      <div class="modal-head">
        <div class="modal-head-copy flex-1">
          <h2 class={icon ? "modal-head-title" : undefined}>
            {#if icon}<Icon name={icon} />{/if}
            {title}
          </h2>
          {#if description}
            <p>{description}</p>
          {/if}
        </div>
        <button
          type="button"
          class="btn-icon sm btn-rounded"
          onclick={onClose}
          aria-label={t("common.close")}
        >
          <Icon name="cancel-01" size={15} />
        </button>
      </div>
      {#if children}
        <div class="modal-body flex-1">
          {@render children()}
        </div>
      {/if}
      {#if footer}
        <div class="modal-foot">{@render footer()}</div>
      {/if}
    </div>
  </dialog>
{/if}

<style>
  .modal-head-title {
    display: flex;
    align-items: center;
    gap: var(--sp-8);
  }

  .dialog-modal[open] {
    position: fixed;
    inset: 0;
    width: 100%;
    height: 100%;
    max-width: none;
    max-height: none;
    margin: 0;
    border: 0;
    color: inherit;
    background: transparent;
    display: grid;

    grid-template-columns: minmax(0, 1fr);
    place-items: center;
    padding: var(--sp-16);
  }

  .dialog-modal::backdrop {
    background: transparent;
  }

  .modal-panel {
    position: relative;
    z-index: 1;

    max-height: calc(100dvh - 2rem);
    overflow: visible;
    padding: 0;
  }

  .modal-panel-width-default {
    max-width: 32rem;
  }

  .modal-panel-width-lg {
    max-width: 44rem;
  }

  .modal-panel-fill {
    height: calc(100dvh - 5rem);
  }

  .modal-head-copy {
    min-width: 0;
  }
  @media screen and (width < 768px) {
    .dialog-modal[open] {
      padding: 0;
    }

    .modal-panel {
      height: 100%;
      max-width: none;
      max-height: none;
      padding-top: env(safe-area-inset-top);
      padding-bottom: env(safe-area-inset-bottom);
      padding-left: env(safe-area-inset-left);
      padding-right: env(safe-area-inset-right);
      border: 0;
      border-radius: 0;
    }
  }
</style>
