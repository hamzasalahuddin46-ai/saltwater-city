// Cars, people and their physics.
// Each car is lofted: body is the side outline (z rear to front, y up), cab the glasshouse outline. All designs are original.
const SHAPES = {
  hatch:{ w:1.76, r:.32, ax:[-1.2,1.24], body:[[-1.93,.5],[-1.9,.86],[-1.6,.95],[.6,.94],[1.2,.87],[1.75,.74],[1.95,.5]], cab:[[-1.8,.9],[-1.35,1.44],[-.1,1.49],[.98,.9]], arch:.05 },
  sedan:{ w:1.86, r:.34, ax:[-1.42,1.44], body:[[-2.38,.5],[-2.34,.9],[-2.05,.97],[-1.2,.96],[.8,.93],[1.6,.85],[2.2,.72],[2.42,.48]], cab:[[-1.82,.94],[-.92,1.4],[.05,1.43],[1.12,.9]], arch:.05 },
  suv:{ w:1.98, r:.4, ax:[-1.4,1.46], lift:.12, body:[[-2.28,.62],[-2.26,1.05],[-1.9,1.13],[.9,1.1],[1.75,1.03],[2.2,.88],[2.32,.6]], cab:[[-2.16,1.08],[-1.85,1.74],[-.05,1.8],[1.1,1.07]], arch:.06, rack:1 },
  muscle:{ w:1.96, r:.36, ax:[-1.4,1.5], body:[[-2.4,.52],[-2.38,.93],[-2.1,1.0],[-1.3,1.0],[-.6,.95],[.8,.94],[1.9,.88],[2.35,.76],[2.45,.5]], cab:[[-1.75,.97],[-.62,1.32],[-.02,1.34],[.92,.92]], arch:.07, stripe:1, scoop:1 },
  sport:{ w:1.9, r:.35, ax:[-1.3,1.38], body:[[-2.12,.5],[-2.14,.88],[-1.85,.95],[-1.2,.92],[.5,.87],[1.3,.83],[1.9,.68],[2.22,.44]], cab:[[-1.75,.9],[-.45,1.27],[.05,1.28],[1.14,.85]], arch:.08, lip:1 },
  super:{ w:2.04, r:.36, ax:[-1.36,1.44], body:[[-2.22,.48],[-2.26,.9],[-1.95,.96],[-1.3,.93],[.4,.84],[1.3,.8],[1.95,.61],[2.38,.36]], cab:[[-1.6,.92],[-.35,1.19],[.12,1.19],[1.35,.81]], arch:.1, wing:1, skirt:1 },
  truck:{ w:2.24, r:.5, ax:[-1.75,1.8], lift:.26, body:[[-2.95,.75],[-2.94,1.28],[-2.7,1.3],[.8,1.3],[1.9,1.27],[2.6,1.12],[2.85,.78]], cab:[[-.72,1.27],[-.5,2.0],[.55,2.04],[1.35,1.28]], arch:.1, bed:1, bull:1 },
  van:{ w:2.0, r:.35, ax:[-1.5,1.62], body:[[-2.5,.5],[-2.5,1.95],[-2.3,2.08],[.5,2.1],[.95,1.9],[1.65,1.12],[2.25,.95],[2.46,.5]], cab:[[.3,1.2],[.42,1.86],[.8,1.84],[1.5,1.14]], arch:.04 },
};
const carGeo={}, mats={};
const poly=(pts,z)=>{ if(z<=pts[0][0]) return pts[0][1]; for(let i=1;i<pts.length;i++) if(z<=pts[i][0]){ const [a,b]=pts[i-1],[c,d]=pts[i]; return b+(d-b)*(z-a)/((c-a)||1e-6); } return pts[pts.length-1][1]; };
const soft=(pts,z,w=.11)=>(poly(pts,z-w*1.5)+poly(pts,z-w*.5)+poly(pts,z)*2+poly(pts,z+w*.5)+poly(pts,z+w*1.5))/6;
// Turns rows of points into smooth-shaded triangles, split between bags by the pick callback.
function loft(rows,pick,flip){
  const g=new THREE.BufferGeometry(), m=rows[0].length, n=rows.length, p=[], idx=[]; for(const r of rows) for(const v of r) p.push(...v); for(let i=0;i<n-1;i++) for(let j=0;j<m-1;j++){ const a=i*m+j,b=a+1,c=a+m,d=c+1; flip?idx.push(a,b,c,b,d,c):idx.push(a,c,b,b,c,d); }
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3)); g.setIndex(idx); g.computeVertexNormals(); const N_=g.attributes.normal, col=new THREE.Color();
  for(let i=0;i<n-1;i++) for(let j=0;j<m-1;j++){ const t=pick(i,j); if(!t) continue; col.set(t[1]); const a=i*m+j; for(const k of flip?[a,a+1,a+m,a+1,a+m+1,a+m]:[a,a+m,a+1,a+1,a+m,a+m+1]){ t[0].p.push(p[k*3],p[k*3+1],p[k*3+2]); t[0].n.push(N_.getX(k),N_.getY(k),N_.getZ(k)); t[0].c.push(col.r,col.g,col.b); t[0].u.push(0,0); } }
}
function buildCarGeo(shape,extra,far){
  const key=shape+(extra||'')+(far?'far':''); if(carGeo[key]) return carGeo[key];
  const S=SHAPES[shape], paint=new Bag(), trim=new Bag(), glass=new Bag(), head=new Bag(), tail=new Bag(), lift=S.lift||0, H=S.w/2, B=S.body, z0=B[0][0], z1=B[B.length-1][0], top=B.slice(1,-1), n=far?30:92, bot=.17+lift, dark='#0c0d0f', plas='#1b1d20';
  const mid=(z0+z1)/2, hl=(z1-z0)/2, wid=z=>{ const s=(z-mid)/hl, a=Math.abs(s); return H*Math.pow(Math.max(0,1-Math.pow(a,s>0?5.5:7)),.32)*(1-.06*Math.max(0,s)**2); };
  const deck=z=>{ let y=soft(B,z); for(const a of S.ax) y=Math.max(y,S.r*2+.085-((z-a)/.62)**2*.22); return Math.max(y,.42+lift*.6); };
  // half section, sill to centreline
  const sec=(z,pull=1)=>{ const w=Math.max(wid(z),H*.72)*(1-(1-pull)*.35), y=deck(z), e=Math.max(0,Math.abs((z-mid)/hl)-.82)/.18, lo=bot+e*.1, h=y-lo, bulge=S.arch*(Math.max(0,1-((z-S.ax[0])/.75)**2)+Math.max(0,1-((z-S.ax[1])/.75)**2)); const q=[[.86,0],[.95,.07],[.985,.2],[1,.36],[1.004,.5],[.995,.6],[.985,.68],[.972,.76],[.955,.84],[.925,.91],[.87,.963],[.78,.988],[.6,1],[.4,1.008],[.2,1.012],[0,1.014]].map(([a,b])=>[a*w,lo+(b*pull+(1-pull)*(.25+.5*b))*h]);
    for(const c of q){ const v=(c[1]-lo)/h; if(c[0]>w*.8) c[0]+=bulge*Math.sin(Math.min(1,Math.max(0,v))*Math.PI)*.75*pull; }
    for(const a of S.ax){ const R=S.r+.065, d=Math.abs(z-a); if(d<R){ const ya=S.r+Math.sqrt(R*R-d*d); for(const c of q) if(c[0]>w*.8&&c[1]<ya) c[1]=Math.min(ya,y-.05); } } return q; };
  const zs=[]; for(let i=0;i<=n;i++) zs.push(lerp(z0,z1,i/n)); const thin=q=>far?q.filter((_,i)=>[0,3,6,8,10,11,13,15].includes(i)):q, row=(z,Q_)=>{ const q=Q_.length===16?thin(Q_):Q_; return [...q.map(([x,y])=>[x,y,z]),...q.slice(0,-1).reverse().map(([x,y])=>[-x,y,z])]; }, rows=[];
  rows.push(row(z0-.035,sec(z0,.35))); rows.push(row(z0-.02,sec(z0,.8))); for(const z of zs) rows.push(row(z,sec(z))); rows.push(row(z1+.03,sec(z1,.8))); rows.push(row(z1+.05,sec(z1,.35)));
  { const C=S.cab; loft(rows,(i,j)=>{ const z=(rows[i][0][2]+rows[Math.min(i+1,rows.length-1)][0][2])/2, k=j<15?j:29-j; return !far&&k>=11&&z>C[0][0]+.3&&z<C[3][0]-.2&&shape!=='van'?null:[paint,'#fff']; },true); }
  for(const [r,s] of [[rows[0],-1],[rows[rows.length-1],1]]){ const c=[0,r.reduce((a,v)=>a+v[1],0)/r.length,r[0][2]]; for(let i=0;i<r.length-1;i++){ const t=s>0?[c,r[i],r[i+1]]:[c,r[i+1],r[i]]; for(const v of t){ paint.p.push(...v); paint.n.push(0,0,s); paint.c.push(1,1,1); paint.u.push(0,0); } } }
  // glasshouse
  const C=S.cab, m=far?10:34, cz=[]; for(let i=0;i<=m;i++) cz.push(lerp(C[0][0],C[3][0],i/m)); const roofY=z=>soft(C,z,.09), crow=[], nu=[[0,1],[.34,1],[.72,1],[.9,.94],[.97,.83],[1,.5],[1,0]];
  for(const z of cz){ const yb=Math.min(deck(z)-.03,C[0][1]+.02), yt=Math.max(roofY(z),yb+.012), wb=wid(z)*(shape==='van'?.955:.885), h=yt-yb, full=C[1][1]-C[0][1], tw=wb-(shape==='van'?.06:.2)*Math.min(1,h/full); const q=nu.map(([u,v])=>{ const x=u*lerp(wb,tw,v); return [x,yb+h*(v+(v===1?.03*(1-u*u):0))]; }).reverse(); crow.push(row(z,q)); }
  const pz=lerp(C[1][0],C[2][0],.45), nq=nu.length-1; loft(crow,(i,j)=>{ const z=(cz[i]+cz[i+1])/2, k=j<nq?j:nq*2-1-j, roof=z>C[1][0]-.05&&z<C[2][0]+.05; const topS=k>=3, dz=(cz[1]-cz[0]); if(topS) return roof?[paint,'#fff']:[glass,'#fff']; if(k===2) return [paint,'#fff']; if(Math.abs(z-pz)<dz*.75) return [trim,dark]; if(shape==='van'&&z<C[0][0]+.05) return [paint,'#fff']; return z<C[0][0]+dz*1.6||z>C[3][0]-dz*1.6?[paint,'#fff']:[glass,'#fff']; },true);
  // underside and wells
  for(let k=0;k<12;k++){ const a=lerp(z0+.12,z1-.12,k/12), b=lerp(z0+.12,z1-.12,(k+1)/12), t=Math.min(deck(a),deck(b),a>C[0][0]-.1&&b<C[3][0]+.1?C[0][1]-.3:9)-.09; trim.box(S.w-.62,t-bot,b-a+.01,dark,0,(t+bot)/2,(a+b)/2); } trim.box(S.w*.9,.06,S.ax[1]-S.ax[0]-S.r*2.3,plas,0,bot+.0,(S.ax[0]+S.ax[1])/2);
  // nose and tail
  const ball=(b,x,y,z,a,c,d,col,ry=0)=>b.add(new THREE.SphereGeometry(1,far?8:18,far?6:12).scale(a,c,d),col,x,y,z,ry), rb=(b,w,h,d,col,x,y,z,ry=0)=>b.add(far?new THREE.BoxGeometry(w,h,d):new THREE.RoundedBoxGeometry(w,h,d,3,Math.min(w,h,d)*.42),col,x,y,z,ry);
  const zf=z1-.02, zr=z0+.02, yf=deck(z1-.3), yr=deck(z0+.12), low=shape==='super'||shape==='sport';
  rb(trim,S.w*(low?.5:.56),low?.12:.17,.12,dark,0,bot+(low?.17:.25),zf+.0); if(!low){ rb(trim,S.w*.44,.13,.1,dark,0,(yf+bot)/2+.13,zf+.02); if(!far) for(let k=-5;k<=5;k++) trim.box(.012,.11,.02,'#777c80',k*S.w*.036,(yf+bot)/2+.13,zf+.075); }
  for(const s of [-1,1]){ const hx=s*wid(z1-.28)*.8, hy=yf-(low?.05:.09), hz=z1-(low?.34:.2); ball(trim,hx,hy-.02,hz-.02,.21,low?.045:.07,.18,dark,s*.55); ball(head,hx,hy-.018,hz+.03,.18,low?.036:.058,.175,'#fff',s*.55); rb(trim,.2,.12,.1,dark,s*S.w*.37,bot+.2,zf-.06,s*.35);
    if(shape==='super'){ rb(tail,.6,.028,.05,'#fff',s*.55,yr-.13,z0-.035); } else { rb(trim,.42,.17,.09,dark,s*wid(z0+.12)*.7,yr-.16,z0+.012,-s*.12); rb(tail,.37,shape==='muscle'?.09:.12,.09,'#fff',s*wid(z0+.12)*.7,yr-.16,z0-.004,-s*.12); }
    trim.add(new THREE.CylinderGeometry(.045,.045,.14,14).rotateX(Math.PI/2),'#9a9fa3',s*S.w*.3,bot+.1,z0-.05);
    const mz=C[3][0]-.32, my=C[3][1]+.12, mx=wid(mz)*.86; rb(paint,.2,.13,.11,'#fff',s*(mx+.14),my,mz,s*.2); trim.box(.16,.035,.05,dark,s*(mx+.02),my-.05,mz); rb(trim,.16,.1,.02,'#8fa0aa',s*(mx+.14),my,mz-.055,s*.2);
    if(!far) for(const hz2 of shape==='sedan'||shape==='suv'||shape==='hatch'?[pz-.2,pz-1.0]:[pz-.35]) rb(trim,.03,.035,.17,'#c4c9cc',s*(sec(hz2)[8][0]+.012),sec(hz2)[8][1]-.02,hz2); }
  rb(trim,.5,.115,.02,'#e9e7df',0,(yr+bot)/2+.02,z0-.05); rb(trim,S.w*.72,.12,.1,plas,0,bot+.13,zr-.04);
  if(!far){ const seam=(z,a,b)=>{ const q=sec(z); for(const s of [-1,1]) for(let k=a;k<b;k++){ const [x,y]=q[k],[u,v]=q[k+1], e=.004, t=.007, o=[[x,y,z-t],[u,v,z-t],[u,v,z+t],[x,y,z-t],[u,v,z+t],[x,y,z+t]]; for(const w of o){ trim.p.push(s*(w[0]+e),w[1],w[2]); trim.n.push(s,0,0); trim.c.push(.01,.01,.01); trim.u.push(0,0); } } }; for(const z of [C[3][0]-.42,pz,...(['sedan','suv','hatch'].includes(shape)?[S.ax[0]+S.r+.24]:[])]) seam(z,1,10);
    const hz=C[3][0]+.05, a=wid(hz)*.8; for(const s of [-1,1]) for(let k=0;k<14;k++){ const z=lerp(hz,z1-.3,k/14), zz=lerp(hz,z1-.3,(k+1)/14); trim.add(new THREE.BoxGeometry(.008,.004,zz-z+.012).rotateX(Math.atan2(deck(z)-deck(zz),zz-z)),dark,s*lerp(a*.86,a*.78,k/14),lerp(deck(z),deck(zz),.5)*1.0+.007,(z+zz)/2); } }
  // cabin
  const fy=C[0][1], sy=fy-.32, hr=Math.min(.72,C[1][1]-sy-.17), sx=S.w*.2, tint='#24211f'; for(const s of [-1,1]){ rb(trim,.46,.14,.5,tint,s*sx,sy,pz-.08); trim.add(new THREE.BoxGeometry(.44,.62,.13).rotateX(-.2),tint,s*sx,sy+hr-.39,pz-.38); rb(trim,.24,.16,.09,tint,s*sx,sy+hr,pz-.46); }
  rb(trim,S.w*.76,.2,.42,'#17181a',0,C[3][1]-.09,C[3][0]-.46); rb(trim,.26,.09,.03,'#2d5560',0,C[3][1]+.02,C[3][0]-.67); trim.add(new THREE.TorusGeometry(.17,.018,8,24).rotateX(.35),'#111',sx,C[3][1]-.02,pz+.43); if(['sedan','suv','hatch'].includes(shape)) rb(trim,S.w*.62,.5,.16,tint,0,sy+.22,C[1][0]+.12);
  const ty=C[1][1];
  if(S.stripe) for(const s of [-1,1]) for(let k=0;k<26;k++){ const z=lerp(C[3][0]-.02,z1-.12,k/26),zz=lerp(C[3][0]-.02,z1-.12,(k+1)/26); trim.add(new THREE.BoxGeometry(.2,.006,zz-z+.01).rotateX(Math.atan2(deck(z)-deck(zz),zz-z)),'#ece9e0',s*.22,(deck(z)*1.012+deck(zz)*1.012)/2+.0,(z+zz)/2); }
  if(S.scoop) rb(paint,.62,.1,.75,'#fff',0,deck(1.45)+.04,1.42).box(.5,.05,.02,'#0a0a0a',0,deck(1.45)+.05,1.8);
  if(S.lip) rb(paint,S.w*.84,.05,.2,'#fff',0,yr+.05,z0+.13);
  if(S.wing){ for(const s of [-1,1]) rb(trim,.04,.26,.2,dark,s*.6,yr+.12,z0+.28); trim.add(new THREE.CylinderGeometry(1,1,S.w*.96,20).scale(.03,1,.2).rotateZ(Math.PI/2),dark,0,yr+.27,z0+.22); }
  if(S.skirt) for(const s of [-1,1]){ rb(trim,.1,.07,2,dark,s*H*.96,bot+.02,0); rb(trim,.05,.26,.42,dark,s*(H*.985),.62,-.72); }
  if(S.rack) for(const s of [-.68,.68]) rb(trim,.04,.05,1.7,'#9a9fa3',s,ty+.1,-.95);
  if(S.bed){ trim.box(S.w*.78,.03,1.95,dark,0,deck(-1.9)+.012,-1.86); for(const s of [-1,1]) rb(paint,.12,.3,2.05,'#fff',s*(H-.16),deck(-1.9)+.12,-1.84); rb(paint,S.w-.24,.3,.1,'#fff',0,deck(-1.9)+.12,-2.86); }
  if(S.bull){ for(const y of [.75,1.05]) trim.add(new THREE.CylinderGeometry(.045,.045,S.w*.62,12).rotateZ(Math.PI/2),'#1a1c1e',0,y,3.02); for(const s of [-1,1]) trim.add(new THREE.CylinderGeometry(.045,.045,.62,12),'#1a1c1e',s*.55,.86,3.02); }
  if(extra==='cop'){ for(const s of [-1,1]) trim.add(new THREE.BoxGeometry(.012,.3,1.9),'#14273a',s*(H*1.012),.66,-.12); rb(trim,1.15,.05,.3,dark,0,ty+.1,-.42); }
  if(extra==='taxi') rb(trim,.7,.2,.24,'#f4ecd2',0,ty+.16,-.45);
  if(shape==='van') for(const s of [-1,1]) trim.box(.012,.3,2.3,'#9a4a34',s*(H*1.006),1.42,-1.1);
  const r=S.r, wheel=new Bag(), sg=far?12:34; wheel.add(new THREE.LatheGeometry([[r*.66,-.11],[r*.9,-.12],[r*.985,-.095],[r,-.05],[r,.05],[r*.985,.095],[r*.9,.12],[r*.66,.11]].map(p=>new THREE.Vector2(...p)),sg).rotateZ(Math.PI/2),'#101113'); wheel.add(new THREE.CylinderGeometry(r*.68,r*.68,.21,sg,1,true).rotateZ(Math.PI/2),'#3a3d40'); wheel.add(new THREE.CylinderGeometry(r*.5,r*.5,.03,sg).rotateZ(Math.PI/2),'#74797c').add(new THREE.CylinderGeometry(r*.17,r*.17,.2,14).rotateZ(Math.PI/2),'#b9bec1');
  for(const s of [-1,1]){ wheel.add(new THREE.TorusGeometry(r*.67,.014,6,sg).rotateY(Math.PI/2),'#c6cbce',s*.105,0,0); if(!far) for(let i=0;i<5;i++) for(const q of [-.13,.13]) wheel.add(new THREE.BoxGeometry(.028,r*.56,r*.11).translate(s*.085,r*.38,0).rotateX(i*TAU/5+q),'#bfc4c7'); }
  if(far) for(const z of S.ax) for(const s of [-1,1]) trim.add(wheel.geo(),'#17181a',s*(H-.13),r,z);
  const dy=Math.min(0,C[1][1]-.07-(sy+.83)), drv=new Bag(); if(!far){ drv.add(new THREE.SphereGeometry(.115,14,10).scale(.9,1.15,1),'#a97a5b',sx,sy+.69+dy,pz-.22).add(new THREE.SphereGeometry(.125,14,8,0,TAU,0,1.5).scale(.92,1.12,1),'#2a201a',sx,sy+.72+dy,pz-.24).add(new THREE.CapsuleGeometry(.17,.3,4,12).scale(1.15,1,.75),'#3f4a58',sx,sy+.3+dy,pz-.22); for(const s of [-1,1]) drv.add(new THREE.CapsuleGeometry(.05,.42,3,8).rotateX(1.25),'#3f4a58',sx+s*.19,sy+.42+dy,pz+.08); }
  return carGeo[key]={paint:paint.geo(),trim:trim.geo(),glass:glass.geo(),head:head.geo(),tail:tail.geo(),wheel:wheel.geo(),drv:drv.p.length?drv.geo():null,S,seat:[sx,Math.min(sy+.06,ty-.8),pz-.2],eye:[sx,Math.min(ty-.17,sy+.9),pz+.02]};
}
const M=(k,mk)=>mats[k]??=mk();
const paintMat=c=>M('p'+c,()=>new THREE.MeshPhysicalMaterial({color:c,roughness:.42,metalness:.55,clearcoat:1,clearcoatRoughness:.03,side:THREE.DoubleSide}));
const parkedPaint=()=>M('parked',()=>new THREE.MeshPhysicalMaterial({color:'#fff',roughness:.42,metalness:.5,clearcoat:1,clearcoatRoughness:.04}));
const trimMat=()=>M('trim',()=>new THREE.MeshStandardMaterial({vertexColors:true,roughness:.48,metalness:.25,side:THREE.DoubleSide}));
const glassMat=()=>M('glass',()=>new THREE.MeshPhysicalMaterial({color:'#0a1013',roughness:.02,metalness:0,transparent:true,opacity:.62,specularIntensity:1,ior:1.7,clearcoat:1,clearcoatRoughness:0}));
const headMat=()=>M('head',()=>new THREE.MeshStandardMaterial({color:'#e8eef2',roughness:.08,metalness:.3,emissive:'#fff3dc',emissiveIntensity:.9}));
const tailMat=()=>M('tail',()=>new THREE.MeshStandardMaterial({color:'#7d0a10',roughness:.15,emissive:'#ff1a1a',emissiveIntensity:.35})), brakeMat=()=>M('brake',()=>new THREE.MeshStandardMaterial({color:'#c01018',roughness:.15,emissive:'#ff2418',emissiveIntensity:4}));
const sirenMat=[0,1].map(i=>new THREE.MeshBasicMaterial({color:i?'#2f7bff':'#ff2f3a'}));
function carMesh(sp,color){
  const G=buildCarGeo(sp.shape,['cop','taxi'].includes(sp.id)?sp.id:''), g=new THREE.Group(), body=new THREE.Group(), S=G.S; g.add(body);
  const add=(geo,m,cast)=>{ const o=new THREE.Mesh(geo,m); o.castShadow=!!cast; o.receiveShadow=!!cast; body.add(o); return o; };
  add(G.paint,paintMat(color||sp.color),1); add(G.trim,trimMat(),1); g.userData.glass=add(G.glass,glassMat()); add(G.head,headMat()); g.userData.tail=add(G.tail,tailMat()); g.userData.drv=add(G.drv,trimMat());
  if(sp.id==='cop') for(const i of [0,1]){ const o=add(new THREE.BoxGeometry(.5,.09,.24),sirenMat[i]); o.position.set(i?.28:-.28,S.cab[1][1]+.17,-.42); }
  const wheels=[]; for(const z of [S.ax[1],S.ax[0]]) for(const s of [-1,1]){ const p=new THREE.Group(), w=new THREE.Mesh(G.wheel,trimMat()); w.castShadow=true; p.position.set(s*(S.w/2-.115),S.r,z); p.add(w); g.add(p); wheels.push(p); }
  Object.assign(g.userData,{body,wheels,r:S.r,seat:G.seat,eye:G.eye}); return g;
}

