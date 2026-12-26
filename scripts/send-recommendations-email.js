/**
 * send-recommendations-email.js
 *
 * Sends a branded HTML "Weekly Update" email combining:
 *   - Personalised whisky recommendations (from Gemini)
 *   - Activity digest from followed users (new journal entries, dram logs & ratings)
 *
 * Required environment variables:
 *   RESEND_API_KEY — your Resend API key
 *   EMAIL_FROM     — sender address e.g. "Dram Journal <hello@yourdomain.com>"
 */

import { escapeHtml, safeImageUrl, photoHostsFromEnv } from './lib/html.js'
import { unsubscribeHeaders, unsubscribeUrl, withCampaign } from './lib/email-prefs.js'
import { appLink, EMAIL_PREFS_URL } from './lib/email-prefs.js'

const RESEND_API_KEY = process.env.RESEND_API_KEY
const EMAIL_FROM     = process.env.EMAIL_FROM || 'The Dram Journal <hello@dramjournal.online>'

const TYPE_LABELS = {
  scotch: 'Scotch', irish: 'Irish', bourbon: 'Bourbon',
  japanese: 'Japanese', other: 'Other',
}

const ATTR_LABELS = {
  dulzor:    'Sweetness',
  ahumado:   'Smokiness',
  cuerpo:    'Body',
  frutado:   'Fruitiness',
  especiado: 'Spiciness',
}

const ATTRS = ['dulzor', 'ahumado', 'cuerpo', 'frutado', 'especiado']

// ── Strings (i18n) ────────────────────────────────────────────────────────────

