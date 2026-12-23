// Rules, missions, police, traffic, players and the frame loop.
const SAVE='saltwater-city-1';
const S=Object.assign({cash:0,done:{},stats:{},claimed:{},cars:['pip'],car:'pip',drivers:['rio'],driver:'rio',shells:[],name:'',sound:true,time:'sunset',seen:0,sens:1,quality:'auto',keys:{}},(()=>{ try{ return JSON.parse(localStorage.getItem(SAVE))||{}; }catch{ return {}; } })());
const save=()=>{ try{ localStorage.setItem(SAVE,JSON.stringify(S)); }catch{} };
const G={ t:0, menu:true, paused:false, heat:0, seenT:99, bustT:0, cd:0, power:0, drift:0, driftT:0, combo:0, cars:[], cops:[], peds:[], rivals:[], parked:[], debris:[], job:null, way:null, cfg:{traffic:2,cops:1}, retry:null, keys:{}, prompt:null, shake:0 };
const P={ foot:false, x:50, z:404.5, y:0, h:Math.PI/2, sp:0, car:null, mesh:null, camYaw:Math.PI/2, look:0, lookT:0, pitch:.17, zoom:6.4, jy:0, vy:0 };
const drv=()=>DRIVERS.find(d=>d.id===S.driver), pas=(k,d=1)=>drv().p[k]??d;
const calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
const stars=()=>Math.min(5,Math.floor(G.heat));
const pt=([x,z])=>[x*U,z*U];
const rnd=(a,b)=>a+Math.random()*(b-a), any=a=>a[Math.floor(Math.random()*a.length)];

let renderer,scene,camera;
function initGraphics(){
  renderer=new THREE.WebGLRenderer({canvas:$('#view'),antialias:false,powerPreference:'high-performance'});   renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFSoftShadowMap; renderer.toneMapping=THREE.ACESFilmicToneMapping; 
  scene=new THREE.Scene(); camera=new THREE.PerspectiveCamera(62,1,.12,3000);
  buildWorld(scene); applyTime(S.time);
  G.beams=[0,1,2].map(i=>{ const g=new THREE.Group(), c=['#ff6b4a','#ffc928','#2fd0c8'][i]; const m=new THREE.Mesh(new THREE.CylinderGeometry(3.4,3.4,16,28,1,true),new THREE.MeshBasicMaterial({color:c,transparent:true,opacity:.2,side:THREE.DoubleSide,depthWrite:false,alphaMap:canvasTex(4,64,(q,w,h)=>{ const l=q.createLinearGradient(0,0,0,h); l.addColorStop(0,'#000'); l.addColorStop(1,'#fff'); q.fillStyle=l; q.fillRect(0,0,w,h); },false)})); m.position.y=8; const r=new THREE.Mesh(new THREE.TorusGeometry(3.4,.14,6,36).rotateX(Math.PI/2),new THREE.MeshBasicMaterial({color:c})); r.position.y=.3; g.add(m,r); return g; });
  G.markers=JOBS.map(j=>{ const m=G.beams[0].clone(); const [x,z]=pt(j.at); m.position.set(x,0,z); m.visible=false; scene.add(m); return m; });
  G.shops=[[1.5,-1],[-2,2.5],[3,1.5]].map(p=>{ const m=G.beams[2].clone(); const [x,z]=pt(p); m.position.set(x,0,z); scene.add(m); return {x,z,m}; });
  G.goal=G.beams[1]; G.goal.visible=false; scene.add(G.goal);
  G.lamp=new THREE.SpotLight('#fff0cc',0,75,.5,.6,1.1); scene.add(G.lamp,G.lamp.target);
  G.arrow=new THREE.Mesh(new THREE.ConeGeometry(.32,1.2,4).rotateX(Math.PI/2),new THREE.MeshBasicMaterial({color:'#ffc928'})); G.arrow.visible=false; scene.add(G.arrow);
  // Smoke and sparks share one pool
  const n=160; G.puffs=[...Array(n)].map(()=>({life:0})); G.puffM=new THREE.InstancedMesh(new THREE.PlaneGeometry(2.6,2.6),new THREE.MeshBasicMaterial({transparent:true,opacity:.5,depthWrite:false,map:canvasTex(128,128,(q)=>{ const R=rng(4); for(let i=0;i<46;i++){ const a=R()*7,d=R()*34,x=64+Math.cos(a)*d,y=64+Math.sin(a)*d,l=q.createRadialGradient(x,y,0,x,y,26); l.addColorStop(0,'rgba(255,255,255,.13)'); l.addColorStop(1,'rgba(255,255,255,0)'); q.fillStyle=l; q.fillRect(0,0,128,128); } })}),n); G.puffM.frustumCulled=false; for(let i=0;i<n;i++) G.puffM.setColorAt(i,new THREE.Color('#fff')); scene.add(G.puffM); G.puffI=0;
  // Tyre marks ring buffer
  G.skN=700; G.skI=0; const sg=new THREE.BufferGeometry(); sg.setAttribute('position',new THREE.BufferAttribute(new Float32Array(G.skN*18),3)); G.sk=new THREE.Mesh(sg,new THREE.MeshBasicMaterial({color:'#16181b',transparent:true,opacity:.42,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2})); G.sk.frustumCulled=false; scene.add(G.sk);
  for(const o of [...G.beams,...G.markers,...G.shops.map(s=>s.m),G.puffM,G.sk,G.arrow]) o.traverse(q=>q.userData.noAO=true);
  Q.auto=S.quality==='auto'; setQuality(Q.auto?(TOUCH?0:2):+S.quality); addEventListener('resize',resize); resize();
}
function applyTime(t){ setTime(scene,renderer,t); scene.environment=W.env; scene.environmentIntensity=W.envI; }
function resize(){ const w=innerWidth,h=innerHeight; renderer.setSize(w,h,false); composer?.setPixelRatio(renderer.getPixelRatio()); composer?.setSize(w,h); camera.aspect=w/h; frameMenu(); camera.updateProjectionMatrix(); }
function frameMenu(){ const w=innerWidth,h=innerHeight; if(!G.menu) camera.clearViewOffset(); else if(w>=720) camera.setViewOffset(w,h,-Math.min(250,w*.24),0,w,h); else camera.setViewOffset(w,h,0,h*.27,w,h); }
function puff(x,y,z,c,s=.5,up=1.4,life=.8,v=1){ const p=G.puffs[G.puffI=(G.puffI+1)%G.puffs.length]; Object.assign(p,{x,y,z,s,life,max:life,vx:rnd(-v,v),vz:rnd(-v,v),vy:up}); G.puffM.setColorAt(G.puffI,new THREE.Color(c)); G.puffM.instanceColor.needsUpdate=true; }
function skid(c){ const a=G.sk.geometry.attributes.position; for(const s of [-1,1]){ const r=buildCarGeo(c.sp.shape,'').S, ox=Math.cos(c.h)*s*r.w*.42+Math.sin(c.h)*r.ax[0], oz=-Math.sin(c.h)*s*r.w*.42+Math.cos(c.h)*r.ax[0], x=c.x+ox, z=c.z+oz, k=s<0?'s0':'s1', o=c[k]; if(o&&Math.hypot(x-o[0],z-o[1])<4){ const dx=x-o[0],dz=z-o[1],l=Math.hypot(dx,dz)||1,nx=-dz/l*.13,nz=dx/l*.13,y=c.y+.045; a.array.set([o[0]-nx,y,o[1]-nz,x+nx,y,z+nz,o[0]+nx,y,o[1]+nz,o[0]-nx,y,o[1]-nz,x-nx,y,z-nz,x+nx,y,z+nz],G.skI*18); G.skI=(G.skI+1)%G.skN; a.needsUpdate=true; } c[k]=[x,z]; } }

