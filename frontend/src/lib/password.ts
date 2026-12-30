import { t } from './i18n'
/**
 * The strong-password rule for everyone who signs in (roots and adventurers). Mirrors
 * backend/src/auth/password.ts: change them together.
 */
export const PASSWORD_RULES: { label: string; test: (password: string) => boolean }[] = [
  { label: t('Ao menos 7 caracteres', 'At least 7 characters'), test: (password) => password.length >= 7 },
  { label: t('Uma letra maiúscula', 'An uppercase letter'), test: (password) => /\p{Lu}/u.test(password) },
  { label: t('Uma letra minúscula', 'A lowercase letter'), test: (password) => /\p{Ll}/u.test(password) },
  { label: t('Um número', 'A digit'), test: (password) => /\p{N}/u.test(password) },
  { label: t('Um símbolo (!, @, #…)', 'A symbol (!, @, #…)'), test: (password) => /[^\p{L}\p{N}]/u.test(password) },
]

export const MAX_PASSWORD_LENGTH = 128

export const WEAK_PASSWORD_MESSAGE = t('Use uma senha forte: veja os critérios abaixo', 'Use a strong password: see the rules below')

export function isStrongPassword(password: string) {
  return password.length <= MAX_PASSWORD_LENGTH && PASSWORD_RULES.every((rule) => rule.test(password))
}
