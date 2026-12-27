/* Checks prifinance-licenses.json 1.0, the file in which a firm lists its licenses.
   The format: https://prifinance.com/registration/licenses-file/ */
(function (root) {
  'use strict'

  const PATH = '/.well-known/prifinance-licenses.json'
  const STATUS = ['active', 'restricted', 'suspended', 'ended']

  const isObject = (x) => !!x && typeof x === 'object' && !Array.isArray(x)
  const isText = (x) => typeof x === 'string' && x.trim() !== '' && x.length <= 500
  const isDate = (x) => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) && !isNaN(Date.parse(x + 'T00:00:00Z'))
  const isCountry = (x) => typeof x === 'string' && /^[A-Z]{2}$/.test(x)

  function httpsHost(x) {
    try {
      const u = new URL(x)
      return u.protocol === 'https:' && !u.username && !u.password ? u.hostname : ''
    } catch (e) { return '' }
  }

  /* Returns the data or the reason why the file cannot be used. A broken file is dropped as a whole. */
  function read(body) {
    let d
    try { d = JSON.parse(body) } catch (e) { return { error: 'The file is not valid JSON.' } }
    if (!isObject(d) || d.version !== '1.0') return { error: 'The version of the file is unknown.' }
    if (!isDate(d.updated)) return { error: 'The file has no valid date.' }
    if (!Array.isArray(d.entities) || !d.entities.length || d.entities.length > 50) return { error: 'The file names no company.' }
    for (const e of d.entities) {
      if (!isObject(e) || !isText(e.legal_name) || !isCountry(e.country) || !isText(e.registration_number) || !Array.isArray(e.licenses)) {
        return { error: 'The description of a company is incomplete.' }
      }
      for (const l of e.licenses) {
        if (!isObject(l) || !isText(l.type) || !isText(l.regulator) || !isCountry(l.country) || !STATUS.includes(l.status) || !httpsHost(l.register_url)) {
          return { error: 'The description of a license is incomplete.' }
        }
      }
    }
    const old = Date.now() - Date.parse(d.updated + 'T00:00:00Z') > 365 * 864e5
    return { data: d, old: old }
  }

  /* example.co.uk for www.example.co.uk */
  function domain(host) {
    const parts = host.toLowerCase().split('.')
    const n = /^(?:co|com|org|gov|govt|go|gob|net|ac)$/.test(parts[parts.length - 2]) ? 3 : 2
    return parts.slice(-n).join('.')
  }

  /* True if the link leads to a regulator from our list, so the reader does not have to trust the firm */
  function knownRegister(link, registers) {
    const host = httpsHost(link)
    return !!host && registers.some((r) => domain(httpsHost(r.url)) === domain(host))
  }

  root.LicenseFile = { PATH: PATH, read: read, knownRegister: knownRegister }
})(typeof globalThis !== 'undefined' ? globalThis : this)