// ---- money, progress ----
const has=n=>!n||(n.job?S.done[n.job]:S.claimed[n.ch]);
const needText=n=>n.job?`Finish “${JOBS.find(j=>j.id===n.job).name}”`:`Complete “${CHALLENGES.find(c=>c.id===n.ch).name}”`;
const jobOpen=j=>Object.keys(S.done).length>=j.after;
function pay(n,why){ n=Math.round(n*pas('cash')); S.cash+=n; toast(`+$${n.toLocaleString()}`,why,'gold'); snd('cash'); save(); ui.cash(); }
function stat(k,v,max){ const o=S.stats[k]||0; S.stats[k]=max?Math.max(o,v):o+v; for(const c of CHALLENGES) if(c.stat===k&&!S.claimed[c.id]&&S.stats[k]>=c.goal){ S.claimed[c.id]=1; pay(c.cash,`Challenge complete: ${c.name}`); announceUnlocks({ch:c.id}); } }
function announceUnlocks(n){ for(const c of [...CARS,...DRIVERS]) if(c.need&&(n.job&&c.need.job===n.job||n.ch&&c.need.ch===n.ch)) setTimeout(()=>toast(`${c.name} unlocked`,`Now for sale in ${CARS.includes(c)?'the garage':'drivers'}: $${c.price.toLocaleString()}`),1600); }

// ---- vehicles ----
function addMesh(c){ c.mesh=carMesh(c.sp,c.color); scene.add(c.mesh); return c; }
function drop(c){ if(c?.mesh) scene.remove(c.mesh); }
function setCar(id,x,z,h,color){ drop(P.car); P.car=addMesh(newCar(id,x,z,h,color)); P.car.mine=true; return P.car; }
function setDriver(){ if(P.mesh) scene.remove(P.mesh); P.mesh=personMesh(drv().look); P.mesh.traverse(o=>o.userData.me=1); scene.add(P.mesh); }
const me=()=>P.foot?P:P.car;
function place(x,z,h){ P.foot=false; const c=P.car; Object.assign(c,{x,z,h,y:groundAt(x,z),vx:0,vz:0,vy:0,w:0,air:0,slope:0,s0:null,s1:null}); P.camYaw=h; P.mesh.visible=false; }
function curb(x,z){ // nearest safe spot in a street lane
  const rx=clamp(Math.round(x/U),-N,N)*U, rz=clamp(Math.round(z/U),-N,N)*U; let q; if(Math.abs(x-rx)<Math.abs(z-rz)) q=[rx-4.5,clamp(z,-390,390),0]; else q=[clamp(x,-390,390),rz+4.5,Math.PI/2]; return q; }
function recover(){ const m=me(), [x,z,h]=curb(m.x,m.z); if(P.foot){ P.x=x; P.z=z; } else place(x,z,h); }

function spawnTraffic(c,near){
  const m=me(); for(let t=0;t<14;t++){ const i=Math.floor(rnd(-N,N+1)), j=Math.floor(rnd(-N,N+1)), d=Math.floor(Math.random()*4), [fx,fz]=DIRS[d]; if(Math.abs(i+fx)>N||Math.abs(j+fz)>N) continue;
    const f=rnd(20,75), x=i*U+fx*f-fz*4.5, z=j*U+fz*f+fx*4.5, D=Math.hypot(x-m.x,z-m.z); if(D<(near?25:110)||D>330) continue; if(G.cars.some(o=>o!==c&&Math.hypot(o.x-x,o.z-z)<12)) continue;
    Object.assign(c,{x,z,h:d*Math.PI/2,d,i:i+fx,j:j+fz,wp:0,v:10,vx:0,vz:0,vy:0,y:0,w:0,loose:0,ghosted:0}); return true; } return false; }
