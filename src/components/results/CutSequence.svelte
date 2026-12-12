<script lang="ts">
  import { cutDescription, type Cut } from "$lib/cuts";
  import { measurementFormat } from "$lib/dimensions";
  import type { Project } from "$lib/model";
  import type { Rect } from "$lib/solver/adapter";
  import Icon from "../Icon.svelte";
  import GuidedCut from "./GuidedCut.svelte";
  import { inline, t } from "$lib/i18n/index.svelte";

  let {
    cuts,
    sheetCount,
    settings,
    selected,
    disabled,
    select,
    print = false,
  }: {
    cuts: Cut[];
    sheetCount: number;
    settings: Project["settings"];
    selected?: Cut;
    disabled?: boolean;
    select?: (index: number) => void;
    print?: boolean;
  } = $props();

  const titleId = $props.id();
  const format = $derived(measurementFormat(settings));
  const groups = $derived.by(() => {
    const groups = Array.from(
      { length: sheetCount },
      () => [] as { cut: Cut; index: number }[],
    );
    cuts.forEach((cut, index) => groups[cut.sheetIndex].push({ cut, index }));
    return groups;
  });

  function sameArea(a: Rect, b?: Rect) {
    return b && a.x === b.x && a.y === b.y;
  }
</script>

<section aria-labelledby={titleId}>
  <header>
    <Icon name="scissor" size={18} />
    <h2 id={titleId}>{t("sequence.title")}</h2>
  </header>
  {#if !print}<GuidedCut
      {cuts}
      {sheetCount}
      {settings}
      disabled={disabled ?? false}
    />{/if}

  <div class="table-scroll">
    <table aria-labelledby={titleId}>
      <thead>
        <tr>
          <th scope="col">#</th>
          <th scope="col">{t("sequence.panel")}</th>
          <th scope="col">{t("sequence.cut")}</th>
          <th scope="col">{t("app.view.results")}</th>
        </tr>
      </thead>
      {#each groups as group, sheetIndex (sheetIndex)}
        <tbody>
          <tr class="board"
            ><th scope="rowgroup" colspan="4">
              {t("sheet.title", { n: sheetIndex + 1 })}
            </th></tr
          >
          {#each group as { cut, index } (cut.n)}
            <tr
              class:active={cut === selected}
              onclick={print ? undefined : () => select?.(index)}
            >
              <td>
                {#if print}
                  {cut.n}
                {:else}
                  <button
                    type="button"
                    aria-label={t("sequence.highlight", {
                      cut: cut.n,
                      sheet: sheetIndex + 1,
                    })}
                    aria-pressed={cut === selected}
                    onclick={(event) => {
                      event.stopPropagation();
                      select?.(index);
                    }}>{cut.n}</button
                  >
                {/if}
              </td>
              <td>{format.dimensions(cut.panel.w, cut.panel.h)}</td>
              <td>{cutDescription(cut, format.number)}</td>
              <td>
                {#each cut.result as part (part)}
                  {#if part.width > 0 && part.height > 0 && !sameArea(part, cut.offcut)}
                    <span>{format.dimensions(part.width, part.height)}</span>
                  {/if}
                {/each}
                {#if cut.offcut}
                  <small
                    >{inline(t("sheet.offcut"))}
                    {format.dimensions(
                      cut.offcut.width,
                      cut.offcut.height,
                    )}</small
                  >
                {/if}
              </td>
            </tr>
          {:else}
            <tr
              ><td colspan="4" class="empty">{t("sequence.noCutsSheet")}</td
              ></tr
            >
          {/each}
        </tbody>
      {:else}
        <tbody
          ><tr><td colspan="4" class="empty">{t("sequence.noCuts")}</td></tr
          ></tbody
        >
      {/each}
    </table>
  </div>
</section>

<style>
  section {
    min-width: 0;
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
    background: var(--bg-level2);
  }
  header {
    display: flex;
    align-items: center;
    gap: var(--sp-8);
    padding: var(--sp-12);
    border-bottom: 1px solid var(--border);
  }
  header :global(i) {
    color: var(--accent-soft-text);
  }
  h2 {
    font-size: var(--text-sm);
  }
  .table-scroll {
    overflow: auto;
    max-height: min(32rem, 60dvh);
  }
  table {
    width: 100%;
    border-collapse: collapse;
    text-align: start;
    font-size: var(--text-xs);
    font-variant-numeric: tabular-nums;
  }
  thead {
    position: sticky;
    top: 0;
    background: var(--bg-field);
    color: var(--text-secondary);
  }
  th,
  td {
    padding: var(--sp-6);
    text-align: start;
  }
  tr {
    border-top: 1px solid var(--border);
  }
  tr:has(button) {
    cursor: pointer;
  }
  tr:has(button):hover {
    background: var(--accent-soft);
  }
  tr.active {
    background: color-mix(in oklch, var(--select) 16%, transparent);
  }
  tr.active td:first-child {
    box-shadow: inset 4px 0 var(--select);
  }
  .board,
  .empty {
    color: var(--text-secondary);
  }
  .board {
    background: var(--bg-field);
  }
  .empty {
    text-align: center;
  }
  td span,
  small {
    display: block;
  }
  small {
    color: var(--text-muted);
    font-size: inherit;
  }
  button {
    min-width: 1.5rem;
    padding: var(--sp-4);
    border: 0;
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--accent-soft-text);
  }
  @media print {
    section {
      border: 0;
    }
    header {
      padding: 0;
      margin-block-end: 0.4rem;
    }
    header :global(i) {
      display: none;
    }
    .table-scroll {
      overflow: visible;
      max-height: none;
    }
    thead {
      position: static;
    }
    tr {
      break-inside: avoid;
    }
    .board {
      break-after: avoid;
    }
    th,
    td {
      padding: 1px 4px;
    }
    td span,
    small {
      display: inline;
    }
    td span + span::before,
    td span + small::before {
      content: " · ";
    }
  }
  @media screen and (width < 768px) {
    button {
      min-height: 44px;
      min-width: 44px;
    }
  }
</style>
