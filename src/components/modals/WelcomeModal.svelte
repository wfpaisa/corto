<script lang="ts">
  import Icon from "../Icon.svelte";
  import Button from "../ui/Button.svelte";
  import Modal from "../ui/Modal.svelte";
  import { t } from "$lib/i18n/index.svelte";

  let { close, loadExample }: { loadExample: () => void; close: () => void } =
    $props();
  const points = [
    {
      icon: "square-arrow-left-right",
      title: "welcome.link.title",
      text: "welcome.link.text",
    },
    {
      icon: "lock-key",
      title: "welcome.private.title",
      text: "welcome.private.text",
    },
    {
      icon: "alert-02",
      title: "welcome.local.title",
      text: "welcome.local.text",
    },
  ] as const;
</script>

<Modal open onClose={close} title={t("welcome.title")} icon="scissor">
  <p class="lead">{t("welcome.lead")}</p>
  <ul class="points">
    {#each points as point (point.icon)}
      <li>
        <Icon name={point.icon} />
        <div>
          <strong>{t(point.title)}</strong>
          <!-- eslint-disable-next-line svelte/no-at-html-tags -- Texto propio de los diccionarios de Corto. -->
          <p>{@html t(point.text)}</p>
        </div>
      </li>
    {/each}
  </ul>
  {#snippet footer()}
    <Button variant="default" onclick={close}>{t("welcome.ok")}</Button>
    <Button variant="secondary" onclick={loadExample}>{t("welcome.try")}</Button
    >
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
