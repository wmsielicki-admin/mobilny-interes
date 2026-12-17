import type { Payload } from 'payload'

import { emailEnabled, fromAddress } from '@/lib/email'

/**
 * Maile Pulsu Firmy (zaproszenia, nowe hasło): własny wygląd i nadawca „Puls Firmy”,
 * bez logo i stopki Mobilnego Interesu. Wspólna jest tylko skrzynka wysyłkowa serwera.
 */
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export type PulsMail = { title: string; paragraphs: string[]; button?: { label: string; href: string } }

export function pulsMailHtml(m: PulsMail): string {
  const p = m.paragraphs.map((t) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.55;color:#1f2937">${esc(t)}</p>`).join('')
  const button = m.button
    ? `<p style="margin:22px 0"><a href="${esc(m.button.href)}" style="display:inline-block;background:#4338ca;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 22px;border-radius:8px">${esc(m.button.label)}</a></p><p style="margin:0 0 14px;font-size:12px;line-height:1.5;color:#6b7280">Jeśli przycisk nie działa, skopiuj ten adres do przeglądarki:<br><span style="word-break:break-all">${esc(m.button.href)}</span></p>`
    : ''
  return `<!doctype html><html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(m.title)}</title></head>
<body style="margin:0;padding:0;background:#f5f6fa;font-family:Inter,Segoe UI,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f6fa;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:12px;overflow:hidden">
<tr><td style="padding:18px 24px;border-bottom:3px solid #4338ca;font-size:20px;font-weight:800;color:#1e1b4b">Puls Firmy</td></tr>
<tr><td style="padding:26px 24px 10px"><h1 style="margin:0 0 16px;font-size:20px;line-height:1.3;color:#1e1b4b">${esc(m.title)}</h1>${p}${button}</td></tr>
<tr><td style="padding:14px 24px 22px;font-size:12px;line-height:1.5;color:#6b7280;border-top:1px solid #e5e7eb">Wiadomość wysłana automatycznie przez Puls Firmy.</td></tr>
</table></td></tr></table></body></html>`
}

export const pulsMailText = (m: PulsMail) =>
  [m.title, '', ...m.paragraphs, ...(m.button ? ['', `${m.button.label}: ${m.button.href}`] : []), '', '-- ', 'Puls Firmy'].join('\n')

export async function sendPulsMail(payload: Payload, to: string, m: PulsMail): Promise<boolean> {
  if (!emailEnabled()) {
    payload.logger.info(`PULS EMAIL (wysyłka wyłączona): „${m.title}” do ${to}`)
    return false
  }
  try {
    const from = fromAddress()
    await payload.sendEmail({ to, from: `"Puls Firmy" <${from.address}>`, subject: m.title, html: pulsMailHtml(m), text: pulsMailText(m) })
    payload.logger.info(`PULS EMAIL wysłany: „${m.title}” do ${to}`)
    return true
  } catch (err) {
    payload.logger.error({ err }, `PULS EMAIL nie wysłany: „${m.title}”`)
    return false
  }
}
