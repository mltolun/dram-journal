/**
 * send-reengagement-email.js
 *
 * Sends smart re-engagement emails via Resend.
 *
 * Four types, in priority order:
 *   streak_warning  — loss-aversion nudge when a streak is about to break (Thu–Sun)
 *   badge_proximity — "you're N drams from [Badge]" when within 3 entries
 *   lapsed          — social digest + stats recap after 15–30 days inactive
 *   final           — soft "we miss you" for users gone 30+ days (max 3 total)
 *
 * Required environment variables:
 *   RESEND_API_KEY — Resend API key
 *   EMAIL_FROM     — verified sender address
 */

import { emailIcon, emailIconImg } from './email-icons.js'
import { unsubscribeHeaders } from './lib/email-prefs.js'
import { escapeHtml } from './lib/html.js'
import { APP_URL, appLink, EMAIL_PREFS_URL, unsubscribeUrl, withCampaign } from './lib/email-prefs.js'

const RESEND_API_KEY = process.env.RESEND_API_KEY
const EMAIL_FROM     = process.env.EMAIL_FROM || 'The Dram Journal <hello@dramjournal.online>'

// ── Colour palette (matches process-notifications.js) ────────────────────────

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
    // Streak warning
    streakTag:        '✦ Streak at risk',
    streakUrgency0:   'Tonight is the last chance to keep it going.',
    streakUrgency1:   'You have 1 day left — log one dram tomorrow.',
    streakUrgencyN:   (n) => `You have ${n} days left to keep it alive.`,
    streakHeadline: (streak, label) => `${streak} weeks in a row — one more tonight?`,
    streakDayTonight: 'tonight',
    streakDayTomorrow:'tomorrow',
    streakDayIn:      (n) => `in ${n} days`,
    streakBody: "This week’s page is still blank. One little dram and the streak lives to tell the tale — deal?",
    streakCount:      (n) => `${n} week${n !== 1 ? 's' : ''} and counting`,
    streakAlsoClose:  '✦ Also close',
    streakAlsoBody:   (rem, plural) => `You're <strong>${rem} dram${plural}</strong> away from`,
    streakAlsoBodyTxt:(rem, plural, name) => `you're ${rem} dram${plural} away from the ${name} badge`,
    streakCta: "Log tonight’s dram →",
    // Badge proximity
    badgeTag: "✦ So close you can taste it",
    badgeBody: (rem, plural) => `Just <strong style="color:${CREAM};">${rem} more dram${plural}</strong> between you and glory — fancy closing the gap?`,
    badgeBodyTxt: (rem, plural) => `Just ${rem} more dram${plural} between you and that badge. Fancy closing the gap?`,
    badgeProgress:'Progress',
    badgeCta: "Go get that badge →",
    // Lapsed
    lapsedTag:         '✦ While you were away',
    lapsedHeadline: (daysText) => `Fancy a catch-up? It’s been ${daysText}…`,
    lapsedDaysCouple:  'a couple of weeks',
    lapsedBody: "Your journal kept your seat warm. Here’s what you’ve built — and what your friends got up to without you (rude, honestly).",
    lapsedWhiskyLabel: (total) => `whisky${total !== 1 ? 'ies' : 'y'} tasted`,
    lapsedCountryLabel:(n) => `countr${n !== 1 ? 'ies' : 'y'} explored`,
    lapsedFriendsTag:  '✦ Friends this week',
    lapsedNoFriends: "Quiet week out there — your friends are due a pour.",
    lapsedCta: "Peek at my shelf →",
    lapsedFriendsHdr:  'FRIENDS THIS WEEK',
    lapsedNoFriendsTxt:'No recent activity from your friends.',
    lapsedYourJournal: 'YOUR JOURNAL',
    // Final nudge
    finalTag:     '✦ Come back when you\'re ready',
    finalHeadline: "Still there? The kettle’s on.",
    finalBody: "No guilt trips here — life happens. Your shelf is exactly where you left it. When you’re back, what’s the first bottle you’ll open?",
    finalCta: "Open my shelf →",
    finalTxtHdr: "Still there? No drama.",
    finalTxtBody: "No guilt trips here — life happens. Your shelf is exactly where you left it. What's the first bottle you'll open?",
    // Onboarding
    onboardingTag:      '✦ Start your journey',
    onboardingHeadline: "Your first dram: 30 seconds, promise",
    onboarding2Headline: "Point. Shoot. Logged. Fancy trying it?",
    onboarding2Body: "Point your camera at any label and we identify the whisky and fill in the details — no typing required. Curious what it makes of your favorite label?",
    onboarding3Headline: 'Import your existing list',
    onboarding3Body: "Already tracking bottles somewhere else? Export a CSV and import it from the avatar menu — your whole shelf moves over in seconds. Still typing them in by hand?",
    onboardingBody: "Your journal is ready — just add your first whisky to get started. No fancy notes needed, and no judgement: a name and a star tap is plenty. What’s the last bottle that surprised you?",
    onboardingBadgeTag: '✦ First badge waiting',
    onboardingBadgeBody:'Log one whisky to earn',
    onboardingBadgeName:'First Dram',
    onboardingCta: "Log it — 30 seconds →",
    onboardingTxtHdr:   'Log your first dram',
    onboardingTxtBody: "Your journal is ready — just add the first whisky you've been drinking. No fancy notes needed: name + star tap is plenty. What's the last bottle that surprised you?",
    onboardingTxtBadge: 'Log one whisky to earn the First Dram badge',
    // Subjects
    subjectStreak: (streak, label) => `${streak} weeks in a row — one dram ${label}?`,
    subjectOnboarding2: "Point. Shoot. Logged. Fancy a go?",
    subjectOnboarding3: "Got a whisky list elsewhere? Bring it home →",
    subjectBadge: (icon, rem, plural, name) => `${icon} ${rem} away from ${name} — shall we?`,
    subjectLapsed: "Your shelf missed you — peek? 🥃",
    subjectFinal: "Still there? No drama — your seat is saved",
    subjectOnboarding: "Your first dram (30 seconds, promise) — ready?",
    // Plain-text header prefix
    txtBrand: 'THE DRAM JOURNAL',
    txtSignoff: 'Sláinte',
    txtOpenJournal: 'Open your journal',
    txtLogJournal: 'Log a dram',
  },
  es: {
    footerManage: 'Gestionar preferencias de correo',
    footerUnsub:  'Cancelar suscripción',
    // Streak warning
    streakTag:        '✦ Racha en riesgo',
    streakUrgency0:   'Esta noche es tu última oportunidad.',
    streakUrgency1:   'Te queda 1 día — registra un dram mañana.',
    streakUrgencyN:   (n) => `Te quedan ${n} días para mantenerla viva.`,
    streakHeadline: (streak, label) => `${streak} semanas seguidas — ¿uno más esta noche?`,
    streakDayTonight: 'esta noche',
    streakDayTomorrow:'mañana',
    streakDayIn:      (n) => `en ${n} días`,
    streakBody: "Esta semana tu página sigue en blanco. Un dram y la racha sigue contando su historia — ¿trato hecho?",
    streakCount:      (n) => `${n} semana${n !== 1 ? 's' : ''} y contando`,
    streakAlsoClose:  '✦ También cerca',
    streakAlsoBody:   (rem, plural) => `Te faltan <strong>${rem} dram${plural}</strong> para`,
    streakAlsoBodyTxt:(rem, plural, name) => `te faltan ${rem} dram${plural} para la insignia ${name}`,
    streakCta: "Registrar el dram de esta noche →",
    // Badge proximity
    badgeTag: "✦ Tan cerca que casi lo saboreas",
    badgeBody: (rem, plural) => `Solo <strong style="color:${CREAM};">${rem} dram${plural} más</strong> te separan de la gloria — ¿cerramos la brecha?`,
    badgeBodyTxt: (rem, plural) => `Solo ${rem} dram${plural} más te separan de esa insignia. ¿Cerramos la brecha?`,
    badgeProgress:'Progreso',
    badgeCta: "A por esa insignia →",
    // Lapsed
    lapsedTag:         '✦ Mientras estabas fuera',
    lapsedHeadline: (daysText) => `¿Nos ponemos al día? Han pasado ${daysText}…`,
    lapsedDaysCouple:  'un par de semanas',
    lapsedBody: "Tu diario te guardó el sitio calentito. Esto es lo que has construido — y lo que han hecho tus amigos sin ti (qué atrevimiento).",
    lapsedWhiskyLabel: (total) => `whisky${total !== 1 ? 's' : ''} probado${total !== 1 ? 's' : ''}`,
    lapsedCountryLabel:(n) => `país${n !== 1 ? 'es' : ''} explorado${n !== 1 ? 's' : ''}`,
    lapsedFriendsTag:  '✦ Amigos esta semana',
    lapsedNoFriends: "Semana tranquila por ahí — a tus amigos ya les toca una copa.",
    lapsedCta: "Echar un vistazo a mi estantería →",
    lapsedFriendsHdr:  'AMIGOS ESTA SEMANA',
    lapsedNoFriendsTxt:'Sin actividad reciente de tus amigos.',
    lapsedYourJournal: 'TU DIARIO',
    // Final nudge
    finalTag:     '✦ Vuelve cuando estés listo',
    finalHeadline: "¿Sigues ahí? La cafetera está en marcha.",
    finalBody: "Sin reproches — la vida pasa. Tu estantería está tal cual la dejaste. Cuando vuelvas, ¿qué botella abrirás primero?",
    finalCta: "Abrir mi estantería →",
    finalTxtHdr: "¿Sigues ahí? Sin drama.",
    finalTxtBody: "Sin reproches — la vida pasa. Tu estantería está tal cual la dejaste. ¿Qué botella abrirás primero?",
    // Onboarding
    onboardingTag:      '✦ Comienza tu camino',
    onboardingHeadline: "Tu primer dram: 30 segundos, lo prometo",
    onboarding2Headline: "Apunta. Dispara. Registrado. ¿Te animas a probarlo?",
    onboarding2Body: "Apunta tu cámara a cualquier etiqueta e identificamos el whisky rellenando los datos — sin teclear nada. ¿Curiosidad por saber qué hace con tu etiqueta favorita?",
    onboarding3Headline: 'Importa tu lista actual',
    onboarding3Body: "¿Ya llevas tus botellas en otro sitio? Exporta un CSV e impórtalo desde el menú de avatar: toda tu estantería se mueve en segundos. ¿Todavía los escribes a mano?",
    onboardingBody: "Tu diario está listo — solo añade tu primer whisky para empezar. Sin notas complicadas ni juicios: nombre y un toque de estrella bastan. ¿Cuál fue la última botella que te sorprendió?",
    onboardingBadgeTag: '✦ Primera insignia esperando',
    onboardingBadgeBody:'Registra un whisky para ganar',
    onboardingBadgeName:'Primer Dram',
    onboardingCta: "Regístralo — 30 segundos →",
    onboardingTxtHdr:   'Registra tu primer dram',
    onboardingTxtBody: "Tu diario está listo — añade el primer whisky que hayas probado. Sin notas complicadas: nombre y estrella bastan. ¿Cuál fue la última botella que te sorprendió?",
    onboardingTxtBadge: 'Registra un whisky para ganar la insignia Primer Dram',
    // Subjects
    subjectStreak: (streak, label) => `${streak} semanas seguidas — ¿un dram ${label}?`,
    subjectOnboarding2: "Apunta. Dispara. Registrado. ¿Te animas?",
    subjectOnboarding3: "¿Tienes tu lista de whiskies en otro sitio? Tráetela a casa →",
    subjectBadge: (icon, rem, plural, name) => `${icon} A ${rem} de ${name} — ¿lo intentamos?`,
    subjectLapsed: "Tu estantería te echó de menos — ¿echamos un vistazo? 🥃",
    subjectFinal: "¿Sigues ahí? Sin drama — tu sitio sigue guardado",
    subjectOnboarding: "Tu primer dram (30 segundos, lo prometo) — ¿listo?",
    // Plain-text header prefix
    txtBrand: 'THE DRAM JOURNAL',
    txtSignoff: 'Sláinte',
    txtOpenJournal: 'Abrir tu diario',
    txtLogJournal: 'Registrar un dram',
  },
}

