<script lang="ts" module>
  // Contador compartido entre instancias: cada Dropdown de la sesión saca un
  // anchor-name distinto, sin depender de un id externo.
  let anchorSeq = 0;
</script>

<script lang="ts">
  import type { Snippet } from "svelte";

  import { cx } from "$lib/cx";

  let {
    trigger,
    children,
    align = "left",
    class: className,
    wrapClass,
    closeOnLeave = false,
    up = false,
  }: {
    trigger: Snippet<[{ open: boolean; toggle: () => void }]>;
    children: Snippet<[() => void]>;
    align?: "left" | "right";
    class?: string;

    wrapClass?: string;
    closeOnLeave?: boolean;

    up?: boolean;
  } = $props();

  let open = $state(false);
  let menu = $state<HTMLDivElement | null>(null);

  const close = () => menu?.hidePopover();

  const toggle = () => {
    if (open) menu?.hidePopover();
    else menu?.showPopover();
  };

  // Cada instancia ancla su propio menú: dos desplegables abiertos a la vez
  // (una fila por columna, por ejemplo) no pueden compartir un anchor-name.
  anchorSeq += 1;
  const anchorName = `--dropdown-${anchorSeq}`;
  const positionArea = $derived(
    `${up ? "top" : "bottom"} ${align === "right" ? "span-left" : "span-right"}`,
  );

  const justifySelf = $derived(align === "right" ? "end" : "start");
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  class={cx("wrap-dropdown", wrapClass)}
  style:anchor-name={anchorName}
  onmouseleave={closeOnLeave ? close : undefined}
>
  {@render trigger({ open, toggle })}
  <div
    bind:this={menu}
    class={cx("menu", up && "menu-up", className)}
    popover
    style:position-anchor={anchorName}
    style:position-area={positionArea}
    style:justify-self={justifySelf}
    ontoggle={(e) => {
      open = (e as ToggleEvent).newState === "open";
    }}
  >
    {@render children(close)}
  </div>
</div>

<style>
  .wrap-dropdown {
    display: inline-flex;
  }

  .menu {
    margin: 0;
    margin-top: var(--sp-6);

    max-height: var(--menu-max-height, 60vh);
    overflow-y: auto;

    position-try-fallbacks: flip-block;

    pointer-events: auto;
  }

  .menu-up {
    margin-top: 0;
    margin-bottom: var(--sp-6);

    transform-origin: bottom center;
  }
</style>
