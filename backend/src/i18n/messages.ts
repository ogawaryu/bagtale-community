import { currentLocale, type Locale } from './locale.js';

/**
 * English for the API's messages, keyed by the Portuguese text they're written in (exceptions,
 * DTO validation, plan limits). `TranslateFilter` swaps them on the way out for English requests,
 * so the code keeps throwing Portuguese. A new message without an entry here goes out in
 * Portuguese: add it.
 */
const EXACT: Record<string, string> = {
  // Auth and account
  'Faça login para continuar.': 'Sign in to continue.',
  'Confirme seu e-mail para continuar.': 'Confirm your e-mail to continue.',
  'Conta desativada. Fale com o suporte.':
    'Account disabled. Please contact support.',
  'E-mail ou senha incorretos.': 'Wrong e-mail or password.',
  'Senha incorreta.': 'Wrong password.',
  'Informe a senha.': 'Enter the password.',
  'Informe sua senha.': 'Enter your password.',
  'Informe o seu nome.': 'Enter your name.',
  'Informe um e-mail válido.': 'Enter a valid e-mail.',
  'Use um nome de 1 a 40 caracteres.': 'Use a name of 1 to 40 characters.',
  'Já existe uma conta com esse e-mail.':
    'There is already an account with this e-mail.',
  'Muitas contas criadas daqui. Tente de novo mais tarde.':
    'Too many accounts created from here. Try again later.',
  'Muitos pedidos daqui. Tente de novo mais tarde.':
    'Too many requests from here. Try again later.',
  'Usuário não encontrado.': 'User not found.',
  'Conta não encontrada.': 'Account not found.',
  'Contas de administração não são excluídas por aqui.':
    "Admin accounts can't be deleted here.",
  'Link inválido.': 'Invalid link.',
  'Link inválido ou expirado. Peça um novo para continuar.':
    'Invalid or expired link. Ask for a new one to continue.',
  'Você já pediu muitos e-mails de confirmação hoje. Tente amanhã.':
    "You've asked for too many confirmation e-mails today. Try again tomorrow.",
  'Use uma senha forte: ao menos 7 caracteres, com letra maiúscula, letra minúscula, número e símbolo.':
    'Use a strong password: at least 7 characters, with an uppercase letter, a lowercase letter, a digit and a symbol.',
  'Aceite os Termos de Uso e a Política de Privacidade para criar a conta.':
    'Accept the Terms of Use and the Privacy Policy to create the account.',
  'Os Termos de Uso foram atualizados. Recarregue a página e aceite a nova versão.':
    'The Terms of Use were updated. Reload the page and accept the new version.',
  // Character
  'Informe a aparência do personagem.': "Choose the character's look.",
  'Escolha um tipo de corpo válido.': 'Choose a valid body type.',
  'Escolha uma cor de camiseta válida.': 'Choose a valid shirt color.',
  'Escolha uma cor de cabelo válida.': 'Choose a valid hair color.',
  'Escolha uma cor de calça válida.': 'Choose a valid pants color.',
  'Escolha uma cor de tênis válida.': 'Choose a valid shoes color.',
  'Escolha um chapéu válido.': 'Choose a valid hat.',
  'Escolha um acessório válido.': 'Choose a valid accessory.',
  // Profile
  'Página não encontrada.': 'Page not found.',
  'Informe um título válido.': 'Enter a valid title.',
  'Informe uma descrição válida.': 'Enter a valid description.',
  'Informe o nome de usuário.': 'Enter the username.',
  'Nome de usuário longo demais.': 'Username too long.',
  'Esse nome já está em uso.': 'This name is already taken.',
  'Esse nome é reservado. Escolha outro.':
    'This name is reserved. Choose another one.',
  'Use só letras minúsculas, números, ponto e sublinhado (sem ponto no começo, no fim ou dois seguidos).':
    'Use only lowercase letters, digits, dots and underscores (no dot at the start, at the end or two in a row).',
  // Stories and slides
  'História não encontrada.': 'Story not found.',
  'Slide não encontrado.': 'Slide not found.',
  'Foto não encontrada.': 'Photo not found.',
  'Informe o título da história.': "Enter the story's title.",
  'Conte qual é o destino ou lugar visitado.':
    'Tell us the destination or place you visited.',
  'Conte a experiência, atração ou atividade principal.':
    'Tell us the main experience, attraction or activity.',
  'Conte o que torna esse lugar especial.':
    'Tell us what makes this place special.',
  'Conte o que torna esse ponto especial.':
    'Tell us what makes this spot special.',
  'Conte o que torna o lugar especial.':
    'Tell us what makes the place special.',
  'Conte um pouco da viagem.': 'Tell us a bit about the trip.',
  'Conte qual foi a sua experiência nesse ponto.':
    'Tell us what you experienced at this spot.',
  'Conte qual é o destino.': 'Tell us the destination.',
  'Conte a experiência principal.': 'Tell us the main experience.',
  'Informe o título do slide.': "Enter the slide's title.",
  'Informe o texto do slide.': "Enter the slide's text.",
  'Informe as respostas do slide.': "Enter the slide's answers.",
  'Informe um lugar válido.': 'Enter a valid place.',
  'Informe uma longitude válida.': 'Enter a valid longitude.',
  'Informe uma latitude válida.': 'Enter a valid latitude.',
  'Informe a ordem dos slides.': 'Send the order of the slides.',
  'Informe slides válidos.': 'Send valid slides.',
  'Uma história pode ter no máximo 30 slides.':
    'A story can have at most 30 slides.',
  'Informe todos os slides uma única vez para alterar a ordem.':
    'Send every slide exactly once to change the order.',
  'Adicione pelo menos um slide antes de publicar a história.':
    'Add at least one slide before publishing the story.',
  'Escreva o texto de todos os slides antes de publicar a história.':
    "Write every slide's text before publishing the story.",
  'Escolha publicar só para quem tem conta ou para todos.':
    'Choose to publish to signed-in people only or to everyone.',
  'Esta história é só para amigos: entre no Bagtale para ver.':
    'This story is for friends only: sign in to Bagtale to see it.',
  'Escolha o motivo da denúncia.': 'Choose the reason for the report.',
  'Muitas denúncias enviadas daqui. Tente de novo mais tarde.':
    'Too many reports sent from here. Try again later.',
  'Escolha um tema musical válido.': 'Choose a valid music theme.',
  'Escolha uma visualização válida.': 'Choose a valid layout.',
  // Photos
  'Escolha uma foto.': 'Choose a photo.',
  'Envie uma foto em JPG, PNG, WEBP, GIF, AVIF ou HEIC.':
    'Send a JPG, PNG, WEBP, GIF, AVIF or HEIC photo.',
  'Não foi possível ler essa foto. Tente outra ou tire um print dela.':
    "Couldn't read this photo. Try another one or take a screenshot of it.",
  'Não foi possível guardar a foto agora. Tente de novo em instantes.':
    "Couldn't save the photo now. Try again in a moment.",
  // Assistant
  'Pedido não encontrado.': 'Request not found.',
  'Espere o seu pedido anterior ao assistente terminar.':
    'Wait for your previous request to the assistant to finish.',
  'O assistente está com muitos pedidos. Tente de novo em instantes.':
    'The assistant is busy with many requests. Try again in a moment.',
  'O assistente está indisponível. Tente de novo em instantes.':
    'The assistant is unavailable. Try again in a moment.',
  'O assistente não respondeu. Tente de novo em instantes.':
    "The assistant didn't answer. Try again in a moment.",
  'O assistente respondeu de forma inválida. Tente de novo em instantes.':
    'The assistant gave an invalid answer. Try again in a moment.',
  'O assistente está mal configurado. Avise o suporte.':
    'The assistant is misconfigured. Please tell support.',
  // Address search
  'Busca inválida.': 'Invalid search.',
  'Essa busca já fez muitas consultas. Escolha um lugar ou comece outra.':
    'This search made too many lookups. Pick a place or start another one.',
  'Muitas buscas seguidas. Espere um minuto e tente de novo.':
    'Too many searches in a row. Wait a minute and try again.',
  'A busca está indisponível agora. Tente de novo em instantes.':
    'Search is unavailable now. Try again in a moment.',
  'A busca de lugares não está configurada.': "The place search isn't set up.",
  'Não foi possível buscar o lugar. Tente de novo.':
    "Couldn't search for the place. Try again.",
  'Pedido inválido.': 'Invalid request.',
};

