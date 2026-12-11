<script lang="ts">
  let {
    checked = $bindable(false),
    label,
    disabled = false,
    ariaLabel,
    onchange,
  }: {
    checked?: boolean;
    label?: string;
    disabled?: boolean;

    ariaLabel?: string;
    onchange?: (value: boolean) => void;
  } = $props();
</script>

<label class="switch-control choice switch">
  <input
    type="checkbox"
    role="switch"
    aria-checked={checked}
    aria-label={ariaLabel ?? label}
    {disabled}
    bind:checked
    onchange={(e) => onchange?.(e.currentTarget.checked)}
  />
  {#if label}
    <span class="switch-label">{label}</span>
  {/if}
</label>

<style>
  .switch-control {
    cursor: pointer;
  }
</style>
