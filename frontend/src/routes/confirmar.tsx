import { useQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { useEffect, useRef } from 'react'
import { AuthCard } from '@/components/auth/AuthCard'
import { Button } from '@/components/ui/button'
import { sessionQuery, useConfirmEmail } from '@/lib/session'
import { t } from '@/lib/i18n'

/** The link in the confirmation e-mail: `/confirmar?token=…`. */
export const Route = createFileRoute('/confirmar')({
  validateSearch: (search: Record<string, unknown>): { token?: string } =>
    typeof search.token === 'string' ? { token: search.token } : {},
  component: ConfirmPage,
})

function ConfirmPage() {
  const { token } = Route.useSearch()
  const confirm = useConfirmEmail()
  const signedIn = Boolean(useQuery(sessionQuery).data)
  // Once: the token works a single time (and StrictMode runs effects twice).
  const sent = useRef(false)

  useEffect(() => {
    if (!token || sent.current) return
    sent.current = true
    confirm.mutate(token)
  }, [token, confirm])

  if (!token || confirm.isError)
    return (
      <AuthCard
        title={t('Link inválido ou expirado', 'Invalid or expired link')}
        description={confirm.error?.message ?? t('Abra o link mais recente que enviamos para o seu e-mail.', 'Open the latest link we sent to your e-mail.')}
      >
        <Button asChild>
          <Link to={signedIn ? '/confirmar-email' : '/login'}>{signedIn ? t('Pedir um novo link', 'Ask for a new link') : t('Entrar', 'Sign in')}</Link>
        </Button>
      </AuthCard>
    )

  if (!confirm.isSuccess) return <AuthCard title={t('Confirmando seu e-mail…', 'Confirming your e-mail…')}>{null}</AuthCard>

  return (
    <AuthCard
      title={t('E-mail confirmado!', 'E-mail confirmed!')}
      description={t('Sua conta está liberada. Bora contar a primeira aventura?', 'Your account is unlocked. Ready to tell your first adventure?')}
    >
      <Button asChild>
        <Link to={signedIn ? '/' : '/login'}>{signedIn ? t('Começar', 'Start') : t('Entrar', 'Sign in')}</Link>
      </Button>
    </AuthCard>
  )
}
