<script lang="ts">
  import { iconClass } from "$lib/icons";

  import { cx } from "$lib/cx";

  let {
    name,
    size,
    class: className,
    color,
  }: {
    name?: string;
    /** Medida en px. Sin ella, el icono mide lo que el texto que lo rodea. */
    size?: number;
    class?: string;
    color?: string;
  } = $props();
</script>

<i
  aria-hidden="true"
  class={cx(iconClass(name), "icon-glyph", className)}
  style="{size === undefined ? '' : `font-size: ${size}px;`}{color
    ? ` color: ${color};`
    : ''}"
></i>

<style>
  .icon-glyph {
    flex: none;
    line-height: 1;
    font-weight: normal;
  }
</style>
