<script lang="ts">
  import { edgeSides, type EdgeSide } from "$lib/edges";
  import type { Panel } from "$lib/model";

  let {
    length,
    width,
    edges,
    colors,
    size = 18,
    active,
    pick,
  }: {
    length: number;
    width: number;
    edges: Panel["edges"];
    colors: ReadonlyMap<string, string>;
    size?: number;
    active?: EdgeSide;
    pick?: (side: EdgeSide) => void;
  } = $props();

  // La longitud va en vertical, como en el modal: superior e inferior recorren la anchura.
  // En las miniaturas la proporción solo insinúa la forma: una pieza muy delgada
  // quedaría como una raya y no se distinguirían sus cuatro cantos.
  const limit = $derived(size >= 48 ? 0.25 : 0.6);
  const ratio = $derived(
    length > 0 && width > 0
      ? Math.min(1 / limit, Math.max(limit, width / length))
      : 1,
  );
  const w = $derived(ratio >= 1 ? size : size * ratio);
  const h = $derived(ratio >= 1 ? size / ratio : size);
  const big = $derived(size >= 48);
  const stroke = $derived(big ? 6 : 2.5);
  const inset = $derived(stroke / 2);
  const box = $derived(size + stroke * 2);
  const x0 = $derived((box - w) / 2);
  const y0 = $derived((box - h) / 2);

  function line(side: EdgeSide) {
    const [x1, y1, x2, y2] = {
      top: [x0, y0 + inset, x0 + w, y0 + inset],
      bottom: [x0, y0 + h - inset, x0 + w, y0 + h - inset],
      left: [x0 + inset, y0, x0 + inset, y0 + h],
      right: [x0 + w - inset, y0, x0 + w - inset, y0 + h],
    }[side];
    return { x1, y1, x2, y2 };
  }
</script>

<svg
  class="edge-preview"
  class:big
  width={box}
  height={box}
  viewBox={`0 0 ${box} ${box}`}
  aria-hidden="true"
>
  <rect class="body" x={x0} y={y0} width={w} height={h} />
  {#each edgeSides as { key } (key)}
    {@const id = edges[key]}
    {@const coords = line(key)}
    <line
      {...coords}
      class="side"
      class:empty={!id}
      class:active={active === key}
      stroke={id ? colors.get(id) : undefined}
      stroke-width={id ? stroke : 1}
    />
    {#if pick}
      <line
        {...coords}
        class="hit"
        stroke-width={Math.max(14, stroke * 3)}
        onclick={() => pick(key)}
      />
    {/if}
  {/each}
</svg>

<style>
  .edge-preview {
    display: block;
    flex: none;
    overflow: visible;
  }
  .body {
    fill: color-mix(in srgb, var(--accent) 22%, transparent);
    stroke: none;
  }
  .side {
    stroke-linecap: square;
  }
  .side.empty {
    stroke: var(--text-muted);
    stroke-dasharray: 2 2;
  }
  .big .side.empty {
    stroke-dasharray: 4 4;
  }
  .side.active {
    filter: drop-shadow(0 0 3px var(--accent));
  }
  .side.empty.active {
    stroke: var(--accent);
    stroke-width: 2;
  }
  .hit {
    stroke: transparent;
    cursor: pointer;
  }
</style>
