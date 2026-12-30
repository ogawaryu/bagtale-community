import { Sparkles } from 'lucide-react'
import { cn } from '@/lib/utils'
import { t } from '@/lib/i18n'

/**
 * The "Gerar com IA" button drawn small inside a sentence (the tour, the home page's steps), so
 * people recognize it where it shows: above a slide's text and on their page.
 */
export function AiIcon({ className }: { className?: string }) {
  return (
    <span
      role="img"
      aria-label={t('o ícone de Gerar com IA', 'the Write with AI icon')}
      className={cn('mx-0.5 inline-flex size-6 items-center justify-center rounded-md border border-stone-300 bg-white align-middle text-stone-900 shadow-xs', className)}
    >
      <Sparkles className="size-3.5" aria-hidden />
    </span>
  )
}
