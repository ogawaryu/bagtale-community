import { t } from './i18n'

/**
 * Who answers for the service in the Termos de Uso and the Política de Privacidade, and the texts'
 * version. `TERMS_VERSION` is mirrored in `backend/src/auth/terms.ts`: bump both together when a
 * text changes, so new accounts accept the new one.
 */
export const TERMS_VERSION = '2026-12-30'

/** The version as people read it, at the top of both pages. */
export const TERMS_DATE = t('30 de dezembro de 2026', 'December 30, 2026')

/** Fill in with whoever runs this installation before opening it to other people. */
export const LEGAL_ENTITY = {
  name: 'Nome do responsável',
  city: 'Cidade/UF',
  email: 'contato@example.com',
} as const
