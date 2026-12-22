/**
 * process-notifications.js
 *
 * Daily GitHub Actions script.
 * Reads pending_notifications from Supabase, sends each email via Resend,
 * then deletes the processed rows.
 *
 * Required environment variables:
 *   SUPABASE_URL         — your project URL
 *   SUPABASE_SERVICE_KEY — service role key
 *   RESEND_API_KEY       — Resend API key
 *   EMAIL_FROM           — verified sender address
 */

import { createClient } from '@supabase/supabase-js'
import { emailIcon, emailIconImg } from './email-icons.js'
import { escapeHtml } from './lib/html.js'
import { APP_URL, appLink, EMAIL_PREFS_URL, wantsEmail, unsubscribeHeaders, unsubscribeUrl, recordSend, isSuppressed, inQuietHours, withCampaign } from './lib/email-prefs.js'

const SUPABASE_URL         = process.env.SUPABASE_URL
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY
const RESEND_API_KEY       = process.env.RESEND_API_KEY
const EMAIL_FROM           = process.env.EMAIL_FROM || 'The Dram Journal <hello@dramjournal.online>'
// Optional: when set, feature-request e-mails are only sent for messages whose
// sender is one of these admins (defense in depth on top of the DB trigger).
const ADMIN_EMAILS         = (process.env.ADMIN_EMAILS || '').split(',').map(e => e.trim().toLowerCase()).filter(Boolean)

const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
  auth: { persistSession: false }
})

// ── HTML escape ───────────────────────────────────────────────────────────────

const he = escapeHtml

// ── Colour palette ────────────────────────────────────────────────────────────

const AMBER       = '#B06A0A'
const AMBER_LIGHT = '#C8822A'
const PEAT        = '#FFFFFF'
const PEAT_LIGHT  = '#6B6B6B'
const CREAM       = '#111111'

// ── Strings (i18n) ────────────────────────────────────────────────────────────

