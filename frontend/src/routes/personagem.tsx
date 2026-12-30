import { createFileRoute } from '@tanstack/react-router'
import { Check, LoaderCircle } from 'lucide-react'
import { useState } from 'react'
import { PixelCharacter } from '@/components/character/PixelCharacter'
import { AppHeader } from '@/components/layout/AppHeader'
import { AppFooter } from '@/components/layout/AppFooter'
import { PageShell } from '@/components/layout/PageShell'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ApiError } from '@/lib/api'
import {
  ACCESSORIES,
  BODIES,
  HAIR_COLORS,
  HATS,
  PANTS_COLORS,
  SHIRT_COLORS,
  SHOES_COLORS,
  normalizeLook,
  type Look,
} from '@/lib/look'
import { requireSession, useUpdateLook } from '@/lib/session'
import { t } from '@/lib/i18n'

export const Route = createFileRoute('/personagem')({ beforeLoad: requireSession, component: CharacterPage })

const BODY_LABELS: Record<Look['body'], string> = { man: t('Masculino', 'Male'), woman: t('Feminino', 'Female') }
const HAT_LABELS: Record<Look['hat'], string> = {
  none: t('Sem chapéu', 'No hat'),
  cap: t('Boné', 'Cap'),
  explorer: t('Explorador', 'Explorer'),
  straw: t('Palha', 'Straw'),
  beanie: t('Gorro', 'Beanie'),
  crown: t('Coroa', 'Crown'),
  pirate: t('Pirata', 'Pirate'),
}
const ACCESSORY_LABELS: Record<Look['accessory'], string> = {
  none: t('Sem acessório', 'No accessory'),
  camera: t('Câmera', 'Camera'),
  binoculars: t('Binóculo', 'Binoculars'),
  map: t('Mapa', 'Map'),
  compass: t('Bússola', 'Compass'),
  lantern: t('Lanterna', 'Lantern'),
}

