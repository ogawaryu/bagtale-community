import { zodResolver } from '@hookform/resolvers/zod'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { Controller, useForm } from 'react-hook-form'
import { z } from 'zod'
import { AuthCard } from '@/components/auth/AuthCard'
import { Button } from '@/components/ui/button'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { useLogin } from '@/lib/session'
import { t } from '@/lib/i18n'

/** `?voltar=/h/<slug>`: where to go after signing in (only paths inside the app). */
export const Route = createFileRoute('/login')({
  validateSearch: (search: Record<string, unknown>): { voltar?: string } =>
    typeof search.voltar === 'string' && /^\/(?!\/)/.test(search.voltar) ? { voltar: search.voltar } : {},
  component: LoginPage,
})

const schema = z.object({
  email: z.email(t('Informe um e-mail válido', 'Enter a valid e-mail')),
  password: z.string().min(1, t('Informe a senha', 'Enter the password')),
})

type Credentials = z.infer<typeof schema>

function LoginPage() {
  const login = useLogin()
  const navigate = useNavigate()
  const { voltar } = Route.useSearch()
  const form = useForm<Credentials>({ resolver: zodResolver(schema), defaultValues: { email: '', password: '' } })

  async function onSubmit(credentials: Credentials) {
    try {
      await login.mutateAsync(credentials)
      await (voltar ? navigate({ href: voltar }) : navigate({ to: '/' }))
    } catch (error) {
      form.setError('root', { message: error instanceof Error ? error.message : t('Não foi possível entrar.', "Couldn't sign in.") })
    }
  }

  return (
    <AuthCard
      title={t('Entrar', 'Sign in')}
      description={t('Que bom te ver de volta. Use seu e-mail e sua senha.', 'Good to see you again. Use your e-mail and password.')}
      footer={
        <p>
          {t('Ainda não tem conta?', "Don't have an account yet?")}{' '}
          <Link to="/signup" search={{ voltar }} className="font-medium text-foreground underline">
            {t('Criar conta grátis', 'Create a free account')}
          </Link>
        </p>
      }
    >
      <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-6">
        <FieldGroup>
          <Controller
            name="email"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="login-email">E-mail</FieldLabel>
                <Input id="login-email" type="email" autoComplete="username" autoFocus aria-invalid={fieldState.invalid} {...field} />
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />
          <Controller
            name="password"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="login-password">{t('Senha', 'Password')}</FieldLabel>
                <Input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  aria-invalid={fieldState.invalid}
                  {...field}
                />
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />
        </FieldGroup>
        <Link to="/esqueci-senha" className="-mt-3 self-end text-sm text-muted-foreground underline">
          {t('Esqueci minha senha', 'I forgot my password')}
        </Link>
        {form.formState.errors.root && (
          <p role="alert" className="text-sm text-destructive">
            {form.formState.errors.root.message}
          </p>
        )}
        <Button type="submit" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting ? t('Entrando…', 'Signing in…') : t('Entrar', 'Sign in')}
        </Button>
      </form>
    </AuthCard>
  )
}
