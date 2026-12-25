import { join, normalize } from 'node:path'
import index from './index.html'

const preview = process.argv.includes('--preview')
const root = join(import.meta.dir, preview ? 'dist' : 'public')
const port = Number(process.env.PORT ?? 5173)

async function fallback(request: Request) {
  const { pathname } = new URL(request.url)
  const file = Bun.file(join(root, normalize(decodeURIComponent(pathname))))
  if (await file.exists()) return new Response(file)
  if (preview) return new Response(Bun.file(join(root, 'index.html')))
  return new Response('Not found', { status: 404 })
}

const hostname = '127.0.0.1'

const server = preview
  ? Bun.serve({ hostname, port, fetch: fallback })
  : Bun.serve({ hostname, port, development: true, routes: { '/': index }, fetch: fallback })

console.log(`${preview ? 'preview' : 'dev'}: ${server.url}`)
