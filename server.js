// Serves the game and relays players' positions and chat between them. Run: npm install && npm start
const http=require('http'), fs=require('fs'), path=require('path'), zlib=require('zlib'), crypto=require('crypto'), {WebSocketServer}=require('ws');
const ROOT=path.join(__dirname,'public'), PORT=process.env.PORT||8080;
const TYPES={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png'};
const files=new Map(); // path -> {at, raw, gz, tag}
const HEAD={'x-content-type-options':'nosniff','referrer-policy':'no-referrer','x-frame-options':'SAMEORIGIN'};
const server=http.createServer((q,s)=>{
  if(q.method!=='GET'&&q.method!=='HEAD'){ s.writeHead(405); return s.end(); }
  if(q.url==='/health'){ s.writeHead(200,{'content-type':'text/plain'}); return s.end('ok'); }
  let p; try{ p=path.normalize(path.join(ROOT,decodeURIComponent(q.url.split('?')[0]))); }catch{ s.writeHead(400); return s.end(); }
  if(p===ROOT||p===ROOT+path.sep) p=path.join(ROOT,'index.html');
  if(!p.startsWith(ROOT+path.sep)){ s.writeHead(403); return s.end(); }
  fs.stat(p,(e,st)=>{ if(e||!st.isFile()){ s.writeHead(404); return s.end('Not found'); }
    const send=f=>{ const h={...HEAD,'content-type':TYPES[path.extname(p)]||'application/octet-stream','cache-control':'no-cache',etag:f.tag,vary:'accept-encoding'};
      if(q.headers['if-none-match']===f.tag){ s.writeHead(304,h); return s.end(); }
      const gz=/\bgzip\b/.test(q.headers['accept-encoding']||''), b=gz?f.gz:f.raw; if(gz) h['content-encoding']='gzip'; h['content-length']=b.length; s.writeHead(200,h); s.end(q.method==='HEAD'?undefined:b); };
    const f=files.get(p); if(f&&f.at===st.mtimeMs) return send(f);
    fs.readFile(p,(e,raw)=>{ if(e){ s.writeHead(404); return s.end('Not found'); } const n={at:st.mtimeMs,raw,gz:zlib.gzipSync(raw,{level:9}),tag:'W/"'+crypto.createHash('sha1').update(raw).digest('hex').slice(0,16)+'"'}; files.set(p,n); send(n); }); });
});
const wss=new WebSocketServer({server,path:'/ws',maxPayload:8192,verifyClient:allow}), rooms=new Map(); let next=1;
const LIMIT=16, ALL=300, PER_IP=16, ips=new Map(); // players per room, connections in total, connections per address
const ipOf=q=>process.env.RENDER?String(q.headers['x-forwarded-for']||'').split(',')[0].trim()||'?':q.socket.remoteAddress; // Render's proxy sets the header
// Only this site's own pages may connect, and nobody can take every seat.
function allow({req}){ let host=''; try{ host=new URL(req.headers.origin).host; }catch{ return false; } return host===req.headers.host&&wss.clients.size<ALL&&(ips.get(ipOf(req))||0)<PER_IP; }
wss.on('connection',(ws,req)=>{
  const ip=ipOf(req); ips.set(ip,(ips.get(ip)||0)+1);
  const id='p'+(next++).toString(36), mine=new Set(); let budget=120; ws.alive=true; ws.on('pong',()=>ws.alive=true); ws.on('error',()=>{});
  const refill=setInterval(()=>budget=Math.min(120,budget+60),1000);
  const cast=(r,m)=>{ const s=JSON.stringify({...m,r}); for(const [k,v] of rooms.get(r)||[]) if(k!==id&&v.ws.readyState===1&&v.ws.bufferedAmount<262144) v.ws.send(s); };
  const leave=r=>{ if(!mine.delete(r)) return; const R=rooms.get(r); R?.delete(id); cast(r,{t:'left',id}); if(R&&!R.size) rooms.delete(r); };
  ws.on('message',raw=>{
    if(--budget<0) return; let m; try{ m=JSON.parse(raw); }catch{ return; }
    const r=m&&m.r; if(typeof r!=='string'||!/^[a-z0-9][a-z0-9_.-]{0,47}$/.test(r)) return;
    if(m.t==='join'&&!mine.has(r)&&mine.size<4){ const R=rooms.get(r)||new Map(); if(R.size>=LIMIT&&r!=='lobby') return; const peers={}; for(const [k,v] of R) peers[k]=v.p; R.set(id,{ws,p:{}}); rooms.set(r,R); mine.add(r); ws.send(JSON.stringify({t:'joined',r,me:id,peers})); }
    else if(m.t==='leave') leave(r);
    else if(m.t==='set'&&mine.has(r)&&m.p&&typeof m.p==='object'&&!Array.isArray(m.p)){ const e=rooms.get(r).get(id), n={...e.p,...m.p}; if(JSON.stringify(n).length>4096) return; e.p=n; cast(r,{t:'set',id,p:m.p}); }
  });
  ws.on('close',()=>{ clearInterval(refill); const n=ips.get(ip)-1; n>0?ips.set(ip,n):ips.delete(ip); for(const r of [...mine]) leave(r); });
});
setInterval(()=>{ for(const ws of wss.clients){ if(!ws.alive){ ws.terminate(); continue; } ws.alive=false; ws.ping(); } },20000);
server.listen(PORT,()=>console.log(`Saltwater City is running on http://localhost:${PORT}`));
process.on('SIGTERM',()=>{ for(const ws of wss.clients) ws.close(1001); server.close(()=>process.exit(0)); setTimeout(()=>process.exit(0),3000).unref(); });
