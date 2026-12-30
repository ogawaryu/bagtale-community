import backpack from '@/assets/backpack.png'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { t } from '@/lib/i18n'
import { REPO_URL } from '@/lib/project'

/** What Bagtale is, in a few lines (Ajuda › Sobre o Projeto). */
export function AboutDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader className="items-center text-center">
          <img src={backpack} alt="" className="size-20 [image-rendering:pixelated]" />
          <DialogTitle>Bagtale</DialogTitle>
          <DialogDescription>{t('Suas viagens contadas como uma aventura de RPG.', 'Your trips told as an RPG adventure.')}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3 text-sm text-muted-foreground">
          <p>
            {t(
              'Para quem quer guardar e compartilhar uma viagem de um jeito diferente: um fim de semana na serra, um mochilão pela América do Sul ou um passeio pelo centro da cidade.',
              'For anyone who wants to keep and share a trip in a different way: a weekend in the mountains, a backpacking trip across South America or a walk around downtown.',
            )}
          </p>
          <p>
            {t(
              'Conte sobre a viagem, marque cada parada no mapa e responda algumas perguntas: a IA ajuda a escrever o texto de cada slide. Depois é só assistir ao seu personagem em pixel art andando de ponto em ponto, com a história aparecendo numa caixa de diálogo, como num jogo.',
              'Tell us about the trip, mark each stop on the map and answer a few questions: the AI helps write each slide. Then just watch your pixel-art character walk from stop to stop, with the story showing up in a dialog box, like in a game.',
            )}
          </p>
          <p>
            {t(
              'Quando ficar pronta, publique a história e mande o link para quem você quiser, pelo WhatsApp ou onde preferir.',
              'When it is ready, publish the story and send the link to anyone you like, on WhatsApp or wherever you prefer.',
            )}
          </p>
          <p>
            {t('O Bagtale é open source (MIT), criado pela ALTO:', 'Bagtale is open source (MIT), created by ALTO:')}{' '}
            <a href={REPO_URL} target="_blank" rel="noopener" className="text-foreground underline underline-offset-4">
              {t('ver o código no GitHub', 'see the code on GitHub')}
            </a>
          </p>
        </div>
      </DialogContent>
    </Dialog>
  )
}
