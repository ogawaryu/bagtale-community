/**
 * The app speaks Brazilian Portuguese to Portuguese browsers and English to everyone else, from the
 * browser's first language, unless the adventurer picked one (Configurações › Geral, kept in this
 * browser; a link can carry `?lang=pt|en`). It's read once when the app loads and
 * never changes while it runs, so `t` works anywhere, module constants included: picking another
 * language reloads the page.
 */
export type Locale = 'pt-BR' | 'en'
/** What the adventurer chose: `auto` follows the browser. */
export type LanguageChoice = 'auto' | 'pt' | 'en'

const STORAGE_KEY = 'bagtale:lang'

function browserLocale(): Locale {
  const first = (navigator.languages?.[0] ?? navigator.language ?? 'pt-BR').toLowerCase()
  return first.startsWith('pt') ? 'pt-BR' : 'en'
}

/** The language picked in this browser, `auto` when none. */
export function languageChoice(): LanguageChoice {
  try {
    const chosen = localStorage.getItem(STORAGE_KEY)
    return chosen === 'pt' || chosen === 'en' ? chosen : 'auto'
  } catch {
    // No storage (private mode): the browser's language decides.
    return 'auto'
  }
}

/** Keeps the choice in this browser and reloads the app in that language. */
export function setLanguageChoice(choice: LanguageChoice) {
  try {
    if (choice === 'auto') localStorage.removeItem(STORAGE_KEY)
    else localStorage.setItem(STORAGE_KEY, choice)
  } catch {
    return
  }
  window.location.reload()
}

function detect(): Locale {
  const asked = new URLSearchParams(window.location.search).get('lang')
  if (asked === 'pt' || asked === 'en') {
    try {
      localStorage.setItem(STORAGE_KEY, asked)
    } catch {
      // Not kept: this visit still follows it.
    }
    return asked === 'pt' ? 'pt-BR' : 'en'
  }
  const chosen = languageChoice()
  return chosen === 'auto' ? browserLocale() : chosen === 'pt' ? 'pt-BR' : 'en'
}

export const locale: Locale = typeof window === 'undefined' ? 'pt-BR' : detect()
export const isEnglish = locale === 'en'

if (typeof document !== 'undefined') document.documentElement.lang = locale

/** The text in the app's language: Portuguese first, English second. */
export function t(pt: string, en: string): string {
  return isEnglish ? en : pt
}

/** "1 parada" / "3 paradas", in the app's language. */
export function plural(count: number, one: [pt: string, en: string], many: [pt: string, en: string]): string {
  const [pt, en] = count === 1 ? one : many
  return `${count.toLocaleString(locale)} ${t(pt, en)}`
}
