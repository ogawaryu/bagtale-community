import { Link, type LinkProps } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import { t } from '@/lib/i18n'

/** Scrollable page for the settings screens, with an optional back link and header actions. */
export function PageShell({
  title,
  description,
  back,
  actions,
  children,
}: {
  title: string
  description?: string
  back?: LinkProps['to']
  actions?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-6 md:px-8">
        <header className="flex flex-wrap items-start gap-3">
          {back && (
            <Link
              to={back}
              aria-label={t('Voltar', 'Back')}
              className="-ml-2 rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <ArrowLeft className="size-5" />
            </Link>
          )}
          <div className="flex-1">
            <h1 className="text-xl font-semibold">{title}</h1>
            {description && <p className="text-sm text-muted-foreground">{description}</p>}
          </div>
          {actions}
        </header>
        {children}
      </div>
    </div>
  )
}
