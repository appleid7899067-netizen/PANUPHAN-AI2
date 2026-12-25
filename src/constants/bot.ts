/**
 * The assistant every workspace talks to.
 *
 * The name is product copy, not translatable text: it reads the same in every
 * locale, so it lives here instead of `translation.json` — whose completeness
 * check rejects keys that do not vary per language.
 */
export const MAIN_BOT = {
  name: "ภาณุ",
} as const;
