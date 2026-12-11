export type ThemePreference = "light" | "dark" | "system";

const storageKey = "corto:theme";
const systemQuery = "(prefers-color-scheme: dark)";

export function parseTheme(value: string | null): ThemePreference {
  return value === "light" || value === "dark" ? value : "system";
}

export function resolveTheme(preference: ThemePreference, systemDark: boolean) {
  return preference === "system" ? (systemDark ? "dark" : "light") : preference;
}

function readPreference(): ThemePreference {
  try {
    return parseTheme(window.localStorage.getItem(storageKey));
  } catch {
    return "system";
  }
}

export function createTheme() {
  const media = window.matchMedia(systemQuery);
  let preference = $state(readPreference());

  function apply() {
    document.documentElement.dataset.theme = resolveTheme(
      preference,
      media.matches,
    );
  }

  $effect(() => {
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  });

  return {
    get preference() {
      return preference;
    },
    set(next: ThemePreference) {
      preference = next;
      try {
        window.localStorage.setItem(storageKey, next);
      } catch {
        // El tema se puede cambiar aunque el navegador impida guardarlo.
      }
    },
  };
}