const STRINGS = {
  en: {
    attrLabels: { dulzor: 'Sweetness', ahumado: 'Smokiness', cuerpo: 'Body', frutado: 'Fruitiness', especiado: 'Spiciness' },
    companion:        'Your personal whisky companion',
    weeklyTag:        '✦ Weekly Update',
    weeklyHeadline: "Three bottles. One tempted palate. Sound like a plan?",
    weeklyBody: "We raided your journal’s greatest hits and matched you with three bottles worth chasing. Save one, ignore three — no judgement. And below: what your friends have been pouring.",
    picksTag: "✦ Your three this week",
    twinsTag: "✦ Taste twins this week",
    twinsHeadline: "Published palates you’ll click with",
    twinsBody: "Drinkers whose bottles line up with yours — preview their palate before you follow.",
    twinsOppositeSub: "Disagreement can be delicious — these palates will push your recommendations somewhere new.",
    twinsCta: "Meet your Taste Twins →",
    twinKind: { twin: 'Taste Twin', kindred: 'Kindred palate', explorer: 'Worth exploring', opposite: 'Opposite palate' },
    twinLoved: (names) => `You both loved ${names}`,
    twinAgree: (n) => `You agree on ${n} shared bottles`,
    twinWishlist: (n) => `${n === 1 ? '1 bottle' : `${n} bottles`} on both wishlists`,
    txtTwinsHdr: 'TASTE TWINS THIS WEEK',
    txtTwinsIntro: 'Drinkers whose palates line up with yours:',
    txtTwinsCta: 'Meet them in the app',
    twinsOptInTag: "✦ Your Taste Twins are waiting",
    twinsOptInHeadline: "You’ve got a palate worth matching",
    twinsOptInBody: "You’ve rated enough drams to find drinkers who love the same bottles. Turn on palate discovery to see them — matches only ever see aggregates, never your notes, photos or email.",
    twinsOptInCta: "Turn on palate discovery →",
    txtTwinsOptInHdr: 'YOUR TASTE TWINS ARE WAITING',
    txtTwinsOptInCta: 'Turn on palate discovery',
    friendsTag:       '✦ Friends this week',
    friendsHeadline: "What have your friends been pouring?",
    friendsBody: "Fresh notes from the people you follow. Anything here that makes you thirsty?",
    noFriends: "Quiet week on your friends’ shelves — all the more reason to be the interesting one. 😉",
    openJournalCta: "Peek at my picks →",
    generatedOn:      (dateStr) => `Generated on ${dateStr}`,
    footerSub: "Every Monday, ish. Worth opening with coffee.",
    footerPrefs:      'Manage email preferences',
    footerUnsub:      'Unsubscribe',
    rated:            'Rated',
    addedToJournal:   'Added to journal',
    loggedAnotherDram:'Logged another dram',
    subject: "Found you three drams — fancy a peek? 🥃",
    subjectNamed: (name, n) => n > 0 ? `${name} + ${n} friend finds — curious?` : `${name} is calling your name — curious?`,
    txtHeader:        'THE DRAM JOURNAL — WEEKLY UPDATE',
    txtPicksHdr:      'YOUR PICKS THIS WEEK',
    txtPicksIntro: "Three bottles matched to your journal. Tempted by at least one? Open your wishlist picks in the app:",
    txtFriendsHdr:    'FRIENDS THIS WEEK',
    txtRated:         'Rated',
    txtAdded:         'Added to journal',
    txtLoggedDram:    'Logged another dram',
    txtGeneratedOn:   (dateStr) => `Generated on ${dateStr}`,
    txtOpen:          `Open your journal at ${withCampaign(appLink('wishlist'), 'weekly')}\n\nManage email preferences: ${EMAIL_PREFS_URL}`,
    txtSignoff:       'Sláinte',
  },
  es: {
    attrLabels: { dulzor: 'Dulzura', ahumado: 'Ahumado', cuerpo: 'Cuerpo', frutado: 'Frutado', especiado: 'Especiado' },
    companion:        'Tu compañero personal de whisky',
    weeklyTag:        '✦ Actualización Semanal',
    weeklyHeadline: "Tres botellas. Un paladar tentado. ¿Planazo?",
    weeklyBody: "Hemos revisado los éxitos de tu diario y te hemos emparejado con tres botellas que merecen la caza. Guarda una, ignora tres — sin juzgar. Y abajo: lo que se han servido tus amigos.",
    picksTag: "✦ Tus tres de esta semana",
    twinsTag: "✦ Gemelos de paladar esta semana",
    twinsHeadline: "Paladares publicados con los que congeniarás",
    twinsBody: "Bebedores cuyas botellas coinciden con las tuyas — explora su paladar antes de seguirles.",
    twinsOppositeSub: "El desacuerdo puede ser delicioso — estos paladares empujarán tus recomendaciones a lugares nuevos.",
    twinsCta: "Conoce a tus gemelos de paladar →",
    twinKind: { twin: 'Gemelo de paladar', kindred: 'Paladar afín', explorer: 'Por descubrir', opposite: 'Paladar opuesto' },
    twinLoved: (names) => `A ambos os encantó ${names}`,
    twinAgree: (n) => `Coincidís en ${n} botellas compartidas`,
    twinWishlist: (n) => `${n === 1 ? '1 botella' : `${n} botellas`} en ambas listas de deseos`,
    txtTwinsHdr: 'GEMELOS DE PALADAR ESTA SEMANA',
    txtTwinsIntro: 'Bebedores cuyo paladar coincide con el tuyo:',
    txtTwinsCta: 'Conoce a tus gemelos en la app',
    twinsOptInTag: "✦ Tus gemelos de paladar te esperan",
    twinsOptInHeadline: "Tienes un paladar que merece coincidencias",
    twinsOptInBody: "Has valorado suficientes drams para encontrar a quienes aman las mismas botellas. Activa el descubrimiento por paladar para verlos — las coincidencias solo ven datos agregados, nunca tus notas, fotos ni email.",
    twinsOptInCta: "Activar descubrimiento por paladar →",
    txtTwinsOptInHdr: 'TUS GEMELOS DE PALADAR TE ESPERAN',
    txtTwinsOptInCta: 'Activar descubrimiento por paladar',
    friendsTag:       '✦ Amigos esta semana',
    friendsHeadline: "¿Qué se han servido tus amigos?",
    friendsBody: "Notas frescas de a quienes sigues. ¿Algo que te abra el apetito?",
    noFriends: "Semana tranquila en las estanterías de tus amigos — más motivo para ser tú quien sorprenda. 😉",
    openJournalCta: "Ver mis selecciones →",
    generatedOn:      (dateStr) => `Generado el ${dateStr}`,
    footerSub: "Cada lunes, más o menos. Ideal con un café.",
    footerPrefs:      'Gestionar preferencias de correo',
    footerUnsub:      'Cancelar suscripción',
    rated:            'Valoró',
    addedToJournal:   'Añadió al diario',
    loggedAnotherDram:'Registró otro dram',
    subject: "Te encontramos tres drams — ¿te apetece espiar? 🥃",
    subjectNamed: (name, n) => n > 0 ? `${name} + ${n} de tus amigos — ¿curiosidad?` : `${name} te está llamando — ¿curiosidad?`,
    txtHeader:        'THE DRAM JOURNAL — ACTUALIZACIÓN SEMANAL',
    txtPicksHdr:      'TUS SELECCIONES ESTA SEMANA',
    txtPicksIntro: "Tres botellas emparejadas con tu diario. ¿Te tienta al menos una? Ábrelas en la app:",
    txtFriendsHdr:    'AMIGOS ESTA SEMANA',
    txtRated:         'Valoró',
    txtAdded:         'Añadió al diario',
    txtLoggedDram:    'Registró otro dram',
    txtGeneratedOn:   (dateStr) => `Generado el ${dateStr}`,
    txtOpen:          `Abre tu diario en ${withCampaign(appLink('wishlist'), 'weekly')}\n\nGestionar preferencias de correo: ${EMAIL_PREFS_URL}`,
    txtSignoff:       'Sláinte',
  },
}

// Active strings — set at the start of sendWeeklyEmail based on locale.
let _s = STRINGS.en
// One-click unsubscribe target for the footer of the e-mail being built.
let _unsubUrl = EMAIL_PREFS_URL

