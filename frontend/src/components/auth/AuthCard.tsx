import type { ReactNode } from 'react'
import { AuthScene } from '@/components/auth/AuthScene'
import { LegalLinks } from '@/components/legal/LegalPage'

/**
 * The layout of the sign-in pages (/login, /signup and the e-mailed links): the product's scene on
 * the left (a strip on top on phones) and the form on the right, without a card around it.
 */
export function AuthCard({ title, description, children, footer }: { title: string; description?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="grid min-h-dvh grid-rows-[auto_1fr] bg-background lg:grid-cols-[1.1fr_1fr] lg:grid-rows-1">
      <AuthScene />
      <main className="flex flex-col items-center px-4 pt-8 pb-6 sm:px-8 lg:px-12 lg:py-10">
        <div className="flex w-full max-w-sm flex-col gap-8 lg:my-auto">
          <section className="flex flex-col gap-6">
            <div className="flex flex-col gap-2">
              <h1 className="font-pixel text-base leading-snug sm:text-lg">{title}</h1>
              {description && <p className="text-sm text-muted-foreground">{description}</p>}
            </div>
            {children}
          </section>
          {footer && <div className="text-sm text-muted-foreground">{footer}</div>}
        </div>
        <LegalLinks className="mt-10 flex gap-3 text-xs text-muted-foreground" />
      </main>
    </div>
  )
}
