<script lang="ts" module>
  const openModals: symbol[] = [];
</script>

<script lang="ts">
  import type { Snippet } from "svelte";

  import { cx } from "$lib/cx";
  import { surfaceIn, surfaceOut, veilIn, veilOut } from "$lib/motion";
  import { portal } from "$lib/portal";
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

  let panel = $state<HTMLDivElement | null>(null);

  $effect(() => {
    if (!open) return;
    const me = Symbol();
    openModals.push(me);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && openModals.at(-1) === me) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      const at = openModals.indexOf(me);
      if (at !== -1) openModals.splice(at, 1);
    };
  });

  $effect(() => {
    if (!open || !panel) return;
    if (!panel.contains(document.activeElement)) panel.focus();
  });
</script>

{#if open}
  <div
    use:portal
    {id}
    role="dialog"
    aria-modal="true"
    aria-label={title}
    class="dialog-modal"
  >
    <button
      type="button"
      aria-label="Cerrar"
      tabindex="-1"
      onclick={onClose}
      class="plane-backdrop"
      in:veilIn|global
      out:veilOut|global
    ></button>
    <div
      bind:this={panel}
      tabindex="-1"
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
          aria-label="Cerrar"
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
  </div>
{/if}

<style>
  .modal-head-title {
    display: flex;
    align-items: center;
    gap: var(--sp-8);
  }

  .dialog-modal {
    z-index: 20;
    position: fixed;
    inset: 0;
    display: grid;

    grid-template-columns: minmax(0, 1fr);
    place-items: center;
    padding: var(--sp-16);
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
</style>
