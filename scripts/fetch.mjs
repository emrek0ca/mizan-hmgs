import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'

import { laws, selections } from './sources.mjs'
mkdirSync('.cache', { recursive: true })
export async function get(url) {
  const file = '.cache/' + createHash('sha256').update(url).digest('hex')
  if (existsSync(file) && process.env.REUSE) return readFileSync(file, 'utf8')
  if (url.includes('?page=')) await new Promise((r) => setTimeout(r, 550))
  const { stdout } = await promisify(execFile)(
    'curl',
    ['-fsSL', '--max-time', '22', '-A', 'MizanHMGS/1.0 (educational reading app)', url],
    { maxBuffer: 20e6 },
  )
  writeFileSync(file, stdout)
  return stdout
}
export const zUrl = (id) => 'https://zaferkaymak.av.tr/mevzuat/' + id + '-' + laws[id] + '/'
export const mUrl = (id) => 'https://mevzuat.mturkoglu.av.tr/belge/' + id + '/' + selections[id][0]
export const wUrl = (t) =>
  'https://tr.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(t.replaceAll(' ', '_'))
export async function batch(tasks) {
  async function worker() {
    while (tasks.length) {
      const [name, job] = tasks.shift()
      try {
        await job()
      } catch (e) {
        console.warn(name, e.message.split('\n')[0])
      }
      await new Promise((r) => setTimeout(r, 450))
    }
  }
  await Promise.all([worker(), worker(), worker()])
}
