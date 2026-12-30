import { currentLocale, t } from '../i18n/locale.js';
import type { Mail } from './mail.service.js';

/** Bagtale's look in e-mail: the app's palette (`frontend/src/index.css`), inline styles only. */
const BRAND = {
  name: 'Bagtale',
  background: '#F3F1E9',
  ink: '#354F53',
  muted: '#517278',
  accent: '#D18A10',
  border: '#B8C9C7',
};

const escape = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (char) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        char
      ]!,
  );

type Layout = {
  appUrl: string;
  preheader: string;
  title: string;
  paragraphs: string[];
  button: string;
  url: string;
  note: string;
};

function layout(content: Layout): string {
  const { background, ink, muted, accent, border, name } = BRAND;
  const font =
    "-apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
  const paragraphs = content.paragraphs
    .map(
      (text) =>
        `<p style="margin:0 0 16px;font-size:16px;line-height:24px;color:${ink};">${text}</p>`,
    )
    .join('');
  return `<!doctype html>
<html lang="${currentLocale()}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${escape(content.title)}</title></head>
<body style="margin:0;padding:0;background:${background};font-family:${font};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escape(content.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${background};">
<tr><td align="center" style="padding:32px 16px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
    <tr><td align="center" style="padding-bottom:20px;">
      <img src="${content.appUrl}/icon-192.png?v=mochila" width="72" height="72" alt="${name}" style="display:block;border:0;border-radius:16px;">
    </td></tr>
    <tr><td style="background:#ffffff;border:1px solid ${border};border-top:4px solid ${accent};border-radius:12px;padding:32px 28px;">
      <h1 style="margin:0 0 20px;font-size:22px;line-height:30px;color:${ink};">${escape(content.title)}</h1>
      ${paragraphs}
      <table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 24px;"><tr>
        <td style="background:${ink};border-radius:8px;">
          <a href="${content.url}" style="display:inline-block;padding:14px 28px;font-size:16px;font-weight:600;color:#ffffff;text-decoration:none;">${escape(content.button)}</a>
        </td>
      </tr></table>
      <p style="margin:0 0 8px;font-size:13px;line-height:20px;color:${muted};">${t('Se o botão não funcionar, copie e cole este link no navegador:', "If the button doesn't work, copy and paste this link into your browser:")}</p>
      <p style="margin:0 0 20px;font-size:13px;line-height:20px;word-break:break-all;"><a href="${content.url}" style="color:${muted};">${content.url}</a></p>
      <p style="margin:0;font-size:13px;line-height:20px;color:${muted};">${escape(content.note)}</p>
    </td></tr>
    <tr><td align="center" style="padding:20px 8px 0;font-size:12px;line-height:18px;color:${muted};">
      ${name} · ${t('transforme suas viagens em aventuras', 'turn your trips into adventures')}<br>${t('Este é um e-mail automático, não precisa responder.', 'This is an automatic e-mail, no need to reply.')}
    </td></tr>
  </table>
</td></tr>
</table>
</body>
</html>`;
}

function text(content: Layout): string {
  return [
    content.title,
    '',
    ...content.paragraphs.map((p) => p.replace(/<[^>]+>/g, '')),
    '',
    `${content.button}: ${content.url}`,
    '',
    content.note,
    '',
    `${BRAND.name}`,
  ].join('\n');
}

function mail(to: string, subject: string, content: Layout): Mail {
  return { to, subject, html: layout(content), text: text(content) };
}

export function confirmEmailMail(input: {
  to: string;
  name: string;
  url: string;
  appUrl: string;
}): Mail {
  const name = escape(input.name);
  return mail(
    input.to,
    t(
      'Confirme seu e-mail para começar a aventura',
      'Confirm your e-mail to start the adventure',
    ),
    {
      appUrl: input.appUrl,
      preheader: t(
        'Falta só um passo para a sua primeira história no Bagtale.',
        'Just one step left to your first story on Bagtale.',
      ),
      title: t('Sua aventura começa aqui!', 'Your adventure starts here!'),
      paragraphs: [
        t(
          `Olá, ${name}! Que bom ter você no Bagtale.`,
          `Hi, ${name}! Great to have you on Bagtale.`,
        ),
        t(
          'Confirme seu e-mail para liberar sua conta e transformar sua próxima viagem numa história de RPG.',
          'Confirm your e-mail to unlock your account and turn your next trip into an RPG story.',
        ),
      ],
      button: t('Confirmar e-mail', 'Confirm e-mail'),
      url: input.url,
      note: t(
        'O link vale por 48 horas. Se você não criou uma conta no Bagtale, pode ignorar este e-mail.',
        "The link is valid for 48 hours. If you didn't create a Bagtale account, you can ignore this e-mail.",
      ),
    },
  );
}

export function resetPasswordMail(input: {
  to: string;
  name: string;
  url: string;
  appUrl: string;
}): Mail {
  const name = escape(input.name);
  return mail(
    input.to,
    t('Crie uma nova senha no Bagtale', 'Create a new Bagtale password'),
    {
      appUrl: input.appUrl,
      preheader: t(
        'Recebemos um pedido para trocar a sua senha.',
        'We got a request to change your password.',
      ),
      title: t('Perdeu o mapa da senha?', 'Lost the map to your password?'),
      paragraphs: [
        t(
          `Olá, ${name}! Recebemos um pedido para criar uma nova senha na sua conta do Bagtale.`,
          `Hi, ${name}! We got a request to create a new password for your Bagtale account.`,
        ),
        t(
          'Clique no botão abaixo para escolher a nova senha e voltar à aventura.',
          'Click the button below to choose the new password and get back to the adventure.',
        ),
      ],
      button: t('Criar nova senha', 'Create new password'),
      url: input.url,
      note: t(
        'O link vale por 1 hora e só pode ser usado uma vez. Se não foi você, ignore este e-mail: sua senha continua a mesma.',
        "The link is valid for 1 hour and works only once. If it wasn't you, ignore this e-mail: your password stays the same.",
      ),
    },
  );
}