/** Messages with values in them: a pattern on the Portuguese and its English. */
const PATTERNS: Array<[RegExp, (...groups: string[]) => string]> = [
  [
    /^Use respostas de até (\d+) caracteres\.$/,
    (n) => `Use answers of up to ${n} characters.`,
  ],
  [
    /^Use um título de até (\d+) caracteres\.$/,
    (n) => `Use a title of up to ${n} characters.`,
  ],
  [
    /^Use um lugar de até (\d+) caracteres\.$/,
    (n) => `Use a place of up to ${n} characters.`,
  ],
  [
    /^Use um texto de até (\d+) caracteres\.$/,
    (n) => `Use a text of up to ${n} characters.`,
  ],
  [
    /^Use uma descrição de até (\d+) caracteres\.$/,
    (n) => `Use a description of up to ${n} characters.`,
  ],
  [/^Use até (\d+) caracteres\.$/, (n) => `Use up to ${n} characters.`],
  [
    /^Digite de (\d+) a (\d+) letras para buscar\.$/,
    (min, max) => `Type ${min} to ${max} letters to search.`,
  ],
  [
    /^Cada slide tem no máximo (\d+) fotos\.$/,
    (n) => `Each slide has at most ${n} photos.`,
  ],
  [
    /^Você já pediu (\d+) links para trocar a senha hoje\. Tente de novo amanhã\.$/,
    (n) =>
      `You've already asked for ${n} password links today. Try again tomorrow.`,
  ],
  [
    /^O limite é de (\d+) histórias por conta\.$/,
    (n) => `The limit is ${n} stories per account.`,
  ],
  [
    /^O limite é de (\d+) slides por história\.$/,
    (n) => `The limit is ${n} slides per story.`,
  ],
  [
    /^O limite é de (\d+) fotos? por slide\.$/,
    (n) => `The limit is ${n} photo${n === '1' ? '' : 's'} per slide.`,
  ],
  [
    /^Você usou os (\d+) usos de "Gerar com IA" deste mês\.$/,
    (n) => `You've used this month's ${n} "Write with AI" uses.`,
  ],
  [
    /^Você usou as (\d+) buscas de hoje\. Amanhã a contagem recomeça\.$/,
    (n) => `You've used today's ${n} searches. The count starts over tomorrow.`,
  ],
];

/** The message in the locale (the current request's by default); unknown ones stay as they are. */
export function translate(message: string, locale: Locale = currentLocale()) {
  if (locale !== 'en') return message;
  const exact = EXACT[message];
  if (exact) return exact;
  for (const [pattern, english] of PATTERNS) {
    const match = pattern.exec(message);
    if (match) return english(...match.slice(1));
  }
  return message;
}
