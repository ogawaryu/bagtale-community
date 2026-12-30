import { zodResolver } from '@hookform/resolvers/zod'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { AuthCard } from '@/components/auth/AuthCard'
import { PasswordRules } from '@/components/auth/PasswordRules'
import { Button } from '@/components/ui/button'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { MAX_PASSWORD_LENGTH, WEAK_PASSWORD_MESSAGE, isStrongPassword } from '@/lib/password'
import { useResetPassword } from '@/lib/session'
import { t } from '@/lib/i18n'

/** The link in the password e-mail: `/nova-senha?token=…`. */
export const Route = createFileRoute('/nova-senha')({
  validateSearch: (search: Record<string, unknown>): { token?: string } =>
    typeof search.token === 'string' ? { token: search.token } : {},
  component: NewPasswordPage,
})

const schema = z
  .object({
    password: z.string().max(MAX_PASSWORD_LENGTH).refine(isStrongPassword, WEAK_PASSWORD_MESSAGE),
    repeat: z.string(),
  })
  .refine((form) => form.password === form.repeat, { message: t('As senhas não são iguais', "The passwords don't match"), path: ['repeat'] })

type Form = z.infer<typeof schema>

function NewPasswordPage() {
  const { token } = Route.useSearch()
  const reset = useResetPassword()
  const navigate = useNavigate()
  const form = useForm<Form>({ resolver: zodResolver(schema), defaultValues: { password: '', repeat: '' } })
  const password = useWatch({ control: form.control, name: 'password' })

  async function onSubmit(values: Form) {
    try {
      await reset.mutateAsync({ token: token ?? '', newPassword: values.password })
      toast.success(t('Senha nova salva. Boas-vindas de volta!', 'New password saved. Welcome back!'))
      await navigate({ to: '/' })
    } catch (error) {
      form.setError('root', { message: error instanceof Error ? error.message : t('Não foi possível salvar a senha.', "Couldn't save the password.") })
    }
  }

  const askAgain = (
    <Link to="/esqueci-senha" className="text-sm text-muted-foreground underline">
      {t('Pedir um novo link', 'Ask for a new link')}
    </Link>
  )

  if (!token)
    return (
      <AuthCard
        title={t('Link inválido', 'Invalid link')}
        description={t('Abra o link mais recente que enviamos para o seu e-mail.', 'Open the latest link we sent to your e-mail.')}
        footer={askAgain}
      >
        <Button asChild>
          <Link to="/login">{t('Voltar para o login', 'Back to sign in')}</Link>
        </Button>
      </AuthCard>
    )

  return (
    <AuthCard
      title={t('Criar nova senha', 'Create a new password')}
      description={t('Escolha a nova senha da sua conta. Os outros aparelhos serão desconectados.', "Choose your account's new password. Other devices will be signed out.")}
      footer={askAgain}
    >
      <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-6">
        <FieldGroup>
          <Controller
            name="password"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="reset-password">{t('Nova senha', 'New password')}</FieldLabel>
                <Input id="reset-password" type="password" autoComplete="new-password" autoFocus aria-invalid={fieldState.invalid} {...field} />
                <PasswordRules password={password} />
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />
          <Controller
            name="repeat"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="reset-repeat">{t('Repita a nova senha', 'Repeat the new password')}</FieldLabel>
                <Input id="reset-repeat" type="password" autoComplete="new-password" aria-invalid={fieldState.invalid} {...field} />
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
          {form.formState.isSubmitting ? t('Salvando…', 'Saving…') : t('Salvar nova senha', 'Save new password')}
        </Button>
      </form>
    </AuthCard>
  )
}