const STRINGS = {
  en: {
    footerManage: 'Manage email preferences',
    footerUnsub:  'Unsubscribe',
    txtBrand: 'THE DRAM JOURNAL',
    txtSignoff: 'Sláinte',
    // Follow request
    followReqTag:      '✦ New follow request',
    followReqHeadline: "Say yes — or keep the mystery?",
    followReqBody:     (name) => `<span style="font-family:'JetBrains Mono',monospace;font-size:11px;color:${AMBER_LIGHT};">${name}</span>&nbsp;has sent you a follow request. If you accept, they'll receive a weekly digest of the whiskies you add, rate, and log as drams. Sound like a plan?`,
    followReqCta: "Let them in →",
    followReqSubject: "👀 Someone wants to peek at your shelf",
    followReqTxtHdr:   'New follow request',
    followReqTxtBody:  (name) => `${name} wants to follow your whisky journal.\n\nIf you accept, they'll receive a weekly digest of the whiskies you add, rate, and log as drams.`,
    followReqTxtCta: "Open the app and decide: yes, or delightfully mysterious?",
    followReqTasteSubject: (name, kind) => `🥃 Your ${kind} ${name} wants to follow you`,
    followReqMatchLine: (kind, loved, common) => loved?.length
      ? `You’re ${kind === 'twin' ? 'taste twins' : 'kindred palates'} — you both loved ${loved.join(' and ')}.`
      : `Kindred palate — you agree on ${common || 0} shared bottles.`,
    followReqTxtMatchLine: (kind, loved, common) => loved?.length
      ? `You’re ${kind === 'twin' ? 'taste twins' : 'kindred palates'} — you both loved ${loved.join(' and ')}.`
      : `Kindred palate — you agree on ${common || 0} shared bottles.`,
    // Follow accepted
    followAccTag:      '✦ Request accepted',
    followAccHeadline: "They said yes! 🎉",
    followAccBody:     (name) => `<span style="font-family:'JetBrains Mono',monospace;font-size:11px;color:${AMBER_LIGHT};">${name}</span>&nbsp;accepted your follow request. You'll now receive their whisky additions, ratings, and dram logs in your weekly Monday update. Go take a peek.`,
    followAccCta: "See what they’re pouring →",
    followAccSubject: "🎉 They said yes! You have a new follower",
    followAccTxtHdr:   'Follow request accepted',
    followAccTxtBody:  (name) => `${name} accepted your follow request.\n\nYou'll now receive their whisky additions, ratings, and dram logs in your weekly Monday update.`,
    followAccTxtCta:   'Open your journal',
    // Direct message
    dmTag:      '✦ A friend shared a dram',
    dmIntro:    (name) => `<span style="font-family:'JetBrains Mono',monospace;font-size:11px;color:${AMBER_LIGHT};">${name}</span>&nbsp;thinks you'd enjoy this — tempted?`,
    dmFooter:   "Open the app to see the full tasting profile and add it to your wishlist.",
    dmCta: "See what they picked →",
    dmSubject: (name) => `🥃 ${name} sent you a dram — curious?`,
    dmTxtHdr:   'A friend shared a dram',
    dmTxtIntro: (name) => `${name} thinks you'd enjoy`,
    dmTxtCta:   'Open the app to see the full tasting profile',
    // Badge earned
    badgeTag:     '✦ Badge unlocked',
    badgeCta: "Admire my badges →",
    badgeSubject: (icon, name) => `${icon} You just earned ${name} — show-off time?`,
    badgeTxtHdr:  'Badge unlocked',
    badgeTxtCta:  'Open the app to view your stats',
    // Feature request
    statusCopy: {
      accepted:    { emoji: '✦', color: '#A8620A', label: 'Request accepted',  body: "Great news — we've accepted your feature request and added it to the roadmap." },
      in_progress: { emoji: '⚙', color: '#A8620A', label: 'Now in progress',   body: "We've started building your feature request. Stay tuned for the update." },
      done:        { emoji: '✓', color: '#1D9E75', label: 'Feature shipped',    body: 'Your feature request has been built and is now live in The Dram Journal.' },
      declined:    { emoji: '✕', color: '#8A7060', label: 'Request declined',   body: "After review we've decided not to build this feature for now. Thank you for the suggestion." },
    },
    statusLabels:    { accepted: 'Accepted', in_progress: 'In Progress', done: 'Shipped', declined: 'Declined' },
    frFromTeam:      'From the team',
    frCta:           'Open My Journal →',
    frSubject:       (label) => `Feature request ${label} — The Dram Journal`,
    frTxtHdr:        (label) => label,
    frTxtFeature:    'Feature',
    frTxtFromTeam:   'From the team',
    frTxtCta:        'Open the app',
  },
  es: {
    footerManage: 'Gestionar preferencias de correo',
    footerUnsub:  'Cancelar suscripción',
    txtBrand: 'THE DRAM JOURNAL',
    txtSignoff: 'Sláinte',
    // Follow request
    followReqTag:      '✦ Nueva solicitud de seguimiento',
    followReqHeadline: "Di que sí — ¿o mantenemos el misterio?",
    followReqBody:     (name) => `<span style="font-family:'JetBrains Mono',monospace;font-size:11px;color:${AMBER_LIGHT};">${name}</span>&nbsp;te ha enviado una solicitud de seguimiento. Si la aceptas, recibirá un resumen semanal de los whiskies que añadas, valores y registres como drams. ¿Suena bien?`,
    followReqCta: "Dejarles pasar →",
    followReqSubject: "👀 Alguien quiere espiar tu estantería",
    followReqTxtHdr:   'Nueva solicitud de seguimiento',
    followReqTxtBody:  (name) => `${name} quiere seguir tu diario de whiskies.\n\nSi aceptas, recibirá un resumen semanal de los whiskies que añadas, valores y registres como drams.`,
    followReqTxtCta: "Abre la app y decide: ¿sí, o misteriosamente no?",
    followReqTasteSubject: (name, kind) => `🥃 Tu ${kind} ${name} quiere seguirte`,
    followReqMatchLine: (kind, loved, common) => loved?.length
      ? `Sois ${kind === 'twin' ? 'gemelos de paladar' : 'paladares afines'} — a ambos os encantó ${loved.join(' y ')}.`
      : `Paladar afín — coincidís en ${common || 0} botellas compartidas.`,
    followReqTxtMatchLine: (kind, loved, common) => loved?.length
      ? `Sois ${kind === 'twin' ? 'gemelos de paladar' : 'paladares afines'} — a ambos os encantó ${loved.join(' y ')}.`
      : `Paladar afín — coincidís en ${common || 0} botellas compartidas.`,
    // Follow accepted
    followAccTag:      '✦ Solicitud aceptada',
    followAccHeadline: "¡Han dicho que sí! 🎉",
    followAccBody:     (name) => `<span style="font-family:'JetBrains Mono',monospace;font-size:11px;color:${AMBER_LIGHT};">${name}</span>&nbsp;aceptó tu solicitud de seguimiento. Ahora recibirás sus adiciones, valoraciones y registros de drams en tu actualización semanal de los lunes. Échale un vistazo.`,
    followAccCta: "Ver qué se están sirviendo →",
    followAccSubject: "🎉 ¡Han dicho que sí! Tienes un nuevo seguidor",
    followAccTxtHdr:   'Solicitud de seguimiento aceptada',
    followAccTxtBody:  (name) => `${name} aceptó tu solicitud de seguimiento.\n\nAhora recibirás sus adiciones, valoraciones y registros de drams en tu actualización semanal de los lunes.`,
    followAccTxtCta:   'Abre tu diario',
    // Direct message
    dmTag:      '✦ Un amigo compartió un dram',
    dmIntro:    (name) => `<span style="font-family:'JetBrains Mono',monospace;font-size:11px;color:${AMBER_LIGHT};">${name}</span>&nbsp;cree que te va a gustar esto:`,
    dmFooter:   'Abre la app para ver el perfil de sabor completo y añadirlo a tu lista de deseos.',
    dmCta: "Ver qué eligieron →",
    dmSubject: (name) => `🥃 ${name} te envió un dram — ¿curiosidad?`,
    dmTxtHdr:   'Un amigo compartió un dram',
    dmTxtIntro: (name) => `${name} cree que te va a gustar`,
    dmTxtCta:   'Abre la app para ver el perfil de sabor completo',
    // Badge earned
    badgeTag:     '✦ Insignia desbloqueada',
    badgeCta: "Admirar mis insignias →",
    badgeSubject: (icon, name) => `${icon} Acabas de ganar ${name} — ¿hora de presumir?`,
    badgeTxtHdr:  'Insignia desbloqueada',
    badgeTxtCta:  'Abre la app para ver tus estadísticas',
    // Feature request
    statusCopy: {
      accepted:    { emoji: '✦', color: '#A8620A', label: 'Solicitud aceptada',  body: 'Buenas noticias — hemos aceptado tu solicitud de función y la hemos añadido a la hoja de ruta.' },
      in_progress: { emoji: '⚙', color: '#A8620A', label: 'En progreso',          body: 'Hemos comenzado a construir tu solicitud de función. Pronto tendrás novedades.' },
      done:        { emoji: '✓', color: '#1D9E75', label: 'Función publicada',     body: 'Tu solicitud de función ha sido implementada y ya está disponible en The Dram Journal.' },
      declined:    { emoji: '✕', color: '#8A7060', label: 'Solicitud rechazada',   body: 'Tras revisión, hemos decidido no implementar esta función por ahora. Gracias por la sugerencia.' },
    },
    statusLabels:    { accepted: 'Aceptada', in_progress: 'En progreso', done: 'Publicada', declined: 'Rechazada' },
    frFromTeam:      'Del equipo',
    frCta:           'Abrir Mi Diario →',
    frSubject:       (label) => `Solicitud de función ${label} — The Dram Journal`,
    frTxtHdr:        (label) => label,
    frTxtFeature:    'Función',
    frTxtFromTeam:   'Del equipo',
    frTxtCta:        'Abrir la app',
  },
}

