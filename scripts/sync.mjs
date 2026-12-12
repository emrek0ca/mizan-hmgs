import { load } from 'cheerio'
import { existsSync, readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs'
import { get, batch, zUrl, mUrl, wUrl } from './fetch.mjs'
import { laws, selections, court, theory, scope } from './sources.mjs'
const dir = 'public/data/'
mkdirSync(dir, { recursive: true })
const read = (key, def) =>
  existsSync(dir + key + '.json') ? JSON.parse(readFileSync(dir + key + '.json', 'utf8')) : def
const write = (key, obj) => {
  const dest = dir + key + '.json'
  writeFileSync(dest + '.tmp', JSON.stringify(obj))
  renameSync(dest + '.tmp', dest)
}
const old = read('index', { books: {}, areas: [] })
if (process.argv.includes('--daily') && Date.now() - Date.parse(old.synced) < 86400000) process.exit(0)
const clean = (s) => s.replaceAll('\u00ad', '').replace(/\s+/g, ' ').trim()
const texts = (nodes) =>
  nodes
    .toArray()
    .map((n) => clean(load(n).text()))
    .filter(Boolean)
    .join('\n\n')
const now = new Date().toISOString()
const index = { ...old, scope, synced: now }
let updates = 0
function save(id, url, items, min = 5) {
  if (
    items.length < min ||
    items.length < (old.books[id]?.list.filter((x) => !x.n.includes(' ')).length || 0) * 0.9
  )
    throw Error('Eksik içerik, önceki sürüm korundu')
  const data = Object.fromEntries(items.map(({ n, text }) => [n, text]))
  write(id, data)
  index.books[id] = { url, updated: now, list: items.map(({ text, ...info }) => info) }
  updates++
  console.log(id, items.length)
}
const tasks = [
  [
    'HMGS',
    async () => {
      const $ = load(await get(scope))
      const areas = [
        ...clean($('body').text()).matchAll(
          /[a-zçğıöşü]\)\s*([A-ZİŞÇÖÜĞ][\p{L} ]+?)\s*%(\d+(?:,\d+)?)/gu,
        ),
      ]
        .slice(0, 20)
        .map((m) => ({ name: m[1], weight: Number(m[2].replace(',', '.')) }))
      if (
        areas.length !== 20 ||
        areas.reduce((s, a) => s + a.weight, 0) !== 100 ||
        areas[4].name !== 'Medeni Hukuk'
      )
        throw Error('Sınav dağılımı doğrulanamadı')
      index.areas = areas
    },
  ],
  [
    'Anayasa',
    async () => {
      const $ = load(await get(court)),
        items = []
      $('sup').remove()
      let title = '',
        current
      for (const p of $('p, ol > li').toArray()) {
        const t = clean($(p).text()),
          m = t.match(/^MADDE\s+(\d+)\s*[-–.]/i)
        if (t.startsWith('18/10/1982 TARİHLİ')) break
        if (m) {
          if (+m[1] > 177) break
          current = {
            n: m[1],
            title: title.replace(/^[A-ZİVXLÇĞÖÜŞ]+[.:]\s*/, ''),
            text: t.slice(m[0].length).trim(),
          }
          items.push(current)
        } else if (
          t &&
          $(p).find('strong,b').length &&
          t.length < 160 &&
          (!clean($(p).clone().find('strong,b').remove().end().text()).replace(/^[0-9. ]+/, '') ||
            /^[0-9A-ZİÇĞÜŞÖ]+[.:] /.test(t))
        ) {
          title = t
          current = null
        } else if (
          current &&
          t &&
          !/^\(\d+\) /.test(t) &&
          !t.startsWith('[') &&
          !t.startsWith('GEÇİCİ')
        )
          current.text += '\n\n' + t
      }
      save('2709', court, items, 160)
    },
  ],
]
for (const id in laws)
  tasks.push([
    id,
    async () => {
      const url = zUrl(id),
        $ = load(await get(url)),
        items = []
      $('article.madde').each((_, el) => {
        const n = el.attribs.id.slice(6)
        const text = texts($(el).find('.fikra'))
        if (text && /^\d/.test(n))
          items.push({ n, title: clean($(el).find('.madde-adi').text()), text })
      })
      save(id, url, items)
    },
  ])
for (const id in selections)
  tasks.push([
    id,
    async () => {
      const url = mUrl(id),
        items = new Map()
      const front = await get(url)
      const max = Math.max(
        1,
        ...load(front)('.pagination a')
          .toArray()
          .map((el) => Number(new URL(el.attribs.href, url).searchParams.get('page')) || 1),
      )
      if (max > 75) throw Error('Beklenmeyen sayfa sayısı')
      const pages = new Set(Array.from({ length: max }, (_, i) => i + 1))
      for (const page of pages) {
        let html = front
        if (page !== 1)
          try {
            html = await get(url + '?page=' + page)
          } catch {
            console.warn('Sayfa alınamadı', id, page)
            continue
          }
        const $ = load(html)
        $('.law-article-block__number').each((_, el) => {
          const n = clean($(el).text())
            .replace(/^Madde /i, '')
            .replace(/\s+[–-]$/, '')
          const text = texts($(el).parent().next('.mevzuat-prose').find('p'))
          if (text && /^\d+(?:\/[A-ZÇŞÖİĞÜ]+)?$/.test(n))
            items.set(n, { n, title: clean($(el).siblings('.law-article-block__title').text()), text })
        })
        if (pages.size > 1 && !process.env.REUSE) await new Promise((r) => setTimeout(r, 830))
      }
      for (const n of selections[id].slice(1).map(String))
        if (!items.has(n)) {
          const $ = load(await get('https://mevzuat.mturkoglu.av.tr/belge/' + id + '/madde/' + n))
          const text = texts($('.mevzuat-prose p'))
          if (text)
            items.set(n, { n, title: clean($('title').text().split('—').pop().split('|')[0]), text })
        }
      const prevData = read(id, {})
      for (const ref of old.books[id]?.list || []) {
        if (!items.has(ref.n) && /^\d+(?:\/[A-ZÇŞÖİĞÜ]+)?$/.test(ref.n) && prevData[ref.n]) {
          items.set(ref.n, {
            ...ref,
            updated: ref.updated || old.books[id].updated,
            text: prevData[ref.n],
          })
        }
      }
      save(
        id,
        url,
        [...items.values()].sort((a, b) => parseInt(a.n) - parseInt(b.n)),
      )
    },
  ])
let extras = read('wiki', {})
for (const title of theory)
  tasks.push([
    title,
    async () => {
      const o = JSON.parse(await get(wUrl(title)))
      if (
        o.type === 'standard' &&
        o.extract &&
        o.content_urls.desktop.page.startsWith('https://tr.wikipedia.org/')
      )
        extras[title] = {
          title: o.title,
          url: o.content_urls.desktop.page,
          text: o.extract,
          updated: now,
        }
    },
  ])
await batch(tasks)
if (!index.areas.length || !updates) {
  console.warn('Güncelleme yapılamadı.')
  process.exit(old.areas.length ? 0 : 1)
}
write('wiki', extras)
index.books = Object.fromEntries(Object.entries(index.books).sort(([a], [b]) => +a - +b))
write('index', index)
console.log(index.areas.length, 'ders', Object.keys(extras).length, 'ek kaynak')
