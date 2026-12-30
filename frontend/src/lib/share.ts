import { toast } from 'sonner'
import { t } from './i18n'

/** Copies a story's link, saying so in a toast (or showing it when the clipboard is blocked). */
export async function copyLink(url: string) {
  try {
    await navigator.clipboard.writeText(url)
    toast.success(t('Link copiado.', 'Link copied.'))
  } catch {
    toast.warning(t('Não foi possível copiar. O link é ', "Couldn't copy. The link is ") + url)
  }
}
