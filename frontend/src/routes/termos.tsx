import { createFileRoute } from '@tanstack/react-router'
import { ContactEmail, LegalPage, type LegalSection } from '@/components/legal/LegalPage'
import { t } from '@/lib/i18n'
import { LEGAL_ENTITY } from '@/lib/legal'

/**
 * The Termos de Uso, open to anyone: the sign-up asks to accept them.
 * A starting point, not legal advice: whoever runs an installation for other people fills in
 * `lib/legal.ts` and reviews this text.
 */
export const Route = createFileRoute('/termos')({
  component: TermsPage,
})

const SECTIONS: LegalSection[] = [
  {
    id: 'quem-somos',
    title: t('Quem mantém', 'Who runs it'),
    body: (
      <p>
        {t('Esta instalação do Bagtale é mantida por', 'This Bagtale installation is run by')}{' '}
        <strong>{LEGAL_ENTITY.name}</strong>, {LEGAL_ENTITY.city}. {t('Contato:', 'Contact:')} <ContactEmail />.
      </p>
    ),
  },
  {
    id: 'servico',
    title: t('O serviço', 'The service'),
    body: (
      <p>
        {t(
          'O Bagtale cria histórias de viagem em slides ligados a pontos de um mapa, com fotos, um personagem em pixel art e textos sugeridos por inteligência artificial. Ele é oferecido no estado em que se encontra, sem garantia de funcionar sem interrupções ou perda de dados: guarde uma cópia do que for importante.',
          'Bagtale creates travel stories as slides tied to points on a map, with photos, a pixel-art character and texts suggested by artificial intelligence. It is offered as is, with no guarantee of running without interruptions or data loss: keep a copy of what matters to you.',
        )}
      </p>
    ),
  },
  {
    id: 'conta',
    title: t('Sua conta', 'Your account'),
    body: (
      <p>
        {t(
          'Para criar uma conta é preciso ter 18 anos ou mais, ou a autorização dos responsáveis. A senha é pessoal e você responde pelo uso da sua conta. Você pode excluí-la quando quiser em Configurações.',
          'You must be 18 or older, or have your guardians\' permission, to create an account. The password is personal and you answer for how your account is used. You can delete it anytime in Settings.',
        )}
      </p>
    ),
  },
  {
    id: 'conteudo',
    title: t('Seu conteúdo', 'Your content'),
    body: (
      <p>
        {t(
          'As histórias, os textos e as fotos continuam sendo seus. Eles são guardados e exibidos somente conforme a visibilidade que você escolher. Ao publicar, você declara ter os direitos sobre o conteúdo e a autorização das pessoas que aparecem nele.',
          'The stories, texts and photos remain yours. They are stored and shown only according to the visibility you choose. By publishing, you state that you hold the rights to the content and have the permission of the people in it.',
        )}
      </p>
    ),
  },
  {
    id: 'proibido',
    title: t('O que não é permitido', 'What is not allowed'),
    body: (
      <ul>
        <li>
          {t(
            'publicar conteúdo ilegal, ofensivo, violento, sexual, discriminatório ou de ódio;',
            'publishing illegal, offensive, violent, sexual, discriminatory or hateful content;',
          )}
        </li>
        <li>
          {t(
            'expor dados pessoais, fotos ou a localização de outras pessoas sem autorização;',
            'exposing other people\'s personal data, photos or location without permission;',
          )}
        </li>
        <li>
          {t(
            'violar direitos autorais, de marca ou de imagem;',
            'infringing copyright, trademark or image rights;',
          )}
        </li>
        <li>
          {t(
            'tentar acessar contas e dados que não são seus, ou sobrecarregar o serviço.',
            'trying to access accounts and data that aren\'t yours, or overloading the service.',
          )}
        </li>
      </ul>
    ),
  },
  {
    id: 'ia',
    title: t('Textos gerados por IA', 'AI-generated texts'),
    body: (
      <p>
        {t(
          'As sugestões de "Gerar com IA" podem conter erros ou informações inventadas. Revise tudo antes de publicar.',
          '"Write with AI" suggestions may contain mistakes or made-up information. Review everything before publishing.',
        )}
      </p>
    ),
  },
]

function TermsPage() {
  return (
    <LegalPage
      title={t('Termos de Uso', 'Terms of Use')}
      intro={
        <p>
          {t(
            'As regras para usar esta instalação do Bagtale, um software de código aberto.',
            'The rules for using this installation of Bagtale, an open source software.',
          )}
        </p>
      }
      sections={SECTIONS}
    />
  )
}
