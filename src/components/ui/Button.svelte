<script lang="ts">
  import type { Snippet } from "svelte";
  import type { HTMLButtonAttributes } from "svelte/elements";

  import { cx } from "$lib/cx";

  export type Variant =
    | "default"
    | "secondary"
    | "neutral"
    | "ghost"
    | "danger"
    | "warning"
    | "success"
    | "soft";
  export type Size = "xs" | "sm" | "md" | "lg" | "xl";

  const VARIANTS: Record<Variant, string> = {
    default: "",
    secondary: "btn-primary",
    // El sistema no tiene relleno de tinta: el normal ya es neutro.
    neutral: "",
    ghost: "btn-ghost",
    danger: "btn-danger",
    // Para avisar sin alarmar: algo está pendiente, no roto.
    warning: "btn-warning",
    // Sin uso hoy; si alguien lo pide, que salga neutro y no disfrazado de
    // acento ni de peligro.
    success: "",
    // El lavado tenue de antes: aquí lo cubre el botón normal.
    soft: "",
  };

  const SIZES: Record<Size, string> = {
    // El corto del sistema (`.btn.sm`); md y los grandes son el normal.
    xs: "sm",
    sm: "sm",
    md: "",
    lg: "",
    xl: "",
  };

  let {
    variant = "default",
    size = "md",
    loading = false,
    buttonClass,
    class: className,
    tip,
    children,
    ...rest
  }: Omit<HTMLButtonAttributes, "class"> & {
    class?: string;
    variant?: Variant;
    size?: Size;

    tip?: string;

    loading?: boolean;

    buttonClass?: string;
    children?: Snippet;
  } = $props();

  const label = $derived(
    rest["aria-label"] ??
      (tip && /(^|\s)btn-icon(\s|$)/.test(className ?? "") ? tip : undefined),
  );
</script>

<button
  {...rest}
  type={rest.type ?? "button"}
  disabled={rest.disabled || loading}
  aria-busy={loading || undefined}
  aria-label={label}
  class={cx(
    buttonClass,
    "btn",
    VARIANTS[variant],
    SIZES[size],
    loading && "is-loading",
    className,
  )}
  title={tip ?? rest.title}
>
  {#if loading}
    <i class="icon icon-loading-03" aria-hidden="true"></i>
  {/if}
  {@render children?.()}
</button>