// Colour palette
const AMBER       = '#A8620A'
const AMBER_LIGHT = '#C07820'
const PEAT        = '#F8F4EE'
const PEAT_MID    = '#EDE5D8'
const PEAT_LIGHT  = '#8A7060'
const CREAM       = '#2C1F10'
const CREAM_DARK  = '#4A3525'
const BORDER      = 'rgba(200,130,42,0.35)'

// ─── Helpers ──────────────────────────────────────────────────────────────────

function barRow(label, value) {
  const pct = (value || 0) * 20
  return `
    <tr>
      <td style="font-family:'JetBrains Mono',monospace;font-size:10px;letter-spacing:0.08em;
                 color:${PEAT_LIGHT};text-transform:uppercase;padding:3px 8px 3px 0;
                 white-space:nowrap;width:70px;">${label}</td>
      <td style="padding:3px 8px 3px 0;">
        <table cellpadding="0" cellspacing="0" border="0" width="100%">
          <tr>
            <td style="background:rgba(250,245,236,0.10);border-radius:4px;height:5px;
                       overflow:hidden;min-width:80px;">
              <div style="background:${AMBER_LIGHT};width:${pct}%;height:5px;
                          border-radius:4px;"></div>
            </td>
          </tr>
        </table>
      </td>
      <td style="font-family:'JetBrains Mono',monospace;font-size:10px;color:${AMBER_LIGHT};
                 padding:3px 0;white-space:nowrap;width:16px;text-align:right;">
        ${value || 0}
      </td>
    </tr>`
}

function eventTypePriority(type) {
  switch (type) {
    case 'rating':       return 3
    case 'journal_add':  return 2
    case 'dram_logged':  return 2
    case 'entry':        return 2
    case 'wishlist_add': return 1
    default:             return 0
  }
}

function eventKey(event) {
  return [
    event.id || '',
    event.user_id || '',
    event.whisky_id || '',
    (event.whisky_name || '').trim().toLowerCase(),
    (event.whisky_distillery || event.distillery || '').trim().toLowerCase(),
  ].join('|')
}

function collapseActivityEvents(events) {
  const merged = new Map()

  for (const event of events || []) {
    const key = eventKey(event)
    if (!merged.has(key)) {
      merged.set(key, { ...event })
      continue
    }

    const existing = merged.get(key)
    const existingDate = new Date(existing.created_at || 0).getTime()
    const eventDate = new Date(event.created_at || 0).getTime()
    const incomingIsNewer = eventDate > existingDate

    if (incomingIsNewer) {
      existing.created_at = event.created_at
    }

    if (eventTypePriority(event.type) > eventTypePriority(existing.type)) {
      existing.type = event.type
    }

    if (!existing.rating && event.rating) existing.rating = event.rating
    if (!existing.notes && event.notes) existing.notes = event.notes
    if (!existing.photo_url && event.photo_url) existing.photo_url = event.photo_url
    if (!existing.whisky_id && event.whisky_id) existing.whisky_id = event.whisky_id
    if (!existing.whisky_distillery && event.whisky_distillery) existing.whisky_distillery = event.whisky_distillery
    if (!existing.distillery && event.distillery) existing.distillery = event.distillery

    for (const attr of ['dulzor', 'ahumado', 'cuerpo', 'frutado', 'especiado']) {
      if (existing[attr] == null && event[attr] != null) existing[attr] = event[attr]
    }
  }

  return [...merged.values()].sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
}

// ─── Recommendation card ──────────────────────────────────────────────────────

function recCard(rec) {
  const typeLabel = TYPE_LABELS[rec.type] || rec.type || ''
  const bars = ATTRS.map(a => barRow(_s.attrLabels[a], rec[a])).join('')

  return `
  <table cellpadding="0" cellspacing="0" border="0" width="100%"
         style="background:rgba(200,130,42,0.08);border:1px solid ${BORDER};
                border-radius:12px;margin-bottom:16px;overflow:hidden;">
    <tr>
      <td style="padding:18px 20px;">
        <div style="font-family:'JetBrains Mono',monospace;font-size:9px;letter-spacing:0.18em;
                    text-transform:uppercase;color:${AMBER};margin-bottom:6px;">
          ${typeLabel}
        </div>
        <div style="font-family:'Inter',Arial,sans-serif;font-size:11px;
                    color:${PEAT_LIGHT};margin-bottom:2px;">
          ${escapeHtml(rec.distillery)}
        </div>
        <div style="font-family:'Inter',Arial,sans-serif;font-size:18px;font-weight:400;
                    color:${CREAM};line-height:1.2;margin-bottom:4px;">
          ${escapeHtml(rec.name)}
        </div>
        <div style="margin-bottom:14px;">
          ${rec.age   ? `<span style="font-family:'JetBrains Mono',monospace;font-size:10px;color:${CREAM_DARK};">${escapeHtml(rec.age)}</span>` : ''}
          ${rec.age && rec.price ? `<span style="color:${PEAT_LIGHT};margin:0 6px;">·</span>` : ''}
          ${rec.price ? `<span style="font-family:'JetBrains Mono',monospace;font-size:10px;color:${AMBER_LIGHT};">${escapeHtml(rec.price)}</span>` : ''}
        </div>
        <table cellpadding="0" cellspacing="0" border="0" width="100%"
               style="margin-bottom:14px;">
          ${bars}
        </table>
        ${rec.reason ? `
        <div style="font-family:'Inter',Arial,sans-serif;font-size:12px;
                    color:${PEAT_LIGHT};line-height:1.55;border-top:1px solid rgba(200,130,42,0.2);
                    padding-top:12px;">
          ${escapeHtml(rec.reason)}
        </div>` : ''}
      </td>
    </tr>
  </table>`
}

