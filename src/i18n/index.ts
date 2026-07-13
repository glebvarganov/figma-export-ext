import en from "./locales/en.json";
import es from "./locales/es.json";
import de from "./locales/de.json";
import fr from "./locales/fr.json";
import ptBR from "./locales/pt_BR.json";
import ru from "./locales/ru.json";
import pl from "./locales/pl.json";
import ja from "./locales/ja.json";
import ko from "./locales/ko.json";
import it from "./locales/it.json";
import sl from "./locales/sl.json";
import type { Language } from "../types";

export const supportedLanguages: Language[] = ["en", "es", "de", "fr", "pt_BR", "ru", "pl", "ja", "ko", "it", "sl"];

export const languageLabels: Record<Language, string> = {
  en: "English",
  es: "Español",
  de: "Deutsch",
  fr: "Français",
  pt_BR: "Português Brasil",
  ru: "Русский",
  pl: "Polski",
  ja: "日本語",
  ko: "한국어",
  it: "Italiano",
  sl: "Slovenščina"
};

const dictionaries = {
  en,
  es,
  de,
  fr,
  pt_BR: ptBR,
  ru,
  pl,
  ja,
  ko,
  it,
  sl
} as Record<Language, Record<string, string>>;

export type TranslationKey = keyof typeof en;

export function translate(language: Language, key: TranslationKey, values: Record<string, string | number> = {}) {
  const template = dictionaries[language]?.[key] ?? dictionaries.en[key] ?? key;
  return Object.entries(values).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, String(value)), template);
}

export function detectInitialLanguage(): Language {
  const locale = `${navigator.language || "en"}`.toLowerCase();
  if (locale.startsWith("es")) return "es";
  if (locale.startsWith("de")) return "de";
  if (locale.startsWith("fr")) return "fr";
  if (locale.startsWith("pt-br") || locale.startsWith("pt")) return "pt_BR";
  if (locale.startsWith("ru")) return "ru";
  if (locale.startsWith("pl")) return "pl";
  if (locale.startsWith("ja")) return "ja";
  if (locale.startsWith("ko")) return "ko";
  if (locale.startsWith("it")) return "it";
  if (locale.startsWith("sl")) return "sl";
  return "en";
}
