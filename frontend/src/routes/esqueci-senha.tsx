import { zodResolver } from '@hookform/resolvers/zod'
import { Link, createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { z } from 'zod'
import { AuthCard } from '@/components/auth/AuthCard'
import { Button } from '@/components/ui/button'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { useForgotPassword } from '@/lib/session'
import { isEnglish, t } from '@/lib/i18n'

export const Route = createFileRoute('/esqueci-senha')({ component: ForgotPasswordPage })

const schema = z.object({ email: z.email(t('Informe um e-mail válido', 'Enter a valid e-mail')) })

type Form = z.infer<typeof schema>

function ForgotPasswordPage() {
  const forgot = useForgotPassword()
  const [sentTo, setSentTo] = useState<string | null>(null)
  const form = useForm<Form>({ resolver: zodResolver(schema), defaultValues: { email: '' } })

  async function onSubmit({ email }: Form) {
    try {
      await forgot.mutateAsync(email)
      setSentTo(email)
    } catch (error) {
      form.setError('root', { message: error instanceof Error ? error.message : t('Não foi possível enviar o link.', "Couldn't send the link.") })
    }
  }

  const back = (
    <Link to="/login" className="text-sm text-muted-foreground underline">
      {t('Voltar para o login', 'Back to sign in')}
    </Link>
  )

  if (sentTo)
    return (
      <AuthCard
        title={t('Confira seu e-mail', 'Check your e-mail')}
        description={
          isEnglish ? (
            <>
              If <strong className="font-medium text-foreground">{sentTo}</strong> has a Bagtale account, we sent a link to
              create a new password. It is valid for 1 hour.
            </>
          ) : (
            <>
              Se <strong className="font-medium text-foreground">{sentTo}</strong> tiver uma conta no Bagtale, enviamos um link
              para criar uma nova senha. Ele vale por 1 hora.
            </>
          )
        }
        footer={back}
      >
        <Button variant="outline" onClick={() => setSentTo(null)}>
          {t('Usar outro e-mail', 'Use another e-mail')}
        </Button>
      </AuthCard>
    )

  return (
    <AuthCard
      title={t('Esqueci minha senha', 'I forgot my password')}
      description={t('Informe o e-mail da sua conta e enviaremos um link para criar uma nova senha.', "Enter your account's e-mail and we'll send a link to create a new password.")}
      footer={back}
    >
      <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-6">
        <FieldGroup>
          <Controller
            name="email"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="forgot-email">E-mail</FieldLabel>
                <Input id="forgot-email" type="email" autoComplete="username" autoFocus aria-invalid={fieldState.invalid} {...field} />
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
          {form.formState.isSubmitting ? t('Enviando…', 'Sending…') : t('Enviar link', 'Send link')}
        </Button>
      </form>
    </AuthCard>
  )
}
