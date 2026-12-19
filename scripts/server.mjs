import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {extname} from 'node:path'
const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript','.json':'application/json','.ttf':'font/ttf','.webp':'image/webp','.svg':'image/svg+xml'}
const root = new URL('../docs/',import.meta.url)
createServer(async (req,res)=>{
  try {
    const path = new URL(req.url,'http://localhost').pathname.slice(1) || 'index.html'
    if (!/^(assets\/)?[a-z0-9_-]+\.[a-z0-9]+$/i.test(path) || !mime[extname(path)]) throw Error()
    const data=await readFile(new URL(path,root))
    res.writeHead(200,{'Content-Type':mime[extname(path)]+'; charset=utf-8','Cache-Control':'no-store'})
    res.end(data)
  } catch {res.writeHead(404); res.end('Not found')}
}).listen(Number(process.env.PORT || 4173),'127.0.0.1',()=>console.log('The Wirepress is ready on localhost, port '+(process.env.PORT||4173)))
