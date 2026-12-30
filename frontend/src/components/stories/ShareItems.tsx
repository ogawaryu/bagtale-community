import { Copy, Send, Share2 } from 'lucide-react'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu'
import { copyLink } from '@/lib/share'
import { t } from '@/lib/i18n'

/**
 * The ways to share a published story, as items of a dropdown menu: copy the link, WhatsApp,
 * and the device's share sheet when there is one.
 */
export function ShareItems({ title, link }: { title: string; link: string }) {
  const text = `${title} — ${t('uma aventura no Bagtale', 'an adventure on Bagtale')}: ${link}`
  return (
    <>
      <DropdownMenuItem onSelect={() => void copyLink(link)}>
        <Copy /> {t('Copiar link', 'Copy link')}
      </DropdownMenuItem>
      <DropdownMenuItem asChild>
        <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">
          <Send /> {t('Enviar no WhatsApp', 'Send on WhatsApp')}
        </a>
      </DropdownMenuItem>
      {'share' in navigator && (
        <DropdownMenuItem onSelect={() => void navigator.share({ title, text, url: link }).catch(() => undefined)}>
          <Share2 /> {t('Mais opções', 'More options')}
        </DropdownMenuItem>
      )}
    </>
  )
}
