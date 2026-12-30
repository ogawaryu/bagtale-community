import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { REPORT_MESSAGE_MAX, REPORT_REASONS, useReportStory, type ReportReason } from '@/lib/stories'
import { t } from '@/lib/i18n'

/** "Denunciar" on a published story: a reason and, optionally, what's wrong. Goes to moderation. */
export function ReportDialog({ slug, open, onOpenChange }: { slug: string; open: boolean; onOpenChange: (open: boolean) => void }) {
  const report = useReportStory(slug)
  const [reason, setReason] = useState<ReportReason | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState<string | null>(null)

  function handleOpenChange(next: boolean) {
    if (!next) {
      setReason(null)
      setMessage('')
      setError(null)
    }
    onOpenChange(next)
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (!reason) {
      setError(t('Escolha o motivo da denúncia.', 'Choose the reason for the report.'))
      return
    }
    try {
      await report.mutateAsync({ reason, message: message.trim() || undefined })
      toast.success(t('Denúncia enviada. Obrigado por ajudar a cuidar do Bagtale.', 'Report sent. Thanks for helping look after Bagtale.'))
      handleOpenChange(false)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('Não foi possível enviar a denúncia.', "Couldn't send the report."))
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md">
        <form onSubmit={onSubmit} className="flex flex-col gap-5">
          <DialogHeader>
            <DialogTitle>{t('Denunciar história', 'Report story')}</DialogTitle>
            <DialogDescription>
              {t(
                'A equipe do Bagtale vai analisar. O autor não fica sabendo quem denunciou.',
                "The Bagtale team will review it. The author won't know who reported it.",
              )}
            </DialogDescription>
          </DialogHeader>
          <fieldset className="flex flex-col gap-1">
            <legend className="mb-2 text-sm font-medium">{t('Motivo', 'Reason')}</legend>
            {REPORT_REASONS.map((option) => (
              <label
                key={option.value}
                className="flex cursor-pointer items-center gap-3 rounded-md border px-3 py-2 text-sm has-checked:border-primary has-checked:bg-muted"
              >
                <input
                  type="radio"
                  name="reason"
                  value={option.value}
                  checked={reason === option.value}
                  onChange={() => {
                    setReason(option.value)
                    setError(null)
                  }}
                  className="accent-primary"
                />
                {option.label}
              </label>
            ))}
          </fieldset>
          <div className="flex flex-col gap-2">
            <Label htmlFor="report-message">{t('O que está errado? (opcional)', "What's wrong? (optional)")}</Label>
            <Textarea
              id="report-message"
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              maxLength={REPORT_MESSAGE_MAX}
              rows={3}
            />
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>
              {t('Cancelar', 'Cancel')}
            </Button>
            <Button type="submit" variant="destructive" disabled={report.isPending}>
              {report.isPending ? t('Enviando…', 'Sending…') : t('Enviar denúncia', 'Send report')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