function setTraffic(n){ while(G.cars.length>n) drop(G.cars.pop()); while(G.cars.length<n){ const id=any(TRAFFIC), sp=spec(id), c=newCar(id,0,0,0,id==='taxi'||id==='van'?sp.color:any(['#ff6b4a','#2aa7a0','#f4f1e8','#e0a72e','#3f6fb5','#8fa3a8','#c4263a','#23262e'])); addMesh(c); if(!spawnTraffic(c,true)){ c.x=9999; c.i=c.j=c.d=0; } G.cars.push(c); } }
function trafficStep(c,dt){
  const m=me(); if(Math.hypot(c.x-m.x,c.z-m.z)>340) spawnTraffic(c);
  if(c.x>9000) return;
  if(c.loose>0){ c.loose-=dt; drive(c,dt,{thr:0,steer:0,hb:true}); if(Math.abs(c.x)>SHORE||Math.abs(c.z)>SHORE) spawnTraffic(c); if(c.loose<=0){ c.v=0; } return; }
  const [fx,fz]=DIRS[c.d], nx=c.i*U, nz=c.j*U; let tx=nx-fx*13-fz*4.5, tz=nz-fz*13+fx*4.5, stop=false;
  if(c.wp===1){ const [gx,gz]=DIRS[c.nd]; tx=nx+gx*13-gz*4.5; tz=nz+gz*13+gx*4.5; }
  const dist=Math.hypot(tx-c.x,tz-c.z);
  if(c.wp===0&&dist<9&&G.sig!==c.d%2) stop=true;
  if(dist<2.5){ if(c.wp===0){ if(!stop||dist>2.5){ const o=[0,1,3].map(k=>(c.d+k)%4).filter(d=>Math.abs(c.i+DIRS[d][0])<=N&&Math.abs(c.j+DIRS[d][1])<=N); c.nd=o.includes(c.d)&&Math.random()<.55?c.d:any(o); c.wp=1; } } else { c.d=c.nd; c.i+=DIRS[c.d][0]; c.j+=DIRS[c.d][1]; c.wp=0; } }
  const s=Math.sin(c.h), k=Math.cos(c.h); let lim=c.wp?8:14;
  const ahead=o=>{ const dx=o.x-c.x,dz=o.z-c.z,a=dx*s+dz*k,b=Math.abs(-dx*k+dz*s); if(a>0&&a<12+c.v*.5&&b<2) lim=Math.min(lim,Math.max(0,(a-6.5)*1.2)); };
  for(const o of G.cars) if(o!==c&&Math.cos(o.h-c.h)>.3) ahead(o); ahead(m); if(stop) lim=0; for(const o of G.peds) if(o.down<=0) { const dx=o.x-c.x,dz=o.z-c.z; if(Math.abs(dx)+Math.abs(dz)<9) ahead(o); }
  if(lim<1&&!stop){ c.wait=(c.wait||0)+dt; if(c.wait>7&&Math.hypot(c.x-m.x,c.z-m.z)>50){ c.wait=0; spawnTraffic(c); } if(c.wait>2.5&&c.wait-dt<=2.5&&Math.hypot(c.x-m.x,c.z-m.z)<14) snd('horn',.25); } else c.wait=0;
  c.v+=clamp(lim-c.v,-22*dt,7*dt); const a=angDiff(Math.atan2(tx-c.x,tz-c.z),c.h); c.h+=clamp(a,-2.6*dt,2.6*dt)*Math.min(1,c.v/3); c.steer=clamp(-a*2,-1,1);
  c.vx=Math.sin(c.h)*c.v; c.vz=Math.cos(c.h)*c.v; c.vf=c.v; c.x+=c.vx*dt; c.z+=c.vz*dt; c.y=groundAt(c.x,c.z); c.braking=lim<c.v-1||stop;
}

// ---- pedestrians ----
function spawnPed(o){ const m=me(); for(let t=0;t<10;t++){ const i=clamp(Math.floor(m.x/U)+Math.floor(rnd(-2,3)),-N,N-1), j=clamp(Math.floor(m.z/U)+Math.floor(rnd(-2,3)),-N,N-1); Object.assign(o,{i,j,s:rnd(0,308),dir:any([-1,1]),down:0,flee:0,v:rnd(1.2,1.9),vx:0,vz:0,vy:0,hop:0}); pedPos(o); const D=Math.hypot(o.x-m.x,o.z-m.z); if(D>30&&D<190) return; } }
function pedPos(o){ const R=36.6,L=R*2, s=((o.s%(L*4))+L*4)%(L*4), k=Math.floor(s/L), f=s-k*L-R, q=[[f,-R],[R,f],[-f,R],[-R,-f]][k], cx=(o.i+.5)*U, cz=(o.j+.5)*U; o.x=cx+q[0]; o.z=cz+q[1]; o.h=[1,0,3,2][k]*Math.PI/2+(o.dir<0?Math.PI:0); }
function setPeds(n){ while(G.peds.length>n) scene.remove(G.peds.pop().mesh); while(G.peds.length<n){ const o={mesh:personMesh({skin:any(['#f0c9a8','#c98d62','#8a5a3c','#5f3b26']),hair:any(['#17110d','#6d3f1e','#d9b36a','#8d8f92']),top:any(['#13a5a0','#ff6b4a','#f4f1e8','#ffc928','#3f6fb5','#c4263a']),legs:any(['#2c4a66','#30343c','#c9b48c']),hat:any(['','','cap','bun','brim'])})}; scene.add(o.mesh); spawnPed(o); G.peds.push(o); } }
function pedStep(o,dt){
  const m=me(); if(Math.hypot(o.x-m.x,o.z-m.z)>230) spawnPed(o);
  if(o.down>0){ o.down-=dt; o.x+=o.vx*dt; o.z+=o.vz*dt; o.hop=Math.max(0,o.hop+o.vy*dt); o.vy-=18*dt; if(!o.hop){ o.vx*=1-4*dt; o.vz*=1-4*dt; } o.mesh.position.set(o.x,.25+o.hop,o.z); o.mesh.rotation.set(-1.5*Math.min(1,o.down),o.h,0,'YXZ'); if(o.down<=0){ o.flee=4; } return; }
  const c=P.foot?null:P.car, sp=c?Math.hypot(c.vx,c.vz):0, dx=c?o.x-c.x:0, dz=c?o.z-c.z:0, d=c?Math.hypot(dx,dz):99;
  if(c&&d<1.9&&sp>5&&!G.ghost&&Math.abs(c.y-.15)<1){ o.down=3.2; o.vx=c.vx*.55+dx*2; o.vz=c.vz*.55+dz*2; o.vy=4+sp*.1; o.hop=.1; snd('hit',.4); crime(.8,'Pedestrian hit'); return; }
  if(c&&d<15&&sp>10&&(c.vx*dx+c.vz*dz)>0) o.flee=Math.max(o.flee,1.2);
  if(o.flee>0){ o.flee-=dt; o.s+=o.dir*4.6*dt; } else o.s+=o.dir*o.v*dt;
  pedPos(o); o.mesh.position.set(o.x,groundAt(o.x,o.z),o.z); o.mesh.rotation.set(0,o.h,0); if(d<90||!c) animPerson(o.mesh,o.flee>0?4.6:o.v,dt);
}