// People are lofted from body rings [height, half-width, half-depth, forward offset] with real joints at hip, knee, shoulder and elbow.
function tube(b,rings,col,n=16){ const rows=rings.map(([y,rx,rz,o=0,ox=0])=>Array.from({length:n+1},(_,i)=>{ const a=i/n*TAU; return [Math.sin(a)*rx+ox,y,Math.cos(a)*rz+o]; })); if(rings[0][0]<rings[rings.length-1][0]) rows.reverse(); loft(rows,()=>[b,col]); return b; }
function personMesh(look){
  const g=new THREE.Group(), t=new Bag(), sk=new Bag(), {skin,hair,top,legs,hat}=look, dk=c=>new THREE.Color(c).multiplyScalar(.8), shoe=hat==='brim'?'#17171a':'#d8d5cc';
  tube(t,[[.84,.02,.02],[.85,.155,.105],[.93,.172,.118],[1.0,.158,.108]],legs); tube(t,[[.965,.165,.115],[.99,.166,.116],[1.08,.148,.104,.004],[1.2,.166,.118,.01],[1.3,.186,.126,.012],[1.355,.208,.12,.008],[1.4,.22,.108,.002],[1.435,.2,.096,-.003],[1.462,.158,.085,-.008],[1.485,.108,.075,-.01],[1.505,.07,.066,-.01],[1.515,.055,.056,-.01]],top);
  t.add(new THREE.TorusGeometry(.163,.014,6,28).scale(1,.71,1).rotateX(Math.PI/2),'#1c1815',0,.985,0);
  tube(sk,[[1.45,.062,.062,-.008],[1.515,.048,.052,-.002],[1.58,.05,.056,.004]],skin,14);
  const hd=new THREE.SphereGeometry(1,28,22), P=hd.attributes.position; for(let i=0;i<P.count;i++){ let x=P.getX(i),y=P.getY(i),z=P.getZ(i); const jaw=Math.max(0,-y); x*=.076*(1-jaw*.34); z=z*.096*(1-jaw*.16)+(z>0?.006*jaw:-.006); y=y*.118; if(z>.05&&Math.abs(y+.004)<.022&&Math.abs(x)>.012&&Math.abs(x)<.05) z-=.007; if(z>.05&&y<-.05&&y>-.07) z-=.002; P.setXYZ(i,x,y,z); } hd.computeVertexNormals(); sk.add(hd,skin,0,1.672,.012); 
  const nose=new THREE.SphereGeometry(1,10,8).scale(.0125,.026,.02); sk.add(nose,skin,0,1.662,.108); for(const s of [-1,1]){ sk.add(new THREE.SphereGeometry(1,8,8).scale(.011,.028,.018),skin,s*.077,1.668,.004); t.add(new THREE.SphereGeometry(.0105,10,8).scale(1.25,.55,.6),'#d8d2ca',s*.03,1.682,.0925); t.add(new THREE.SphereGeometry(.0052,8,8),'#20160f',s*.03,1.682,.0962); t.add(new THREE.SphereGeometry(1,8,6).scale(.02,.0045,.006),hair,s*.031,1.703,.1); }
  sk.add(new THREE.SphereGeometry(1,10,6).scale(.024,.0065,.008),new THREE.Color(skin).lerp(new THREE.Color('#8d3a33'),.45),0,1.614,.101);
  const cap=(k,cut,c,y=1.678)=>t.add(new THREE.SphereGeometry(1,24,14,0,TAU,0,cut).scale(.081*k,.124*k,.103*k).rotateX(-.34),c,0,y,.004);
  if(hat==='cap'){ t.add(new THREE.SphereGeometry(1,24,14,0,TAU,0,1.6).scale(.079,.118,.098).rotateX(-.7),hair,0,1.668,0); t.add(new THREE.SphereGeometry(1,24,12,0,TAU,0,1.5).scale(.092,.108,.116),top,0,1.704,.004); t.add(new THREE.CylinderGeometry(.085,.09,.008,20,1,false,-1.2,2.4).scale(.95,1,1.5),dk(top),0,1.716,.06); }
  else if(hat==='brim'){ cap(1.03,1.75,hair); t.add(new THREE.CylinderGeometry(.185,.19,.009,32),'#141416',0,1.752,.008).add(new THREE.CylinderGeometry(.08,.09,.105,24).scale(1,1,1.16),'#141416',0,1.8,.008).add(new THREE.CylinderGeometry(.0925,.0925,.022,24).scale(1,1,1.16),'#a8322c',0,1.765,.008); }
  else cap(1.05,1.72,hair);
  if(hat==='bun') t.add(new THREE.SphereGeometry(.05,14,10),hair,0,1.79,-.075); if(hat==='beard') t.add(new THREE.SphereGeometry(1,18,10,0,TAU,1.75,1.4).scale(.075,.112,.098),hair,0,1.668,.016);
  if(hat==='band') t.add(new THREE.TorusGeometry(.083,.013,6,28).scale(1,1.24,1.4).rotateX(Math.PI/2-.12),'#c4502f',0,1.722,.008); if(hat==='hood') t.add(new THREE.SphereGeometry(1,22,14,Math.PI*.62,Math.PI*1.76,0,2.3).scale(.105,.145,.13),top,0,1.668,-.014);
  const cloth=M('cloth',()=>new THREE.MeshStandardMaterial({vertexColors:true,roughness:.88,side:THREE.DoubleSide})), skm=M('skin',()=>new THREE.MeshPhysicalMaterial({vertexColors:true,roughness:.52,sheen:.4,sheenRoughness:.5,sheenColor:new THREE.Color('#c4604a')}));
  const mk=(b,m,p)=>{ if(!b.p.length) return; const o=new THREE.Mesh(b.geo(),m); o.castShadow=true; o.receiveShadow=true; p.add(o); return o; }; mk(t,cloth,g); mk(sk,skm,g);
  const joint=(p,x,y,z,draw)=>{ const o=new THREE.Group(), a=new Bag(), b=new Bag(); o.position.set(x,y,z); draw(a,b); mk(a,cloth,o); mk(b,skm,o); p.add(o); return o; }, l=[], k=[];
  for(const s of [-1,1]){ const h=joint(g,s*.088,.9,0,a=>tube(a,[[.03,.07,.08],[-.05,.086,.095],[-.2,.076,.084],[-.36,.058,.064],[-.44,.054,.06,.004],[-.47,.04,.045]],legs,14)); l.push(h); k.push(joint(h,0,-.43,0,a=>{ tube(a,[[.03,.045,.05],[-.02,.054,.058],[-.12,.056,.062,-.008],[-.28,.045,.05],[-.38,.05,.054],[-.39,.03,.03]],legs,14); a.add(new THREE.SphereGeometry(1,16,10).scale(.046,.05,.125),shoe,0,-.425,.045).add(new THREE.BoxGeometry(.088,.022,.25),'#2a2a2c',0,-.458,.045); })); }
  const long=['hood','brim'].includes(hat); for(const s of [-1,1]){ const a=joint(g,s*.18,1.37,0,(a,b)=>{ a.add(new THREE.SphereGeometry(1,18,14).scale(.054,.05,.07),top); tube(a,[[.02,.05,.06],[-.06,.055,.061],[-.17,.05,.054],[-.21,.052,.056],[long?-.3:-.212,.044,.048]],top,12); tube(b,[[-.18,.042,.045],[-.27,.036,.039],[-.3,.03,.03]],skin,12); }); a.rotation.z=s*.07; l.push(a); k.push(joint(a,0,-.28,0,(a,b)=>{ tube(long?a:b,[[.02,.034,.036],[-.05,.04,.041],[-.15,.034,.034],[-.235,.026,.028]],long?top:skin,12); b.add(new THREE.SphereGeometry(1,12,10).scale(.021,.05,.036),skin,0,-.28,.008).add(new THREE.CapsuleGeometry(.0095,.045,3,6).rotateX(-.4),skin,0,-.265,.042); })); }
  g.scale.setScalar(1.03); g.userData={l,k,t:0}; return g;
}
function animPerson(g,speed,dt,air){ const u=g.userData, run=clamp((speed-2.4)/3,0,1); u.t+=dt*(speed<.1?0:4.2+speed*1.35); const A=Math.min(1,speed/1.4)*(.42+run*.42), s=Math.sin(u.t);
  for(const i of [0,1]){ const p=i?-1:1, q=Math.sin(u.t+(i?Math.PI:0)-1.1); u.l[i].rotation.x=air?-.5*p-.2:-s*p*A-run*.12; u.k[i].rotation.x=air?.9:Math.max(0,q)*(A*1.15+run*.7)+.04; u.l[i+2].rotation.x=air?-1.2:s*p*A*.85; u.k[i+2].rotation.x=-(.12+run*1.15+Math.min(1,speed)*.12); }
  for(const o of g.children.slice(0,2)) o.rotation.x=run*.1; }
