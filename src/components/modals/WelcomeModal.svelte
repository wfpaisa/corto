<script lang="ts">
  import Icon from "../Icon.svelte";
  import Button from "../ui/Button.svelte";
  import Modal from "../ui/Modal.svelte";

  let { close }: { close: () => void } = $props();
</script>

<Modal open onClose={close} title="Bienvenido a Corto" icon="scissor">
  <p class="lead">
    Corto calcula cómo cortar tus piezas en los tableros que tienes, sin crear
    cuenta y sin instalar nada.
  </p>
  <ul class="points">
    <li>
      <Icon name="square-arrow-left-right" />
      <div>
        <strong>El enlace lleva todo el proyecto.</strong>
        <p>
          La dirección de esta página se actualiza mientras trabajas y guarda
          las piezas, los tableros, los ajustes y el plano calculado. Para
          compartir un proyecto usa <em>Copiar enlace</em>: quien lo abra verá
          lo mismo que tú.
        </p>
      </div>
    </li>
    <li>
      <Icon name="lock-key" />
      <div>
        <strong>Nada sale de tu equipo.</strong>
        <p>
          Los datos viajan dentro del enlace, no en un servidor. Si no lo
          compartes, nadie más los ve.
        </p>
      </div>
    </li>
    <li>
      <Icon name="alert-02" />
      <div>
        <strong>Se guarda solo en este navegador.</strong>
        <p>
          Tus cortes quedan en <em>Mis cortes</em>, pero se pierden si borras
          los datos del navegador. Descarga un respaldo de vez en cuando.
        </p>
      </div>
    </li>
  </ul>
  {#snippet footer()}
    <Button variant="secondary" onclick={close}>Entendido</Button>
  {/snippet}
</Modal>

<style>
  .lead {
    margin: 0 0 var(--sp-16);
  }
  .points {
    display: grid;
    gap: var(--sp-12);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .points li {
    display: flex;
    gap: var(--sp-12);
  }
  .points li > :global(.icon) {
    flex: none;
    margin-top: 2px;
    color: var(--accent);
  }
  .points p {
    margin: var(--sp-4) 0 0;
    color: var(--text-muted);
  }
</style>