// Active strings — set per-email based on recipient locale.
// Notifications are processed sequentially so this is safe.
let _s = STRINGS.en
// One-click unsubscribe target for the e-mail being built (footer link).
let _unsubUrl = EMAIL_PREFS_URL

// ── Email builders ────────────────────────────────────────────────────────────

function shell(body) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
</head>
<body style="margin:0;padding:0;background:#F5F5F5;font-family:'Inter',Arial,sans-serif;">
  <table cellpadding="0" cellspacing="0" border="0" width="100%" style="background:#F5F5F5;">
    <tr>
      <td align="center" style="padding:32px 16px 48px;">
        <table cellpadding="0" cellspacing="0" border="0" width="520"
               style="max-width:520px;background:#FFFFFF;border-radius:16px;
                      overflow:hidden;border:1px solid rgba(200,130,42,0.2);">
          <tr>
            <td style="padding:24px 32px 20px;border-bottom:1px solid rgba(200,130,42,0.2);
                       background:#FFFFFF;border-bottom:1px solid #F0EDE8;">
              <table cellpadding="0" cellspacing="0" border="0" width="100%"><tr>
                <td>
                  <div style="font-family:'Inter',Arial,sans-serif;font-size:22px;
                              font-weight:600;color:#111111;letter-spacing:-0.02em;">
                    The <span style="color:${AMBER_LIGHT};">Dram</span> Journal
                  </div>
                </td>
                <td align="right"><div class="email-brand-icon">◆</div></td>
              </tr></table>
            </td>
          </tr>
          ${body}
          <tr>
            <td style="padding:16px 32px;border-top:1px solid rgba(200,130,42,0.15);
                       background:#FAFAFA;">
              <div style="font-family:'JetBrains Mono',monospace;font-size:9px;letter-spacing:0.06em;
                          color:#999999;text-align:center;">
                <a href="${EMAIL_PREFS_URL}" style="color:#666666;text-decoration:underline;">${_s.footerManage}</a> ·
                <a href="${_unsubUrl || EMAIL_PREFS_URL}" style="color:#666666;text-decoration:underline;">${_s.footerUnsub}</a> ·
                <a href="${APP_URL}" style="color:${AMBER_LIGHT};text-decoration:none;">dramjournal.online</a>
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}