// ─── Activity rendering (grouped by user → type) ─────────────────────────────

/**
 * Groups a flat activity array first by user_id, then by type ('rating'|'entry').
 * Returns an array of user-groups, each containing type-sub-groups:
 *   [ { userId, authorName, groups: [ { type, icon, label, events: [...] } ] } ]
 */
function groupActivity(events, authorEmailMap) {
  const collapsedEvents = collapseActivityEvents(events)
  const userOrder = []
  const byUser = {}

  for (const event of collapsedEvents) {
    if (!byUser[event.user_id]) {
      const email = authorEmailMap[event.user_id] || 'a friend'
      byUser[event.user_id] = {
        userId: event.user_id,
        authorName: email.split('@')[0],
        byType: {},
      }
      userOrder.push(event.user_id)
    }
    const u = byUser[event.user_id]
    if (!u.byType[event.type]) u.byType[event.type] = []
    u.byType[event.type].push(event)
  }

  return userOrder.map(uid => {
    const u = byUser[uid]
    const typeOrder = ['rating', 'dram_logged', 'entry', 'wishlist_add'].filter(t => u.byType[t])
    const groups = typeOrder.map(type => ({
      type,
      icon:   type === 'rating' ? 'star' : 'glass-water',
      label:  type === 'rating'
        ? _s.rated
        : type === 'dram_logged'
          ? _s.loggedAnotherDram
        : type === 'wishlist_add'
          ? _s.addedToJournal
          : _s.addedToJournal,
      events: u.byType[type],
    }))
    return { userId: uid, authorName: u.authorName, groups }
  })
}

const FLAVOR_TAGS = [
  { key: 'ahumado',   threshold: 3, en: 'Smoky',     es: 'Ahumado'   },
  { key: 'dulzor',    threshold: 3, en: 'Sweet',      es: 'Dulce'     },
  { key: 'frutado',   threshold: 3, en: 'Fruity',     es: 'Frutado'   },
  { key: 'especiado', threshold: 3, en: 'Spiced',     es: 'Especiado' },
  { key: 'cuerpo',    threshold: 4, en: 'Full Body',  es: 'Cuerpo'    },
]

function flavorTagsHtml(event, locale = 'en') {
  const tags = FLAVOR_TAGS
    .filter(f => event[f.key] != null && event[f.key] >= f.threshold)
    .map(f => locale === 'es' ? f.es : f.en)
    .slice(0, 4)
  if (!tags.length) return ''
  const pills = tags.map(tag =>
    `<span style="display:inline-block;font-family:'JetBrains Mono',monospace;font-size:9px;
                  letter-spacing:0.06em;color:${AMBER};background:rgba(200,130,42,0.1);
                  border:0.5px solid rgba(200,130,42,0.3);border-radius:20px;
                  padding:2px 7px;margin-right:4px;">${escapeHtml(tag)}</span>`
  ).join('')
  return `<div style="margin-top:8px;">${pills}</div>`
}