// Active strings — set at the start of sendReengagementEmail based on locale.
// Sequential sends (no parallelism) make this safe.
let _s = STRINGS.en
// One-click unsubscribe target for the footer of the e-mail being built.
let _unsubUrl = EMAIL_PREFS_URL

// ── Shared shell ──────────────────────────────────────────────────────────────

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
            <td style="padding:24px 32px 20px;border-bottom:1px solid #F0EDE8;background:#FFFFFF;">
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
            <td style="padding:16px 32px;border-top:1px solid rgba(200,130,42,0.15);background:#FAFAFA;">
              <div style="font-family:'JetBrains Mono',monospace;font-size:9px;letter-spacing:0.06em;
                          color:#999999;text-align:center;">
                <a href="${EMAIL_PREFS_URL}" style="color:#666666;text-decoration:underline;">${_s.footerManage}</a> ·
                <a href="${_unsubUrl}" style="color:#666666;text-decoration:underline;">${_s.footerUnsub || 'Unsubscribe'}</a> ·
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

// ── Email 1: Streak Warning ───────────────────────────────────────────────────
// Loss-aversion framing: "you're about to LOSE your streak"

function streakWarningHtml({ streak, daysLeft, badge }) {
  const urgencyLine = daysLeft === 0
    ? _s.streakUrgency0
    : daysLeft === 1
    ? _s.streakUrgency1
    : _s.streakUrgencyN(daysLeft)

  const dayLabel = daysLeft === 0
    ? _s.streakDayTonight
    : daysLeft === 1
    ? _s.streakDayTomorrow
    : _s.streakDayIn(daysLeft)

  const badgeHint = badge ? `
    <tr>
      <td style="padding:0 32px 20px;">
        <div style="padding:12px 16px;background:rgba(200,130,42,0.06);border-radius:8px;
                    border:1px solid rgba(200,130,42,0.15);">
          <div style="font-family:'JetBrains Mono',monospace;font-size:9px;letter-spacing:0.12em;
                      text-transform:uppercase;color:${AMBER};margin-bottom:4px;">${_s.streakAlsoClose}</div>
          <table cellpadding="0" cellspacing="0" border="0">
            <tr>
              <td valign="top" style="padding-right:8px;">${emailIconImg(badge.icon, APP_URL, { size: 16, alt: badge.name })}</td>
              <td style="font-family:'Inter',Arial,sans-serif;font-size:13px;color:${CREAM};line-height:1.5;">
                ${_s.streakAlsoBody(badge.rem, badge.rem > 1 ? 's' : '')}
                <span style="color:${AMBER_LIGHT};">${escapeHtml(badge.name)}</span>
              </td>
            </tr>
          </table>
        </div>
      </td>
    </tr>` : ''

  return shell(`
    <tr>
      <td style="padding:28px 32px 8px;">
        <div style="font-family:'JetBrains Mono',monospace;font-size:9px;letter-spacing:0.2em;
                    text-transform:uppercase;color:#CC4400;margin-bottom:10px;">
          ${_s.streakTag}
        </div>
        <div style="font-size:20px;line-height:1;margin-bottom:12px;color:#E8A84C;">▲▲▲</div>
        <div style="font-family:'Inter',Arial,sans-serif;font-size:22px;
                    font-weight:600;color:${CREAM};line-height:1.2;margin-bottom:10px;">
          ${_s.streakHeadline(streak, dayLabel)}
        </div>
        <div style="font-family:'Inter',Arial,sans-serif;font-size:13px;color:${PEAT_LIGHT};line-height:1.6;">
          ${_s.streakBody} ${urgencyLine}
        </div>
        <div style="font-family:'JetBrains Mono',monospace;font-size:10px;
                    color:${AMBER_LIGHT};margin-top:10px;letter-spacing:0.06em;">
          ${_s.streakCount(streak)}
        </div>
      </td>
    </tr>
    <tr>
      <td align="center" style="padding:20px 32px 20px;">
        <a href="${withCampaign(appLink('add'), 'reminders')}"
           style="display:inline-block;background:${AMBER};color:${PEAT};
                  font-family:'JetBrains Mono',monospace;font-size:11px;letter-spacing:0.15em;
                  text-transform:uppercase;text-decoration:none;padding:11px 26px;
                  border-radius:7px;font-weight:500;">
          ${_s.streakCta}
        </a>
      </td>
    </tr>
    ${badgeHint}`)
}

