import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router'
import { MailCheck } from 'lucide-react'
import { toast } from 'sonner'
import { AuthCard } from '@/components/auth/AuthCard'
import { Button } from '@/components/ui/button'
import { sessionQuery, useLogout, useResendConfirmation } from '@/lib/session'
import { isEnglish, t } from '@/lib/i18n'

/** Where a signed-in adventurer waits until they open the link e-mailed at signup. */
export const Route = createFileRoute('/confirmar-email')({
  validateSearch: (search: Record<string, unknown>): { voltar?: string } =>
    typeof search.voltar === 'string' && /^\/(?!\/)/.test(search.voltar) ? { voltar: search.voltar } : {},
  beforeLoad: async ({ context, search }) => {
    const session = await context.queryClient.ensureQueryData(sessionQuery)
    if (!session) throw redirect({ to: '/login' })
    if (session.user.emailConfirmed) throw search.voltar ? redirect({ to: '/', href: search.voltar }) : redirect({ to: '/' })
  },
  component: ConfirmEmailPage,
})

function ConfirmEmailPage() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const { voltar } = Route.useSearch()
  const email = useQuery(sessionQuery).data?.user.email
  const resend = useResendConfirmation()
  const logout = useLogout()

  async function checkAgain() {
    const session = await queryClient.fetchQuery({ ...sessionQuery, staleTime: 0 })
    if (session?.user.emailConfirmed) await (voltar ? navigate({ href: voltar }) : navigate({ to: '/' }))
    else toast.info(t('Ainda não recebemos a confirmação. Abra o link do e-mail.', "We haven't received the confirmation yet. Open the link in the e-mail."))
  }

  async function onResend() {
    try {
      await resend.mutateAsync()
      toast.success(t('Enviamos um novo link. Confira também a caixa de spam.', 'We sent a new link. Check your spam folder too.'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('Não foi possível reenviar o e-mail.', "Couldn't resend the e-mail."))
    }
  }

  return (
    <AuthCard
      title={t('Confirme seu e-mail', 'Confirm your e-mail')}
      description={
        isEnglish ? (
          <>
            We sent a link to <strong className="font-medium text-foreground">{email}</strong>. Open the e-mail and click
            “Confirm e-mail” to unlock your account.
          </>
        ) : (
          <>
            Enviamos um link para <strong className="font-medium text-foreground">{email}</strong>. Abra o e-mail e clique em
            “Confirmar e-mail” para liberar sua conta.
          </>
        )
      }
    >
      <div className="flex items-center gap-3 rounded-lg bg-muted p-3 text-sm text-muted-foreground">
        <MailCheck className="size-5 shrink-0 text-primary" />
        {t('Não chegou? Confira a caixa de spam ou peça outro link.', "Didn't get it? Check your spam folder or ask for another link.")}
      </div>
      <div className="flex flex-col gap-2">
        <Button onClick={checkAgain}>{t('Já confirmei', 'I already confirmed')}</Button>
        <Button variant="outline" onClick={onResend} disabled={resend.isPending}>
          {resend.isPending ? t('Enviando…', 'Sending…') : t('Reenviar e-mail', 'Resend e-mail')}
        </Button>
        <Button variant="ghost" onClick={() => logout.mutate(undefined, { onSettled: () => void navigate({ to: '/login' }) })}>
          {t('Sair', 'Sign out')}
        </Button>
      </div>
    </AuthCard>
  )
}