function senderDisplayName(fromEmail, meta) {
  const explicit = String(meta?.from_display_name || '').trim()
  if (explicit) return explicit
  return String(fromEmail || '').split('@')[0].replace(/[._-]+/g, ' ').trim()
    .replace(/\b\w/g, c => c.toUpperCase()) || 'Someone'
}

function tasteMatchMeta(meta) {
  if (!meta || typeof meta !== 'object') return null
  const loved = Array.isArray(meta.shared_loved_names) ? meta.shared_loved_names.filter(Boolean).slice(0, 2) : []
  const kind = meta.match_kind === 'twin' ? 'twin' : 'kindred'
  if (!loved.length && !Number(meta.common_rated_count)) return null
  return { kind, loved, common: Number(meta.common_rated_count) || 0 }
}

function followRequestHtml(fromEmail, meta = null) {
  const name = senderDisplayName(fromEmail, meta)
  const match = tasteMatchMeta(meta)
  const matchHtml = match ? `<div style="margin-top:14px;padding:10px 14px;background:rgba(200,130,42,0.08);border-radius:6px;font-size:12px;color:${PEAT_LIGHT};line-height:1.6;">${he(_s.followReqMatchLine(match.kind, match.loved, match.common))}</div>` : ''
  return shell(`
    <tr>
      <td style="padding:28px 32px 8px;">
        <div style="font-family:'JetBrains Mono',monospace;font-size:9px;letter-spacing:0.2em;
                    text-transform:uppercase;color:${AMBER};margin-bottom:10px;">
          ${_s.followReqTag}
        </div>
        <div style="font-family:'Inter',Arial,sans-serif;font-size:19px;
                    font-weight:400;color:${CREAM};line-height:1.3;margin-bottom:12px;">
          ${_s.followReqHeadline}
        </div>
        <div style="font-family:'Inter',Arial,sans-serif;font-size:13px;color:${PEAT_LIGHT};line-height:1.6;">
          ${_s.followReqBody(he(name))}
          ${matchHtml}
        </div>
      </td>
    </tr>
    <tr>
      <td align="center" style="padding:20px 32px 28px;">
        <a href="${withCampaign(appLink('inbox'), 'activity')}"
           style="display:inline-block;background:${AMBER};color:${PEAT};
                  font-family:'JetBrains Mono',monospace;font-size:11px;letter-spacing:0.15em;
                  text-transform:uppercase;text-decoration:none;padding:11px 26px;
                  border-radius:7px;font-weight:500;">
          ${_s.followReqCta}
        </a>
      </td>
    </tr>`)
}

function followRequestText(fromEmail, meta = null) {
  const name = senderDisplayName(fromEmail, meta)
  const match = tasteMatchMeta(meta)
  return `${_s.txtBrand} — ${_s.followReqTxtHdr}

${_s.followReqTxtBody(name)}${match ? `\n\n${_s.followReqTxtMatchLine(match.kind, match.loved, match.common)}` : ''}

${_s.followReqTxtCta}: ${withCampaign(appLink('inbox'), 'activity')}

${_s.txtSignoff}`
}

