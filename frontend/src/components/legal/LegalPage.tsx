import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import backpack from '@/assets/backpack.png'
import { LEGAL_ENTITY, TERMS_DATE } from '@/lib/legal'
import { t } from '@/lib/i18n'

export type LegalSection = { id: string; title: string; body: ReactNode }

/** A legal text (Termos de Uso, Política de Privacidade): open to anyone, with its index on top. */
export function LegalPage({ title, intro, sections }: { title: string; intro: ReactNode; sections: LegalSection[] }) {
  return (
    <main className="min-h-dvh bg-background px-4 py-10">
      <article className="mx-auto flex w-full max-w-3xl flex-col gap-8">
        <header className="flex flex-col items-center gap-4 text-center">
          <Link to="/" aria-label={t('Bagtale: início', 'Bagtale: home')}>
            <img src={backpack} alt="" className="size-16 [image-rendering:pixelated]" />
          </Link>
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-semibold">{title}</h1>
            <p className="text-sm text-muted-foreground">{t('Versão de', 'Version of')} {TERMS_DATE}</p>
          </div>
          <LegalLinks />
        </header>
        <div className="flex flex-col gap-3 text-sm leading-relaxed text-muted-foreground">{intro}</div>
        <nav aria-label={t('Índice', 'Contents')} className="rounded-xl border bg-card p-4 text-sm">
          <ol className="flex list-decimal flex-col gap-1 pl-5">
            {sections.map((section) => (
              <li key={section.id}>
                <a href={`#${section.id}`} className="underline-offset-4 hover:underline">
                  {section.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>
        {sections.map((section, index) => (
          <section key={section.id} id={section.id} className="flex scroll-mt-6 flex-col gap-3">
            <h2 className="text-lg font-semibold">
              {index + 1}. {section.title}
            </h2>
            <div className="flex flex-col gap-3 text-sm leading-relaxed text-muted-foreground [&_li]:ml-5 [&_li]:list-disc [&_strong]:text-foreground [&_ul]:flex [&_ul]:flex-col [&_ul]:gap-1.5">
              {section.body}
            </div>
          </section>
        ))}
        <footer className="border-t pt-6 text-center text-xs text-muted-foreground">
          {LEGAL_ENTITY.name} · {LEGAL_ENTITY.city} ·{' '}
          <a href={`mailto:${LEGAL_ENTITY.email}`} className="break-all underline">
            {LEGAL_ENTITY.email}
          </a>
        </footer>
      </article>
    </main>
  )
}

/** "Termos de Uso · Privacidade", under the legal pages' title and on the sign-in pages. */
export function LegalLinks({ className }: { className?: string }) {
  return (
    <p className={className ?? 'flex gap-3 text-sm'}>
      <Link to="/termos" className="underline underline-offset-4 data-[status=active]:font-medium data-[status=active]:no-underline">
        {t('Termos de Uso', 'Terms of Use')}
      </Link>
      <span aria-hidden>·</span>
      <Link to="/privacidade" className="underline underline-offset-4 data-[status=active]:font-medium data-[status=active]:no-underline">
        {t('Política de Privacidade', 'Privacy Policy')}
      </Link>
    </p>
  )
}

/** The support address as a link, for the texts. */
export function ContactEmail() {
  return (
    <a href={`mailto:${LEGAL_ENTITY.email}`} className="break-all text-foreground underline">
      {LEGAL_ENTITY.email}
    </a>
  )
}
