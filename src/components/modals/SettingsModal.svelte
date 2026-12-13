<script lang="ts">
  import { unitSymbol, withUnit } from "$lib/dimensions";
  import { untrack } from "svelte";
  import { readNumber } from "$lib/model";
  import { store } from "$lib/store.svelte";
  import {
    LOCALE_NAMES,
    LOCALES,
    i18n,
    isLocale,
    t,
  } from "$lib/i18n/index.svelte";
  import Button from "../ui/Button.svelte";
  import InfoTip from "../ui/InfoTip.svelte";
  import Input from "../ui/Input.svelte";
  import Modal from "../ui/Modal.svelte";
  import Select from "../ui/Select.svelte";
  import Switch from "../ui/Switch.svelte";

  let { close }: { close: () => void } = $props();
  const id = $props.id();
  const edgeSides = [
    { key: "top", label: "settings.side.top" },
    { key: "left", label: "settings.side.left" },
    { key: "right", label: "settings.side.right" },
    { key: "bottom", label: "settings.side.bottom" },
  ] as const;
  const current = untrack(() => store.project.settings);
  let decimals = $state(String(current.decimals));
  let order = $state(current.dimOrder);
  let priority = $state(current.priority);
  let maxStages = $state(
    current.maxStages === null ? "" : String(current.maxStages),
  );
  let minOffcut = $state(String(current.minOffcut));
  let seconds = $state(String(current.timeLimitSec));
  let edgeDeduct = $state(current.edgeDeduct);
  let overhang = $state(String(current.edgeOverhang));
  let convertRows = $state(true);
  let perMeter = $state(String(current.unitsPerMeter));
  let trim = $state({
    top: String(current.trim.top),
    right: String(current.trim.right),
    bottom: String(current.trim.bottom),
    left: String(current.trim.left),
  });
  const min = $derived(readNumber(minOffcut));
  const time = $derived(readNumber(seconds));
  const over = $derived(readNumber(overhang));
  const meter = $derived(readNumber(perMeter));
  const sides = $derived({
    top: readNumber(trim.top),
    right: readNumber(trim.right),
    bottom: readNumber(trim.bottom),
    left: readNumber(trim.left),
  });
  const nonnegative = (value: number) => Number.isFinite(value) && value >= 0;
  const validTime = $derived(Number.isFinite(time) && time > 0);
  const valid = $derived(
    validTime &&
      nonnegative(min) &&
      nonnegative(over) &&
      Number.isFinite(meter) &&
      meter > 0 &&
      Object.values(sides).every(nonnegative),
  );

  function save(event: SubmitEvent) {
    event.preventDefault();
    if (!valid) return;
    store.updateSettings(
      {
        decimals: Number(decimals) as typeof current.decimals,
        dimOrder: order,
        priority,
        maxStages: maxStages === "" ? null : Number(maxStages),
        minOffcut: min,
        trim: { ...sides },
        timeLimitSec: time,
        edgeDeduct,
        edgeOverhang: over,
        unitsPerMeter: meter,
      },
      convertRows,
    );
    close();
  }
</script>

