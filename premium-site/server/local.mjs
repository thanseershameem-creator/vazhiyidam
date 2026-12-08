import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { handle } from './api.mjs';
const root = new URL('../public/', import.meta.url).pathname;
const types = { '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2','.xml':'application/xml','.txt':'text/plain' };
const server = http.createServer(async (incoming,outgoing)=>{
  try {
    const origin = `http://${incoming.headers.host}`;
    const url = new URL(incoming.url, origin);
    if (url.pathname.startsWith('/api/')) {
      const chunks=[]; let size=0;
      for await (const part of incoming) { size+=part.length; if(size>32000) { outgoing.writeHead(413).end();return; } chunks.push(part); }
      const request = new Request(url,{method:incoming.method,headers:incoming.headers,...(!['GET','HEAD'].includes(incoming.method)?{body:Buffer.concat(chunks)}:{})});
      const response=await handle(request,{ip:incoming.socket.remoteAddress});
      outgoing.writeHead(response.status,Object.fromEntries(response.headers));
      outgoing.end(Buffer.from(await response.arrayBuffer()));return;
    }
    const relative = decodeURIComponent(url.pathname==='/'?'index.html':url.pathname.slice(1));
    const file=path.resolve(root,relative);
    if(!file.startsWith(path.resolve(root)+path.sep)) { outgoing.writeHead(403).end();return; }
    const content=await fs.readFile(file);
    outgoing.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','X-Content-Type-Options':'nosniff'});outgoing.end(content);
  } catch { outgoing.writeHead(404).end('Page not found'); }
});
server.listen(Number(process.env.PORT || 4173),'0.0.0.0',()=>console.log('Vazhiyidam available on port '+server.address().port));
