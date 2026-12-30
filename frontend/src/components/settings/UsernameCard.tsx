import { useQuery } from '@tanstack/react-query'
import { Check, LoaderCircle, X } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { checkUsername, profileLink, useChangeUsername, USERNAME_MAX, type UsernameStatus } from '@/lib/profile'
import { sessionQuery, type SessionUser } from '@/lib/session'
import { t } from '@/lib/i18n'

/**
 * The adventurer's username, their page's address (`/p/<username>`): as they type it's checked
 * (rules, then whether someone has it) and "Salvar" moves the page there.
 */
export function UsernameCard({ user: initial }: { user: SessionUser }) {
  const user = useQuery(sessionQuery).data?.user ?? initial
  const change = useChangeUsername()
  const [value, setValue] = useState(user.profileSlug)
  const [status, setStatus] = useState<UsernameStatus | null>(null)
  const wanted = value.trim().toLowerCase()
  const changed = wanted !== user.profileSlug

  // Checked half a second after typing stops; an older answer never overwrites a newer one.
  useEffect(() => {
    if (!changed || !wanted) return
    const controller = new AbortController()
    const timer = setTimeout(() => {
      checkUsername(wanted, controller.signal)
        .then(setStatus)
        .catch(() => undefined)
    }, 500)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [wanted, changed])

  const current = changed && status?.username === wanted ? status : null
  const checking = changed && Boolean(wanted) && !current

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!current?.available) return
    try {
      await change.mutateAsync(wanted)
      toast.success(t('Nome de usuário salvo. Sua página mudou de endereço.', 'Username saved. Your page has a new address.'))
    } catch { /* rendered below */ }
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-4 rounded-xl border bg-card p-5">
      <div>
        <h2 className="font-semibold">{t('Nome de usuário', 'Username')}</h2>
        <p className="text-sm text-muted-foreground">
          {t(
            'É o endereço da sua página. Use letras minúsculas, números, ponto e sublinhado.',
            "It's your page's address. Use lowercase letters, digits, dots and underscores.",
          )}
        </p>
      </div>
      <div className="flex flex-col gap-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <Label htmlFor="username">{t('Nome de usuário', 'Username')}</Label>
          <span className="text-xs text-muted-foreground">{value.length}/{USERNAME_MAX}</span>
        </div>
        <div className="flex items-center rounded-md border bg-background focus-within:ring-2 focus-within:ring-ring/50">
          <span className="pl-3 text-sm text-muted-foreground select-none">@</span>
          <Input
            id="username"
            value={value}
            maxLength={USERNAME_MAX}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            className="border-0 pl-1 shadow-none focus-visible:ring-0"
            onChange={(event) => setValue(event.target.value.toLowerCase().replace(/\s/g, ''))}
            aria-describedby="username-status"
          />
          <span className="pr-3" aria-hidden>
            {checking ? <LoaderCircle className="size-4 animate-spin text-muted-foreground" /> : current?.available ? <Check className="size-4 text-emerald-600" /> : current ? <X className="size-4 text-destructive" /> : null}
          </span>
        </div>
        <p id="username-status" className="text-sm" aria-live="polite">
          {current && !current.available ? (
            <span className="text-destructive">{current.message}</span>
          ) : current?.available ? (
            <span className="text-emerald-700">{t('Disponível.', 'Available.')}</span>
          ) : (
            <span className="break-all text-muted-foreground">{profileLink(changed && wanted ? wanted : user.profileSlug)}</span>
          )}
        </p>
      </div>
      {change.isError && <p role="alert" className="text-sm text-destructive">{change.error.message}</p>}
      <Button type="submit" className="self-start" disabled={!current?.available || change.isPending}>
        {change.isPending ? t('Salvando…', 'Saving…') : t('Salvar nome de usuário', 'Save username')}
      </Button>
    </form>
  )
}
