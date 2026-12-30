import { languageChoice, setLanguageChoice, t, type LanguageChoice } from '@/lib/i18n'

const OPTIONS: { value: LanguageChoice; label: string; hint?: string }[] = [
  { value: 'auto', label: t('Automático', 'Automatic'), hint: t('O idioma do navegador', "The browser's language") },
  { value: 'pt', label: 'Português (Brasil)' },
  { value: 'en', label: 'English' },
]

/**
 * The app's language: the browser's by default, or one picked here (kept in this browser). Picking
 * reloads the page in that language.
 */
export function LanguageCard() {
  const current = languageChoice()

  return (
    <section className="flex flex-col gap-4 rounded-xl border bg-card p-5">
      <div>
        <h2 className="font-semibold">{t('Idioma', 'Language')}</h2>
        <p className="text-sm text-muted-foreground">
          {t('Em que idioma o Bagtale aparece neste navegador.', 'Which language Bagtale shows in this browser.')}
        </p>
      </div>
      <fieldset className="grid gap-2 sm:grid-cols-3">
        <legend className="sr-only">{t('Idioma', 'Language')}</legend>
        {OPTIONS.map((option) => (
          <label
            key={option.value}
            className="flex min-h-11 cursor-pointer flex-col justify-center rounded-lg border px-3 py-2 text-sm has-checked:border-primary has-checked:bg-muted has-focus-visible:ring-2 has-focus-visible:ring-ring/50"
          >
            <input
              type="radio"
              name="language"
              value={option.value}
              checked={current === option.value}
              onChange={() => setLanguageChoice(option.value)}
              className="sr-only"
            />
            <span className="font-medium">{option.label}</span>
            {option.hint && <span className="text-xs text-muted-foreground">{option.hint}</span>}
          </label>
        ))}
      </fieldset>
    </section>
  )
}
