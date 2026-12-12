export type ThemePreference = "light" | "dark";

const storageKey = "corto:theme";

/** Claro salvo que la persona haya elegido oscuro; cualquier otro valor guardado se ignora. */
export function parseTheme(value: string | null): ThemePreference {
  return value === "dark" ? "dark" : "light";
}

function readPreference(): ThemePreference {
  try {
    return parseTheme(window.localStorage.getItem(storageKey));
  } catch {
    return "light";
  }
}

export function createTheme() {
  let preference = $state(readPreference());

  $effect(() => {
    document.documentElement.dataset.theme = preference;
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
