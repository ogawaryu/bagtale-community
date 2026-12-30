import { zodResolver } from '@hookform/resolvers/zod'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'
import { PasswordRules } from '@/components/auth/PasswordRules'
import { AuthCard } from '@/components/auth/AuthCard'
import { Button } from '@/components/ui/button'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { TERMS_VERSION } from '@/lib/legal'
import { MAX_PASSWORD_LENGTH, WEAK_PASSWORD_MESSAGE, isStrongPassword } from '@/lib/password'
import { useSignup } from '@/lib/session'
import { t } from '@/lib/i18n'

// Anyone can make an account and start telling their adventures. `?voltar=<path>`: where to go
// next (only paths inside the app), as on /login.
export const Route = createFileRoute('/signup')({
  validateSearch: (search: Record<string, unknown>): { voltar?: string } =>
    typeof search.voltar === 'string' && /^\/(?!\/)/.test(search.voltar) ? { voltar: search.voltar } : {},
  component: SignupPage,
})

const schema = z.object({
  name: z.string().trim().min(1, t('Informe seu nome', 'Enter your name')).max(40, t('Use no máximo 40 caracteres', 'Use at most 40 characters')),
  email: z.email(t('Informe um e-mail válido', 'Enter a valid e-mail')),
  password: z.string().max(MAX_PASSWORD_LENGTH).refine(isStrongPassword, WEAK_PASSWORD_MESSAGE),
  acceptTerms: z.boolean().refine(Boolean, t('Aceite os Termos de Uso e a Política de Privacidade para continuar', 'Accept the Terms of Use and the Privacy Policy to continue')),
})

type Account = z.infer<typeof schema>

function SignupPage() {
  const signup = useSignup()
  const navigate = useNavigate()
  const { voltar } = Route.useSearch()
  const form = useForm<Account>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', email: '', password: '', acceptTerms: false },
  })
  const password = useWatch({ control: form.control, name: 'password' })

  async function onSubmit(account: Account) {
    try {
      await signup.mutateAsync({ ...account, termsVersion: TERMS_VERSION })
      // The account opens once the e-mailed link is clicked.
      await navigate({ to: '/confirmar-email', search: { voltar } })
    } catch (error) {
      form.setError('root', { message: error instanceof Error ? error.message : t('Não foi possível criar a conta.', "Couldn't create the account.") })
    }
  }

  return (
    <AuthCard
      title={t('Criar conta grátis', 'Create a free account')}
      description={t('Crie seu aventureiro e conte suas viagens como um RPG, no mapa.', 'Create your adventurer and tell your trips like an RPG, on the map.')}
      footer={
        <p>
          {t('Já tem conta?', 'Already have an account?')}{' '}
          <Link to="/login" search={{ voltar }} className="font-medium text-foreground underline">
            {t('Entrar', 'Sign in')}
          </Link>
        </p>
      }
    >
      <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-6">
        <FieldGroup>
          <Controller
            name="name"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="signup-name">{t('Seu nome', 'Your name')}</FieldLabel>
                <Input id="signup-name" autoComplete="given-name" autoFocus maxLength={40} aria-invalid={fieldState.invalid} {...field} />
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />
          <Controller
            name="email"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="signup-email">E-mail</FieldLabel>
                <Input id="signup-email" type="email" autoComplete="username" aria-invalid={fieldState.invalid} {...field} />
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />
          <Controller
            name="password"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="signup-password">{t('Senha', 'Password')}</FieldLabel>
                <Input
                  id="signup-password"
                  type="password"
                  autoComplete="new-password"
                  aria-invalid={fieldState.invalid}
                  {...field}
                />
                <PasswordRules password={password} />
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />
          <Controller
            name="acceptTerms"
            control={form.control}
            render={({ field: { value, onChange, ...field }, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <div className="flex items-start gap-2.5">
                  <input
                    id="signup-terms"
                    type="checkbox"
                    checked={value}
                    onChange={(event) => onChange(event.target.checked)}
                    aria-invalid={fieldState.invalid}
                    className="mt-0.5 size-4 shrink-0 accent-primary"
                    {...field}
                  />
                  <label htmlFor="signup-terms" className="text-sm leading-snug">
                    {t('Li e aceito os', 'I have read and accept the')}{' '}
                    <Link to="/termos" target="_blank" className="font-medium underline">
                      {t('Termos de Uso', 'Terms of Use')}
                    </Link>{' '}
                    {t('e a', 'and the')}{' '}
                    <Link to="/privacidade" target="_blank" className="font-medium underline">
                      {t('Política de Privacidade', 'Privacy Policy')}
                    </Link>
                    .
                  </label>
                </div>
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />
        </FieldGroup>
        {form.formState.errors.root && (
          <p role="alert" className="text-sm text-destructive">
            {form.formState.errors.root.message}
          </p>
        )}
        <Button type="submit" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting ? t('Criando…', 'Creating…') : t('Criar conta', 'Create account')}
        </Button>
      </form>
    </AuthCard>
  )
}
