import { localeFrom } from './locale.js';
import { translate } from './messages.js';

describe('localeFrom', () => {
  it('keeps Portuguese for any pt browser and no header', () => {
    expect(localeFrom('pt-BR,pt;q=0.9,en;q=0.8')).toBe('pt-BR');
    expect(localeFrom('pt-PT')).toBe('pt-BR');
    expect(localeFrom(undefined)).toBe('pt-BR');
    expect(localeFrom('')).toBe('pt-BR');
  });

  it('answers English to every other language', () => {
    expect(localeFrom('en-US,en;q=0.9')).toBe('en');
    expect(localeFrom('es-AR,pt-BR;q=0.5')).toBe('en');
    expect(localeFrom('ja')).toBe('en');
  });
});

describe('translate', () => {
  it('leaves Portuguese alone', () => {
    expect(translate('Senha incorreta.', 'pt-BR')).toBe('Senha incorreta.');
  });

  it('translates exact and templated messages', () => {
    expect(translate('Senha incorreta.', 'en')).toBe('Wrong password.');
    expect(translate('Use respostas de até 120 caracteres.', 'en')).toBe(
      'Use answers of up to 120 characters.',
    );
    expect(translate('O limite é de 1 foto por slide.', 'en')).toBe(
      'The limit is 1 photo per slide.',
    );
  });

  it('keeps unknown messages as they are', () => {
    expect(translate('Algo novo.', 'en')).toBe('Algo novo.');
  });
});