function activityCard(event, locale = 'en') {
  const dateStr = new Date(event.created_at).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short',
  })

  const quote = event.notes || event.palate || event.nose || ''
  const quoteHtml = quote
    ? `<div style="font-family:'Inter',Arial,sans-serif;font-size:11px;color:${PEAT_LIGHT};
                   line-height:1.55;border-left:2px solid rgba(200,130,42,0.35);
                   padding-left:10px;margin:6px 0;">"${escapeHtml(quote)}"</div>`
    : ''

  const ratingHtml = event.rating
    ? `<span style="font-family:'JetBrains Mono',monospace;font-size:11px;font-weight:600;
                    color:${AMBER_LIGHT};">&#9733; ${escapeHtml(event.rating)}.0</span>`
    : ''

  const photoSrc = safeImageUrl(event.photo_url, photoHostsFromEnv())
  const imgHtml = photoSrc
    ? `<td width="80" style="padding:0;vertical-align:top;">
         <img src="${photoSrc}" alt="${escapeHtml(event.whisky_name)}"
              width="80" height="110"
              style="width:80px;height:110px;object-fit:cover;display:block;
                     border-radius:8px 0 0 8px;" />
       </td>`
    : `<td width="16" style="padding:0;background:rgba(200,130,42,0.06);
                              border-radius:8px 0 0 8px;vertical-align:top;"></td>`

  return `
  <table cellpadding="0" cellspacing="0" border="0" width="100%"
         style="margin-bottom:10px;border-radius:8px;overflow:hidden;
                border:1px solid rgba(200,130,42,0.18);
                background:rgba(200,130,42,0.04);">
    <tr>
      ${imgHtml}
      <td style="padding:12px 14px;vertical-align:top;">
        <table cellpadding="0" cellspacing="0" border="0" width="100%">
          <tr>
            <td>
              <div style="font-family:'Inter',Arial,sans-serif;font-size:13px;font-weight:600;
                          color:${AMBER};line-height:1.2;margin-bottom:2px;">
                ${escapeHtml(event.whisky_name)}
              </div>
              ${event.distillery ? `<div style="font-family:'Inter',Arial,sans-serif;font-size:10px;
                          font-style:italic;color:${PEAT_LIGHT};margin-bottom:6px;">
                ${escapeHtml(event.distillery)}</div>` : ''}
            </td>
            <td align="right" valign="top" style="white-space:nowrap;padding-left:8px;">
              <div style="font-family:'JetBrains Mono',monospace;font-size:9px;
                          color:${PEAT_LIGHT};">${dateStr}</div>
              ${ratingHtml ? `<div style="margin-top:2px;">${ratingHtml}</div>` : ''}
            </td>
          </tr>
        </table>
        ${quoteHtml}
        ${flavorTagsHtml(event, locale)}
      </td>
    </tr>
  </table>`
}

function activityUserBlock(userGroup, locale = 'en') {
  const allEvents = userGroup.groups.flatMap(g => g.events)
  const cards = allEvents.map(e => activityCard(e, locale)).join('')

  return `
  <tr>
    <td style="padding:14px 0 4px;">
      <div style="font-family:'JetBrains Mono',monospace;font-size:11px;font-weight:500;
                  color:${AMBER_LIGHT};margin-bottom:8px;padding-bottom:4px;
                  border-bottom:1px solid rgba(200,130,42,0.18);">
        ${escapeHtml(userGroup.authorName)}
      </div>
      ${cards}
    </td>
  </tr>`
}

// ─── Taste twins section ──────────────────────────────────────────────────────

function twinReason(match) {
  const loved = (match.shared_loved_names || []).slice(0, 2)
  if (loved.length) return _s.twinLoved(loved.join(' and '))
  if (match.common_rated_count >= 1) return _s.twinAgree(match.common_rated_count)
  return ''
}

function twinsSectionHtml(tasteMatches) {
  if (!tasteMatches?.length) return ''
  const hasOpposite = tasteMatches.some((m) => m.kind === 'opposite')
  const rows = tasteMatches.slice(0, 3).map(m => {
    const reason = twinReason(m)
    const wish = m.shared_wishlist_count > 0 ? ` · ${_s.twinWishlist(m.shared_wishlist_count)}` : ''
    return `<tr>
      <td style="padding:10px 0;border-bottom:1px solid rgba(200,130,42,0.15);">
        <div style="font-family:'Inter',Arial,sans-serif;font-size:13px;font-weight:600;color:${CREAM};">
          ${escapeHtml(m.display_name || 'A fellow drinker')}
          <span style="font-family:'JetBrains Mono',monospace;font-size:9px;letter-spacing:0.08em;
                       text-transform:uppercase;color:${AMBER};margin-left:6px;">${escapeHtml(_s.twinKind[m.kind] || _s.twinKind.explorer)}</span>
        </div>
        ${reason || wish ? `<div style="font-family:'Inter',Arial,sans-serif;font-size:12px;color:${PEAT_LIGHT};line-height:1.5;margin-top:3px;">${escapeHtml(reason)}${escapeHtml(wish)}</div>` : ''}
      </td>
    </tr>`
  }).join('')
  return `
          <tr>
            <td style="padding:8px 32px 0;">
              <div style="border-top:1px solid rgba(200,130,42,0.2);"></div>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 32px 8px;">
              <div style="font-family:'JetBrains Mono',monospace;font-size:9px;letter-spacing:0.2em;
                          text-transform:uppercase;color:${AMBER};margin-bottom:8px;">${_s.twinsTag}</div>
              <div style="font-family:'Inter',Arial,sans-serif;font-size:17px;font-weight:400;color:${CREAM};line-height:1.3;margin-bottom:6px;">${_s.twinsHeadline}</div>
              <div style="font-family:'Inter',Arial,sans-serif;font-size:12px;color:${PEAT_LIGHT};line-height:1.6;">${_s.twinsBody}</div>
              ${hasOpposite ? `<div style="font-family:'Inter',Arial,sans-serif;font-size:12px;color:${PEAT_LIGHT};line-height:1.6;margin-top:6px;">${escapeHtml(_s.twinsOppositeSub)}</div>` : ''}
            </td>
          </tr>
          <tr>
            <td style="padding:0 32px 4px;">
              <table cellpadding="0" cellspacing="0" border="0" width="100%">${rows}</table>
            </td>
          </tr>
          <tr>
            <td style="padding:6px 32px 4px;">
              <a href="${withCampaign(appLink('friends'), 'weekly')}"
                 style="font-family:'JetBrains Mono',monospace;font-size:11px;letter-spacing:0.12em;
                        text-transform:uppercase;color:${AMBER};text-decoration:none;">${_s.twinsCta}</a>
            </td>
          </tr>`
}

