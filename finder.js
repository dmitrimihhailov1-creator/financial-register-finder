/* Finds company names, registration numbers and regulators in the text of a page.
   It works on plain text, inside the browser, and sends nothing anywhere. */
(function (root) {
  'use strict'

  const MAX_TEXT = 600000

  /* Legal forms that follow the name: Example Payments Ltd. Longer forms come first. */
  const FORMS = [
    'sp\\. ?z ?o\\. ?o\\.', 'S\\. ?à ?r\\. ?l\\.', 'S\\.A\\. de C\\.V\\.', 'S\\. de R\\.L\\.', 'S\\.A\\.R\\.L\\.', 'SARL', 'Sàrl', 'S\\.A\\.S\\.', 'SAS', 'S\\.A\\.', 'SA',
    'GmbH & Co\\. KG', 'GmbH', 'UG \\(haftungsbeschränkt\\)', 'KGaA', 'AG', 'SE',
    'Pte\\.?,? ?L(?:td|TD)\\.?', 'PTE\\.?,? ?LTD\\.?', 'Pty\\.?,? ?L(?:td|TD)\\.?', 'PTY\\.?,? ?LTD\\.?', 'Pvt\\.? ?Ltd\\.?', 'Private Limited', 'Pte\\. Limited', 'Co\\.?,? ?L(?:td|TD)\\.?', 'Company Limited', 'Sdn\\.? ?Bhd\\.?', 'Berhad',
    'FZ-?LLC', 'L\\.L\\.C-FZ', 'LLC-FZ', 'FZCO', 'FZE', 'DMCC', 'L\\.L\\.C\\.?', 'LLC', 'LLP', 'Limited', 'LIMITED', 'Ltd\\.?', 'LTD\\.?', 'Inc\\.?', 'INC\\.?', 'Incorporated', 'Corporation', 'Corp\\.?', 'CORP\\.?', 'PLC', 'plc', 'P\\.L\\.C\\.',
    'B\\.V\\.', 'BV', 'N\\.V\\.', 'NV', 'S\\.r\\.l\\.', 'S\\.R\\.L\\.', 'SRL', 'Srl', 'S\\.p\\.A\\.', 'SpA', 'S\\.L\\.U\\.', 'SLU', 'S\\.L\\.', 'SL', 'Lda\\.?', 'Ltda\\.?',
    'UAB', 'SIA', 'OÜ', 'OU', 'AB', 'AS', 'ASA', 'A/S', 'ApS', 'Oyj', 'Oy', 'EOOD', 'OOD', 'EAD', 's\\. ?r\\. ?o\\.', 'a\\. ?s\\.', 'd\\. ?o\\. ?o\\.', 'd\\. ?d\\.', 'Kft\\.?', 'Zrt\\.?', 'Nyrt\\.?', 'A\\.Ş\\.', 'PJSC', 'JSC', 'K\\.K\\.', 'W\\.L\\.L\\.', 'B\\.S\\.C\\.'
  ].join('|')

  const SP = '[ \\u00A0]'
  const TOKEN = "(?:[\\p{Lu}\\d][\\p{L}\\p{N}&'’+!-]*(?:\\.[\\p{L}\\p{N}][\\p{L}\\p{N}&'’+!-]*)*|(?:\\p{Lu}\\.){1,3}|St\\.)"
  const LINK = "(?:&|and|of|the|de|du|und|y)"
  const NAME = TOKEN + '(?:' + SP + '+(?:' + LINK + SP + '+)?' + TOKEN + '){0,6}?'
  const AFTER = new RegExp('(?<![\\p{L}\\p{N}@./-])(' + NAME + ')(,?' + SP + '+)(' + FORMS + ')(?![\\p{L}\\p{N}])', 'gu')
  /* Baltic style, the form comes first: UAB "Example" */
  const BEFORE = new RegExp('(?<![\\p{L}\\p{N}])(UAB|SIA|OÜ|MB)' + SP + '+(?:[„“”"«]([^„“”"»\\n]{2,60})[“”"»]|(' + TOKEN + '(?:' + SP + '+' + TOKEN + '){0,3}))', 'gu')

  const AFTER_ONE = new RegExp(AFTER.source, 'u')

  const STRIP = new Set(('copyright © ® by in at on with and or our we your is are as for from to of a an all rights reserved about us contact legal terms privacy policy policies cookie cookies notice service services company name address office registered operated provided powered owner operator between through via including while however if when where this these website site platform app disclaimer risk warning regulated authorised authorized licensed clients customers users issued parent subsidiary such both either under entity trading brand mr ms dear welcome read more see page home menu login register sign').split(' '))
  const NOT_NAMES = new Set('time not is are very public private unlimited company group holding this any service services liability access use availability only it be been may shall will or to without but such same well so just'.split(' '))
  const SHOUT = /\b(?:ARE|IS|BE|BEEN|NOT|MAY|SHALL|WILL|BY|OR|TO|ANY|WITHOUT|BUT|INCLUDING|YOUR|OUR|WE|YOU)\b/
  const GOOD = /registered|incorporated|registration|company number|company no|operated by|operates|owned by|owner of|provided by|issued by|authori[sz]|licen[sc]|regulated|trading name|trade name|trades as|©|copyright|registered office|legal entity|data controller|imprint|impressum/i
  /* Services that many sites use. They are named in policies, but are not the firm behind the site. */
  const OTHERS = /^(?:google|apple|meta|facebook|microsoft|amazon|mastercard|visa|twitter|x corp|tiktok|linkedin|cloudflare|hotjar|zendesk|intercom|trustpilot|discord|telegram|huawei|samsung|adjust|appsflyer|sum and substance|sumsub|onfido|jumio|veriff|twilio|salesforce|hubspot|mailchimp|klaviyo|segment|snap|pinterest|reddit|sentry|freshworks|sendgrid|bytedance|youtube|whatsapp|paypal|stripe|plaid|chainalysis|elliptic|trm labs)\b/i

  const YEAR = /^(?:19|20)\d\d$/

  /* A short quote. It starts at the beginning of the line or of the sentence when that is near. */
  function around(text, from, to, left, right) {
    let a = Math.max(0, from - left)
    let b = Math.min(text.length, to + right)
    const before = text.slice(a, from)
    const line = before.lastIndexOf('\n')
    const sentence = Math.max(before.lastIndexOf('. '), before.lastIndexOf('; '))
    const near = line > -1 ? line + 1 : sentence > -1 ? sentence + 2 : -1
    if (near > -1) a += near
    const nextLine = text.slice(to, b).indexOf('\n')
    if (nextLine > -1) b = to + nextLine
    let s = text.slice(a, b).replace(/\s+/g, ' ').trim()
    if (a > 0 && near === -1) s = '… ' + s.replace(/^\S*\s/, '')
    if (b < text.length && nextLine === -1) s = s.replace(/\s\S*$/, '') + ' …'
    return s
  }

  function key(name) {
    return name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
  }

  /* The main part of a host: example for www.example.co.uk */
  function label(host) {
    const parts = String(host || '').toLowerCase().replace(/^www\./, '').split('.')
    if (parts.length < 2) return parts[0] || ''
    const second = parts[parts.length - 2]
    return /^(?:co|com|org|net|gov|ac)$/.test(second) && parts.length > 2 ? parts[parts.length - 3] : second
  }

  function cleanName(raw, atStart) {
    let t = raw.split(/[ \u00A0]+/)
    while (t.length) {
      const w = t[0].toLowerCase().replace(/[^\p{L}\p{N}©®]/gu, '')
      if (YEAR.test(t[0]) || STRIP.has(w) || (atStart && w === 'the') || w === '') t.shift()
      else break
    }
    /* "Terms of Use Example Ltd": drop everything up to a word that only a menu would have */
    for (let i = t.length - 1; i > 0; i--) {
      if (/^(?:terms|policy|privacy|copyright|reserved|cookies?|use|conditions|statement|contact|us)$/i.test(t[i - 1])) { t = t.slice(i); break }
    }
    return t.join(' ')
  }

  function findCompanies(text, host) {
    const own = label(host)
    const found = new Map()

    function add(name, form, from, to, before) {
      if (!name || name.length < 2 || NOT_NAMES.has(name.toLowerCase())) return
      if (/^\d+$/.test(name) || !/\p{L}{2}/u.test(name)) return
      if (name === name.toUpperCase() && SHOUT.test(name)) return
      const full = before ? form + ' ' + name : name + ' ' + form
      const id = key(full)
      const near = text.slice(Math.max(0, from - 160), Math.min(text.length, to + 200))
      let score = GOOD.test(near) ? 3 : 0
      const firstWord = key(name.split(' ')[0])
      if (own.length > 2 && (key(name).includes(own) || (firstWord.length > 3 && own.includes(firstWord)))) score += 4
      else if (OTHERS.test(name)) return
      const number = numberNear(text, to)
      if (number) score += 2
      const old = found.get(id)
      if (old) {
        old.count++
        if (score > old.score) { old.score = score; old.from = from; old.to = to; old.number = number || old.number }
        else if (number && !old.number) old.number = number
      } else found.set(id, { name: full, score: score, count: 1, from: from, to: to, number: number })
    }

    for (const m of text.matchAll(AFTER)) {
      const start = m.index === 0 || /[\n.!?:;|•]\s*$/.test(text.slice(Math.max(0, m.index - 3), m.index))
      const form = m[3]
      /* Short forms are also ordinary words or codes, so they need a sign that a company is meant */
      if (/^(?:SA|SE|AS|AB|AG|SL|NV|BV|SAS|OU|a\. ?s\.|d\. ?d\.)$/.test(form) && !GOOD.test(text.slice(Math.max(0, m.index - 160), m.index + m[0].length + 200))) continue
      const name = cleanName(m[1], start)
      const from = m.index + m[1].length - name.length
      add(name, form, from, m.index + m[0].length, false)
    }
    for (const m of text.matchAll(BEFORE)) {
      add((m[2] || m[3] || '').trim(), m[1], m.index, m.index + m[0].length, true)
    }

    const list = [...found.values()].map((c) => ({ ...c, score: c.score + Math.min(c.count, 4) }))
    list.sort((a, b) => b.score - a.score || a.from - b.from)

    /* "Example Ltd" and "Example Ltd." are one company, and so are two spellings of the same name */
    const out = []
    for (const c of list) {
      const k = key(c.name)
      if (out.some((o) => key(o.name) === k || (key(o.name).endsWith(k) && k.length > 8))) continue
      out.push(c)
    }
    return out.slice(0, 8).filter((c, i) => i < 3 || c.score > 1).map((c) => ({
      name: c.name,
      count: c.count,
      number: c.number,
      quote: around(text, c.from, c.to, 60, 120)
    }))
  }

  const LABEL = '(?:FRN|KRS|NMLS(?:' + SP + 'ID)?|HRB|ABN|ACN|AFSL|UEN|CRN|SIREN|LEI|KvK|CVR|REGON|FSP|CIN|UID)'
  const WORDS = '(?:reg\\.|firm|registration|registered|registry|register|company|companies|licen[sc]e|permit|authori[sz]ation|reference|entity|enterprise|commercial|business|corporate|MSB|VASP|CASP|EMI|identification)'
  const NUMBER = new RegExp(
    '(?<![\\p{L}\\p{N}])((?:' + WORDS + SP + '+(?:[\\p{L}/]+' + SP + '+){0,2}(?:numbers?|no|nr|code|ID|ref)\\.?|' + LABEL + '(?:' + SP + '(?:number|no|nr)\\.?)?|(?:licen[sc]e|authori[sz]ation|registration)(?=' + SP + '*[:#№])))' +
    SP + '*(?:is|:|#|№|\\(|-)?' + SP + '*(?:is|:|#|№)?' + SP + '*' +
    '((?=[A-Z0-9 ./-]*\\d)[A-Z0-9][A-Z0-9]*(?:[./-][A-Z0-9]+)*(?:' + SP + '\\d[\\dA-Z]*(?:[./-][A-Z0-9]+)*){0,3})', 'giu')
  const NOT_NUMBER = /phone|fax|card|account|ticket|order|page|version|iban|swift|vat|tax|postal|zip/i

  function goodNumber(v) {
    const digits = v.replace(/\D/g, '')
    if (digits.length < 4 || digits.length > 20) return false
    if (YEAR.test(v) || /^\d{1,2}[./-]\d{1,2}[./-]\d{2,4}$/.test(v)) return false
    return true
  }

  function findNumbers(text) {
    const out = []
    const seen = new Set()
    for (const m of text.matchAll(NUMBER)) {
      const value = m[2].replace(/[.,\s-]+$/, '').trim()
      if (!goodNumber(value) || value !== value.toUpperCase()) continue
      if (NOT_NUMBER.test(m[1]) || NOT_NUMBER.test(text.slice(Math.max(0, m.index - 14), m.index))) continue
      const id = value.replace(/\W/g, '')
      if (seen.has(id)) continue
      seen.add(id)
      const name = m[1].replace(/\s+/g, ' ').trim()
      out.push({ label: name.charAt(0).toUpperCase() + name.slice(1), value: value })
      if (out.length >= 12) break
    }
    return out
  }

  /* The number in the company register that stands after the name and before the next company */
  function numberNear(text, to) {
    let part = text.slice(to, to + 600)
    const next = AFTER_ONE.exec(part)
    if (next) part = part.slice(0, next.index)
    for (const m of part.matchAll(NUMBER)) {
      if (/licen[sc]|FRN|NMLS|permit|reference|authori|MSB|ASP|EMI/i.test(m[1]) || NOT_NUMBER.test(m[1])) continue
      const value = m[2].replace(/[.,\s-]+$/, '').trim()
      if (goodNumber(value)) return value
    }
    return ''
  }

  function findRegisters(text, registers) {
    const out = []
    for (const r of registers) {
      if (!r.find.length || (r.need && !r.need.test(text))) continue
      let hit = null
      for (const re of r.find) {
        const m = re.exec(text)
        if (m && (!hit || m.index < hit.index)) hit = m
      }
      if (hit) out.push({ register: r, word: hit[0] })
    }
    return out
  }

  const LEGAL = [
    [/licen[sc]|regulat/i, 5], [/imprint|impressum|legal|disclos/i, 4], [/terms|conditions|agreement/i, 3], [/about|company/i, 2], [/privacy|compliance|aml/i, 1]
  ]

  function legalPages(links, page) {
    const here = new URL(page)
    const best = new Map()
    for (const l of links) {
      let u
      try { u = new URL(l.href, page) } catch (e) { continue }
      if (u.protocol !== 'https:' || u.host !== here.host || u.pathname === here.pathname) continue
      if (/\.(?:pdf|png|jpe?g|zip|docx?)$/i.test(u.pathname)) continue
      const words = (l.text || '') + ' ' + decodeURI(u.pathname).replace(/[-_/]/g, ' ')
      let score = 0
      for (const [re, s] of LEGAL) if (re.test(words)) score = Math.max(score, s)
      if (!score) continue
      const address = u.origin + u.pathname
      const title = (l.text || '').replace(/\s+/g, ' ').trim().slice(0, 60) || u.pathname
      const old = best.get(address)
      if (!old || score > old.score) best.set(address, { url: address, title: title, score: score })
    }
    return [...best.values()].sort((a, b) => b.score - a.score || a.url.length - b.url.length).slice(0, 5)
  }

  function analyze(input, registers) {
    const text = String(input.text || '').slice(0, MAX_TEXT)
    const host = new URL(input.url).host
    return {
      companies: findCompanies(text, host),
      numbers: findNumbers(text),
      registers: findRegisters(text, registers),
      legal: legalPages(input.links || [], input.url)
    }
  }

  root.Finder = { analyze: analyze, findCompanies: findCompanies, findNumbers: findNumbers, findRegisters: findRegisters, legalPages: legalPages }
})(typeof globalThis !== 'undefined' ? globalThis : this)