// ---- police ----
function crime(n,why){ if(!G.cfg.cops) return; const a=stars(); G.heat=Math.min(5.4,Math.max(G.heat,.2)+n); G.seenT=stars()>a?-5:Math.min(G.seenT,0); if(stars()>a){ toast(`${stars()} star${stars()>1?'s':''}`,why,'red'); snd('siren1'); } G.max=Math.max(G.max||0,stars()); }
function policeStep(dt){
  const s=stars(), m=me(), want=s?[0,1,2,3,4,6][s]:0;
  if(!s){ if(G.heat>0) G.heat=Math.max(0,G.heat-dt*.05); for(const c of G.cops) drop(c); G.cops=[]; G.bustT=0; return; }
  while(G.cops.length>want) drop(G.cops.pop());
  G.copT=(G.copT||0)-dt;
  const put=c=>{ let best=null; for(let i=-N;i<=N;i++)for(let j=-N;j<=N;j++){ const d=Math.hypot(i*U-m.x,j*U-m.z); if(d>85&&d<230){ const w=Math.random()*60+Math.abs(d-130); if(!best||w<best[0]) best=[w,i*U,j*U]; } } if(best) Object.assign(c,{x:best[1],z:best[2],h:Math.atan2(m.x-best[1],m.z-best[2]),vx:0,vz:0,stuck:0,back:0,dmg:0,far:0}); };
  if(G.cops.length<want&&G.copT<=0){ G.copT=1.6; const c=addMesh(newCar('cop',0,0,0)); put(c); G.cops.push(c); }
  let near=999;
  for(const c of G.cops){ const d=Math.hypot(c.x-m.x,c.z-m.z); near=Math.min(near,d);
    if(G.stall>0||c.dmg>100){ drive(c,dt,{thr:0,steer:0,hb:true}); if(c.dmg>100&&Math.random()<dt*9) puff(c.x,1.3,c.z,'#444',.5,2); if(c.dmg>100&&(c.far+=dt)>7) put(c); continue; }
    const lead=clamp(d/40,0,1), i=seek(c,m.x+(m.vx||0)*lead,m.z+(m.vz||0)*lead,dt,d<34); const cv=Math.hypot(c.vx,c.vz); if(Math.hypot(m.vx||0,m.vz||0)<4&&d<8+cv*cv/50) i.thr=cv>2.5&&d<6+cv*cv/50?-1:d<7?0:.4;
    drive(c,dt,i,{top:.68+s*.06,acc:.85+s*.08}); c.gas=i.thr>0; c.braking=i.thr<0; if(d>260||Math.abs(c.x)>SHORE||Math.abs(c.z)>SHORE){ c.far+=dt; if(c.far>3) put(c); } else c.far=0; }
  G.seenT=near<62&&!(G.stall>0)?0:G.seenT+dt; const need=(4+s*1.1)/pas('fade');
  if(G.seenT>need){ G.heat=0; stat('escapes',1); toast('You lost them','The police have given up','gold'); if(G.job?.step?.lose) nextStep(); }
  const speed=P.foot?0:Math.hypot(m.vx,m.vz), close=G.cops.some(c=>c.dmg<=100&&Math.hypot(c.x-m.x,c.z-m.z)<(P.foot?4.5:7.5));
  if(close&&speed<2.2&&!(G.stall>0)) G.bustT+=dt; else G.bustT=Math.max(0,G.bustT-dt*2); if(G.bustT>2.6) busted();
}
function busted(){ const fine=Math.min(1500,Math.round(S.cash*.1)); S.cash-=fine; save(); G.heat=0; G.bustT=0; big('Busted',fine?`Fined $${fine.toLocaleString()}`:'Let off with a warning','red'); failJob('You were arrested'); fixCar(); place(-104.5,-50,0); ui.cash(); }
function wrecked(why){ const fee=Math.min(400,Math.round(S.cash*.08)); S.cash-=fee; save(); big('Wrecked',why||(fee?`Towed and repaired for $${fee}`:'Towed and repaired'),'red'); for(let i=0;i<26;i++) puff(P.car.x,1,P.car.z,i%3?'#444':'#ff8a3a',rnd(.5,1.3),rnd(1,6),1.5,5); snd('boom'); failJob('Your car was wrecked'); G.heat=0; fixCar(); recover(); ui.cash(); }
function fixCar(){ P.car.dmg=0; P.car.nitro=1; }
function hurt(n){ if(n<6||G.ghost||P.foot) return; const c=P.car; if((c.hurtT||0)>G.t) n*=.35; c.hurtT=G.t+.6; c.dmg+=Math.min(24,(n-5)*1.15)*(1-c.sp.tough)*pas('dmg'); G.shake=Math.min(1,n/24); snd('crash',Math.min(1,n/22)); for(let i=0;i<5;i++) puff(c.x+Math.sin(c.h)*2,.7,c.z+Math.cos(c.h)*2,'#ffd27a',.12,3,.4,4); if(c.dmg>=100) wrecked(); }

// ---- jobs ----
const RIVALS={harbor:['marlin','marlin','corsair'],downtown:['corsair','kestrel','kestrel'],coast:['vanta','kestrel','vanta']};
function startJob(j){
  if(G.job) return; closeMenu(); G.retry=null; if(P.foot) enterOwn(); fixCar(); G.heat=0; G.max=0;
  G.job={j,i:-1,time:j.time?j.time*pas('timer'):0,score:0,wait:0};
  if(j.race){ startRace(TRACKS[j.race],RIVALS[j.race],j.skill); } else { P.car.dmg=0; big(j.name,j.brief); nextStep(); }
  ui.job(); snd('go'); }
function nextStep(){ const J=G.job; if(!J) return; J.i++; const s=J.step=J.j.steps[J.i]; if(!s) return winJob(); if(J.i&&!s.heat) snd('ping'); if(s.heat){ G.heat=s.heat; G.seenT=-10; G.copT=0; nextStep(); return; } J.goal=s.go?pt(s.go):null; ui.job(); }
function winJob(){ const j=G.job.j, first=!S.done[j.id]; S.done[j.id]=1; const n=first?j.cash:Math.round(j.cash*.35); endJob(); big('Job done',`${j.name}: $${Math.round(n*pas('cash')).toLocaleString()}`,'gold'); pay(n,first?j.name:`${j.name} (repeat)`); snd('win'); if(first){ announceUnlocks({job:j.id}); const a=JOBS.filter(q=>q.after===Object.keys(S.done).length); if(a.length) setTimeout(()=>toast('New job on the map',a.map(q=>q.name).join(', ')),3200); if(Object.keys(S.done).length===JOBS.length) setTimeout(()=>big('The island is yours','Every job finished','gold'),4500); } save(); }
function failJob(why){ if(G.race?.crew){ endRace(); return; } if(!G.job) return; const j=G.job.j; endJob(); big('Job failed',why,'red'); G.retry={j,t:12}; }
function endJob(){ G.job=null; endRace(); ui.job(); }
function startRace(tr,rivals,skill,crew,slot=0){
  endRace(); const last=tr.pts[tr.pts.length-1], [sx,sz]=pt(last), [nx,nz]=pt(tr.pts[0]), fx=Math.sign(nx-sx), fz=Math.sign(nz-sz), h=Math.atan2(fx,fz); let pts=[]; for(let l=0;l<(tr.laps||1);l++) pts=pts.concat(tr.pts);
  const at=k=>{ const s=k%2?1:-1, b=Math.floor(k/2)*8; return [sx-fx*b-fz*3.6*s,sz-fz*b+fx*3.6*s]; };
  for(const c of G.cars) if(Math.hypot(c.x-sx,c.z-sz)<45) spawnTraffic(c);
  const [x,z]=at(crew?slot:rivals.length); if(P.foot) enterOwn(); place(x,z,h); fixCar(); G.race={tr,pts,i:0,t:0,count:3.99,skill,crew,h};
  G.rivals=(rivals||[]).map((id,k)=>{ const [a,b]=at(k), c=addMesh(newCar(id,a,b,h,['#3f6fb5','#ffc928','#f4f1e8'][k])); c.i=0; c.name=['Ox','Lena','Pike'][k]; return c; }); if(G.job) G.job.goal=pt(pts[0]); }