function followAcceptedHtml(fromEmail) {
  const name = fromEmail.split('@')[0]
  return shell(`
    <tr>
      <td style="padding:28px 32px 8px;">
        <div style="font-family:'JetBrains Mono',monospace;font-size:9px;letter-spacing:0.2em;
                    text-transform:uppercase;color:#1D9E75;margin-bottom:10px;">
          ${_s.followAccTag}
        </div>
        <div style="font-family:'Inter',Arial,sans-serif;font-size:19px;
                    font-weight:400;color:${CREAM};line-height:1.3;margin-bottom:12px;">
          ${_s.followAccHeadline}
        </div>
        <div style="font-family:'Inter',Arial,sans-serif;font-size:13px;color:${PEAT_LIGHT};line-height:1.6;">
          ${_s.followAccBody(he(name))}
        </div>
      </td>
    </tr>
    <tr>
      <td align="center" style="padding:20px 32px 28px;">
        <a href="${withCampaign(appLink('feed'), 'activity')}"
           style="display:inline-block;background:${AMBER};color:${PEAT};
                  font-family:'JetBrains Mono',monospace;font-size:11px;letter-spacing:0.15em;
                  text-transform:uppercase;text-decoration:none;padding:11px 26px;
                  border-radius:7px;font-weight:500;">
          ${_s.followAccCta}
        </a>
      </td>
    </tr>`)
}

function followAcceptedText(fromEmail) {
  const name = fromEmail.split('@')[0]
  return `${_s.txtBrand} — ${_s.followAccTxtHdr}

${_s.followAccTxtBody(name)}

${_s.followAccTxtCta}: ${withCampaign(appLink('feed'), 'activity')}

${_s.txtSignoff}`
}

// ── Direct message ────────────────────────────────────────────────────────────

function directMessageHtml(fromEmail, whiskyName, distillery, message) {
  const name = fromEmail.split('@')[0]
  const sub  = distillery ? `<div style="font-family:'JetBrains Mono',monospace;font-size:10px;color:${PEAT_LIGHT};margin-bottom:14px;">${he(distillery)}</div>` : ''
  const msg  = message ? `<div style="font-family:'Inter',Arial,sans-serif;font-size:13px;color:${PEAT_LIGHT};line-height:1.6;margin-top:12px;padding:10px 14px;background:rgba(200,130,42,0.08);border-radius:6px;">${he(message)}</div>` : ''
  return shell(`
    <tr>
      <td style="padding:28px 32px 8px;">
        <div style="font-family:'JetBrains Mono',monospace;font-size:9px;letter-spacing:0.2em;
                    text-transform:uppercase;color:${AMBER};margin-bottom:10px;">
          ${_s.dmTag}
        </div>
        <div style="font-family:'Inter',Arial,sans-serif;font-size:13px;color:${PEAT_LIGHT};
                    line-height:1.6;margin-bottom:16px;">
          ${_s.dmIntro(he(name))}
        </div>
        <div style="font-family:'Inter',Arial,sans-serif;font-size:20px;
                    font-weight:400;color:${CREAM};line-height:1.2;margin-bottom:4px;">
          ${he(whiskyName)}
        </div>
        ${sub}
        ${msg}
        <div style="font-family:'Inter',Arial,sans-serif;font-size:12px;color:${PEAT_LIGHT};line-height:1.6;${message ? 'margin-top:12px;' : ''}">
          ${_s.dmFooter}
        </div>
      </td>
    </tr>
    <tr>
      <td align="center" style="padding:20px 32px 28px;">
        <a href="${withCampaign(appLink('inbox'), 'activity')}"
           style="display:inline-block;background:${AMBER};color:${PEAT};
                  font-family:'JetBrains Mono',monospace;font-size:11px;letter-spacing:0.15em;
                  text-transform:uppercase;text-decoration:none;padding:11px 26px;
                  border-radius:7px;font-weight:500;">
          ${_s.dmCta}
        </a>
      </td>
    </tr>`)
}

function directMessageText(fromEmail, whiskyName, distillery, message) {
  const name = fromEmail.split('@')[0]
  return `${_s.txtBrand} — ${_s.dmTxtHdr}

${_s.dmTxtIntro(name)}: ${whiskyName}${distillery ? ' (' + distillery + ')' : ''}${message ? '\n\n"' + message + '"' : ''}

${_s.dmTxtCta}: ${withCampaign(appLink('inbox'), 'activity')}

${_s.txtSignoff}`
}

// ── Badge earned ─────────────────────────────────────────────────────────────

