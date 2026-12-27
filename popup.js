/* The window of the extension: reads the open page, shows what was found and links to the registers. */
(function () {
  'use strict'

  const { REGISTERS, Finder, LicenseFile } = globalThis
  const $ = (id) => document.getElementById(id)
  let tab = null
  let legal = []

  /* These two functions run inside the open page. They read it and change nothing. */

  function readPage() {
    const links = []
    for (const a of document.querySelectorAll('a[href]')) {
      if (links.length >= 1500) break
      const href = a.getAttribute('href')
      if (href && !/^(?:#|mailto:|tel:|javascript:)/i.test(href)) links.push({ href: href, text: (a.innerText || a.getAttribute('aria-label') || '').slice(0, 120) })
    }
    return { url: location.href, title: document.title, text: (document.body ? document.body.innerText : '').slice(0, 600000), links: links }
  }

  /* Asks the same site, and only it, for the given pages. No cookies are sent. */
  async function askSite(paths, limit) {
    const out = []
    for (const p of paths) {
      try {
        const stop = AbortSignal.timeout(8000)
        const r = await fetch(new URL(p, location.origin).href, { credentials: 'omit', signal: stop })
        const same = new URL(r.url || location.href).host === location.host
        if (!r.ok || !same) { out.push({ path: p, status: r.status }); continue }
        out.push({ path: p, status: r.status, type: r.headers.get('content-type') || '', body: (await r.text()).slice(0, limit) })
      } catch (e) {
        out.push({ path: p, status: 0 })
      }
    }
    return out
  }

  async function run(func, args) {
    const res = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: func, args: args || [] })
    return res && res[0] ? res[0].result : null
  }

  /* Small helpers for building the list. Text from the page is only ever added as text. */

  function el(tag, cls, text) {
    const x = document.createElement(tag)
    if (cls) x.className = cls
    if (text) x.textContent = text
    return x
  }

  function outLink(url, text, cls) {
    const a = el('a', cls, text)
    a.href = url
    a.target = '_blank'
    a.rel = 'noopener noreferrer'
    return a
  }

  async function copy(button, value) {
    const old = button.textContent
    if (button.dataset.busy) return
    button.dataset.busy = '1'
    try { await navigator.clipboard.writeText(value); button.textContent = 'Copied' } catch (e) { button.textContent = 'Not copied' }
    setTimeout(() => { button.textContent = old; delete button.dataset.busy }, 1400)
  }

  function companyItem(c, source) {
    const li = el('li')
    const row = el('div', 'row')
    const left = el('div')
    left.append(el('div', 'name', c.name))
    if (c.number) left.append(el('div', 'sub', 'Registration number ' + c.number))
    const b = el('button', '', 'Copy')
    b.type = 'button'
    b.setAttribute('aria-label', 'Copy ' + c.name)
    b.addEventListener('click', () => copy(b, c.name))
    row.append(left, b)
    li.append(row, el('p', 'quote', (source ? source + ': ' : '') + '“' + c.quote + '”'))
    return li
  }

  function numberItem(n) {
    const b = el('button', 'number', n.label + ' ' + n.value)
    b.type = 'button'
    b.setAttribute('aria-label', 'Copy ' + n.label + ' ' + n.value)
    b.addEventListener('click', () => copy(b, n.value))
    return b
  }

  function registerItem(r) {
    const li = el('li')
    const row = el('div', 'row')
    const left = el('div')
    left.append(el('div', 'name', r.place), el('div', 'sub', r.name))
    const open = outLink(r.url, 'Open', 'btn')
    open.setAttribute('aria-label', 'Open ' + r.name)
    row.append(left, open)
    li.append(row)
    return li
  }

  const shown = { companies: new Set(), numbers: new Set(), registers: new Set() }

  function show(r, source) {
    const name = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
    let added = 0
    for (const c of r.companies) {
      if (shown.companies.has(name(c.name)) || shown.companies.size >= 10) continue
      shown.companies.add(name(c.name))
      if (c.number) shown.numbers.add(c.number)
      $('company-list').append(companyItem(c, source))
      added++
    }
    for (const n of r.numbers) {
      if (shown.numbers.has(n.value) || shown.numbers.size >= 16) continue
      shown.numbers.add(n.value)
      $('number-list').append(numberItem(n))
      added++
    }
    for (const hit of r.registers) {
      if (shown.registers.has(hit.register.id) || shown.registers.size >= 14) continue
      shown.registers.add(hit.register.id)
      $('register-list').append(registerItem(hit.register))
      added++
    }
    $('company-none').hidden = shown.companies.size > 0
    $('register-none').hidden = shown.registers.size > 0
    $('numbers').hidden = !$('number-list').firstChild
    return added
  }

  function fillPlaces() {
    const select = $('place')
    const first = el('option', '', 'Choose a country')
    first.value = ''
    select.append(first)
    REGISTERS.forEach((r, i) => {
      const o = el('option', '', r.place + ': ' + r.name)
      o.value = String(i)
      select.append(o)
    })
    select.addEventListener('change', () => {
      const r = REGISTERS[select.value === '' ? -1 : Number(select.value)]
      $('place-open').hidden = !r
      $('place-lists').hidden = !r
      if (!r) return
      $('place-open').href = r.url
      $('place-lists').textContent = r.lists
    })
  }

  function showFile(answer) {
    if (!answer || answer.status !== 200 || !/json/i.test(answer.type || '')) return
    const box = $('file-body')
    const file = LicenseFile.read(answer.body)
    $('file').hidden = false
    if (file.error) {
      box.append(el('p', 'note', 'The site has a license file, but it cannot be used. ' + file.error))
      return
    }
    box.append(el('p', file.old ? 'note warn' : 'note', (file.old ? 'This file is out of date: the firm last checked it on ' : 'The firm last checked this list on ') + file.data.updated + '. It is a statement by the firm, the proof is in the register.'))
    const list = el('ul')
    for (const e of file.data.entities) {
      const li = el('li')
      li.append(el('div', 'name', e.legal_name), el('div', 'sub', 'Registration number ' + e.registration_number + ', ' + e.country))
      if (!e.licenses.length) li.append(el('div', 'sub', 'The file says that this company holds no license.'))
      for (const l of e.licenses.slice(0, 12)) {
        const row = el('div', 'row license')
        const left = el('div')
        const known = LicenseFile.knownRegister(l.register_url, REGISTERS)
        left.append(el('div', '', l.type + (l.number ? ', ' + l.number : '')), el('div', 'sub', l.regulator + ', ' + l.status))
        left.append(el('div', known ? 'sub good' : 'sub warn', known ? 'The link leads to the regulator.' : 'We do not know this address. Use the list of registers below.'))
        row.append(left)
        if (known) row.append(outLink(l.register_url, 'Open', 'btn'))
        li.append(row)
      }
      list.append(li)
    }
    box.append(list)
  }

  /* Turns the source of a page into plain text, with line breaks between blocks */
  function toText(html) {
    const d = new DOMParser().parseFromString(html, 'text/html')
    d.querySelectorAll('script,style,noscript,template,svg,nav,select').forEach((x) => x.remove())
    d.querySelectorAll('a,button,label').forEach((x) => x.append(' '))
    d.querySelectorAll('p,div,li,tr,h1,h2,h3,h4,h5,h6,section,article,footer,header,br,td,th,dt,dd,nav').forEach((x) => x.append('\n'))
    return (d.body ? d.body.textContent : '').replace(/[ \t\u00A0]+/g, ' ').replace(/\s*\n\s*/g, '\n')
  }

  async function deeper() {
    const b = $('deeper')
    b.disabled = true
    b.textContent = 'Reading ' + legal.length + (legal.length === 1 ? ' page' : ' pages')
    let added = 0
    let read = 0
    try {
      const pages = await run(askSite, [legal.map((l) => l.url), 3000000]) || []
      pages.forEach((p, i) => {
        if (!p.body || !/html/i.test(p.type || '')) return
        const text = toText(p.body)
        if (text.length < 300) return
        read++
        added += show(Finder.analyze({ text: text, url: tab.url, links: [] }, REGISTERS), legal[i].title)
      })
    } catch (e) { /* the page was closed or changed, the note below covers it */ }
    b.hidden = true
    const note = $('deeper-note')
    note.hidden = false
    note.textContent = added ? 'Added what the legal pages say.' : read ? 'The legal pages add nothing new.' : 'These pages can only be read when they are open. Open one and press the button of the extension there:'
    if (!added) {
      const list = el('ul')
      for (const l of legal) { const li = el('li'); li.append(outLink(l.url, l.title)); list.append(li) }
      note.after(list)
    }
  }

  function stop(text) {
    $('message').hidden = false
    $('message').textContent = text
    $('registers').hidden = false
  }

  async function start() {
    fillPlaces()
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true })
    tab = tabs[0]
    let page = null
    try { page = await run(readPage) } catch (e) { /* pages of the browser itself cannot be read */ }
    if (!page || !/^https?:/.test(page.url)) {
      $('host').textContent = 'No website is open'
      return stop('The browser does not let extensions read this page. Open the website of a firm and press the button again.')
    }
    tab.url = page.url
    $('host').textContent = new URL(page.url).host
    const found = Finder.analyze(page, REGISTERS)
    legal = found.legal
    show(found)
    for (const id of ['companies', 'registers', 'compare']) $(id).hidden = false
    $('deeper').hidden = !legal.length
    $('deeper').addEventListener('click', deeper)
    if (/^https:/.test(page.url)) {
      try { showFile((await run(askSite, [[LicenseFile.PATH], 262144]) || [])[0]) } catch (e) { /* no file, nothing to show */ }
    }
  }

  start()
})()