function endRace(){ for(const c of G.rivals) drop(c); G.rivals=[]; G.race=null; }
function raceStep(dt){
  const r=G.race; if(!r) return; const o=Math.ceil(r.count); if(r.count>0){ r.count-=dt; const n=Math.ceil(r.count); if(n!==o){ count(n>0?String(n):'Go!'); snd(n>0?'ping':'go'); } return; } r.t+=dt;
  const prog=(q,i)=>{ const [a,b]=pt(r.pts[Math.min(i,r.pts.length-1)]); return i-Math.min(1,Math.hypot(q.x-a,q.z-b)/140); }, m=me(), mine=prog(m,r.i), g=pt(r.pts[r.i]);
  for(const c of G.rivals){ if(c.i>=r.pts.length){ drive(c,dt,{thr:-.2,steer:0,hb:false}); continue; } const [a,b]=pt(r.pts[c.i]); drive(c,dt,seek(c,a,b,dt,false),{top:.8*r.skill*(1+clamp((mine-prog(c,c.i))*.05,-.16,.12)),acc:r.skill,grip:1.15}); c.gas=1; if(Math.hypot(c.x-a,c.z-b)<15) c.i++; if(Math.abs(c.x)>SHORE||Math.abs(c.z)>SHORE){ const q=curb(c.x,c.z); c.x=q[0]; c.z=q[1]; c.vx=c.vz=0; } if(c.i>=r.pts.length&&!r.won) r.won=c.name; }
  r.pos=1+G.rivals.filter(c=>prog(c,c.i)>mine).length;
  if(Math.hypot(m.x-g[0],m.z-g[1])<14){ r.i++; snd('ping'); if(r.i>=r.pts.length){ if(r.crew) return crewDone(r); if(r.won) failJob(`${r.won} got there first`); else winJob(); return; } }
  G.goalNow=pt(r.pts[r.i]);
}
function jobStep(dt){
  const J=G.job; if(!J) return; const m=me(), s=J.step, c=P.car;
  if(J.j.race) return;
  if(J.time){ J.time-=dt; if(J.time<=0) return failJob('Out of time'); }
  if(J.j.maxDmg&&c.dmg>J.j.maxDmg) return failJob('The cargo is ruined');
  if(!s) return;
  if(s.go&&!P.foot&&Math.hypot(m.x-J.goal[0],m.z-J.goal[1])<(J.j.id==='boardwalk'?12:6.5)){ const stop=s.say; if(!stop||Math.hypot(c.vx,c.vz)<7) nextStep(); else J.slow=1; } else J.slow=0;
  if(s.drift&&J.score>=s.drift) nextStep(); if(s.speed&&Math.hypot(c.vx,c.vz)*3.6>=s.speed) nextStep(); if(s.air&&(c.air>s.air||c.land>s.air)) nextStep();
}

// ---- character abilities ----
function ability(){
  if(G.cd>0||G.menu) return; const d=drv(), c=P.car, m=me(); G.cd=d.cd; big(d.power,d.does); snd('power');
  if(d.id==='rio'){ c.nitro=1; c.dmg=Math.max(0,c.dmg-20); }
  if(d.id==='juno') G.over=5;
  if(d.id==='moose') c.dmg=0;
  if(d.id==='dash') G.ghost=6;
  if(d.id==='wren'){ G.heat=Math.max(0,G.heat-2); G.stall=6; if(!stars()&&G.job?.step?.lose) nextStep(); }
  if(d.id==='volt'){ for(const o of [...G.cars,...G.cops,...G.rivals]){ const dx=o.x-m.x,dz=o.z-m.z,D=Math.hypot(dx,dz); if(D<32&&D>.1){ const f=(34-D)*1.1/Math.sqrt(o.mass); o.vx+=dx/D*f; o.vz+=dz/D*f; o.vy=5; o.y+=.3; o.air=.01; o.w=rnd(-4,4); o.loose=3; o.dmg+=60; } } for(let i=0;i<40;i++){ const a=i/40*TAU; puff(m.x+Math.sin(a)*4,.6,m.z+Math.cos(a)*4,'#ffc928',.6,.6,.7,0); const q=G.puffs[G.puffI]; q.vx=Math.sin(a)*32; q.vz=Math.cos(a)*32; } G.shake=.7; }
}

// ---- on foot ----
function exitCar(){ const c=P.car; if(Math.hypot(c.vx,c.vz)>7) return; for(const s of [1,-1]){ const x=c.x+Math.cos(c.h)*1.9*s, z=c.z-Math.sin(c.h)*1.9*s; if(solid(x,z,.4)) continue; P.foot=true; P.x=x; P.z=z; P.h=c.h; P.vx=P.vz=0; P.mesh.visible=true; snd('door'); return; } }
function enterOwn(){ P.foot=false; P.mesh.visible=false; if(Math.hypot(P.car.x-P.x,P.car.z-P.z)>14){ const [x,z,h]=curb(P.x,P.z); place(x,z,h); } }
function nearCar(){ let b=null,bd=4.2; for(const c of [P.car,...G.parked,...G.cars,...G.cops]){ const d=Math.hypot(c.x-P.x,c.z-P.z); if(d<bd) bd=d,b=c; } return b; }
function enterCar(){ const c=nearCar(); if(!c) return; snd('door'); P.mesh.visible=false; P.foot=false; if(c===P.car) return;
  if(!P.car.mine||G.parked.length) for(const o of G.parked.splice(0)) if(o!==c) drop(o);
  const list=G.cars.includes(c)?G.cars:G.cops.includes(c)?G.cops:null, old=P.car; if(list) list.splice(list.indexOf(c),1); if(old!==c){ old.vx=old.vz=0; G.parked=[old]; }
  if(list){ stat('stolen',1); if(!pas('quiet',0)) crime(list===G.cops?1.6:.7,list===G.cops?'Police car taken':'Car taken'); else toast('Clean getaway','Nobody noticed'); }
  P.car=c; c.loose=0; c.nitro=1; c.fixed=false; c.dmg=Math.min(c.dmg,50); setTraffic([0,12,24][G.cfg.traffic]); }
