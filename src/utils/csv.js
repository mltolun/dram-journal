import { ATTRS } from '../lib/constants.js'

export function exportCSV(whiskies) {
  const headers = ['List','Name','Distillery','Region / Origin','Style','Age / Maturation',
    'Price','Date','Nose','Palate','Notes','Sweetness','Smokiness','Body','Fruitiness','Spiciness']
  const esc = v => {
    const s = v == null ? '' : String(v)
    return (s.includes(',') || s.includes('"') || s.includes('\n'))
      ? '"' + s.replace(/"/g, '""') + '"' : s
  }
  const rows = whiskies.map(w =>
    [w.list || 'journal', w.name, w.distillery, w.origin, w.type, w.age, w.price, w.date,
     w.nose, w.palate, w.notes, ...ATTRS.map(a => w[a])].map(esc).join(',')
  )
  const csv = [headers.join(','), ...rows].join('\r\n')
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'dram-journal-export-' + new Date().toISOString().slice(0, 10) + '.csv'
  a.click()
  URL.revokeObjectURL(url)
}

function splitCsvRows(text) {
  const rows = []
  let row = [], field = '', quoted = false
  const src = String(text || '')
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') { field += '"'; i++ } else quoted = false
      } else field += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',') { row.push(field); field = '' }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++
      row.push(field); field = ''
      if (row.some(c => c.trim() !== '')) rows.push(row)
      row = []
    } else field += ch
  }
  row.push(field)
  if (row.some(c => c.trim() !== '')) rows.push(row)
  return rows
}

const TYPE_KEYS = ['scotch', 'irish', 'bourbon', 'japanese', 'other']

// Parse a Dram Journal CSV export (also tolerant of header-name variants)
// into insertWhisky-ready field objects. Invalid rows are dropped here;
// duplicates are detected at insert time by useWhiskies.
export function parseWhiskyCSV(text) {
  const rows = splitCsvRows(String(text || '').replace(/^\uFEFF/, ''))
  if (rows.length < 2) return []
  const headers = rows[0].map(h => String(h || '').trim().toLowerCase())
  const col = (names, fallbackIdx) => {
    const i = headers.findIndex(h => names.includes(h))
    return i >= 0 ? i : fallbackIdx
  }
  const idx = {
    list: col(['list'], 0), name: col(['name'], 1), distillery: col(['distillery'], 2),
    origin: col(['region / origin', 'origin', 'region'], 3), type: col(['style', 'type'], 4),
    age: col(['age / maturation', 'age'], 5), price: col(['price'], 6), date: col(['date'], 7),
    nose: col(['nose'], 8), palate: col(['palate'], 9), notes: col(['notes'], 10),
    attrs: ATTRS.map((a, i) => col([a, ['dulzor','sweetness'].includes(a) ? 'sweetness' : a], 11 + i)),
  }
  // Attr columns in the export use English labels in ATTRS order.
  const attrLabels = ['sweetness', 'smokiness', 'body', 'fruitiness', 'spiciness']
  ATTRS.forEach((a, i) => { const j = headers.indexOf(attrLabels[i]); if (j >= 0) idx.attrs[i] = j })

  const clamp5 = v => { const n = parseInt(v, 10); return Number.isFinite(n) ? Math.min(5, Math.max(0, n)) : 0 }
  const out = []
  for (const row of rows.slice(1)) {
    const name = String(row[idx.name] || '').trim()
    if (!name) continue
    const typeRaw = String(row[idx.type] || '').trim().toLowerCase()
    const fields = {
      list: String(row[idx.list] || '').trim().toLowerCase() === 'wishlist' ? 'wishlist' : 'journal',
      name,
      distillery: String(row[idx.distillery] || '').trim(),
      origin: String(row[idx.origin] || '').trim(),
      type: TYPE_KEYS.includes(typeRaw) ? typeRaw : 'other',
      age: String(row[idx.age] || '').trim(),
      price: String(row[idx.price] || '').trim(),
      date: String(row[idx.date] || '').trim() || undefined,
      nose: String(row[idx.nose] || '').trim(),
      palate: String(row[idx.palate] || '').trim(),
      notes: String(row[idx.notes] || '').trim(),
      rating: 0,
    }
    ATTRS.forEach((a, i) => { fields[a] = clamp5(row[idx.attrs[i]]) })
    out.push(fields)
  }
  return out
}
