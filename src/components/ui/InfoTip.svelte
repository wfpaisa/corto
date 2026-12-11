<script lang="ts">
  import Icon from "../Icon.svelte";

  let { text }: { text: string } = $props();
</script>

<span class="info-tip" title={text}>
  <Icon name="information-circle" size={14} />
  <span class="sr-only">{text}</span>
</span>

<style>
  .info-tip {
    display: inline-flex;
    cursor: help;
    color: var(--text-muted);
    @media (prefers-reduced-motion: no-preference) {
      transition: color 0.15s;
    }

    &:hover {
      color: var(--text-primary);
    }
  }
</style>