function footStep(dt){
  const k=G.keys, f=(k.up?1:0)-(k.down?1:0), r=(k.right?1:0)-(k.left?1:0), sp=(k.nitro?7.6:4.3)*pas('foot'); let v=0;
  if(f||r){ const a=P.camYaw+P.look+Math.atan2(-r,f); P.h+=angDiff(a,P.h)*Math.min(1,dt*12); v=sp; } P.sp+=(v-P.sp)*Math.min(1,dt*10); P.vx=Math.sin(P.h)*P.sp; P.vz=Math.cos(P.h)*P.sp;
  P.x=clamp(P.x+P.vx*dt,-SHORE+4,SHORE-4); P.z=clamp(P.z+P.vz*dt,-SHORE+4,SHORE-4); const s=solid(P.x,P.z,.4); if(s){ P.x+=s.nx*s.push; P.z+=s.nz*s.push; }
  for(const c of [P.car,...G.cars,...G.cops]){ const dx=P.x-c.x,dz=P.z-c.z,d=Math.hypot(dx,dz); if(d<1.5&&d>.01){ P.x+=dx/d*(1.5-d); P.z+=dz/d*(1.5-d); } }
  P.camYaw+=((k.camL?1:0)-(k.camR?1:0))*dt*2.4; if(TOUCH) P.camYaw+=clamp(angDiff(P.h,P.camYaw),-1,1)*dt*(r?1.5:.6)*(P.sp>1?1:0);
  const gr=groundAt(P.x,P.z); P.jump=(P.jump||0)-dt; if((k.hb||P.jump>0)&&!P.air){ P.air=1; P.vy=6.2; } if(P.air){ P.vy-=17*dt; P.y+=P.vy*dt; if(P.y<=gr){ P.y=gr; P.air=0; P.vy=0; } } else P.y=gr;
  if(P.zoom<1) P.h=P.camYaw+P.look; P.mesh.position.set(P.x,P.y,P.z); P.mesh.rotation.y=P.h; animPerson(P.mesh,P.sp,dt,P.air); }

// ---- one simulation step ----
function step(dt){
  G.t+=dt; const k=G.keys, idle=G.menu; for(const q of ['ghost','over','stall']) if(G[q]>0) G[q]=Math.max(0,G[q]-dt); if(G.cd>0) G.cd-=dt;
  const ph=G.t%18; G.sig=ph<7.5?0:ph>=9&&ph<16.5?1:-1; W.sig.forEach((m,i)=>m.color.set(G.sig===i?'#2ee06b':(i===0?ph<9:ph>=16.5)?'#ffc928':'#ff3b30'));
  const c=P.car, frozen=G.race&&G.race.count>0;
  if(P.foot){ if(!idle) footStep(dt); drive(c,dt,{thr:0,steer:0,hb:true}); }
  else {
    const i=idle?{thr:0,steer:0,hb:true}:{thr:(k.up?1:0)-(k.down?1:0),steer:(k.right||k.camR?1:0)-(k.left||k.camL?1:0),hb:!!k.hb,nitro:k.nitro&&(c.nitro>.02||G.over>0)&&k.up};
    if(frozen){ c.vx=c.vz=0; i.thr=0; } drive(c,dt,i,{grip:pas('grip'),top:c.dmg>70?.88:1}); c.gas=i.thr>0; c.braking=i.thr<0&&(c.vf>1)||i.hb;
    if(i.nitro&&!G.over) c.nitro=Math.max(0,c.nitro-dt*.24); else if(!i.nitro) c.nitro=Math.min(1,c.nitro+dt*.035); c.boosting=i.nitro;
    if(c.hit) hurt(c.hit); const v=Math.hypot(c.vx,c.vz);
    if(!idle){ stat('km',v*dt/1000); stat('top',v*3.6,1); if(c.air>.3) stat('air',dt); if(c.land>.7){ toast(`Air time ${c.land.toFixed(1)} s`,'Nitro topped up'); c.nitro=Math.min(1,c.nitro+.3); snd('land'); }
      const sl=c.sliding&&Math.abs(c.vs)>3.5&&v>9&&!c.air; if(sl){ G.drift+=Math.abs(c.vs)*v*dt*1.2*pas('drift'); G.driftT=.9; c.nitro=Math.min(1,c.nitro+dt*.09); } else if(G.drift){ G.driftT-=dt; if(c.hit>9){ G.drift=0; } if(G.driftT<=0&&G.drift){ const p=Math.round(G.drift); if(p>150){ stat('drift',p); if(G.job) G.job.score+=p; else if(p>800){ S.cash+=Math.round(p/40); ui.cash(); } toast(`Drift ${p.toLocaleString()}`,p>2500?'Outrageous':p>1200?'Lovely':'Banked'); } G.drift=0; } }
      if(sl||k.hb&&v>6&&!c.air||c.boosting&&v<14){ skid(c); if(Math.random()<dt*34) puff(c.x-Math.sin(c.h)*1.4+rnd(-.8,.8),.35,c.z-Math.cos(c.h)*1.4+rnd(-.8,.8),'#eee6dc',rnd(.35,.7),.9,.9); } else c.s0=c.s1=null; }
    if(c.boosting) for(const s of [-.4,.4]) puff(c.x-Math.sin(c.h)*2.4+Math.cos(c.h)*s,c.y+.45,c.z-Math.cos(c.h)*2.4-Math.sin(c.h)*s,Math.random()<.5?'#7fe9ff':'#ffb35a',.2,.2,.16,.4);
    if(c.dmg>55&&Math.random()<dt*(c.dmg-40)*.4) puff(c.x+Math.sin(c.h)*1.6,1.1,c.z+Math.cos(c.h)*1.6,c.dmg>80?'#333':'#999',.4,2.2,1.1);
    if(Math.abs(c.x)>SHORE+3||Math.abs(c.z)>SHORE+3){ for(let q=0;q<22;q++) puff(c.x,0,c.z,'#dff6f6',rnd(.4,1),rnd(3,9),.9,4); snd('splash'); toast('Into the sea','Fished out, no charge'); recover(); }
    const key=[Math.floor(c.x/25),Math.floor(c.z/25)]; for(let a=-1;a<2;a++)for(let b=-1;b<2;b++) for(const p of W.grid.get((key[0]+a)+','+(key[1]+b))||[]){ if(p.down||Math.hypot(p.x-c.x,p.z-c.z)>1.9||c.y>3) continue; if(v<4) continue; p.down=.05; p.fa=Math.atan2(c.vx,c.vz); p.t=0; G.debris.push(p); const f=p.type==='bin'?.97:.86; c.vx*=f; c.vz*=f; if(p.type!=='bin') hurt(Math.min(9,v*.3)); snd('hit',.5); }
  }
  for(let i=G.debris.length-1;i>=0;i--){ const p=G.debris[i]; p.t+=dt; if(p.down<1.5) p.down+=dt*(1+p.down*5); setProp(W.inst[p.type],p); if(p.t>25){ p.down=0; setProp(W.inst[p.type],p); G.debris.splice(i,1); } }
  for(const o of G.cars) trafficStep(o,dt); for(const o of G.peds) pedStep(o,dt); if(!idle||S.online) policeStep(dt); if(!idle) raceStep(dt); if(!idle) jobStep(dt);
  for(const o of G.parked) drive(o,dt,{thr:0,steer:0,hb:true});
  // contacts
  const free=[...G.cops,...G.rivals], v=Math.hypot(c.vx,c.vz);
  if(!G.ghost&&!idle) for(const o of [...G.cars,...free,...G.parked,...Online.cars()]){ if(o.x>9000) continue; const h=bump(c,o); if(h>1){ if(G.cars.includes(o)){ o.loose=2.6; if(h>9) crime(.22,'Reckless driving'); } if(G.cops.includes(o)&&h>5&&(o.cool||0)<G.t){ o.cool=G.t+1.2; stat('rams',1); crime(.3,'Police car rammed'); o.dmg+=h*2.2*c.mass; } if(!P.foot) hurt(h*(G.cops.includes(o)?.27:.62)); }
    else if(!P.foot&&v>21&&G.cars.includes(o)&&(o.nm||0)<G.t){ const dx=o.x-c.x,dz=o.z-c.z,a=dx*Math.sin(c.h)+dz*Math.cos(c.h),b=Math.abs(-dx*Math.cos(c.h)+dz*Math.sin(c.h)); if(Math.abs(a)<2&&b<3.6){ o.nm=G.t+4; stat('near',1); c.nitro=Math.min(1,c.nitro+.12); toast('Close shave','Nitro +12%'); } } }
  for(let i=0;i<free.length;i++){ for(let j=i+1;j<free.length;j++) bump(free[i],free[j]); for(const o of G.cars) if(bump(free[i],o)>1) o.loose=2; }
  if(!idle){ const m=me(); for(const s of W.shells) if(!S.shells.includes(s.i)&&Math.hypot(s.x-m.x,s.z-m.z)<3.4){ S.shells.push(s.i); S.stats.shells=0; stat('shells',S.shells.length,1); pay(150,`Golden shell ${S.shells.length} of 20`); }
    for(const s of G.shops) if(!P.foot&&Math.hypot(s.x-c.x,s.z-c.z)<5&&v<4&&(c.dmg>5||G.heat>=1)&&(s.cool||0)<G.t){ s.cool=G.t+12; if(S.cash<150){ toast('Repair shop','You need $150','red'); continue; } if(G.heat>=1&&G.seenT<1.5){ toast('Repair shop','Not while the police are watching','red'); continue; } S.cash-=150; c.dmg=0; if(G.heat>=1){ G.heat=0; if(G.job?.step?.lose) nextStep(); } save(); ui.cash(); toast('Repaired and resprayed','-$150','gold'); snd('cash'); } }
  if(G.retry&&(G.retry.t-=dt)<=0) G.retry=null; if(G.shake>0) G.shake=Math.max(0,G.shake-dt*2.4);
}