function twinsSectionText(tasteMatches) {
  if (!tasteMatches?.length) return ''
  const hasOpposite = tasteMatches.some((m) => m.kind === 'opposite')
  const lines = tasteMatches.slice(0, 3).map(m => {
    const reason = twinReason(m)
    const wish = m.shared_wishlist_count > 0 ? ` · ${_s.twinWishlist(m.shared_wishlist_count)}` : ''
    return `  • ${m.display_name || 'A fellow drinker'} (${_s.twinKind[m.kind] || _s.twinKind.explorer})${reason ? ` — ${reason}` : ''}${wish}`
  }).join('\n')
  return `\n\n${_s.txtTwinsHdr}\n-----------------\n${_s.txtTwinsIntro}${hasOpposite ? `\n${_s.twinsOppositeSub}` : ''}\n${lines}\n${_s.txtTwinsCta}: ${withCampaign(appLink('friends'), 'weekly')}`
}

// Private but eligible users: promote the opt-in instead of showing matches.
function twinsOptInSectionHtml() {
  return `
          <tr>
            <td style="padding:8px 32px 0;">
              <div style="border-top:1px solid rgba(200,130,42,0.2);"></div>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 32px 8px;">
              <div style="font-family:'JetBrains Mono',monospace;font-size:9px;letter-spacing:0.2em;
                          text-transform:uppercase;color:${AMBER};margin-bottom:8px;">${_s.twinsOptInTag}</div>
              <div style="font-family:'Inter',Arial,sans-serif;font-size:17px;font-weight:400;color:${CREAM};line-height:1.3;margin-bottom:6px;">${_s.twinsOptInHeadline}</div>
              <div style="font-family:'Inter',Arial,sans-serif;font-size:12px;color:${PEAT_LIGHT};line-height:1.6;">${_s.twinsOptInBody}</div>
            </td>
          </tr>
          <tr>
            <td style="padding:6px 32px 8px;">
              <a href="${withCampaign(appLink('friends'), 'weekly')}"
                 style="display:inline-block;background:${AMBER};color:${PEAT};
                        font-family:'JetBrains Mono',monospace;font-size:11px;letter-spacing:0.12em;
                        text-transform:uppercase;text-decoration:none;padding:10px 22px;
                        border-radius:7px;font-weight:500;">${_s.twinsOptInCta}</a>
            </td>
          </tr>`
}

function twinsOptInSectionText() {
  return `\n\n${_s.txtTwinsOptInHdr}\n-----------------\n${_s.twinsOptInBody}\n${_s.txtTwinsOptInCta}: ${withCampaign(appLink('friends'), 'weekly')}`
}

// ─── Full email HTML ──────────────────────────────────────────────────────────

