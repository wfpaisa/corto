<script lang="ts">
  import { untrack } from "svelte";
  import { readNumber } from "$lib/model";
  import { store } from "$lib/store.svelte";
  import Button from "../ui/Button.svelte";
  import InfoTip from "../ui/InfoTip.svelte";
  import Input from "../ui/Input.svelte";
  import Modal from "../ui/Modal.svelte";
  import Select from "../ui/Select.svelte";
  import Switch from "../ui/Switch.svelte";

  let { close }: { close: () => void } = $props();
  const id = $props.id();
  const edgeSides = [
    { key: "top", label: "Superior" },
    { key: "left", label: "Izquierdo" },
    { key: "right", label: "Derecho" },
    { key: "bottom", label: "Inferior" },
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
    store.updateSettings({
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
    });
    close();
  }
</script>

{#snippet label(field: string, title: string, help: string)}
  <div class="setting-label">
    <label for={`${id}-${field}`}>{title}</label>
    <InfoTip text={help} />
  </div>
{/snippet}

<Modal open onClose={close} title="Ajustes" icon="settings-02">
  <form {id} onsubmit={save}>
    {@render label(
      "language",
      "Idioma",
      "El español es el idioma disponible para la interfaz.",
    )}
    <Select id={`${id}-language`} value="es"
      ><option value="es">Español</option></Select
    >

    {@render label(
      "decimals",
      "Decimales",
      "Define la precisión con la que se calculan y se muestran las medidas.",
    )}
    <Select id={`${id}-decimals`} bind:value={decimals}>
      {#each ["0", "1", "2", "3"] as value (value)}
        <option {value}>{value}</option>
      {/each}
    </Select>

    {@render label(
      "order",
      "Orden de las dimensiones",
      "Elige qué dimensión aparece primero en las tablas y las medidas combinadas.",
    )}
    <Select id={`${id}-order`} bind:value={order}>
      <option value="LxW">Longitud × Anchura</option>
      <option value="WxL">Anchura × Longitud</option>
    </Select>

    {@render label(
      "priority",
      "Prioridad de optimización",
      "Elige si el cálculo prioriza aprovechar el material o reducir las etapas de corte.",
    )}
    <Select id={`${id}-priority`} bind:value={priority}>
      <option value="waste">Menor desperdicio</option>
      <option value="stages">Menos etapas de corte</option>
    </Select>

    {@render label(
      "stages",
      "Máximo de etapas",
      "Limita las etapas de corte por tablero, con un máximo automático de 3 si priorizas reducirlas.",
    )}
    <Select id={`${id}-stages`} bind:value={maxStages}>
      <option value="">Sin límite</option>
      {#each ["2", "3", "4"] as value (value)}
        <option {value}>{value}</option>
      {/each}
      {#if current.maxStages !== null && ![2, 3, 4].includes(current.maxStages)}
        <option value={String(current.maxStages)}>{current.maxStages}</option>
      {/if}
    </Select>

    {@render label(
      "offcut",
      "Dimensión mínima de recorte",
      "Un recorte cuenta como sobrante reutilizable si ambos lados alcanzan esta medida.",
    )}
    <Input
      id={`${id}-offcut`}
      inputmode="decimal"
      bind:value={minOffcut}
      aria-invalid={!nonnegative(min)}
    />

    <fieldset>
      <legend
        >Saneado de bordes <InfoTip
          text="Indica cuánto material se retira de cada borde antes de colocar los paneles."
        /></legend
      >
      <div class="edge-fields">
        <div class="board-diagram" aria-hidden="true">
          {#each edgeSides as { key } (key)}
            <span class={key} class:filled={sides[key] > 0}></span>
          {/each}
        </div>
        {#each edgeSides as { key, label: side } (key)}
          <label class={key}>
            {side}
            <Input
              inputmode="decimal"
              bind:value={trim[key]}
              aria-invalid={!nonnegative(sides[key])}
            />
          </label>
        {/each}
      </div>
    </fieldset>

    {@render label(
      "deduct",
      "Restar grosor del canto",
      "Corta cada panel más pequeño según el grosor de sus cantos, para que la medida final con canto sea la de la tabla.",
    )}
    <div id={`${id}-deduct`}>
      <Switch bind:checked={edgeDeduct} ariaLabel="Restar grosor del canto" />
    </div>

    {@render label(
      "overhang",
      "Sobrante de canto por extremo",
      "Se suma dos veces por cada lado canteado al calcular la longitud de canto necesaria.",
    )}
    <Input
      id={`${id}-overhang`}
      inputmode="decimal"
      bind:value={overhang}
      aria-invalid={!nonnegative(over)}
    />

    {@render label(
      "meter",
      "Unidades por metro",
      "Cuántas unidades del proyecto hay en un metro: 100 si trabajas en cm, 1000 si trabajas en mm.",
    )}
    <Input
      id={`${id}-meter`}
      inputmode="decimal"
      bind:value={perMeter}
      aria-invalid={!(Number.isFinite(meter) && meter > 0)}
    />

    {@render label(
      "time",
      "Tiempo de cálculo (s)",
      "Fija cuántos segundos puede dedicar Corto a mejorar el esquema.",
    )}
    <Input
      id={`${id}-time`}
      inputmode="decimal"
      bind:value={seconds}
      aria-invalid={!validTime}
    />

    {#if !valid}
      <p role="status">
        Usa valores de cero o más para los recortes y bordes, y un tiempo mayor
        que cero.
      </p>
    {/if}
  </form>
  {#snippet footer()}
    <Button onclick={close}>Cancelar</Button>
    <Button type="submit" form={id} variant="secondary" disabled={!valid}
      >Aceptar</Button
    >
  {/snippet}
</Modal>

<style>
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
    form :global(input),
    form :global(select) {
      min-height: 44px;
    }
  }
</style>
