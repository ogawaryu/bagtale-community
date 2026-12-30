import { Link } from '@tanstack/react-router'
import { t } from '@/lib/i18n'

/** The signed-in pages' footer, under the content: who made Bagtale and the legal pages. */
export function AppFooter() {
  return (
    <footer className="border-t px-4 py-4 text-xs text-muted-foreground">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p>
          Bagtale © 2026 · {t('Criado por', 'Made by')}{' '}
          <a href="https://altostudio.com.br" target="_blank" rel="noopener" className="font-medium text-foreground hover:underline">
            ALTO
          </a>
        </p>
        <nav aria-label={t('Documentos', 'Documents')} className="flex gap-4">
          <Link to="/termos" className="hover:text-foreground hover:underline">{t('Termos de Uso', 'Terms of Use')}</Link>
          <Link to="/privacidade" className="hover:text-foreground hover:underline">{t('Privacidade', 'Privacy')}</Link>
        </nav>
      </div>
    </footer>
  )
}