function buildEmailHtml(recs, followerActivity, authorEmailMap, generatedAt, tasteMatches = [], tasteOptIn = false) {
  const dateStr = new Date(generatedAt).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'long', year: 'numeric',
  })
  const cards         = recs.map(recCard).join('')
  const hasActivity   = followerActivity && followerActivity.length > 0
  const activityRows  = hasActivity
    ? groupActivity(followerActivity, authorEmailMap).map(g => activityUserBlock(g, _s === STRINGS.es ? 'es' : 'en')).join('')
    : `<tr><td style="padding:16px 0;font-family:'Inter',Arial,sans-serif;font-size:12px;
                      color:${PEAT_LIGHT};line-height:1.6;">
         ${_s.noFriends}
       </td></tr>`

  const activitySection = `
          <!-- ── ACTIVITY DIVIDER ── -->
          <tr>
            <td style="padding:8px 32px 0;">
              <div style="border-top:1px solid rgba(200,130,42,0.2);"></div>
            </td>
          </tr>

          <!-- ── ACTIVITY HEADER ── -->
          <tr>
            <td style="padding:24px 32px 8px;">
              <div style="font-family:'JetBrains Mono',monospace;font-size:9px;letter-spacing:0.2em;
                          text-transform:uppercase;color:${AMBER};margin-bottom:8px;">
                ${_s.friendsTag}
              </div>
              <div style="font-family:'Inter',Arial,sans-serif;font-size:17px;
                          font-weight:400;color:${CREAM};line-height:1.3;margin-bottom:6px;">
                ${_s.friendsHeadline}
              </div>
              <div style="font-family:'Inter',Arial,sans-serif;font-size:12px;color:${PEAT_LIGHT};
                          line-height:1.6;">
                ${_s.friendsBody}
              </div>
            </td>
          </tr>

          <!-- ── ACTIVITY ROWS ── -->
          <tr>
            <td style="padding:0 32px 8px;">
              <table cellpadding="0" cellspacing="0" border="0" width="100%">
                ${activityRows}
              </table>
            </td>
          </tr>`

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Your weekly dram update — The Dram Journal</title>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
</head>
<body style="margin:0;padding:0;background:#F5F5F5;font-family:'Inter',Arial,sans-serif;">

  <table cellpadding="0" cellspacing="0" border="0" width="100%" style="background:#F5F5F5;">
    <tr>
      <td align="center" style="padding:32px 16px 48px;">

        <table cellpadding="0" cellspacing="0" border="0" width="600"
               style="max-width:600px;background:#FFFFFF;border-radius:16px;
                      overflow:hidden;border:1px solid rgba(200,130,42,0.2);">

          <!-- ── HEADER ── -->
          <tr>
            <td style="padding:28px 32px 24px;border-bottom:1px solid rgba(200,130,42,0.2);
                       background:#FFFFFF;border-bottom:1px solid #F0EDE8;">
              <table cellpadding="0" cellspacing="0" border="0" width="100%">
                <tr>
                  <td>
                    <div style="font-family:'Inter',Arial,sans-serif;font-size:26px;
                                font-weight:600;color:#111111;letter-spacing:-0.02em;line-height:1;">
                      The <span style="color:${AMBER_LIGHT};">Dram</span> Journal
                    </div>
                    <div style="font-family:'JetBrains Mono',monospace;font-size:9px;letter-spacing:0.22em;
                                text-transform:uppercase;color:${PEAT_LIGHT};margin-top:4px;">
                      ${_s.companion}
                    </div>
                  </td>
                  <td align="right" valign="top">
                    <div class="email-brand-icon">◆</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- ── INTRO ── -->
          <tr>
            <td style="padding:28px 32px 20px;">
              <div style="font-family:'JetBrains Mono',monospace;font-size:9px;letter-spacing:0.2em;
                          text-transform:uppercase;color:${AMBER};margin-bottom:8px;">
                ${_s.weeklyTag}
              </div>
              <div style="font-family:'Inter',Arial,sans-serif;font-size:20px;
                          font-weight:400;color:${CREAM};line-height:1.3;margin-bottom:10px;">
                ${_s.weeklyHeadline}
              </div>
              <div style="font-family:'Inter',Arial,sans-serif;font-size:13px;color:${PEAT_LIGHT};
                          line-height:1.6;">
                ${_s.weeklyBody}
              </div>
            </td>
          </tr>

          <!-- ── RECOMMENDATION SUBHEADING ── -->
          <tr>
            <td style="padding:0 32px 12px;">
              <div style="font-family:'JetBrains Mono',monospace;font-size:9px;letter-spacing:0.2em;
                          text-transform:uppercase;color:${AMBER};margin-bottom:4px;">
                ${_s.picksTag}
              </div>
            </td>
          </tr>

          <!-- ── REC CARDS ── -->
          <tr>
            <td style="padding:0 32px 8px;">
              ${cards}
            </td>
          </tr>

          ${activitySection}
          ${twinsSectionHtml(tasteMatches) || (tasteOptIn ? twinsOptInSectionHtml() : '')}

          <!-- ── CTA ── -->
          <tr>
            <td align="center" style="padding:16px 32px 28px;">
              <a href="${withCampaign(appLink('wishlist'), 'weekly')}"
                 style="display:inline-block;background:${AMBER};color:${PEAT};
                        font-family:'JetBrains Mono',monospace;font-size:11px;letter-spacing:0.15em;
                        text-transform:uppercase;text-decoration:none;padding:12px 28px;
                        border-radius:7px;font-weight:500;">
                ${_s.openJournalCta}
              </a>
            </td>
          </tr>

          <!-- ── FOOTER ── -->
          <tr>
            <td style="padding:20px 32px;border-top:1px solid rgba(200,130,42,0.15);
                       background:#FAFAFA;">
              <table cellpadding="0" cellspacing="0" border="0" width="100%">
                <tr>
                  <td>
                    <div style="font-family:'JetBrains Mono',monospace;font-size:9px;letter-spacing:0.1em;
                                color:${PEAT_LIGHT};">
                      ${_s.generatedOn(dateStr)}
                    </div>
                    <div style="font-family:'JetBrains Mono',monospace;font-size:9px;letter-spacing:0.06em;
                                color:#999999;margin-top:4px;">
                      ${_s.footerSub} ·
                      <a href="${EMAIL_PREFS_URL}" style="color:#666666;text-decoration:underline;">${_s.footerPrefs}</a> ·
                      <a href="${_unsubUrl}" style="color:#666666;text-decoration:underline;">${_s.footerUnsub}</a>
                    </div>
                  </td>
                  <td align="right">
                    <div style="font-family:'Inter',Arial,sans-serif;font-size:13px;
                                color:rgba(200,130,42,0.5);">
                      Sláinte
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

        </table>

      </td>
    </tr>
  </table>

