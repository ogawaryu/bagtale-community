import { createFileRoute } from '@tanstack/react-router'
import { ContactEmail, LegalPage, type LegalSection } from '@/components/legal/LegalPage'
import { t } from '@/lib/i18n'
import { LEGAL_ENTITY } from '@/lib/legal'

/**
 * The Política de Privacidade, open to anyone: the sign-up asks to accept it.
 * A starting point, not legal advice: whoever runs an installation for other people fills in
 * `lib/legal.ts` and reviews this text.
 */
export const Route = createFileRoute('/privacidade')({
  component: PrivacyPage,
})

const SECTIONS: LegalSection[] = [
  {
    id: 'controlador',
    title: t('Quem cuida dos seus dados', 'Who looks after your data'),
    body: (
      <p>
        {t('Esta instalação do Bagtale é mantida por', 'This Bagtale installation is run by')}{' '}
        <strong>{LEGAL_ENTITY.name}</strong>, {LEGAL_ENTITY.city}. {t('Contato:', 'Contact:')} <ContactEmail />.
      </p>
    ),
  },
  {
    id: 'dados',
    title: t('Quais dados são guardados', 'What data is kept'),
    body: (
      <ul>
        <li>
          {t(
            'Cadastro: nome, e-mail, senha (apenas como hash) e a versão dos termos aceita.',
            'Sign-up: name, e-mail, password (only as a hash) and the version of the terms accepted.',
          )}
        </li>
        <li>
          {t(
            'Personagem, página de viajante, histórias, respostas às perguntas da IA, locais e fotos. Os metadados das fotos, inclusive o GPS, são removidos.',
            'Character, traveler page, stories, answers to the AI questions, places and photos. The photos\' metadata, GPS included, is removed.',
          )}
        </li>
        <li>
          {t(
            'Uso: buscas de endereço, visualizações e denúncias de histórias, com o endereço IP usado para limitar abusos.',
            'Usage: address searches, story views and reports, with the IP address used to limit abuse.',
          )}
        </li>
      </ul>
    ),
  },
  {
    id: 'compartilhamento',
    title: t('Com quem são compartilhados', 'Who they are shared with'),
    body: (
      <ul>
        <li>
          {t(
            'Mapbox, para mostrar mapas e buscar endereços.',
            'Mapbox, to show maps and search for addresses.',
          )}
        </li>
        <li>
          {t(
            'Os serviços que quem mantém esta instalação configurar, como envio de e-mail, hospedagem, armazenamento de fotos e relatórios de erro.',
            'The services configured by whoever runs this installation, such as e-mail delivery, hosting, photo storage and error reports.',
          )}
        </li>
      </ul>
    ),
  },
  {
    id: 'cookies',
    title: t('Cookies', 'Cookies'),
    body: (
      <p>
        {t(
          'Usamos um cookie essencial, o da sessão, que mantém você conectado, e preferências guardadas no navegador, como o idioma. Não há anúncios nem cookies de análise.',
          'We use one essential cookie, the session, which keeps you signed in, and preferences stored in the browser, such as the language. There are no ads or analytics cookies.',
        )}
      </p>
    ),
  },
  {
    id: 'direitos',
    title: t('Seus direitos', 'Your rights'),
    body: (
      <p>
        {t(
          'Você edita seus dados e exclui a conta, com histórias e fotos, em Configurações. Para acesso, correção ou eliminação de outros dados, escreva para',
          'You can edit your data and delete your account, stories and photos included, in Settings. For access to, correction or deletion of other data, write to',
        )}{' '}
        <ContactEmail />.
      </p>
    ),
  },
]

function PrivacyPage() {
  return (
    <LegalPage
      title={t('Política de Privacidade', 'Privacy Policy')}
      intro={
        <p>
          {t(
            'Quais dados esta instalação do Bagtale guarda e para quê.',
            'What data this Bagtale installation keeps, and what for.',
          )}
        </p>
      }
      sections={SECTIONS}
    />
  )
}