// ---- drawing ----
const cam={x:50,y:5,z:380,fov:62}, look=new THREE.Vector3(); let menuA=2.5;
function view(dt){
  const m=me(), c=P.car; poseCar(c,dt,c.braking); for(const o of [...G.cars,...G.cops,...G.rivals,...G.parked]){ if(Math.hypot(o.x-m.x,o.z-m.z)>420){ o.mesh.visible=false; continue; } o.mesh.visible=true; poseCar(o,dt,o.braking); }
  sirenMat[0].color.set(G.t%.4<.2?'#ff2f3a':'#4a0a10'); sirenMat[1].color.set(G.t%.4<.2?'#0b1f55':'#4d92ff');
  c.mesh.visible=!(G.preview&&G.menu); c.mesh.userData.body.visible=!(G.ghost>0&&G.t%.16<.08);
  if(edge&&!G.menu) lookBy(edge*dt*900,0); WIND.value=G.t; W.waves.offset.set(G.t*.012,G.t*.008); c.mesh.userData.drv.visible=false; for(const o of G.parked) o.mesh.userData.drv.visible=false; c.mesh.userData.glass.visible=true;
  P.mesh.scale.setScalar(1.03); const inCar=!P.foot&&!G.menu; if(inCar){ const s=c.mesh.userData.seat; P.mesh.scale.setScalar(.9); P.mesh.position.set(s[0],s[1]-.93,s[2]).applyEuler(c.mesh.rotation).add(c.mesh.position); P.mesh.rotation.copy(c.mesh.rotation); seatPerson(P.mesh); }
  if(G.menu){ // orbit the parked car, driver standing beside it
    if(!calm) menuA+=dt*.06; const x=P.foot?P.x:c.x, z=P.foot?P.z:c.z, R=innerWidth<720?9:6.1; camera.position.set(x+Math.sin(menuA)*R,m.y+1.25,z+Math.cos(menuA)*R); look.set(x,m.y+.82,z); camera.lookAt(look); camera.fov=40; camera.updateProjectionMatrix(); P.mesh.visible=true;
    if(!P.foot){ P.mesh.position.set(c.x+Math.cos(c.h)*1.5+Math.sin(c.h)*.7,groundAt(c.x,c.z),c.z-Math.sin(c.h)*1.5+Math.cos(c.h)*.7); P.mesh.rotation.set(0,c.h+1.35,0); animPerson(P.mesh,0,dt); P.mesh.userData.l[2].rotation.x=Math.sin(G.t*1.4)*.03; }
    if(G.preview){ G.preview.position.copy(c.mesh.position); G.preview.rotation.copy(c.mesh.rotation); }
    cam.x=camera.position.x; cam.y=camera.position.y; cam.z=camera.position.z;
  } else {
    const v=Math.hypot(m.vx||0,m.vz||0), fp=P.zoom<1, idle=(P.lookT-=dt)<0; P.zs=lerp(P.zs??P.zoom,P.zoom,Math.min(1,dt*10));
    if(!P.foot){ const dir=v>4&&(c.vf||0)>0?Math.atan2(c.vx,c.vz):c.h; P.camYaw+=angDiff(fp?c.h:c.h+angDiff(dir,c.h)*.45,P.camYaw)*Math.min(1,dt*(fp?30:5)); if(idle&&(v>5||TOUCH)){ P.look*=Math.exp(-dt*3); P.pitch+=((fp?.02:.17)-P.pitch)*Math.min(1,dt*2.5); } } else { P.camYaw+=P.look; P.look=0; }
    const yaw=P.camYaw+P.look+(G.keys.back?Math.PI:0), p=fp?clamp(P.pitch,-1.3,1.3):clamp(P.pitch,-.25,1.3), sx=Math.sin(yaw)*Math.cos(p), sy=-Math.sin(p), sz=Math.cos(yaw)*Math.cos(p); P.mesh.visible=!fp;
    if(fp){ if(P.foot) camera.position.set(P.x+Math.sin(yaw)*.12,P.y+1.7+Math.abs(Math.sin(P.mesh.userData.t))*Math.min(P.sp,6)*.006,P.z+Math.cos(yaw)*.12); else { const e=c.mesh.userData.eye; camera.position.set(...e).applyEuler(c.mesh.rotation).add(c.mesh.position); c.mesh.userData.glass.visible=false; } look.set(sx,sy,sz).add(camera.position); camera.up.set(0,1,0); camera.lookAt(look); }
    else { const big=['truck','van'].includes(c.sp.shape), D=(P.foot?P.zs*.62:P.zs*(big?1.25:1)+v*.022)*(camera.aspect<.8?1.3:1), hy=m.y+(P.foot?1.62:big?1.75:1.28), ox=P.foot?-Math.cos(yaw)*.42:0, oz=P.foot?Math.sin(yaw)*.42:0, tx=m.x+ox, tz=m.z+oz; let t=1; for(let q=.15;q<=1.01;q+=.05) if(inBox(tx-sx*D*q,hy-sy*D*q,tz-sz*D*q)){ t=Math.max(.12,q-.1); break; } cam.t=t<(cam.t??1)?t:lerp(cam.t??1,t,Math.min(1,dt*4));
      const s=calm?0:G.shake*.22, X=tx-sx*D*cam.t, Z=tz-sz*D*cam.t; camera.position.set(X+rnd(-s,s),Math.max(groundAt(X,Z)+.35,hy-sy*D*cam.t)+rnd(-s,s),Z+rnd(-s,s)); look.set(tx+sx*6,hy+sy*6,tz+sz*6); camera.lookAt(look); }
    const f=(fp?72:58)+Math.min(14,v*.17)+(c.boosting?6:0); cam.fov+=(f-cam.fov)*Math.min(1,dt*5); camera.fov=cam.fov; camera.updateProjectionMatrix();
  }
  G.lamp.intensity=W.time==='night'&&!P.foot?260:0; G.lamp.position.set(c.x+Math.sin(c.h)*2.3,c.y+.75,c.z+Math.cos(c.h)*2.3); G.lamp.target.position.set(c.x+Math.sin(c.h)*26,c.y,c.z+Math.cos(c.h)*26);
  W.sky.position.set(camera.position.x,0,camera.position.z); { const a=G.menu?P.camYaw:P.camYaw+P.look, f=G.menu?0:38, q=2, X=Math.round((m.x+Math.sin(a)*f)/q)*q, Z=Math.round((m.z+Math.cos(a)*f)/q)*q; W.sun.target.position.set(X,0,Z); W.sun.position.set(X,0,Z).addScaledVector(W.dir,1.25); } for(const o of W.foam.children) o.position.y=-.03+Math.sin(G.t*.7)*.02;
  for(const s of W.shells){ s.m.visible=!S.shells.includes(s.i); s.m.rotation.y=G.t*1.6; }
  JOBS.forEach((j,i)=>{ const b=G.markers[i]; b.visible=!G.job&&!G.race&&jobOpen(j); if(S.done[j.id]&&b.visible) b.visible=Math.hypot(b.position.x-m.x,b.position.z-m.z)<70; });
  G.goalNow=G.race?pt(G.race.pts[G.race.i]):G.job?.goal||G.way; G.goal.visible=!!G.goalNow; G.arrow.visible=!!G.goalNow&&!G.menu;
  if(G.goalNow){ const [x,z]=G.goalNow; G.goal.position.set(x,0,z); G.goal.scale.set(G.race?2.4:1.4,1,G.race?2.4:1.4); G.arrow.position.set(m.x,m.y+(P.foot?2.7:2.9)+Math.sin(G.t*3)*.08,m.z); G.arrow.rotation.set(0,Math.atan2(x-m.x,z-m.z),0); if(G.way&&!G.job&&!G.race&&Math.hypot(x-m.x,z-m.z)<9) G.way=null; }
  G.puffs.forEach((p,i)=>{ if(p.life>0){ p.life-=dt; p.x+=p.vx*dt; p.z+=p.vz*dt; p.y=Math.max(.05,p.y+p.vy*dt); const s=p.s*(1.5-p.life/p.max)*(p.life<.12?p.life/.12:1); _o.position.set(p.x,p.y,p.z); _o.quaternion.copy(camera.quaternion); _o.rotateZ(i+p.life*.5); _o.scale.setScalar(Math.max(0,s)); } else _o.scale.setScalar(0); _o.updateMatrix(); G.puffM.setMatrixAt(i,_o.matrix); }); G.puffM.instanceMatrix.needsUpdate=true;
  camera.updateMatrixWorld(); cullProps(camera,[.6,.85,1][Q.level]); Online.view(dt); render(dt,P.foot?0:Math.hypot(c.vx,c.vz));
}
function preview(id,color){ if(G.preview){ scene.remove(G.preview); G.preview=null; } if(id&&id!==P.car.id) scene.add(G.preview=carMesh(spec(id),color)); }

let lastT=0, uiT=0;
function frame(t){
  requestAnimationFrame(frame); const dt=Math.min(.1,(t-lastT)/1000||.016); lastT=t;
  if(!G.menu||Online.room){ let r=dt; while(r>1e-4){ const h=Math.min(r,1/60); step(h); r-=h; } } else G.t+=dt;
  Online.tick(dt); view(dt); engineSound(); if((uiT-=dt)<0){ uiT=.05; ui.hud(); }
}