</body>
</html>`
}

// ─── Plain-text fallback ──────────────────────────────────────────────────────

function buildEmailText(recs, followerActivity, authorEmailMap, generatedAt, tasteMatches = [], tasteOptIn = false) {
  const dateStr = new Date(generatedAt).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'long', year: 'numeric',
  })

  const recLines = recs.map((rec, i) => {
    const attrs = ATTRS.map(a => `${_s.attrLabels[a]}: ${rec[a] || 0}/5`).join(' · ')
    return [
      `${i + 1}. ${rec.name}`,
      `   ${rec.distillery || ''}${rec.age ? ' · ' + rec.age : ''}${rec.price ? ' · ' + rec.price : ''}`,
      `   ${attrs}`,
      rec.reason ? `   "${rec.reason}"` : '',
    ].filter(Boolean).join('\n')
  }).join('\n\n')

  let activityText = ''
  if (followerActivity && followerActivity.length > 0) {
    const userGroups = groupActivity(followerActivity, authorEmailMap)
    const actLines = userGroups.map(ug => {
      const allEvents = ug.groups.flatMap(g => g.events)
      const items = allEvents.map(e => {
        const rating = e.rating ? ` ${e.rating}/5` : ''
        const note   = e.notes || e.palate || e.notes || ''
        const dist   = e.distillery ? ` (${e.distillery})` : ''
        return `    • "${e.whisky_name}"${dist}${rating}${note ? '\n      "' + note + '"' : ''}`
      }).join('\n')
      return `${ug.authorName}\n${items}`
    }).join('\n\n')

    activityText = `\n\n${_s.txtFriendsHdr}\n-----------------\n${actLines}`
  }

  return `${_s.txtHeader}
==================================

${_s.txtPicksHdr}
${_s.txtPicksIntro}

${recLines}${activityText}${twinsSectionText(tasteMatches) || (tasteOptIn ? twinsOptInSectionText() : '')}

${_s.txtGeneratedOn(dateStr)}
${_s.txtOpen}

${_s.txtSignoff}`
}

// ─── Resend API call ──────────────────────────────────────────────────────────

/**
 * Sends the weekly combined email via Resend.
 *
 * @param {string} toEmail          - recipient email address
 * @param {Array}  recs             - recommendation objects from Gemini
 * @param {Array}  followerActivity - activity_feed rows from followed users
 * @param {Object} authorEmailMap   - map of user_id → email for activity authors
 * @param {string} generatedAt      - ISO timestamp
 * @param {string} [locale='en']    - 'en' or 'es'
 * @param {'named'|'question'} [variant='named'] - subject-line experiment arm
 */
export async function sendWeeklyEmail(toEmail, recs, followerActivity, authorEmailMap, generatedAt, locale = 'en', variant = 'named', tasteMatches = [], tasteOptIn = false) {
  if (!RESEND_API_KEY) throw new Error('RESEND_API_KEY env var is not set')

  _s = STRINGS[locale] ?? STRINGS.en
  _unsubUrl = unsubscribeUrl(toEmail, 'weekly')

  const twins = Array.isArray(tasteMatches) ? tasteMatches.slice(0, 3) : []
  const html = buildEmailHtml(recs, followerActivity, authorEmailMap, generatedAt, twins, tasteOptIn)
  const text = buildEmailText(recs, followerActivity, authorEmailMap, generatedAt, twins, tasteOptIn)

  // Experiment arm is encoded in the tag so email_events can be split by
  // variant (open/click per arm) without a second table.
  const subject = variant === 'question'
    ? _s.subject
    : (recs?.[0]?.name ? (_s.subjectNamed?.(recs[0].name, followerActivity?.length || 0) || _s.subject) : _s.subject)

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${RESEND_API_KEY}`,
    },
    body: JSON.stringify({ from: EMAIL_FROM, to: [toEmail], subject, html, text, headers: unsubscribeHeaders(toEmail, 'weekly'), tags: [{ name: 'kind', value: `weekly_${variant}` }] }),
  })

  const data = await res.json()

  if (!res.ok) {
    throw new Error(`Resend API error ${res.status}: ${data.message || JSON.stringify(data)}`)
  }

  return data
}

// Keep the old export name as an alias for any tooling that calls it directly
export const sendRecommendationsEmail = (toEmail, recs, generatedAt) =>
  sendWeeklyEmail(toEmail, recs, [], {}, generatedAt)

export { buildEmailHtml, buildEmailText }