function streakWarningText({ streak, daysLeft, badge }) {
  const dayLabel = daysLeft === 0
    ? _s.streakDayTonight
    : daysLeft === 1
    ? _s.streakDayTomorrow
    : _s.streakDayIn(daysLeft)
  const urgency = daysLeft === 0
    ? _s.streakUrgency0
    : daysLeft === 1
    ? _s.streakUrgency1
    : _s.streakUrgencyN(daysLeft)
  const badgeLine = badge
    ? `\n\n${_s.streakAlsoBodyTxt(badge.rem, badge.rem !== 1 ? 's' : '', badge.name)}`
    : ''
  return `${_s.txtBrand} — ${_s.streakTag}

${_s.streakHeadline(streak, dayLabel)}. ${_s.streakBody}
${urgency}${badgeLine}

${_s.txtLogJournal}: ${withCampaign(appLink('add'), 'reminders')}

${_s.txtSignoff}`
}

// ── Email 2: Badge Proximity ──────────────────────────────────────────────────
// Progress + proximity — the user is close to something tangible

function badgeProximityHtml({ badge }) {
  const pct = Math.round(((badge.target - badge.rem) / badge.target) * 100)
  const plural = badge.rem !== 1 ? 's' : ''
  const iconImg = emailIconImg(badge.icon, APP_URL, { size: 40, alt: badge.name })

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
          ${escapeHtml(badge.name)}
        </div>
        <div style="font-family:'Inter',Arial,sans-serif;font-size:13px;color:${PEAT_LIGHT};
                    line-height:1.6;margin-bottom:16px;">
          ${_s.badgeBody(badge.rem, plural)}
        </div>
        <div style="background:#F3F3F3;border-radius:8px;padding:12px 16px;">
          <div style="font-family:'JetBrains Mono',monospace;font-size:9px;letter-spacing:0.12em;
                      text-transform:uppercase;color:${PEAT_LIGHT};margin-bottom:8px;">
            ${_s.badgeProgress}
          </div>
          <div style="background:#E0E0E0;border-radius:4px;height:6px;overflow:hidden;">
            <div style="background:${AMBER};width:${pct}%;height:6px;border-radius:4px;"></div>
          </div>
          <div style="font-family:'JetBrains Mono',monospace;font-size:10px;
                      color:${AMBER_LIGHT};margin-top:6px;">
            ${badge.target - badge.rem} / ${badge.target}
          </div>
        </div>
      </td>
    </tr>
    <tr>
      <td align="center" style="padding:20px 32px 28px;">
        <a href="${withCampaign(appLink('stats'), 'reminders')}"
           style="display:inline-block;background:${AMBER};color:${PEAT};
                  font-family:'JetBrains Mono',monospace;font-size:11px;letter-spacing:0.15em;
                  text-transform:uppercase;text-decoration:none;padding:11px 26px;
                  border-radius:7px;font-weight:500;">
          ${_s.badgeCta}
        </a>
      </td>
    </tr>`)
}

function badgeProximityText({ badge }) {
  const plural = badge.rem !== 1 ? 's' : ''
  const glyph = emailIcon(badge.icon, '🏆')
  return `${_s.txtBrand} — ${_s.badgeTag}

${glyph} ${badge.name}

${_s.badgeBodyTxt(badge.rem, plural)}
${_s.badgeProgress}: ${badge.target - badge.rem} / ${badge.target}

${_s.txtOpenJournal}: ${withCampaign(appLink('stats'), 'reminders')}

${_s.txtSignoff}`
}

// ── Email 3: Lapsed digest ────────────────────────────────────────────────────
// Social proof + stats recap for users gone 15–30 days

function lapsedHtml({ friendActivity, stats, daysSince }) {
  const daysText = daysSince >= 20
    ? `${Math.round(daysSince)} days`
    : _s.lapsedDaysCouple

  const statCells = [
    { icon: 'glass-water', value: stats.total,     label: _s.lapsedWhiskyLabel(stats.total) },
    { icon: 'globe', value: stats.countries, label: _s.lapsedCountryLabel(stats.countries) },
  ].map(s => `
    <td style="text-align:center;padding:10px 16px;">
      <div style="width:20px;height:20px;margin:0 auto 4px;">${emailIconImg(s.icon, APP_URL, { size: 20, alt: s.label })}</div>
      <div style="font-family:'JetBrains Mono',monospace;font-size:20px;font-weight:500;
                  color:${CREAM};margin:4px 0 2px;">${s.value}</div>
      <div style="font-family:'Inter',Arial,sans-serif;font-size:11px;color:${PEAT_LIGHT};">${s.label}</div>
    </td>`).join('')

  const actRows = friendActivity && friendActivity.length > 0
    ? friendActivity.slice(0, 6).map(a => {
        const detail = a.type === 'rating'
          ? `${escapeHtml(a.whisky_name)}${a.whisky_distillery ? ' · ' + escapeHtml(a.whisky_distillery) : ''} — ${escapeHtml(a.rating)}/5`
          : `${escapeHtml(a.whisky_name)}${a.whisky_distillery ? ' · ' + escapeHtml(a.whisky_distillery) : ''}`
        return `
        <tr>
          <td style="padding:7px 0;border-bottom:1px solid rgba(200,130,42,0.08);">
            <div style="font-family:'Inter',Arial,sans-serif;font-size:12px;
                        color:${CREAM};line-height:1.5;">
              ${detail}
            </div>
          </td>
        </tr>`
      }).join('')
    : `<tr><td style="padding:12px 0;">
         <div style="font-family:'Inter',Arial,sans-serif;font-size:12px;color:${PEAT_LIGHT};line-height:1.6;">
           ${_s.lapsedNoFriends}
         </div>
       </td></tr>`

  return shell(`
    <tr>
      <td style="padding:28px 32px 12px;">
        <div style="font-family:'JetBrains Mono',monospace;font-size:9px;letter-spacing:0.2em;
                    text-transform:uppercase;color:${AMBER};margin-bottom:10px;">
          ${_s.lapsedTag}
        </div>
        <div style="font-family:'Inter',Arial,sans-serif;font-size:19px;
                    font-weight:400;color:${CREAM};line-height:1.3;margin-bottom:8px;">
          ${_s.lapsedHeadline(daysText)}
        </div>
        <div style="font-family:'Inter',Arial,sans-serif;font-size:13px;color:${PEAT_LIGHT};line-height:1.6;">
          ${_s.lapsedBody}
        </div>
      </td>
    </tr>
    <tr>
      <td style="padding:0 32px 16px;">
        <table cellpadding="0" cellspacing="0" border="0">
          <tr>${statCells}</tr>
        </table>
      </td>
    </tr>
    <tr>
      <td style="padding:0 32px 8px;">
        <div style="border-top:1px solid rgba(200,130,42,0.15);margin-bottom:14px;"></div>
        <div style="font-family:'JetBrains Mono',monospace;font-size:9px;letter-spacing:0.2em;
                    text-transform:uppercase;color:${AMBER};margin-bottom:8px;">
          ${_s.lapsedFriendsTag}
        </div>
        <table cellpadding="0" cellspacing="0" border="0" width="100%">
          ${actRows}
        </table>
      </td>
    </tr>
    <tr>
      <td align="center" style="padding:20px 32px 28px;">
        <a href="${withCampaign(appLink('feed'), 'reminders')}"
           style="display:inline-block;background:${AMBER};color:${PEAT};
                  font-family:'JetBrains Mono',monospace;font-size:11px;letter-spacing:0.15em;
                  text-transform:uppercase;text-decoration:none;padding:11px 26px;
                  border-radius:7px;font-weight:500;">
          ${_s.lapsedCta}
        </a>
      </td>
    </tr>`)
}

function lapsedText({ friendActivity, stats, daysSince }) {
  const daysText = daysSince >= 20 ? `${Math.round(daysSince)} days` : _s.lapsedDaysCouple
  const friendLines = friendActivity && friendActivity.length > 0
    ? '\n\n' + _s.lapsedFriendsHdr + '\n' + friendActivity.slice(0, 6).map(a =>
        `  • ${a.whisky_name}${a.whisky_distillery ? ' (' + a.whisky_distillery + ')' : ''}${a.type === 'rating' ? ' — ' + a.rating + '/5' : ''}`
      ).join('\n')
    : '\n\n' + _s.lapsedNoFriendsTxt
  return `${_s.txtBrand} — ${_s.lapsedTag}

${_s.lapsedHeadline(daysText)}.

${_s.lapsedYourJournal}
  ${stats.total} ${_s.lapsedWhiskyLabel(stats.total)}
  ${stats.countries} ${_s.lapsedCountryLabel(stats.countries)}
${friendLines}

${_s.txtOpenJournal}: ${withCampaign(appLink('feed'), 'reminders')}

${_s.txtSignoff}`
}

// ── Email 4: Final nudge ──────────────────────────────────────────────────────
// Soft, no-pressure re-engagement for users gone 30+ days

function finalNudgeHtml({ stats }) {
  const statCells = [
    { icon: 'glass-water', value: stats.total,     label: _s.lapsedWhiskyLabel(stats.total) },
    { icon: 'globe', value: stats.countries, label: _s.lapsedCountryLabel(stats.countries) },
  ].map(s => `
    <td style="text-align:center;padding:10px 16px;">
      <div style="width:20px;height:20px;margin:0 auto 4px;">${emailIconImg(s.icon, APP_URL, { size: 20, alt: s.label })}</div>
      <div style="font-family:'JetBrains Mono',monospace;font-size:20px;font-weight:500;
                  color:${CREAM};margin:4px 0 2px;">${s.value}</div>
      <div style="font-family:'Inter',Arial,sans-serif;font-size:11px;color:${PEAT_LIGHT};">${s.label}</div>
    </td>`).join('')

  return shell(`
    <tr>
      <td style="padding:28px 32px 8px;">
        <div style="font-family:'JetBrains Mono',monospace;font-size:9px;letter-spacing:0.2em;
                    text-transform:uppercase;color:${AMBER};margin-bottom:10px;">
          ${_s.finalTag}
        </div>
        <div style="font-family:'Inter',Arial,sans-serif;font-size:19px;
                    font-weight:400;color:${CREAM};line-height:1.3;margin-bottom:12px;">
          ${_s.finalHeadline}
        </div>
        <div style="font-family:'Inter',Arial,sans-serif;font-size:13px;color:${PEAT_LIGHT};
                    line-height:1.6;margin-bottom:18px;">
          ${_s.finalBody}
        </div>
        <table cellpadding="0" cellspacing="0" border="0">
          <tr>${statCells}</tr>
        </table>
      </td>
    </tr>
    <tr>
      <td align="center" style="padding:20px 32px 28px;">
        <a href="${withCampaign(appLink(), 'reminders')}"
           style="display:inline-block;background:${AMBER};color:${PEAT};
                  font-family:'JetBrains Mono',monospace;font-size:11px;letter-spacing:0.15em;
                  text-transform:uppercase;text-decoration:none;padding:11px 26px;
                  border-radius:7px;font-weight:500;">
          ${_s.finalCta}
        </a>
      </td>
    </tr>`)
}

function finalNudgeText({ stats }) {
  return `${_s.txtBrand} — ${_s.finalTxtHdr}

${_s.finalTxtBody}

  ${stats.total} ${_s.lapsedWhiskyLabel(stats.total)}
  ${stats.countries} ${_s.lapsedCountryLabel(stats.countries)}

${_s.txtOpenJournal}: ${withCampaign(appLink(), 'reminders')}

${_s.txtSignoff}`
}

// ── Email 5: Onboarding nudge ─────────────────────────────────────────────────
// For users who signed up but never logged a single whisky

function onboardingHtml(stage = 0) {
  const _h = stage === 2 ? _s.onboarding3Headline : stage === 1 ? _s.onboarding2Headline : _s.onboardingHeadline
  const _b = stage === 2 ? _s.onboarding3Body : stage === 1 ? _s.onboarding2Body : _s.onboardingBody
  return shell(`
    <tr>
      <td style="padding:28px 32px 8px;">
        <div style="font-family:'JetBrains Mono',monospace;font-size:9px;letter-spacing:0.2em;
                    text-transform:uppercase;color:${AMBER};margin-bottom:10px;">
          ${_s.onboardingTag}
        </div>
        <div class="email-brand-icon" style="font-size:20px;margin-bottom:12px;color:#C8822A;">◆</div>
        <div style="font-family:'Inter',Arial,sans-serif;font-size:22px;
                    font-weight:600;color:${CREAM};line-height:1.2;margin-bottom:10px;">
          ${_h}
        </div>
        <div style="font-family:'Inter',Arial,sans-serif;font-size:13px;color:${PEAT_LIGHT};
                    line-height:1.6;margin-bottom:16px;">
          ${_b}
        </div>
        <div style="padding:12px 16px;background:rgba(200,130,42,0.06);border-radius:8px;
                    border:1px solid rgba(200,130,42,0.15);">
          <div style="font-family:'JetBrains Mono',monospace;font-size:9px;letter-spacing:0.12em;
                      text-transform:uppercase;color:${AMBER};margin-bottom:4px;">${_s.onboardingBadgeTag}</div>
          <div style="font-family:'Inter',Arial,sans-serif;font-size:13px;color:${CREAM};line-height:1.5;">
            ${_s.onboardingBadgeBody} <span style="color:${AMBER_LIGHT};">${_s.onboardingBadgeName}</span>
          </div>
        </div>
      </td>
    </tr>
    <tr>
      <td align="center" style="padding:20px 32px 28px;">
        <a href="${withCampaign(appLink('add'), 'reminders')}"
           style="display:inline-block;background:${AMBER};color:${PEAT};
                  font-family:'JetBrains Mono',monospace;font-size:11px;letter-spacing:0.15em;
                  text-transform:uppercase;text-decoration:none;padding:11px 26px;
                  border-radius:7px;font-weight:500;">
          ${_s.onboardingCta}
        </a>
      </td>
    </tr>`)
}

function onboardingText(stage = 0) {
  const _h = stage === 2 ? _s.onboarding3Headline : stage === 1 ? _s.onboarding2Headline : _s.onboardingHeadline
  const _b = stage === 2 ? _s.onboarding3Body : stage === 1 ? _s.onboarding2Body : _s.onboardingBody
  return `${_s.txtBrand} — ${_h}

${_b}

${_s.onboardingTxtBadge}

${_s.txtOpenJournal}: ${withCampaign(appLink('add'), 'reminders')}

${_s.txtSignoff}`
}

// ── Send via Resend ───────────────────────────────────────────────────────────

/**
 * Sends a re-engagement email via Resend.
 *
 * @param {string} toEmail
 * @param {'streak_warning'|'badge_proximity'|'lapsed'|'final'|'onboarding'} type
 * @param {Object} payload
 *   streak_warning:  { streak, daysLeft, badge? }
 *   badge_proximity: { badge: { icon, name, rem, target } }
 *   lapsed:          { friendActivity, stats, daysSince }
 *   final:           { stats }
 *   onboarding:      {} (no payload needed)
 * @param {string} [locale='en']  — 'en' or 'es'
 */
export async function sendReengagementEmail(toEmail, type, payload, locale = 'en') {
  if (!RESEND_API_KEY) throw new Error('RESEND_API_KEY env var is not set')

  _s = STRINGS[locale] ?? STRINGS.en
  _unsubUrl = unsubscribeUrl(toEmail, 'reminders')

  const { streak = 0, daysLeft = 3, badge = null,
          friendActivity = [], stats = {}, daysSince = 0 } = payload

  let subject, html, text

  if (type === 'streak_warning') {
    const dayLabel = daysLeft === 0
      ? _s.streakDayTonight
      : daysLeft === 1
      ? _s.streakDayTomorrow
      : _s.streakDayIn(daysLeft)
    subject = _s.subjectStreak(streak, dayLabel)
    html    = streakWarningHtml({ streak, daysLeft, badge })
    text    = streakWarningText({ streak, daysLeft, badge })

  } else if (type === 'badge_proximity') {
    const plural = badge.rem !== 1 ? 's' : ''
    subject = _s.subjectBadge(emailIcon(badge.icon, '🏆'), badge.rem, plural, badge.name)
    html    = badgeProximityHtml({ badge })
    text    = badgeProximityText({ badge })

  } else if (type === 'lapsed') {
    subject = _s.subjectLapsed
    html    = lapsedHtml({ friendActivity, stats, daysSince })
    text    = lapsedText({ friendActivity, stats, daysSince })

  } else if (type === 'final') {
    subject = _s.subjectFinal
    html    = finalNudgeHtml({ stats })
    text    = finalNudgeText({ stats })

  } else if (type === 'onboarding') {
    const stage = Math.min(2, Math.max(0, payload.stage ?? 0))
    subject = stage === 1 ? _s.subjectOnboarding2 ?? _s.subjectOnboarding : stage === 2 ? _s.subjectOnboarding3 ?? _s.subjectOnboarding : _s.subjectOnboarding
    html    = onboardingHtml(stage)
    text    = onboardingText(stage)

  } else {
    throw new Error(`Unknown re-engagement email type: ${type}`)
  }

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${RESEND_API_KEY}`,
    },
    body: JSON.stringify({ from: EMAIL_FROM, to: [toEmail], subject, html, text, headers: unsubscribeHeaders(toEmail, 'reminders'), tags: [{ name: 'kind', value: 'reminders' }] }),
  })

  const data = await res.json()

  if (!res.ok) {
    throw new Error(`Resend API error ${res.status}: ${data.message || JSON.stringify(data)}`)
  }

  return data
}