function badgeEarnedHtml(badgeIcon, badgeName, badgeDesc) {
  const iconImg = emailIconImg(badgeIcon, APP_URL, { size: 40, alt: badgeName })
  return shell(`
    <tr>
      <td style="padding:28px 32px 8px;">
        <div style="font-family:'JetBrains Mono',monospace;font-size:9px;letter-spacing:0.2em;
                    text-transform:uppercase;color:${AMBER};margin-bottom:10px;">
          ${_s.badgeTag}
        </div>
        <div style="margin-bottom:14px;">${iconImg}</div>
        <div style="font-family:'Inter',Arial,sans-serif;font-size:22px;
                    font-weight:600;color:${CREAM};line-height:1.2;margin-bottom:8px;">
          ${he(badgeName)}
        </div>
        <div style="font-family:'Inter',Arial,sans-serif;font-size:13px;color:${PEAT_LIGHT};line-height:1.6;">
          ${he(badgeDesc)}
        </div>
      </td>
    </tr>
    <tr>
      <td align="center" style="padding:20px 32px 28px;">
        <a href="${withCampaign(appLink('stats'), 'activity')}"
           style="display:inline-block;background:${AMBER};color:${PEAT};
                  font-family:'JetBrains Mono',monospace;font-size:11px;letter-spacing:0.15em;
                  text-transform:uppercase;text-decoration:none;padding:11px 26px;
                  border-radius:7px;font-weight:500;">
          ${_s.badgeCta}
        </a>
      </td>
    </tr>`)
}

function badgeEarnedText(badgeIcon, badgeName, badgeDesc) {
  const glyph = emailIcon(badgeIcon, '🏆')
  return `${_s.txtBrand} — ${_s.badgeTxtHdr}

${glyph} ${badgeName}

${badgeDesc}

${_s.badgeTxtCta}: ${withCampaign(appLink('stats'), 'activity')}

${_s.txtSignoff}`
}

// ── Feature request status update ────────────────────────────────────────────

function featureRequestHtml(status, featureTitle, adminNote) {
  const s = _s.statusCopy[status] || _s.statusCopy.accepted
  const noteHtml = adminNote
    ? `<div style="margin-top:16px;padding:12px 16px;background:rgba(200,130,42,0.08);border-left:2px solid ${AMBER_LIGHT};border-radius:4px;">
        <div style="font-family:'JetBrains Mono',monospace;font-size:9px;letter-spacing:0.12em;text-transform:uppercase;color:${AMBER_LIGHT};margin-bottom:6px;">${_s.frFromTeam}</div>
        <div style="font-family:'Inter',Arial,sans-serif;font-size:12px;color:${PEAT_LIGHT};line-height:1.6;">${he(adminNote)}</div>
       </div>`
    : ''
  return shell(`
    <tr>
      <td style="padding:28px 32px 8px;">
        <div style="font-family:'JetBrains Mono',monospace;font-size:9px;letter-spacing:0.2em;
                    text-transform:uppercase;color:${s.color};margin-bottom:10px;">
          ${s.emoji} ${s.label}
        </div>
        <div style="font-family:'Inter',Arial,sans-serif;font-size:19px;
                    font-weight:400;color:${CREAM};line-height:1.3;margin-bottom:12px;">
          ${he(featureTitle)}
        </div>
        <div style="font-family:'Inter',Arial,sans-serif;font-size:13px;color:${PEAT_LIGHT};line-height:1.6;">
          ${s.body}
        </div>
        ${noteHtml}
      </td>
    </tr>
    <tr>
      <td align="center" style="padding:20px 32px 28px;">
        <a href="${withCampaign(appLink('inbox'), 'activity')}"
           style="display:inline-block;background:${AMBER};color:${PEAT};
                  font-family:'JetBrains Mono',monospace;font-size:11px;letter-spacing:0.15em;
                  text-transform:uppercase;text-decoration:none;padding:11px 26px;
                  border-radius:7px;font-weight:500;">
          ${_s.frCta}
        </a>
      </td>
    </tr>`)
}

function featureRequestText(status, featureTitle, adminNote) {
  const s = _s.statusCopy[status] || _s.statusCopy.accepted
  return `${_s.txtBrand} — ${_s.frTxtHdr(s.label)}

${_s.frTxtFeature}: ${featureTitle}

${s.body}${adminNote ? `\n\n${_s.frTxtFromTeam}: ${adminNote}` : ''}

${_s.frTxtCta}: ${withCampaign(appLink('inbox'), 'activity')}

${_s.txtSignoff}`
}

// ── Send via Resend ───────────────────────────────────────────────────────────