function seatPerson(g){ const u=g.userData; for(const i of [0,1]){ u.l[i].rotation.x=-1.42; u.k[i].rotation.x=1.05; u.l[i+2].rotation.x=-1.0; u.k[i+2].rotation.x=-.42; } for(const o of g.children.slice(0,2)) o.rotation.x=0; }

// ---- driving physics, shared by the player, police, rivals and knocked cars ----
function newCar(id,x,z,h,color){ const sp=spec(id); return {id,sp,color:color||sp.color,x,z,y:groundAt(x,z),h,vx:0,vz:0,vy:0,w:0,steer:0,dmg:0,nitro:1,air:0,mesh:null,pitch:0,roll:0,spin:0,mass:sp.mass||1}; }
function drive(c,dt,i,mul={}){ // i: thr -1..1, steer -1..1 (right positive), hb, nitro
  const sp=c.sp; let fx=Math.sin(c.h), fz=Math.cos(c.h), vf=c.vx*fx+c.vz*fz, vs=-c.vx*fz+c.vz*fx; // vs: sideways to the right
  const ground=groundAt(c.x,c.z), on=c.y<=ground+.06;
  c.steer+=(i.steer-c.steer)*Math.min(1,dt*(i.steer?6:10));
  if(on){
    const boost=i.nitro?1.28:1, top=sp.top*boost*(mul.top||1), acc=sp.acc*(i.nitro?1.7:1)*(mul.acc||1);
    if(i.thr>0) vf+= vf<-.5 ? 30*dt*i.thr : vf<top ? acc*i.thr*(1.02-(vf/top)**2)*dt : -(vf-top)*1.5*dt;
    else if(i.thr<0) vf+= vf>.5 ? 34*i.thr*dt : vf>-13 ? 11*i.thr*dt : 0;
    else vf-=vf*.35*dt;
    if(i.hb) vf-=clamp(vf,-1,1)*9*dt;
    c.sliding = i.hb&&Math.abs(vf)>6 || Math.abs(vs)>5.5+Math.abs(vf)*.045 || (c.sliding&&Math.abs(vs)>2.4);
    const g=(i.hb?1.7:c.sliding?3:13)*sp.grip*(mul.grip||1), old=Math.abs(vs); vs*=Math.exp(-g*dt); if(i.thr>0&&vf>0&&vf<sp.top*1.02) vf+=(old-Math.abs(vs))*.42;
    const av=Math.abs(vf), turn=c.steer*2.6*Math.min(1,av/7)*(1/(1+av/46))*(i.hb?1.45:c.sliding?1.15:1)*Math.sign(vf||1);
    c.w+=(-turn-c.w)*Math.min(1,dt*8);
  } else c.w*=Math.exp(-dt*.6);
  if(on){ c.vx=fx*vf-fz*vs; c.vz=fz*vf+fx*vs; } // rebuild velocity before turning the body, so turning makes it slip
  c.h+=c.w*dt;
  c.vf=vf; c.vs=vs; const ox=c.x, oz=c.z; c.x+=c.vx*dt; c.z+=c.vz*dt;
  let g2=groundAt(c.x,c.z); c.hit=0;
  if(g2>c.y+.9){ c.x=ox; c.z=oz; c.hit=Math.hypot(c.vx,c.vz)*.6; c.vx*=-.3; c.vz*=-.3; g2=groundAt(ox,oz); }
  if(on&&g2>=c.y-.12&&c.vy<=.01+Math.max(0,(g2-c.y)/dt)){ const up=(g2-c.y)/dt; c.slope=(c.slope||0)+(clamp(up,-20,20)-(c.slope||0))*Math.min(1,dt*22); c.y=g2; c.vy=0; c.land=c.air; c.air=0; }
  else { if(c.air===0) c.vy=Math.max(0,(c.slope||0)); c.vy-=17*dt; c.y+=c.vy*dt; c.air+=dt; c.land=0; if(c.y<=g2){ if(c.vy<-7) c.pitch+=.08; c.y=g2; c.land=c.air; c.air=0; c.vy=0; c.slope=0; } }
  if(g2>.1&&c.y===g2&&g2<.2&&!on) c.slope=0;
  for(const s of [-1.25,1.25]){ const px=c.x+Math.sin(c.h)*s, pz=c.z+Math.cos(c.h)*s, k=solid(px,pz,.98,c.y); if(!k) continue; c.x+=k.nx*k.push; c.z+=k.nz*k.push; const vn=c.vx*k.nx+c.vz*k.nz; if(vn<0){ const e=k.car?1.05:1.35; c.vx-=k.nx*vn*e; c.vz-=k.nz*vn*e; c.w+=clamp((k.nx*Math.cos(c.h)-k.nz*Math.sin(c.h))*s*-vn*.07,-2.5,2.5); c.hit=Math.max(c.hit,-vn*(k.car?.4:1)); } }
}
function bump(a,b){ // two cars touching; returns closing speed
  if(Math.abs(a.x-b.x)>7||Math.abs(a.z-b.z)>7||Math.abs(a.y-b.y)>1.6) return 0; let hit=0;
  for(const s of [-1.2,1.2]) for(const t of [-1.2,1.2]){
    const dx=b.x+Math.sin(b.h)*t-a.x-Math.sin(a.h)*s, dz=b.z+Math.cos(b.h)*t-a.z-Math.cos(a.h)*s, d=Math.hypot(dx,dz)||.01, r=2.05; if(d>=r) continue;
    const nx=dx/d, nz=dz/d, ma=a.mass, mb=b.fixed?1e6:b.mass, k=(r-d)/(ma+mb); a.x-=nx*k*mb; a.z-=nz*k*mb; if(!b.fixed){ b.x+=nx*k*ma; b.z+=nz*k*ma; }
    const rv=(b.vx-a.vx)*nx+(b.vz-a.vz)*nz; if(rv<0){ const j=-1.35*rv/(1/ma+1/mb); a.vx-=nx*j/ma; a.vz-=nz*j/ma; if(!b.fixed){ b.vx+=nx*j/mb; b.vz+=nz*j/mb; b.w+=clamp((nx*Math.cos(b.h)-nz*Math.sin(b.h))*t*j/mb*.12,-3,3); } hit=Math.max(hit,-rv); }
  }
  return hit;
}
function poseCar(c,dt,brake){
  const m=c.mesh, u=m.userData, vf=c.vf||0; m.position.set(c.x,c.y,c.z);
  const e=1.4, a=groundAt(c.x+Math.sin(c.h)*e,c.z+Math.cos(c.h)*e), b=groundAt(c.x-Math.sin(c.h)*e,c.z-Math.cos(c.h)*e), tp=c.air?clamp(-c.vy*.02,-.3,.3):Math.abs(a-b)<1.5?-Math.atan2(a-b,e*2):0;
  c.pitch+=(tp-c.pitch)*Math.min(1,dt*9); m.rotation.set(c.pitch,c.h,0,'YXZ');
  c.roll+=(clamp(c.w*vf*.0042,-.11,.11)-c.roll)*Math.min(1,dt*7); u.body.rotation.z=c.roll; u.body.rotation.x=(c.sq=(c.sq||0)+(((brake?.035:0)-(c.gas?.022:0))-(c.sq||0))*Math.min(1,dt*6));
  c.spin+=vf*dt/u.r; u.wheels.forEach((w,i)=>{ w.children[0].rotation.x=c.spin; w.rotation.y=i<2?-c.steer*.45:0; }); u.tail.material=brake?brakeMat():tailMat();
}
// Steers a police car or rival along the street grid towards a point.
function seek(c,tx,tz,dt,direct){
  let gx=tx,gz=tz; const near=v=>clamp(Math.round(v/U),-N,N)*U, rx=near(c.x), rz=near(c.z), d=Math.hypot(tx-c.x,tz-c.z);
  if(!direct&&d>26){ const onV=Math.abs(c.x-rx)<13, onH=Math.abs(c.z-rz)<13, sameV=Math.abs(tx-c.x)<15, sameH=Math.abs(tz-c.z)<15;
    if(!(onV&&sameV||onH&&sameH)){ if(onV&&!(onH&&Math.abs(tz-rz)<14)){ gx=rx; gz=near(tz); if(Math.abs(gz-c.z)<12) gx=Math.abs(tz-gz)<14?tx:near(tx); } else if(onH){ gz=rz; gx=near(tx); if(Math.abs(gx-c.x)<12) gz=tz; } else { if(Math.abs(c.x-rx)<Math.abs(c.z-rz)) gx=rx,gz=c.z; else gz=rz,gx=c.x; } } }
  const a=angDiff(Math.atan2(gx-c.x,gz-c.z),c.h), sp=Math.hypot(c.vx,c.vz), gd=Math.hypot(gx-c.x,gz-c.z), i={steer:clamp(-a*2.2,-1,1),thr:1,hb:false,nitro:false};
  if(Math.abs(a)>.5&&sp>15) i.thr=-.5; if(gd<sp*1.25&&d>30&&sp>19) i.thr=-.7; if(Math.abs(a)>1.1&&sp>9) i.hb=true;
  if(sp<1.6) c.stuck=(c.stuck||0)+dt; else c.stuck=Math.max(0,(c.stuck||0)-dt); if(c.stuck>1.1) c.back=1.1,c.stuck=0; if(c.back>0){ c.back-=dt; i.thr=-1; i.steer*=-1; i.hb=false; }
  return i;
}
