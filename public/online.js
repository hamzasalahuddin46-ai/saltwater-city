// Servers, other players, chat and crew races. Works over Net (net.js).
const PUBLIC_MAX=12, CHAT_KEEP=4;
const cleanCfg=c=>({n:txt(c?.n,24)||'Private server',max:Math.round(num(c?.max,2,16,8)),traffic:Math.round(num(c?.traffic,0,2,1)),cops:c?.cops?1:0,time:TIMES[c?.time]?c.time:'sunset'});
const Online={
  room:null, lobby:null, name:'', code:'', cfg:null, peers:new Map(), said:[], seq:0, log:[], muted:new Set(), sendT:0, crew:null, busy:false, err:'', state:'idle',
  async connect(){ if(Net.join&&Net.ready) return true; this.state='connecting'; ui.online(); const j=await Net.start(); this.state=j?'ok':'none'; if(!j) Net.ready=null; ui.online(); return !!j; },
  async openLobby(){ if(!await this.connect()) return; if(!this.lobby){ try{ this.lobby=await Net.join('lobby'); this.lobby.set({sv:this.sv||''}); }catch{ this.lobby=null; } } ui.online(); },
  counts(){ const n={}; for(const q of this.lobby?.peers()||[]){ const s=txt(q.p.sv,20); if(/^public-\d+$/.test(s)) n[s]=(n[s]||0)+1; } return n; },
  myName(){ return txt(S.name,16)||'Driver'; },
  async joinPublic(want){ if(this.busy) return; this.busy=true; this.err=''; ui.online(); await this.openLobby(); if(this.state==='none'){ this.busy=false; return ui.online(); } await new Promise(f=>setTimeout(f,700));
    const n=this.counts(), order=[...Array(20)].map((_,i)=>'public-'+(i+1)).filter(s=>(n[s]||0)<PUBLIC_MAX).sort((a,b)=>(n[b]||0)-(n[a]||0)||parseInt(a.slice(7))-parseInt(b.slice(7)));
    for(const s of want?[want]:order.slice(0,4)) if(await this.enter(s,'',{n:'Free online '+s.slice(7),max:PUBLIC_MAX,traffic:1,cops:1,time:'sunset'},'public')) break; this.busy=false; ui.online(); },
  async create(cfg){ if(this.busy) return; this.busy=true; this.err=''; ui.online(); if(await this.connect()){ const code=newCode(); await this.enter('priv-'+code.toLowerCase(),code,cleanCfg(cfg),'host'); } this.busy=false; ui.online(); },
  async joinCode(v){ const code=v.toUpperCase().replace(/[^A-Z0-9]/g,''); if(this.busy) return; if(code.length!==6){ this.err='Codes are 6 letters and numbers.'; return ui.online(); } this.busy=true; this.err=''; ui.online(); if(await this.connect()) await this.enter('priv-'+code.toLowerCase(),code,null,'guest'); this.busy=false; ui.online(); },
  async enter(name,code,cfg,how){
    await this.leave(true); let room; try{ room=await Net.join(name); }catch(e){ this.err='Could not reach that server. Try again in a moment.'; return false; }
    // Wait for the people already here before deciding whether it exists or is full
    let others=[]; for(let i=0;i<(how==='guest'?16:7);i++){ await new Promise(f=>setTimeout(f,200)); others=room.peers().filter(q=>!q.me&&q.p.n); if(others.length&&others.some(q=>q.p.cfg)) break; }
    if(how==='guest'&&!others.length){ room.leave(); this.err='Nobody is on a server with that code. Check it with the host. A private server closes when everyone leaves.'; return false; }
    const theirs=others.find(q=>q.p.cfg)?.p.cfg; if(how!=='host'&&theirs) cfg=how==='public'?cfg:cleanCfg(theirs); cfg??=cleanCfg({});
    if(others.length>=cfg.max){ room.leave(); this.err='That server is full.'; return false; }
    Object.assign(this,{room,name,code,cfg,said:[],log:[],crew:null,sv:how==='public'?name:'private'}); this.lobby?.set({sv:this.sv}); if(G.job) endJob(); G.heat=0; G.cfg=cfg; setTraffic([0,12,24][cfg.traffic]); applyTime(cfg.time); if(S.time!==cfg.time) this.oldTime=S.time;
    if(P.foot) enterOwn(); place(50+others.length*9,404.5,Math.PI/2); // everyone starts together on the beachfront
    this.sync(true); this.line('',`You joined ${cfg.n}`); toast(cfg.n,code?`Code ${code}`:'Free online server'); closeMenu(); ui.online(); return true; },
  async leave(quiet){ const r=this.room; if(!r) return; this.room=null; r.leave(); for(const q of this.peers.values()) this.gone(q); this.peers.clear(); this.crew=null; if(G.race?.crew) endRace(); this.sv=''; this.lobby?.set({sv:''}); G.cfg={traffic:2,cops:1}; setTraffic(24); applyTime(S.time); if(!quiet) toast('Left the server','Back to solo'); ui.online(); ui.chat(); },
  sync(full){ if(!this.room) return; const c=P.car, m=me(), r=v=>Math.round(v*100)/100, p={x:r(m.x),y:r(m.y),z:r(m.z),h:r(m.h%TAU),v:[r(m.vx||0),r(m.vz||0)],st:r(c.steer),f:P.foot?1:0,c:c.id,k:c.color,d:S.driver,s:stars()};
    if(full){ Object.assign(p,{n:this.myName(),cfg:this.cfg,ch:this.said,race:null,rp:null}); this.sent={}; }
    for(const k in p){ const j=JSON.stringify(p[k]); if(this.sent[k]===j) delete p[k]; else this.sent[k]=j; } // only what changed goes out
    if(Object.keys(p).length) this.room.set(p); },
  tick(dt){
    this.ticked=performance.now();
    if(!this.room) return; if((this.sendT-=dt)<=0){ this.sendT=.1; this.sync(); }
    const live=new Set(); for(const q of this.room.peers()){ if(q.me||!q.p.n) continue; live.add(q.id); let o=this.peers.get(q.id); if(!o){ if(this.peers.size>20) continue; o={id:q.id,name:txt(q.p.n,16)||'Driver',heard:new Set(),x:num(q.p.x,-600,600),z:num(q.p.z,-600,600),y:0,h:num(q.p.h,-9,9),vx:0,vz:0,w:0,vf:0,steer:0,mass:1,fixed:true,pitch:0,roll:0,spin:0,air:0,sx:null,first:true}; this.peers.set(q.id,o); this.line('',`${o.name} is here`); ui.online(); } if(o.raw!==q.p) this.read(o,q.p); }
    for(const [id,o] of this.peers) if(!live.has(id)){ this.gone(o); this.peers.delete(id); this.line('',`${o.name} left`); ui.online(); }
    const C=this.crew; if(C&&!C.done){ const a=Math.ceil(C.t); C.t=(C.end-performance.now())/1000; if(Math.ceil(C.t)!==a) ui.online(); if(C.t<=0){ C.done=true; if(C.in){ const ids=[...this.room.peers()].filter(q=>q.me||q.p.rp?.id===C.id).map(q=>[q.id,q.me]).sort((x,y)=>x[0]<y[0]?-1:1); closeMenu(); C.n=ids.length; startRace(TRACKS[C.track],[],1,true,Math.max(0,ids.findIndex(q=>q[1]))); big(TRACKS[C.track].name,`${C.n} on the grid`); } } }
    if(G.race?.crew&&C){ if(G.race.i!==C.sent){ C.sent=G.race.i; this.room.set({rp:{id:C.id,i:G.race.i,t:0}}); } G.race.pos=this.rank(); }
  },
  read(o,p){ o.raw=p; const nm=txt(p.n,16)||'Driver'; if(nm!==o.name){ o.name=nm; o.key=''; }
    o.tx=num(p.x,-600,600); o.tz=num(p.z,-600,600); o.ty=num(p.y,-5,60); o.th=num(p.h,-9,9); o.vx=num(p.v?.[0],-120,120); o.vz=num(p.v?.[1],-120,120); o.steer=num(p.st,-1,1); o.foot=p.f===1; o.stars=Math.round(num(p.s,0,5)); o.age=0;
    const car=CARS.some(c=>c.id===p.c)||EXTRA[p.c]?p.c:'pip', col=/^#[0-9a-f]{6}$/i.test(p.k)?p.k:'#ff6b4a', d=DRIVERS.some(q=>q.id===p.d)?p.d:'rio', key=[car,col,d,o.name].join();
    if(key!==o.key){ o.key=key; this.gone(o); o.sp=spec(car); o.id2=car; o.mass=o.sp.mass||1; o.mesh=carMesh(o.sp,col); o.person=personMesh(DRIVERS.find(q=>q.id===d).look); o.tag=nameTag(o.name); scene.add(o.mesh,o.person,o.tag); }
    if(o.first){ o.first=false; o.x=o.tx; o.z=o.tz; o.h=o.th; }
    for(const c of Array.isArray(p.ch)?p.ch.slice(-CHAT_KEEP):[]){ const n=num(c?.[0],0,1e9,-1), t=txt(c?.[1],140); if(n<0||!t||o.heard.has(n)) continue; o.heard.add(n); if(!this.muted.has(o.id)){ this.line(o.name,t,o.id); snd('chat'); } }
    const r=p.race; if(r&&TRACKS[r.track]&&typeof r.id==='string'&&r.id!==o.raceSeen){ o.raceSeen=r.id; const left=num(r.left,0,15,0); if(left>1&&(!this.crew||this.crew.done)&&!G.race){ this.crew={id:r.id.slice(0,24),track:r.track,t:left,end:performance.now()+left*1000,in:false,by:o.name}; toast('Crew race',`${o.name} started ${TRACKS[r.track].name}. Press ${keyName(bind('accept'))} to join`,'gold'); snd('go'); ui.online(); } } },
  gone(o){ for(const k of ['mesh','person','tag']) if(o[k]) scene.remove(o[k]); },
  cars(){ return this.room?[...this.peers.values()].filter(o=>o.mesh&&!o.foot&&!o.first):[]; },
  view(dt){ for(const o of this.peers.values()){ if(!o.mesh) continue; o.age+=dt; const e=Math.min(o.age,.5), gx=o.tx+o.vx*e, gz=o.tz+o.vz*e, far=Math.hypot(gx-o.x,gz-o.z)>25, k=far?1:Math.min(1,dt*11); o.x+=(gx-o.x)*k+(far?0:o.vx*dt*(1-k)*.6); o.z+=(gz-o.z)*k+(far?0:o.vz*dt*(1-k)*.6); o.y+=(o.ty-o.y)*Math.min(1,dt*14); o.h+=angDiff(o.th,o.h)*Math.min(1,dt*12); const v=Math.hypot(o.vx,o.vz); o.vf=v*Math.sign(o.vx*Math.sin(o.h)+o.vz*Math.cos(o.h)||1);
      o.mesh.visible=!o.foot; o.person.visible=o.foot; if(o.foot){ o.person.position.set(o.x,o.y,o.z); o.person.rotation.y=o.h; animPerson(o.person,v,dt); } else poseCar(o,dt,false); o.tag.position.set(o.x,o.y+2.7,o.z); const D=camera.position.distanceTo(o.tag.position), s=clamp(D*.055,.7,7); o.tag.scale.set(s*4,s,1); o.tag.visible=D<420; } },
  say(t){ t=txt(t,140); if(!t||!this.room) return; const now=performance.now(); if(now-(this.last||0)<600) return toast('Slow down','One message at a time'); this.last=now; this.said=[...this.said,[++this.seq,t]].slice(-CHAT_KEEP); this.room.set({ch:this.said}); this.line(this.myName(),t,'me'); },
  line(who,text,id){ this.log.push({who,text,id,at:Date.now()}); if(this.log.length>80) this.log.shift(); ui.chat(); },
  mute(id){ this.muted.has(id)?this.muted.delete(id):this.muted.add(id); ui.online(); ui.chat(); },
  callRace(track){ if(!this.room||G.race||G.job||this.crew&&!this.crew.done) return; const id=newCode(); this.crew={id,track,t:10,end:performance.now()+10000,in:true,by:'You'}; this.room.set({race:{id,track,left:10},rp:{id,i:0,t:0}}); setTimeout(()=>this.room?.set({race:null}),4000); this.line('',`You started a race: ${TRACKS[track].name}`); ui.online(); },
  joinRace(){ const C=this.crew; if(!C||C.done||C.in) return; C.in=true; this.room.set({rp:{id:C.id,i:0,t:0}}); toast('You are in','The grid forms when the timer ends'); ui.online(); },
  field(){ const C=this.crew; return C?[...this.peers.values()].filter(o=>o.raw.rp?.id===C.id).map(o=>({name:o.name,i:num(o.raw.rp.i,0,999),t:num(o.raw.rp.t,0,9999)})):[]; },
  rank(){ const mine=G.race?.i||0; return 1+this.field().filter(q=>q.t>0||q.i>mine).length; },
};
Net.lost=()=>{ if(Online.room||Online.lobby){ Online.lobby=null; Online.leave(true); Online.state='idle'; toast('Disconnected','Lost the connection to the server','red'); ui.online(); } };
function crewDone(r){ const f=Online.field(), pos=1+f.filter(q=>q.t>0).length, n=f.length+1; Online.room?.set({rp:{id:Online.crew.id,i:r.i,t:Math.round(r.t*100)/100}}); endRace(); const w=['1st','2nd','3rd'][pos-1]||pos+'th'; big(n>1?`${w} of ${n}`:'Finished',time(r.t),'gold'); snd('win'); Online.line('',`You finished ${w} in ${time(r.t)}`); if(n>1) pay([1500,800,400][pos-1]||150,'Crew race'); }
function nameTag(n){ const t=canvasTex(512,128,(g,w,h)=>{ g.font='700 58px "Barlow",sans-serif'; g.textAlign='center'; g.textBaseline='middle'; g.lineWidth=12; g.lineJoin='round'; g.strokeStyle='rgba(12,40,46,.85)'; g.strokeText(n,w/2,h/2,w-20); g.fillStyle='#fff'; g.fillText(n,w/2,h/2,w-20); }); const s=new THREE.Sprite(new THREE.SpriteMaterial({map:t,depthTest:false,transparent:true,fog:false})); s.renderOrder=9; return s; }

setInterval(()=>{ if(performance.now()-(Online.ticked||0)>400) Online.tick(.5); },500); // browsers pause drawing in hidden or covered windows; stay present on the server
