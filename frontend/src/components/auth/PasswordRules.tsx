import { Check, X } from 'lucide-react'
import { PASSWORD_RULES } from '@/lib/password'
import { cn } from '@/lib/utils'
import { t } from '@/lib/i18n'

/** The strong-password criteria under a password field, each ticked as the password meets it. */
export function PasswordRules({ password }: { password: string }) {
  return (
    <ul aria-label={t('Critérios da senha', 'Password rules')} className="grid gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
      {PASSWORD_RULES.map((rule) => {
        const met = rule.test(password)
        return (
          <li key={rule.label} className={cn('flex items-center gap-1.5', met ? 'text-emerald-700' : 'text-muted-foreground')}>
            {met ? <Check className="size-3.5 shrink-0" /> : <X className="size-3.5 shrink-0" />}
            {rule.label}
            <span className="sr-only">{met ? '(ok)' : t('(falta)', '(missing)')}</span>
          </li>
        )
      })}
    </ul>
  )
}