{#snippet label(field: string, title: string, help: string)}
  <div class="setting-label">
    <label for={`${id}-${field}`}>{title}</label>
    <InfoTip text={help} />
  </div>
{/snippet}

<Modal open onClose={close} title={t("top.settings")} icon="settings-02">
  <form {id} onsubmit={save}>
    {@render label(
      "language",
      t("settings.language"),
      t("settings.language.help"),
    )}
    <Select
      id={`${id}-language`}
      value={i18n.locale}
      onchange={(event) => {
        const value = event.currentTarget.value;
        if (isLocale(value)) i18n.locale = value;
      }}
    >
      {#each LOCALES as locale (locale)}
        <option value={locale} lang={locale}>{LOCALE_NAMES[locale]}</option>
      {/each}
    </Select>

    {@render label(
      "decimals",
      t("settings.decimals"),
      t("settings.decimals.help"),
    )}
    <Select id={`${id}-decimals`} bind:value={decimals}>
      {#each ["0", "1", "2", "3"] as value (value)}
        <option {value}>{value}</option>
      {/each}
    </Select>

    {@render label("order", t("settings.order"), t("settings.order.help"))}
    <Select id={`${id}-order`} bind:value={order}>
      <option value="LxW">{t("settings.order.lw")}</option>
      <option value="WxL">{t("settings.order.wl")}</option>
    </Select>

    {@render label(
      "priority",
      t("settings.priority"),
      t("settings.priority.help"),
    )}
    <Select id={`${id}-priority`} bind:value={priority}>
      <option value="waste">{t("settings.priority.waste")}</option>
      <option value="stages">{t("settings.priority.stages")}</option>
    </Select>

    {@render label("stages", t("settings.stages"), t("settings.stages.help"))}
    <Select id={`${id}-stages`} bind:value={maxStages}>
      <option value="">{t("settings.stages.none")}</option>
      {#each ["2", "3", "4"] as value (value)}
        <option {value}>{value}</option>
      {/each}
      {#if current.maxStages !== null && ![2, 3, 4].includes(current.maxStages)}
        <option value={String(current.maxStages)}>{current.maxStages}</option>
      {/if}
    </Select>

    {@render label(
      "offcut",
      withUnit(t("settings.offcut"), current.unitsPerMeter),
      t("settings.offcut.help"),
    )}
    <Input
      id={`${id}-offcut`}
      inputmode="decimal"
      bind:value={minOffcut}
      aria-invalid={!nonnegative(min)}
    />

    <fieldset>
      <legend
        >{withUnit(t("settings.trim"), current.unitsPerMeter)}
        <InfoTip text={t("settings.trim.help")} /></legend
      >
      <div class="edge-fields">
        <div class="board-diagram" aria-hidden="true">
          {#each edgeSides as { key } (key)}
            <span class={key} class:filled={sides[key] > 0}></span>
          {/each}
        </div>
        {#each edgeSides as { key, label: side } (key)}
          <label class={key}>
            {t(side)}
            <Input
              inputmode="decimal"
              bind:value={trim[key]}
              aria-invalid={!nonnegative(sides[key])}
            />
          </label>
        {/each}
      </div>
    </fieldset>

    {@render label("deduct", t("settings.deduct"), t("settings.deduct.help"))}
    <div id={`${id}-deduct`}>
      <Switch bind:checked={edgeDeduct} ariaLabel={t("settings.deduct")} />
    </div>

    {@render label(
      "overhang",
      withUnit(t("settings.overhang"), current.unitsPerMeter),
      t("settings.overhang.help"),
    )}
    <Input
      id={`${id}-overhang`}
      inputmode="decimal"
      bind:value={overhang}
      aria-invalid={!nonnegative(over)}
    />

    {@render label(
      "meter",
      t("settings.meter") +
        " " +
        (unitSymbol(meter) ? "= " + unitSymbol(meter) : t("settings.custom")),
      t("settings.meter.help"),
    )}
    <Input
      id={`${id}-meter`}
      inputmode="decimal"
      bind:value={perMeter}
      aria-invalid={!(Number.isFinite(meter) && meter > 0)}
    />

    {#if meter !== current.unitsPerMeter && (store.project.panels.length || store.project.stock.length)}
      <div class="conversion">
        <Switch bind:checked={convertRows} ariaLabel={t("settings.convert")} />
        <div>
          {t("settings.convert")}<br /><small>{t("settings.convertHelp")}</small
          >
        </div>
      </div>
    {/if}
    {@render label("time", t("settings.time"), t("settings.time.help"))}
    <Input
      id={`${id}-time`}
      inputmode="decimal"
      bind:value={seconds}
      aria-invalid={!validTime}
    />

    {#if !valid}
      <p role="status">
        {t("settings.invalid")}
      </p>
    {/if}
  </form>
  {#snippet footer()}
    <Button onclick={close}>{t("common.cancel")}</Button>
    <Button type="submit" form={id} variant="secondary" disabled={!valid}
      >{t("common.accept")}</Button
    >
  {/snippet}
</Modal>

<style>
  .conversion {
    grid-column: 1/-1;
    display: flex;
    gap: var(--sp-8);
  }
  .conversion small {
    color: var(--text-muted);
  }
  form {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    align-items: center;
    gap: var(--sp-12);
  }
  .setting-label {
    display: flex;
    align-items: center;
    gap: var(--sp-6);
  }
  fieldset {
    grid-column: 1 / -1;
    min-width: 0;
    border: 1px solid var(--border);
    border-radius: var(--radius-sm);
    margin: 0;
    padding: var(--sp-8);
  }
  legend {
    padding-inline: var(--sp-4);
  }
  .edge-fields {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr);
    align-items: end;
    gap: var(--sp-6);
    max-width: 23rem;
    margin: auto;
  }
  .edge-fields label {
    display: grid;
    gap: var(--sp-4);
    font-size: var(--text-xs);
  }
  .edge-fields .top {
    grid-area: 1 / 2;
  }
  .edge-fields .left {
    grid-area: 2 / 1;
  }
  .edge-fields .right {
    grid-area: 2 / 3;
  }
  .edge-fields .bottom {
    grid-area: 3 / 2;
  }
  .board-diagram {
    grid-area: 2 / 2;
    min-height: 2.25rem;
    position: relative;
    background: var(--bg-drawing);
    border-radius: var(--radius-sm);
  }
  .board-diagram span {
    position: absolute;
    border-radius: var(--radius-sm);
    background: var(--border-strong);
  }
  .board-diagram span.filled {
    background: var(--accent);
  }
  .board-diagram .top,
  .board-diagram .bottom {
    inset-inline: 0.5rem;
    height: 3px;
  }
  .board-diagram .left,
  .board-diagram .right {
    inset-block: 0.4rem;
    width: 3px;
  }
  .board-diagram .top {
    top: 0;
  }
  .board-diagram .bottom {
    bottom: 0;
  }
  .board-diagram .left {
    left: 0;
  }
  .board-diagram .right {
    right: 0;
  }
  p {
    grid-column: 1 / -1;
    color: var(--warning);
  }
  @media (width < 768px) {
    form {
      grid-template-columns: minmax(0, 1fr);
      gap: var(--sp-6);
    }
    form > :global(.field-control),
    fieldset {
      margin-block-end: var(--sp-6);
    }
    form :global(input:not([role="switch"])),
    form :global(select) {
      min-height: 44px;
    }
  }
</style>