function OptionGroup<T extends string>({ legend, options, value, labels, disabled, onChange }: {
  legend: string; options: readonly T[]; value: T; labels: Record<T, string>; disabled: boolean; onChange: (value: T) => void
}) {
  return (
    <fieldset disabled={disabled} className="min-w-0 space-y-2 disabled:opacity-60">
      <legend className="text-sm font-medium">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <label key={option} className="cursor-pointer">
            <input className="peer sr-only" type="radio" name={legend} value={option} checked={value === option} onChange={() => onChange(option)} />
            <span className="inline-flex min-h-11 items-center rounded-lg border bg-background px-3 text-sm transition-colors peer-disabled:cursor-wait peer-checked:border-primary peer-checked:bg-primary peer-checked:text-primary-foreground peer-focus-visible:ring-3 peer-focus-visible:ring-ring/50">
              {labels[option]}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

function ColorSwatches<T extends string>({ legend, colors, value, disabled, onChange }: {
  legend: string; colors: readonly T[]; value: T; disabled: boolean; onChange: (value: T) => void
}) {
  return (
    <fieldset disabled={disabled} className="min-w-0 space-y-2 disabled:opacity-60">
      <legend className="text-sm font-medium">{legend}</legend>
      <div className="flex flex-wrap gap-2" role="radiogroup">
        {colors.map((color, index) => (
          <label key={color} className="cursor-pointer" title={`${legend}: ${t('opção', 'option')} ${index + 1}`}>
            <input className="peer sr-only" type="radio" name={legend} value={color} checked={value === color} onChange={() => onChange(color)} />
            <span
              className="grid size-11 place-items-center rounded-full border-2 border-background shadow-[0_0_0_1px_var(--border)] peer-disabled:cursor-wait peer-checked:shadow-[0_0_0_3px_var(--ring)] peer-focus-visible:shadow-[0_0_0_3px_var(--ring)]"
              style={{ backgroundColor: color }}
            >
              {value === color && <Check className="size-5 drop-shadow-[0_1px_1px_rgb(255_255_255/0.8)]" aria-hidden />}
            </span>
            <span className="sr-only">{t(`Opção ${index + 1} de ${legend}`, `${legend} option ${index + 1}`)}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

function CharacterPage() {
  const { user } = Route.useRouteContext()
  const [look, setLook] = useState<Look>(() => normalizeLook(user.look))
  const [message, setMessage] = useState<string>()
  const updateLook = useUpdateLook()
  const set = <K extends keyof Look>(key: K, value: Look[K]) => { setLook((current) => ({ ...current, [key]: value })); setMessage(undefined) }

  const save = () => updateLook.mutate(look, {
    onSuccess: () => setMessage(t('Personagem salvo!', 'Character saved!')),
    onError: (error) => setMessage(error instanceof ApiError ? error.message : t('Não foi possível salvar o personagem.', "Couldn't save the character.")),
  })

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <AppHeader user={user} />
      <main className="min-w-0 flex-1">
        <PageShell title={t('Meu personagem', 'My character')} description={t('Escolha como você aparece nas suas aventuras.', 'Choose how you appear in your adventures.')} back="/">
          <div className="grid min-w-0 gap-6 md:grid-cols-[minmax(200px,0.75fr)_minmax(0,1.25fr)]">
            <Card className="h-fit overflow-hidden">
              <CardHeader><CardTitle>{t('Prévia', 'Preview')}</CardTitle></CardHeader>
              <CardContent className="flex min-h-64 items-end justify-center rounded-b-xl bg-[linear-gradient(#dbeafe_0_58%,#bbf7d0_58%)] p-6">
                <PixelCharacter look={look} scale={7} className="max-w-full drop-shadow-lg" />
              </CardContent>
            </Card>
            <Card className="min-w-0">
              <CardContent className="space-y-6 pt-6">
                <OptionGroup legend={t('Corpo', 'Body')} options={BODIES} value={look.body} labels={BODY_LABELS} disabled={updateLook.isPending} onChange={(value) => set('body', value)} />
                <OptionGroup legend={t('Chapéu', 'Hat')} options={HATS} value={look.hat} labels={HAT_LABELS} disabled={updateLook.isPending} onChange={(value) => set('hat', value)} />
                <OptionGroup legend={t('Acessório', 'Accessory')} options={ACCESSORIES} value={look.accessory} labels={ACCESSORY_LABELS} disabled={updateLook.isPending} onChange={(value) => set('accessory', value)} />
                <ColorSwatches legend={t('Camiseta', 'Shirt')} colors={SHIRT_COLORS} value={look.shirt} disabled={updateLook.isPending} onChange={(value) => set('shirt', value)} />
                <ColorSwatches legend={t('Calça', 'Pants')} colors={PANTS_COLORS} value={look.pants} disabled={updateLook.isPending} onChange={(value) => set('pants', value)} />
                <ColorSwatches legend={t('Tênis', 'Shoes')} colors={SHOES_COLORS} value={look.shoes} disabled={updateLook.isPending} onChange={(value) => set('shoes', value)} />
                <ColorSwatches legend={t('Cor do cabelo', 'Hair color')} colors={HAIR_COLORS} value={look.hair} disabled={updateLook.isPending} onChange={(value) => set('hair', value)} />
                <div className="flex flex-wrap items-center gap-3 border-t pt-5">
                  <Button type="button" size="lg" disabled={updateLook.isPending} onClick={save}>
                    {updateLook.isPending && <LoaderCircle className="animate-spin" />} {t('Salvar personagem', 'Save character')}
                  </Button>
                  {message && <p role="status" className={updateLook.isError ? 'text-sm text-destructive' : 'text-sm text-emerald-700'}>{message}</p>}
                </div>
              </CardContent>
            </Card>
          </div>
        </PageShell>
      </main>
      <AppFooter />
    </div>
  )
}
