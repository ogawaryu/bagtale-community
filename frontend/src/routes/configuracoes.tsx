import { useQuery } from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { toast } from 'sonner'
import { Check } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { PasswordRules } from '@/components/auth/PasswordRules'
import { AppHeader } from '@/components/layout/AppHeader'
import { AppFooter } from '@/components/layout/AppFooter'
import { PageShell } from '@/components/layout/PageShell'
import { LanguageCard } from '@/components/settings/LanguageCard'
import { UsernameCard } from '@/components/settings/UsernameCard'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { MAX_PASSWORD_LENGTH, WEAK_PASSWORD_MESSAGE, isStrongPassword } from '@/lib/password'
import { requireSession, sessionQuery, useChangePassword, useDeleteAccount, useUpdateName, type SessionUser } from '@/lib/session'
import { t } from '@/lib/i18n'

/** Mirrors the backend's 1–40 characters. */
const NAME_MAX = 40

/** The adventurer's settings. */
export const Route = createFileRoute('/configuracoes')({
  beforeLoad: requireSession,
  component: SettingsPage,
})

function SettingsPage() {
  const { user } = Route.useRouteContext()

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <AppHeader user={user} />
      <main className="flex-1">
        <PageShell title={t('Configurações', 'Settings')} back="/">
          <div className="flex flex-col gap-6">
            <AccountCard user={user} />
            <UsernameCard user={user} />
            <LanguageCard />
            <PasswordCard />
            <DeleteAccountCard />
          </div>
        </PageShell>
      </main>
      <AppFooter />
    </div>
  )
}

function AccountCard({ user: initial }: { user: SessionUser }) {
  // The session, not the route's copy: it changes as soon as the name is saved.
  const user = useQuery(sessionQuery).data?.user ?? initial
  const updateName = useUpdateName()
  const [name, setName] = useState(user.name)
  const changed = name.trim() !== user.name

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!name.trim() || !changed) return
    try {
      await updateName.mutateAsync(name.trim())
      toast.success(t('Nome salvo.', 'Name saved.'))
    } catch { /* rendered below */ }
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-4 rounded-xl border bg-card p-5">
      <div>
        <h2 className="font-semibold">{t('Conta', 'Account')}</h2>
        <p className="text-sm text-muted-foreground">{t('O nome aparece no balão do seu personagem e na sua página.', "The name shows in your character's balloon and on your page.")}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between gap-2">
            <Label htmlFor="account-name">{t('Nome', 'Name')}</Label>
            <span className="text-xs text-muted-foreground">{name.length}/{NAME_MAX}</span>
          </div>
          <Input id="account-name" value={name} maxLength={NAME_MAX} autoComplete="name" onChange={(event) => setName(event.target.value)} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="account-email">E-mail</Label>
          <Input id="account-email" value={user.email} disabled />
        </div>
      </div>
      {updateName.isError && <p role="alert" className="text-sm text-destructive">{updateName.error.message}</p>}
      <Button type="submit" className="self-start" disabled={!name.trim() || !changed || updateName.isPending}>
        {updateName.isPending ? t('Salvando…', 'Saving…') : t('Salvar nome', 'Save name')}
      </Button>
    </form>
  )
}

function PasswordCard() {
  const changePassword = useChangePassword()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setDone(false)
    if (!isStrongPassword(password)) return setError(WEAK_PASSWORD_MESSAGE)
    if (password !== confirm) return setError(t('As senhas não conferem.', "The passwords don't match."))
    try {
      await changePassword.mutateAsync(password)
      setPassword('')
      setConfirm('')
      setDone(true)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('Não foi possível trocar a senha.', "Couldn't change the password."))
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-4 rounded-xl border bg-card p-5">
      <div>
        <h2 className="font-semibold">{t('Senha', 'Password')}</h2>
        <p className="text-sm text-muted-foreground">{t('Ao trocar, os outros aparelhos saem da conta; este continua conectado.', 'Changing it signs out other devices; this one stays signed in.')}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="new-password">{t('Nova senha', 'New password')}</Label>
          <Input id="new-password" type="password" autoComplete="new-password" maxLength={MAX_PASSWORD_LENGTH} value={password} onChange={(event) => setPassword(event.target.value)} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="confirm-password">{t('Confirme a nova senha', 'Confirm the new password')}</Label>
          <Input id="confirm-password" type="password" autoComplete="new-password" maxLength={MAX_PASSWORD_LENGTH} value={confirm} onChange={(event) => setConfirm(event.target.value)} />
        </div>
      </div>
      <PasswordRules password={password} />
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {done && (
        <p role="status" className="flex items-center gap-1.5 text-sm text-emerald-700">
          <Check className="size-4" /> {t('Senha trocada.', 'Password changed.')}
        </p>
      )}
      <Button type="submit" className="self-start" disabled={changePassword.isPending || !password}>
        {changePassword.isPending ? t('Salvando…', 'Saving…') : t('Trocar senha', 'Change password')}
      </Button>
    </form>
  )
}

/** The account's end, behind a second step that asks for the password. */
function DeleteAccountCard() {
  const deleteAccount = useDeleteAccount()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [password, setPassword] = useState('')

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!password) return
    try {
      await deleteAccount.mutateAsync(password)
      toast.success(t('Sua conta foi excluída. Boas viagens!', 'Your account was deleted. Safe travels!'))
      await navigate({ to: '/login' })
    } catch { /* rendered below */ }
  }

  return (
    <section className="flex flex-col gap-4 rounded-xl border border-destructive/40 bg-card p-5">
      <div>
        <h2 className="font-semibold text-destructive">{t('Excluir conta', 'Delete account')}</h2>
        <p className="text-sm text-muted-foreground">
          {t(
            'Apaga sua conta, suas histórias, as fotos e a sua página de viajante. Não dá para desfazer.',
            "Deletes your account, your stories, the photos and your traveler page. It can't be undone.",
          )}
        </p>
      </div>
      {!open ? (
        <Button type="button" variant="outline" className="self-start text-destructive" onClick={() => setOpen(true)}>
          {t('Excluir minha conta', 'Delete my account')}
        </Button>
      ) : (
        <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-4">
          <ul className="list-disc pl-5 text-sm text-muted-foreground">
            <li>{t('Os links das histórias publicadas deixam de funcionar.', 'Links to published stories stop working.')}</li>
          </ul>
          <div className="flex flex-col gap-1.5 sm:max-w-sm">
            <Label htmlFor="delete-password">{t('Digite sua senha para confirmar', 'Type your password to confirm')}</Label>
            <Input
              id="delete-password"
              type="password"
              autoComplete="current-password"
              maxLength={MAX_PASSWORD_LENGTH}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </div>
          {deleteAccount.isError && <p role="alert" className="text-sm text-destructive">{deleteAccount.error.message}</p>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="destructive" disabled={!password || deleteAccount.isPending}>
              {deleteAccount.isPending ? t('Excluindo…', 'Deleting…') : t('Excluir para sempre', 'Delete forever')}
            </Button>
            <Button type="button" variant="ghost" onClick={() => { setOpen(false); setPassword('') }}>
              {t('Cancelar', 'Cancel')}
            </Button>
          </div>
        </form>
      )}
    </section>
  )
}
