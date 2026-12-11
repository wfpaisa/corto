import { connectLocale, i18n } from "./core";

export * from "./core";

// El idioma como `$state`, para que los textos de la interfaz cambien al momento.
let current = $state(i18n.locale);
connectLocale({
  get: () => current,
  set: (value) => {
    current = value;
  },
});
