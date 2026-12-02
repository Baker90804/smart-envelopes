import { createServer } from 'node:http'
import { createReadStream, existsSync, statSync } from 'node:fs'
import { extname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../dist/', import.meta.url))
const port = Number(process.env.AZROFI_PORT || '4173')
const types = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.woff2':'font/woff2','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'}
if (!existsSync(resolve(root,'index.html'))) {
  console.error('Build the project first with npm run build.')
  process.exit(1)
}
createServer((request,response)=>{
  let file
  try {
    const path = decodeURIComponent(new URL(request.url,'http://localhost').pathname)
    file = resolve(root,path==='/'?'index.html':'.'+path)
    if (!file.startsWith(resolve(root)+sep) || !statSync(file).isFile()) throw Error()
  } catch {
    response.writeHead(404).end()
    return
  }
  response.writeHead(200,{'Content-Type':types[extname(file)] || 'application/octet-stream','Cache-Control':'no-cache'})
  if (request.method==='HEAD') response.end()
  else createReadStream(file).pipe(response)
}).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port))


