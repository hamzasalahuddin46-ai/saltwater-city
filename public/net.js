// Online play. One interface, two carriers: the live room of a published Claude page, or this game's own server.js.
// A room is {peers(): [{id, me, p}], set(patch), leave()}; p is the state object each player keeps current.
const Net = {
  ready:null, how:'', 
  start(){ return this.ready ??= (async()=>{
    if(window.claude?.use){ const r=await window.claude.use('room'); if(!r) return null; this.how='claude';
      for(let i=0;i<40&&!r.connected();i++) await new Promise(f=>setTimeout(f,150));
      return this.join=async name=>{ const n=await r.join(name); return { peers:()=>n.peers().map(q=>({id:q.peer,me:q.sameTab,p:q.presence||{}})), set:p=>n.presence(p).catch(()=>{}), leave:()=>n.leave().catch(()=>{}) }; }; }
    return this.socket();
  })().catch(()=>null); },
  socket(){ return new Promise(done=>{
    if(!location.protocol.startsWith('http')) return done(null);
    const rooms=new Map(), wait=new Map(); let ws; try{ ws=new WebSocket(location.origin.replace(/^http/,'ws')+'/ws'); }catch{ return done(null); }
    const send=m=>ws.readyState===1&&ws.send(JSON.stringify(m)), t=setTimeout(()=>done(null),6000);
    ws.onopen=()=>{ clearTimeout(t); this.how='server'; done(this.join=name=>new Promise((ok,no)=>{ const to=setTimeout(()=>{ wait.delete(name); no(new Error('No answer from the server')); },8000); wait.set(name,r=>{ clearTimeout(to); ok(r); }); send({t:'join',r:name}); })); };
    ws.onerror=()=>{ clearTimeout(t); done(null); };
    ws.onclose=()=>{ rooms.clear(); this.ready=null; this.lost?.(); };
    ws.onmessage=e=>{ const m=JSON.parse(e.data), R=rooms.get(m.r);
      if(m.t==='joined'){ const peers=new Map(Object.entries(m.peers)); peers.set(m.me,{}); rooms.set(m.r,peers); wait.get(m.r)?.({ peers:()=>[...peers].map(([id,p])=>({id,me:id===m.me,p})), set:p=>{ const o={...peers.get(m.me),...p}; peers.set(m.me,o); send({t:'set',r:m.r,p}); }, leave:()=>{ rooms.delete(m.r); send({t:'leave',r:m.r}); } }); wait.delete(m.r); }
      else if(!R) return; else if(m.t==='set') R.set(m.id,{...R.get(m.id),...m.p}); else if(m.t==='left') R.delete(m.id); };
  }); },
};
// Everything another player sends is untrusted: force numbers and short text.
const num=(v,a,b,d=0)=>Number.isFinite(v)?clamp(v,a,b):d;
const txt=(v,n)=>typeof v==='string'?v.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,n):'';
const newCode=()=>{ const a='ABCDEFGHJKMNPQRSTUVWXYZ23456789', r=crypto.getRandomValues(new Uint8Array(6)); return [...r].map(v=>a[v%a.length]).join(''); };