async function sendEmail(to, subject, html, text) {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${RESEND_API_KEY}`,
    },
    body: JSON.stringify({ from: EMAIL_FROM, to: [to], subject, html, text, headers: unsubscribeHeaders(to, 'activity'), tags: [{ name: 'kind', value: 'activity' }] }),
  })

  if (!res.ok) {
    const err = await res.json()
    throw new Error(`Resend error ${res.status}: ${err.message || JSON.stringify(err)}`)
  }
}

// ── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  console.log('[notifications] Processing pending...')

  // ── Build email → locale map from Supabase auth users ────────────────────

  const localeByEmail = {}
  const userByEmail   = {}
  let page = 1
  while (true) {
    const { data: { users }, error } = await sb.auth.admin.listUsers({ page, perPage: 1000 })
    if (error || !users?.length) break
    for (const u of users) {
      if (!u.email) continue
      localeByEmail[u.email] = u.user_metadata?.locale || 'en'
      userByEmail[u.email]   = u
    }
    if (users.length < 1000) break
    page++
  }

  // ── Pass 1: pending_notifications table (follow requests, direct messages) ──

  const { data: notifications, error } = await sb
    .from('pending_notifications')
    .select('*')
    .order('created_at', { ascending: true })

  if (error) throw new Error(`Failed to fetch notifications: ${error.message}`)

  if (!notifications.length) {
    console.log('   No pending notifications.')
  }

  console.log(`   Found ${notifications.length} pending notification(s)`)

  const processed   = []
  const failed      = []
  // At most one activity e-mail per address per run; the rest stay queued.
  const sentThisRun = new Set()

  for (const n of notifications) {
    const recipient = userByEmail[n.to_email]
    const timezone  = recipient?.user_metadata?.timezone || 'UTC'
    const kind      = n.type.startsWith('feature_request_') ? 'updates' : 'social'
    _s = STRINGS[localeByEmail[n.to_email] || 'en'] ?? STRINGS.en
    _unsubUrl = unsubscribeUrl(n.to_email, kind)
    let delivered = true
    try {
      // Badges already celebrated in-app; a mail hours later reads as old news.
      if (n.type === 'badge_earned') {
        delivered = false
        console.log(`   – badge_earned skipped (in-app celebration only)`)
      } else if (!wantsEmail(recipient, kind)) {
        delivered = false
        // Still visible in the app (inbox); just no e-mail.
        console.log(`   – ${n.type} skipped (${kind} e-mails off)`)
      } else if (await isSuppressed(sb, n.to_email)) {
        delivered = false
        console.log(`   – ${n.type} skipped (address bounced/complained)`)
      } else if (inQuietHours(timezone)) {
        // Keep it queued: the next cron run lands outside quiet hours.
        console.log(`   – ${n.type} deferred (quiet hours in ${timezone})`)
        continue
      } else if (sentThisRun.has(n.to_email)) {
        console.log(`   – ${n.type} deferred (already mailed once this run)`)
        continue
      } else if (n.type === 'follow_request') {
        let meta = null
        try { meta = n.meta ? (typeof n.meta === 'string' ? JSON.parse(n.meta) : n.meta) : null } catch { meta = null }
        const match = tasteMatchMeta(meta)
        const subject = match
          ? _s.followReqTasteSubject(senderDisplayName(n.from_email, meta), match.kind === 'twin' ? 'Taste Twin' : 'kindred palate')
          : _s.followReqSubject
        await sendEmail(
          n.to_email,
          subject,
          followRequestHtml(n.from_email, meta),
          followRequestText(n.from_email, meta),
        )
        console.log(`   ✉ follow_request → ${n.to_email}`)
      } else if (n.type === 'follow_accepted') {
        await sendEmail(
          n.to_email,
          _s.followAccSubject,
          followAcceptedHtml(n.from_email),
          followAcceptedText(n.from_email),
        )
        console.log(`   ✉ follow_accepted → ${n.to_email}`)
      } else if (n.type === 'direct_message') {
        const meta = n.meta ? JSON.parse(n.meta) : {}
        await sendEmail(
          n.to_email,
          _s.dmSubject(n.from_email.split('@')[0]),
          directMessageHtml(n.from_email, meta.whisky_name || 'a whisky', meta.distillery || '', meta.message || ''),
          directMessageText(n.from_email, meta.whisky_name || 'a whisky', meta.distillery || '', meta.message || ''),
        )
        console.log(`   ✉ direct_message → ${n.to_email} (${meta.whisky_name})`)
      } else if (n.type.startsWith('feature_request_')) {
        const status = n.type.replace('feature_request_', '')
        const meta   = n.meta ? JSON.parse(n.meta) : {}
        await sendEmail(
          n.to_email,
          _s.frSubject(_s.statusLabels[status] || status),
          featureRequestHtml(status, meta.feature_title || 'Your request', meta.admin_note || ''),
          featureRequestText(status, meta.feature_title || 'Your request', meta.admin_note || ''),
        )
        console.log(`   ✉ ${n.type} → ${n.to_email} (${meta.feature_title})`)
      } else {
        delivered = false
        console.warn(`   ⚠ Unknown notification type: ${n.type} — skipping`)
      }

      if (delivered) {
        await recordSend(sb, n.to_email, kind)
        sentThisRun.add(n.to_email)
      }
      processed.push(n.id)

      // Delete immediately after a successful send so a crash or workflow
      // timeout can never re-send this email on the next run.
      const { error: delErr } = await sb
        .from('pending_notifications')
        .delete()
        .eq('id', n.id)

      if (delErr) {
        console.error(`   ⚠ Failed to delete processed row ${n.id}: ${delErr.message}`)
      }
    } catch (err) {
      console.error(`   ✗ Failed for ${n.to_email}: ${err.message}`)
      failed.push(n.id)
    }
  }

  // ── Pass 2: feature request emails from direct_messages ─────────────────────
  // (inserted client-side by admin; pending_notifications RLS blocks that path)

  const { data: frMessages, error: frError } = await sb
    .from('direct_messages')
    .select('*')
    .filter('whisky_payload->>msg_type', 'eq', 'feature_request')
    .filter('whisky_payload->>email_sent', 'is', null)
    .order('created_at', { ascending: true })

  if (frError) {
    console.error(`   ⚠ Failed to fetch feature request messages: ${frError.message}`)
  } else if (frMessages?.length) {
    console.log(`   Found ${frMessages.length} feature request notification(s)`)

    for (const msg of frMessages) {
      _s = STRINGS[localeByEmail[msg.recipient_email] || 'en'] ?? STRINGS.en
      const p = msg.whisky_payload
      if (ADMIN_EMAILS.length && !ADMIN_EMAILS.includes(String(msg.sender_email || '').toLowerCase())) {
        console.warn(`   ⚠ Skipping feature-request e-mail ${msg.id}: sender is not an admin`)
        await sb.from('direct_messages').update({ whisky_payload: { ...p, email_sent: 'blocked' } }).eq('id', msg.id)
        continue
      }
      const recipient = userByEmail[msg.recipient_email]
      const timezone  = recipient?.user_metadata?.timezone || 'UTC'
      _unsubUrl = unsubscribeUrl(msg.recipient_email, 'updates')
      try {
        if (!wantsEmail(recipient, 'updates')) {
          await sb.from('direct_messages').update({ whisky_payload: { ...p, email_sent: 'opted_out' } }).eq('id', msg.id)
          continue
        }
        if (await isSuppressed(sb, msg.recipient_email)) {
          await sb.from('direct_messages').update({ whisky_payload: { ...p, email_sent: 'suppressed' } }).eq('id', msg.id)
          continue
        }
        if (inQuietHours(timezone) || sentThisRun.has(msg.recipient_email)) {
          continue // keep for the next run
        }
        await sendEmail(
          msg.recipient_email,
          _s.frSubject(_s.statusLabels[p.status] || p.status),
          featureRequestHtml(p.status, p.feature_title || 'Your request', p.admin_note || ''),
          featureRequestText(p.status, p.feature_title || 'Your request', p.admin_note || ''),
        )
        await recordSend(sb, msg.recipient_email, 'updates')
        sentThisRun.add(msg.recipient_email)
        // Mark as sent by patching email_sent into the payload
        await sb
          .from('direct_messages')
          .update({ whisky_payload: { ...p, email_sent: true } })
          .eq('id', msg.id)
        console.log(`   ✉ feature_request_${p.status} → ${msg.recipient_email} (${p.feature_title})`)
        processed.push(`fr-${msg.id}`)
      } catch (err) {
        console.error(`   ✗ Failed for ${msg.recipient_email}: ${err.message}`)
        failed.push(`fr-${msg.id}`)
      }
    }
  } else {
    console.log('   No feature request notifications pending.')
  }

  console.log(`\n✓ Done — ${processed.length} sent, ${failed.length} failed`)
}

main().catch(err => {
  console.error('Fatal error:', err)
  process.exit(1)
})
