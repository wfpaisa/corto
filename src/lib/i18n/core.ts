import { de } from "./de";
import { en } from "./en";
import { es, type MessageKey, type Messages, type Plural } from "./es";
import { fr } from "./fr";
import { pt } from "./pt";

export type { MessageKey, Messages };

export const LOCALES = ["es", "en", "pt", "fr", "de"] as const;
export type Locale = (typeof LOCALES)[number];

/** Nombre de cada idioma en su propio idioma, para el selector. */
export const LOCALE_NAMES: Record<Locale, string> = {
  es: "Español",
  en: "English",
  pt: "Português",
  fr: "Français",
  de: "Deutsch",
};

const dictionaries: Record<Locale, Messages> = { es, en, pt, fr, de };
const STORAGE_KEY = "corto:language";

export function isLocale(value: unknown): value is Locale {
  return LOCALES.includes(value as Locale);
}

/** Elige el primer idioma del navegador que Corto tenga; si no hay, inglés. */
export function matchLocale(languages: readonly string[]): Locale {
  for (const language of languages) {
    const base = language.toLowerCase().split("-")[0];
    if (isLocale(base)) return base;
  }
  return "en";
}

function initial(): Locale {
  // Fuera del navegador (pruebas) se usa el idioma original.
  if (typeof window === "undefined") return "es";
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (isLocale(saved)) return saved;
  } catch {
    // El almacenamiento puede estar bloqueado.
  }
  return matchLocale(navigator.languages ?? [navigator.language]);
}

export interface LocaleSource {
  get(): Locale;
  set(value: Locale): void;
}

/**
 * Sin Svelte (en el worker del cálculo) el idioma es una variable simple.
 * `index.svelte.ts` lo reemplaza por un `$state` para que la interfaz reaccione.
 */
let plain = initial();
let source: LocaleSource = {
  get: () => plain,
  set: (value) => {
    plain = value;
  },
};

export function connectLocale(next: LocaleSource): void {
  next.set(source.get());
  source = next;
}

const plurals = new Map<Locale, Intl.PluralRules>();
function pluralRules(locale: Locale) {
  let rules = plurals.get(locale);
  if (!rules) plurals.set(locale, (rules = new Intl.PluralRules(locale)));
  return rules;
}

function apply() {
  if (typeof document !== "undefined")
    document.documentElement.lang = source.get();
}
apply();

export const i18n = {
  get locale(): Locale {
    return source.get();
  },
  set locale(value: Locale) {
    source.set(value);
    apply();
    try {
      localStorage.setItem(STORAGE_KEY, value);
    } catch {
      // Sin almacenamiento (o en el worker), el idioma dura solo esta sesión.
    }
  },
};

type Params = Record<string, string | number>;

function fill(text: string, params?: Params) {
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  );
}

type TextKey = {
  [K in MessageKey]: Messages[K] extends string ? K : never;
}[MessageKey];
type PluralKey = Exclude<MessageKey, TextKey>;

/** Texto traducido. Los marcadores `{nombre}` se reemplazan con `params`. */
export function t(key: TextKey, params?: Params): string {
  const text = dictionaries[i18n.locale][key] as string | undefined;
  return fill(text ?? (es[key] as string), params);
}

/** Texto con plural según `count`. `{n}` se reemplaza por el número. */
export function tn(key: PluralKey, count: number, params?: Params): string {
  const forms = (dictionaries[i18n.locale][key] ?? es[key]) as Plural;
  const form =
    pluralRules(i18n.locale).select(count) === "one" ? forms.one : forms.other;
  return fill(form, { n: formatNumber(count), ...params });
}

/** El mismo texto en todos los idiomas, para reconocer archivos importados. */
export function variants(key: TextKey, params?: Params): string[] {
  const texts = LOCALES.map((locale) =>
    fill((dictionaries[locale][key] ?? es[key]) as string, params),
  );
  return texts.filter((text, index) => texts.indexOf(text) === index);
}

/**
 * Un nombre usado dentro de una frase: en minúsculas, salvo en alemán, donde
 * los sustantivos van con mayúscula.
 */
export function inline(text: string): string {
  return i18n.locale === "de" ? text : text.toLowerCase();
}

export function formatNumber(
  value: number,
  options?: Intl.NumberFormatOptions,
): string {
  return value.toLocaleString(i18n.locale, options);
}
