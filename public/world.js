// The island: seeded so every player gets the same streets.
const U = 100, N = 4, HALF = 9, EDGE = N*U + HALF, SHORE = 478;
const DIRS = [[0,1],[1,0],[0,-1],[-1,0]];
const TAU = Math.PI*2;
const clamp = (v,a,b) => v<a?a:v>b?b:v;
const lerp = (a,b,t) => a+(b-a)*t;
const angDiff = (a,b) => { let d=(a-b)%TAU; if(d>Math.PI)d-=TAU; if(d<-Math.PI)d+=TAU; return d; };
function rng(seed){ return () => { seed|=0; seed=seed+0x6D2B79F5|0; let t=Math.imul(seed^seed>>>15,1|seed); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }

// Collects shapes into one mesh with vertex colours, so a whole city is a handful of draw calls.
class Bag {
  constructor(tile){ this.tile=tile; this.p=[]; this.n=[]; this.c=[]; this.u=[]; }
  add(geo, color, x=0,y=0,z=0, ry=0, uv){
    const g = geo.index ? geo.toNonIndexed() : geo, P=g.attributes.position, Q=g.attributes.normal, T=g.attributes.uv, k=new THREE.Color(color), c=Math.cos(ry), s=Math.sin(ry);
    for(let i=0;i<P.count;i++){
      const a=P.getX(i), b=P.getZ(i), d=Q.getX(i), e=Q.getZ(i);
      this.p.push(a*c+b*s+x, P.getY(i)+y, -a*s+b*c+z); this.n.push(d*c+e*s, Q.getY(i), -d*s+e*c); this.c.push(k.r,k.g,k.b);
      if(uv) this.u.push(...uv(P.getX(i),P.getY(i),P.getZ(i),d,Q.getY(i),e)); else if(this.tile){ const X=this.p[this.p.length-3],Y=this.p[this.p.length-2],Z=this.p[this.p.length-1],A=Math.abs(this.n[this.n.length-3]),B=Math.abs(this.n[this.n.length-2]),C=Math.abs(this.n[this.n.length-1]),t=this.tile; if(B>=A&&B>=C) this.u.push(X/t,Z/t); else if(A>C) this.u.push(Z/t,Y/t); else this.u.push(X/t,Y/t); } else this.u.push(T?T.getX(i):0,T?T.getY(i):0);
    }
    return this;
  }
  box(w,h,d,color,x,y,z,ry=0,uv){ return this.add(new THREE.BoxGeometry(w,h,d),color,x,y,z,ry,uv); }
  quad(x,z,w,d,color,y){ // flat, facing up
    const k=new THREE.Color(color), a=x-w/2,b=x+w/2,e=z-d/2,f=z+d/2;
    this.p.push(a,y,e,a,y,f,b,y,f,a,y,e,b,y,f,b,y,e); const t=this.tile||10; for(let i=0;i<6;i++){ this.n.push(0,1,0); this.c.push(k.r,k.g,k.b); } this.u.push(a/t,e/t,a/t,f/t,b/t,f/t,a/t,e/t,b/t,f/t,b/t,e/t);
  }
  geo(){ const g=new THREE.BufferGeometry(), f=(k,a,n)=>g.setAttribute(k,new THREE.Float32BufferAttribute(a,n)); f('position',this.p,3); f('normal',this.n,3); f('color',this.c,3); f('uv',this.u,2); g.computeBoundingSphere(); return g; }
}
const TIMES = {
  day:   { name:'Midday', top:'#2b62ad', mid:'#6ea2d6', hor:'#c5d9e8', gnd:'#6d6a62', fog:'#b9cddb', sun:'#fff1dc', si:5, hemi:.25, dir:[90,150,70], glow:0, lamp:0, cl:.75, st:0, sea:'#0f4a5c', ex:.82 },
  sunset:{ name:'Golden hour', top:'#33608f', mid:'#8fa9bd', hor:'#efb688', gnd:'#5a4c42', fog:'#d3b09a', sun:'#ffb878', si:5.4, hemi:.3, dir:[-125,52,78], glow:.35, lamp:3, cl:.85, st:0, sea:'#123f4d', ex:.95 },
  night: { name:'Night', top:'#04070f', mid:'#0b1524', hor:'#2b2f3d', gnd:'#0a0c10', fog:'#141a26', sun:'#a9c2ea', si:.85, hemi:.9, dir:[80,120,-60], glow:1.5, lamp:9, cl:.5, st:1, sea:'#06151d', ex:1.15 },
};
const W = { boxes:{}, props:[], grid:new Map(), ramps:[], shells:[], phase:0 };
const cellKey = (x,z) => Math.floor(x/25)+','+Math.floor(z/25);

function groundAt(x,z){
  let h=0;
  if(Math.abs(x)<EDGE && Math.abs(z)<EDGE){
    const fx=Math.abs(x-Math.round(x/U)*U), fz=Math.abs(z-Math.round(z/U)*U);
    if(fx>HALF && fz>HALF) h=.15*Math.min(1,(Math.min(fx,fz)-HALF)/.8);
  }
  for(const r of W.ramps){
    const dx=x-r.x, dz=z-r.z, [fx,fz]=DIRS[r.d], a=dx*fx+dz*fz, b=dx*fz-dz*fx;
    if(Math.abs(a)<r.L/2 && Math.abs(b)<r.W/2) h=Math.max(h, r.H*(a+r.L/2)/r.L);
  }
  return h;
}
// Pushes a circle out of buildings. Returns the contact normal, or null.
function solid(x,z,r,y=0){
  const list=W.boxes[Math.floor(x/U)+','+Math.floor(z/U)]; if(!list) return null;
  for(const b of list){
    if(y>b.h) continue;
    const cx=clamp(x,b.x0,b.x1), cz=clamp(z,b.z0,b.z1); let dx=x-cx, dz=z-cz, d=Math.hypot(dx,dz);
    if(d>=r) continue;
    if(d>1e-4) return {nx:dx/d,nz:dz/d,push:r-d,car:b.car};
    const o=[x-b.x0,b.x1-x,z-b.z0,b.z1-z], m=Math.min(...o), i=o.indexOf(m);
    return {nx:[-1,1,0,0][i],nz:[0,0,-1,1][i],push:m+r,car:b.car};
  }
  return null;
}
const inBox=(x,y,z)=>{ const l=W.boxes[Math.floor(x/U)+','+Math.floor(z/U)]; return !!l&&l.some(b=>!b.car&&y<b.h&&x>b.x0-.4&&x<b.x1+.4&&z>b.z0-.4&&z<b.z1+.4); };

function canvasTex(w,h,draw,srgb=true){ const c=document.createElement('canvas'); c.width=w; c.height=h; draw(c.getContext('2d'),w,h); const t=new THREE.CanvasTexture(c); if(srgb)t.colorSpace=THREE.SRGBColorSpace; return t; }

function buildWorld(scene){
  const R=rng(77), pick=a=>a[Math.floor(R()*a.length)], S=surfaces();
  const fac={glass:new Bag(),stucco:new Bag(),brick:new Bag(),panel:new Bag()}, shops=new Bag(), plain=new Bag(6), road=new Bag(22), pave=new Bag(8), grass=new Bag(9), sandB=new Bag(9);
  const winUV=(w,h,d,ox=0)=>(x,y,z,nx,ny,nz)=> ny ? [.004,.996] : [ (nx?(z+d/2)/d*Math.max(1,Math.round(d/4.2)):(x+w/2)/w*Math.max(1,Math.round(w/4.2)))/4+ox, (y+h/2)/h*Math.max(1,Math.round(h/3.7))/4 ];
  const shopUV=(w,h,d,row,ox)=>(x,y,z,nx,ny,nz)=> ny ? [.001,.5] : [ (nx?(z+d/2)/d*Math.max(1,Math.round(d/8)):(x+w/2)/w*Math.max(1,Math.round(w/8)))/4*(nx<0||nz>0?1:-1)*1+ox, .5-row*.5+(y+h/2)/h*.5 ];
  const PAL={ beach:['#e9d3c0','#efe4cc','#cfdcd6','#e2bfae','#f3efe6','#c3d3d2'], mid:['#d8c8b4','#b98d74','#c5bdb0','#a06a52','#ded6c8','#9fa9a6','#8b5a48'], down:['#dfe3e4','#aebbc0','#cfc8bd','#93a4ac','#c2c6c6'], dock:['#a8b0aa'] };
  const AWN=['#a8412f','#2f6b66','#c79a3a','#d9d4c6','#2c3f55'];
  const solidBox=(bi,bj,x,z,w,d,h)=>(W.boxes[bi+','+bj]??=[]).push({x0:x-w/2,x1:x+w/2,z0:z-d/2,z1:z+d/2,h});
  const prop=(type,x,z,s=1,ry=0)=>{ const p={type,x,z,s,ry,down:0,i:0}; W.props.push(p); const k=cellKey(x,z); if(!W.grid.has(k))W.grid.set(k,[]); W.grid.get(k).push(p); };
  const special={'-1,1':'park','2,-3':'dock','3,-3':'dock','3,-4':'dock','2,-4':'dock','-3,-3':'park','1,2':'park','-1,-1':'plaza','-4,0':'lot'};
  W.kind=(i,j)=>special[i+','+j]||(j===3?'beach':(Math.abs(i+.5)<2&&Math.abs(j+.5)<2)?'down':'mid');

  road.quad(0,0,EDGE*2+6,EDGE*2+6,'#77797b',0);
  for(let i=-N;i<=N;i++) for(let j=-N;j<N;j++) for(const v of [0,1]){
    const Q=(a,b,w,d,c)=>v?road.quad(j*U+b,i*U+a,d,w,c,.025):road.quad(i*U+a,j*U+b,w,d,c,.025);
    for(const o of [-.16,.16]) Q(o,50,.11,70,'#d9a520'); // double yellow
    for(const o of [-6.3,6.3]) Q(o,50,.1,68,'#c9c7c0'); // parking edge line
    for(const e of [11.5,88.5]) for(let s=-7.9;s<=7.9;s+=1.05) Q(s,e,.55,2.8,'#dcdad2');
    Q(4.4*(v?1:-1),86.2,8,.4,'#dcdad2'); Q(4.4*(v?-1:1),13.8,8,.4,'#dcdad2');
    if((i+j)%2===0){ Q(3,50,1.1,1.1,'#3a3b3d'); }
  }
  for(let i=-N;i<N;i++) for(let j=-N;j<N;j++){
    const cx=(i+.5)*U, cz=(j+.5)*U, kind=W.kind(i,j), B=U-HALF*2;
    pave.box(B-.3,.3,B-.3,'#bab5ab',cx,0,cz); for(const s of [-1,1]){ plain.box(.3,.32,B,'#cfccc4',cx+s*(B/2-.15),0,cz); plain.box(B,.32,.3,'#cfccc4',cx,0,cz+s*(B/2-.15)); }
    const lot={park:[grass,'#7f9a55'],plaza:[pave,'#d3c3ab'],dock:[road,'#8d8f8f'],lot:[road,'#6a6c6f'],beach:[pave,'#d9cdb6'],down:[pave,'#aaa7a1'],mid:[grass,'#84945c']}[kind]; lot[0].quad(cx,cz,B-10,B-10,lot[1],.17);
    for(const s of [-1,1]) for(const t of [-24,8,30]) prop('lamp',cx+s*39.6,cz+t,1,s>0?Math.PI/2:-Math.PI/2);
    for(const s of [-1,1]) for(const t of [-30,-8,18]) prop(j>=2||kind==='plaza'?'palm':'tree',cx+t,cz+s*38.8,.85+R()*.4,R()*6);
    prop('bin',cx-37.5,cz+12); prop('bin',cx+37.5,cz-14); prop('hydrant',cx+36,cz+39.4); prop('hydrant',cx-36,cz-39.4); prop('bench',cx+12,cz+37.6,1,Math.PI); prop('bench',cx-14,cz-37.6,1,0);
    if(kind==='park'){ for(let k=0;k<30;k++){ const x=cx+(R()-.5)*64,z=cz+(R()-.5)*64; if(Math.hypot(x-cx,z-cz)>13) prop(R()<.75?'tree':'palm',x,z,.9+R()*.8,R()*6); }
      pave.add(new THREE.CylinderGeometry(12,12,.1,48),'#cfc6b4',cx,.16,cz); plain.add(new THREE.TorusGeometry(8,.35,10,56).rotateX(Math.PI/2),'#cfc8ba',cx,.5,cz); W.ponds=(W.ponds||[]).concat([[cx,cz]]); plain.add(new THREE.LatheGeometry([[0,0],[1.5,0],[1.2,.5],[.4,1],[.35,2.2],[2,2.6],[2.1,2.8],[.3,2.7],[.25,3.6],[0,3.8]].map(p=>new THREE.Vector2(...p)),28),'#d6cfc1',cx,.2,cz); solidBox(i,j,cx,cz,12,12,3); continue; }
    if(kind==='plaza'){ fac.stucco.box(16,58,16,'#e6d6c2',cx,29,cz,0,winUV(16,58,16)); plain.box(18,2.4,18,'#d9cfbf',cx,59,cz); plain.box(17,1,17,'#c9bfae',cx,44,cz); plain.add(new THREE.ConeGeometry(12.2,17,4),'#4f7a70',cx,68.6,cz,Math.PI/4);
      for(const a of [0,1,2,3]){ plain.add(new THREE.CylinderGeometry(4.6,4.6,.5,40).rotateX(Math.PI/2),'#f4efe2',cx+[0,8.1,0,-8.1][a],51.5,cz+[8.1,0,-8.1,0][a],a*Math.PI/2); plain.box(.4,3.6,.3,'#1d1f22',cx+[0,8.5,0,-8.5][a],53,cz+[8.5,0,-8.5,0][a],a*Math.PI/2); }
      solidBox(i,j,cx,cz,16,16,60); for(let k=0;k<10;k++) prop('palm',cx+Math.cos(k*.628)*24,cz+Math.sin(k*.628)*24,1.2,k); for(let k=0;k<8;k++) prop('bench',cx+Math.sin(k*.785)*16,cz+Math.cos(k*.785)*16,1,k*.785); continue; }
    if(kind==='lot'){ W.ramps.push({x:cx-12,z:cz-18,d:1,L:14,W:8,H:3},{x:cx+12,z:cz+18,d:3,L:14,W:8,H:3}); for(let k=-4;k<=4;k++) road.quad(cx+k*7,cz,.14,11,'#dcdad2',.19); continue; }
    if(kind==='dock'){ for(let a=0;a<3;a++) for(let b=0;b<4;b++){ if(R()<.25) continue; const x=cx-23+a*23,z=cz-26+b*17, n=1+Math.floor(R()*3);
        for(let k=0;k<n;k++){ const c=new THREE.Color(pick(['#8f3b2a','#2f5f63','#9a7a35','#33506f','#7c2a2c','#a9a69a'])); plain.box(12,2.6,2.44,c,x,1.5+k*2.7,z-1.25); plain.box(12,2.6,2.44,c.clone().multiplyScalar(.9),x,1.5+k*2.7,z+1.25); for(let q=-5.7;q<=5.7;q+=.6) plain.box(.2,2.35,5.02,c.clone().multiplyScalar(.82),x+q,1.5+k*2.7,z); } solidBox(i,j,x,z,12,5,n*2.7); }
      if(i===3){ const c='#b5532f'; for(const s of [-1,1]) for(const q of [-1,1]) plain.box(.9,30,.9,c,cx+s*5+24,15,cz+q*6); for(const y of [9,19]) for(const q of [-1,1]) plain.box(11,.5,.5,c,cx+24,y,cz+q*6); plain.box(12,1.6,13.5,c,cx+24,30,cz); for(const q of [-1,1]) plain.box(56,.9,.6,c,cx+34,32,cz+q*1.6); for(let q=8;q<62;q+=3) plain.box(.25,.25,3.4,c,cx+q,32,cz); plain.box(3,2.4,3,'#d6d3c8',cx+20,28.8,cz); for(const q of [0,1]) plain.box(.12,16,.12,'#2a2c2e',cx+50+q*1.4,23.5,cz); solidBox(i,j,cx+24,cz,11,13,30); }
      continue; }
    const cols=kind==='down'?2:pick([2,3]), rows=2, lw=72/cols, ld=72/rows;
    for(let a=0;a<cols;a++) for(let b=0;b<rows;b++){
      if(kind!=='down'&&R()<.08) { prop('tree',cx-36+lw*(a+.5),cz-36+ld*(b+.5),1.5); continue; }
      const w=lw-3-R()*5, d=ld-3-R()*7, x=cx-36+lw*(a+.5), z=cz-36+ld*(b+.5), col=pick(PAL[kind]), C=new THREE.Color(col);
      const h=kind==='down'?26+R()*R()*80:kind==='beach'?8+R()*14:8+R()*18, up=kind==='down'&&h>44, sk=kind==='down'?pick(['glass','glass','panel','stucco']):kind==='beach'?pick(['stucco','stucco','panel']):pick(['brick','stucco','brick','panel']), F=fac[sk], ox=(R()*4|0)/4;
      F.box(w,h,d,col,x,h/2+4.2,z,0,winUV(w,h,d,ox)); shops.box(w+.12,4.2,d+.12,'#fff',x,2.1,z,0,shopUV(w,4.2,d,R()*2|0,(R()*4|0)/4));
      plain.box(w+.6,.45,d+.6,C.clone().multiplyScalar(.9),x,4.35,z);
      const sideZ=b?1:-1; if(R()<.75){ const aw=pick(AWN), g=new THREE.BoxGeometry(w*.7,.07,1.7).rotateX(sideZ*.32); plain.add(g,aw,x,3.35,z+sideZ*(d/2+.85)); }
      const top0=h+4.2; for(const s of [-1,1]){ plain.box(w+.7,1.1,.35,C.clone().multiplyScalar(.92),x,top0+.4,z+s*(d/2+.17)); plain.box(.35,1.1,d+.7,C.clone().multiplyScalar(.92),x+s*(w/2+.17),top0+.4,z); } plain.box(w,.1,d,'#77736c',x,top0+.03,z);
      if(kind!=='down'&&R()<.6){ const nb=Math.max(1,Math.round(w/4.2)), nf=Math.max(1,Math.round(h/3.7)); for(let f=0;f<nf;f++) for(let q=0;q<nb;q++){ if((q+f*(sk==='brick'?1:0))%2) continue; const bx=x-w/2+(q+.5)*w/nb, by=4.2+(f+.12)*h/nf, bz=z+sideZ*(d/2+.6); plain.box(w/nb*.86,.14,1.2,'#d2cdc3',bx,by,bz); plain.box(w/nb*.86,.05,.05,'#2c2f31',bx,by+1.02,bz+sideZ*.57); for(let k=-4;k<=4;k++) plain.box(.03,1,.03,'#2c2f31',bx+k*w/nb*.105,by+.5,bz+sideZ*.57); } }
      let top=top0; if(up){ const q=.62, hh=h*.35; F.box(w*q,hh,d*q,col,x,top+hh/2,z,0,winUV(w*q,hh,d*q)); top+=hh; plain.box(w*q+.5,.9,d*q+.5,C.clone().multiplyScalar(.85),x,top,z); if(R()<.6){ plain.add(new THREE.CylinderGeometry(.08,.22,15,8),'#c9c7c2',x,top+7,z); } }
      const rx=up?w*.31+1:0; for(let k=0;k<3;k++){ const ax=x+(k-1)*w*.27, az=z+(R()-.5)*d*.5, t=up?top0:top; if(up&&k===1) continue; plain.box(2.2,1.3,1.6,'#a3a7a6',ax,t+.7,az).add(new THREE.CylinderGeometry(.5,.5,.12,16),'#3a3d3f',ax,t+1.4,az); }
      if(!up&&R()<.4) plain.add(new THREE.CylinderGeometry(1.7,1.7,3,20),'#7d5a44',x-w*.22,top+3.1,z+d*.2).add(new THREE.ConeGeometry(1.95,1.3,20),'#57402f',x-w*.22,top+5.2,z+d*.2).box(.2,1.8,.2,'#3a3d3f',x-w*.22-1.1,top+.8,z+d*.2-1.1).box(.2,1.8,.2,'#3a3d3f',x-w*.22+1.1,top+.8,z+d*.2+1.1);
      solidBox(i,j,x,z,w,d,h+4);
    }
  }
  for(let k=-44;k<=44;k+=4){ prop('palm',k*10+R()*8,EDGE+7,1+R()*.5,R()*6); if(k%3===0) for(const s of [-1,1]) prop('palm',s*(EDGE+18),k*10,1+R()*.5,R()*6); }
  for(let k=0;k<34;k++){ const x=-400+k*24+R()*10, z=462+R()*8, c=pick(AWN); plain.add(new THREE.CylinderGeometry(.04,.04,2.4,8),'#eee',x,1.2,z).add(new THREE.ConeGeometry(1.8,.6,16,1,true),c,x,2.5,z).box(.7,.12,1.9,'#e8e3d6',x+2.2,.32,z).add(new THREE.BoxGeometry(.7,.1,.8).rotateX(-.7),'#e8e3d6',x+2.2,.6,z-1.15); }
  W.ramps.push({x:-120,z:438,d:1,L:14,W:9,H:3.4},{x:90,z:438,d:3,L:14,W:9,H:3.4},{x:260,z:438,d:1,L:14,W:9,H:3.8},{x:-300,z:438,d:3,L:14,W:9,H:3.8});
  for(const r of W.ramps){ const q=new THREE.Shape(); q.moveTo(-r.L/2,0); q.lineTo(r.L/2,0); q.lineTo(r.L/2,r.H); q.closePath(); const f=r.d===1?0:Math.PI; plain.add(new THREE.ExtrudeGeometry(q,{depth:r.W,bevelEnabled:false}).translate(0,0,-r.W/2),'#a08a6c',r.x,.02,r.z,f); for(let k=-3;k<=3;k++) plain.add(new THREE.ExtrudeGeometry(q,{depth:.05,bevelEnabled:false}).translate(0,.02,k*1.2),'#6e5c46',r.x,.02,r.z,f); }

  const put=(bag,m,cast,recv,ao)=>{ const o=new THREE.Mesh(bag.geo(),m); o.castShadow=cast; o.receiveShadow=recv; o.matrixAutoUpdate=false; if(ao===false) o.userData.noAO=true; scene.add(o); return o; };
  W.lit=[]; for(const k in fac){ const m=facadeMat(k); W.lit.push(m); put(fac[k],m,true,true); } { const m=shopMat(); W.shopMat=m; put(shops,m,true,true); }
  put(plain,S.plain,true,true); put(road,S.road,false,true); put(pave,S.pave,false,true); put(grass,S.grass,false,true);
  sandB.quad(0,0,SHORE*2,SHORE*2,'#d9c39a',-.06); put(sandB,S.sand,false,true);
  S.waves.repeat.set(170,170); W.waves=S.waves; W.sea=new THREE.Mesh(new THREE.PlaneGeometry(5200,5200).rotateX(-Math.PI/2),new THREE.MeshStandardMaterial({color:'#123f4d',roughness:.09,metalness:.25,normalMap:S.waves,normalScale:new THREE.Vector2(.5,.5)})); W.sea.position.y=-.6; scene.add(W.sea);
  for(const [x,z] of W.ponds){ const p=new THREE.Mesh(new THREE.CircleGeometry(8,48).rotateX(-Math.PI/2),W.sea.material); p.position.set(x,.42,z); scene.add(p); }
  { const w=26, g=new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2), t=canvasTex(8,128,(q,a,b)=>{ const l=q.createLinearGradient(0,0,0,b); l.addColorStop(0,'rgba(255,255,255,0)'); l.addColorStop(.55,'rgba(255,255,255,.10)'); l.addColorStop(.8,'rgba(255,255,255,.75)'); l.addColorStop(.9,'rgba(255,255,255,.25)'); l.addColorStop(1,'rgba(255,255,255,0)'); q.fillStyle=l; q.fillRect(0,0,a,b); }); W.foam=new THREE.Group(); const m=new THREE.MeshBasicMaterial({map:t,transparent:true,depthWrite:false,color:'#dfe6e6'}); for(let k=0;k<4;k++){ const o=new THREE.Mesh(g,m); o.scale.set(SHORE*2+w,1,w); const h=k*Math.PI/2; o.rotation.y=h; o.position.set(Math.sin(h)*(SHORE+3),-.03,Math.cos(h)*(SHORE+3)); o.rotation.y=h+Math.PI; o.userData.noAO=true; W.foam.add(o); } W.foamMat=m; scene.add(W.foam); }
  const hills=new Bag(9); for(let k=0;k<20;k++){ const a=k/20*TAU+R()*.3, q=1150+R()*350, g=new THREE.SphereGeometry(1,72,36), P=g.attributes.position, sd=R()*99; for(let i=0;i<P.count;i++){ const x=P.getX(i),y=P.getY(i),z=P.getZ(i),n=1+.16*Math.sin(x*5+sd)*Math.cos(z*6+sd)+.08*Math.sin(x*13+sd+y*9)*Math.sin(z*14); P.setXYZ(i,x*n,y*n,z*n); } g.scale(150+R()*170,50+R()*95,140); g.computeVertexNormals(); hills.add(g,'#5d6b4c',Math.sin(a)*q,-8,Math.cos(a)*q); } put(hills,S.grass,false,false,false);

  // Street furniture and planting. Each type is one or more instanced parts.
  const leaf=(t)=>sway(new THREE.MeshStandardMaterial({map:leafTex(t),alphaTest:.42,side:THREE.DoubleSide,roughness:.75,vertexColors:true}),t?.006:.007), bark=S.plain;
  W.lampMat=new THREE.MeshStandardMaterial({color:'#fff6e0',emissive:'#ffd9a0',emissiveIntensity:0});
  const cards=(n,rx,ry,y,sz,seed)=>{ const b=new Bag(), q=rng(seed); for(let k=0;k<n;k++){ const a=q()*TAU,f=Math.acos(2*q()-1),rr=.55+.45*Math.cbrt(q()),X=Math.sin(f)*Math.cos(a),Y=Math.cos(f),Z=Math.sin(f)*Math.sin(a), g=new THREE.PlaneGeometry(sz,sz).toNonIndexed(); g.rotateX(q()*6); g.rotateY(q()*6); g.translate(X*rx*rr,y+Y*ry*rr,Z*rx*rr); const N_=g.attributes.normal,P=g.attributes.position; for(let i=0;i<N_.count;i++){ const v=new THREE.Vector3(P.getX(i),(P.getY(i)-y)*1.2+.5,P.getZ(i)).normalize(); N_.setXYZ(i,v.x,v.y,v.z); } const s=.62+.5*(Y*.5+.5); b.add(g,new THREE.Color(s,s,s*.92)); } return b; };
  const trunk=(pts,seg,c)=>new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p=>new THREE.Vector3(...p))),seg,c,8);
  const shapes={
    lamp:()=>[[new Bag(6).add(new THREE.CylinderGeometry(.16,.2,.7,12),'#2b3033',0,.35,0).add(new THREE.CylinderGeometry(.06,.1,7,10),'#2b3033',0,3.8,0).add(trunk([[0,7.2,0],[0,7.7,.5],[0,7.75,1.8]],10,.05),'#2b3033').box(.34,.1,.8,'#2b3033',0,7.76,2.1),S.plain],[new Bag().box(.26,.04,.62,'#fff',0,7.69,2.12),W.lampMat]],
    palm:()=>{ const t=new Bag(1.2), g=trunk([[0,0,0],[.1,2.4,0],[.4,5,.05],[.9,7.6,.1]],14,.17); t.add(g,'#8a7864'); t.add(new THREE.CylinderGeometry(.2,.32,.7,10),'#7a6853',0,.3,0); for(let k=0;k<5;k++) t.add(new THREE.SphereGeometry(.13,8,6),'#5d4128',.9+Math.sin(k*1.3)*.2,7.4,.1+Math.cos(k*1.3)*.2); const f=new Bag(); for(let k=0;k<22;k++){ const up=k<8?.9:k<15?.35:-.25, L=3+((k*7)%5)*.18, seg=6, g2=new THREE.PlaneGeometry(L,1.25,seg,2), P=g2.attributes.position; for(let i=0;i<P.count;i++){ const u=P.getX(i)/L+.5, v=P.getY(i); P.setXYZ(i,u*L*(1-.18*Math.max(0,u*.8-up*.3)),up*u*1.5-u*u*2.5-Math.abs(v)*.35,v); } g2.computeVertexNormals(); const s=k>14?.72:.95; f.add(g2,new THREE.Color(s,s,s*(k>14?.7:.9)),.9,7.6,.1,k*2.4); } return [[t,bark],[f,leaf(1)]]; },
    tree:()=>{ const t=new Bag(1.5).add(trunk([[0,0,0],[.05,1.2,.03],[-.05,2.6,.05],[.1,3.8,0]],10,.16),'#6d5c4c'); for(const [x,z] of [[.9,.3],[-.8,.5],[.1,-.9]]) t.add(trunk([[0,2.2,0],[x*.5,3.1,z*.5],[x,4.2,z]],6,.07),'#6d5c4c'); return [[t,bark],[cards(64,1.95,1.6,4.5,1.75,12),leaf(0)]]; },
    bin:()=>[[new Bag(6).add(new THREE.CylinderGeometry(.34,.3,.95,18),'#2f4a45',0,.48,0).add(new THREE.TorusGeometry(.34,.035,8,22).rotateX(Math.PI/2),'#23282a',0,.96,0).add(new THREE.SphereGeometry(.33,16,6,0,TAU,0,1.4),'#23282a',0,.97,0),S.plain]],
    hydrant:()=>[[new Bag(6).add(new THREE.LatheGeometry([[0,0],[.17,0],[.17,.06],[.11,.08],[.11,.5],[.15,.52],[.15,.56],[.1,.66],[.03,.72],[0,.74]].map(p=>new THREE.Vector2(...p)),16),'#a83226').add(new THREE.CylinderGeometry(.06,.06,.36,10).rotateZ(Math.PI/2),'#a83226',0,.42,0),S.plain]],
    bench:()=>{ const b=new Bag(3); for(let k=0;k<4;k++) b.box(1.7,.04,.1,'#7d5a3c',0,.46,-.18+k*.12); for(let k=0;k<3;k++) b.box(1.7,.1,.035,'#7d5a3c',0,.6+k*.14,-.26-k*.03); for(const s of [-.7,.7]) b.box(.05,.46,.42,'#26292b',s,.23,0).box(.05,.5,.05,'#26292b',s,.7,-.3); return [[b,S.plain]]; },
  };
  W.inst={}; for(const t in shapes){ const list=W.props.filter(p=>p.type===t); W.inst[t]=shapes[t]().map(([b,m])=>{ const o=new THREE.InstancedMesh(b.geo(),m,list.length); o.castShadow=true; o.receiveShadow=true; o.frustumCulled=false; if(m.alphaTest) o.userData.noAO=true; o.userData.full=new Float32Array(list.length*16); thinOut(o,m.alphaTest||/tree|palm|lamp|signal/.test(t)?430:230); scene.add(o); return o; }); list.forEach((p,i)=>{ p.i=i; setProp(W.inst[t],p); }); }
  // Pools of light under the street lamps at night
  { const L=W.props.filter(p=>p.type==='lamp'), t=canvasTex(128,128,(g)=>{ const l=g.createRadialGradient(64,64,0,64,64,64); l.addColorStop(0,'rgba(255,214,150,.55)'); l.addColorStop(.4,'rgba(255,200,130,.2)'); l.addColorStop(1,'rgba(255,190,110,0)'); g.fillStyle=l; g.fillRect(0,0,128,128); }); W.pools=new THREE.InstancedMesh(new THREE.PlaneGeometry(17,17).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({map:t,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-4}),L.length); L.forEach((p,i)=>{ _o.position.set(p.x+Math.sin(p.ry)*2.6,.2,p.z+Math.cos(p.ry)*2.6); _o.rotation.set(0,0,0); _o.scale.setScalar(1); _o.updateMatrix(); W.pools.setMatrixAt(i,_o.matrix); }); W.pools.frustumCulled=false; W.pools.userData.noAO=true; scene.add(W.pools); }

  // Traffic lights
  W.sig=[0,1].map(()=>new THREE.MeshBasicMaterial({color:'#2ee06b'})); const poles=new Bag(6), sg=[new Bag(),new Bag()];
  for(let i=-N;i<=N;i++)for(let j=-N;j<=N;j++) DIRS.forEach(([fx,fz],d)=>{ const x=i*U-fx*10.4-fz*10.4, z=j*U-fz*10.4+fx*10.4, ry=d*Math.PI/2; if(Math.abs(x)>EDGE||Math.abs(z)>EDGE) return; const ax=x+fz*5, az=z-fx*5; poles.add(new THREE.CylinderGeometry(.08,.13,6,10),'#33383a',x,3,z).add(new THREE.CylinderGeometry(.05,.06,5.4,8).rotateZ(Math.PI/2),'#33383a',x+fz*2.6,5.8,z-fx*2.6,ry); for(const [hx,hz,hy] of [[x,z,3.4],[ax,az,5.3]]){ poles.box(.36,1.05,.24,'#17191a',hx,hy,hz,ry); for(let k=0;k<3;k++) poles.add(new THREE.CylinderGeometry(.13,.13,.16,12,1,true,-1.6,3.2).rotateX(Math.PI/2),'#17191a',hx-fx*.18,hy+.32-k*.32,hz-fz*.18,ry); sg[d%2].add(new THREE.CircleGeometry(.11,14),'#fff',hx-fx*.13,hy+.32,hz-fz*.13,ry+Math.PI); } });
  put(poles,S.plain,true,false); sg.forEach((b,i)=>put(b,W.sig[i],false,false));

  // Parked cars line the kerbs
  { const keep=[...JOBS.map(j=>j.at),...JOBS.flatMap(j=>(j.steps||[]).filter(s=>s.go).map(s=>s.go)),[1.5,-1],[-2,2.5],[3,1.5],[-1.05,-.5],[.5,4]], cols=['#d9d9d6','#1b1d20','#7d8286','#4a5058','#6e1f22','#1f3654','#c9c2b2','#3d4a3f'], groups={}; const Rp=rng(303);
    for(let i=-N;i<=N;i++) for(let j=-N;j<N;j++) for(const v of [0,1]) for(const s of [-1,1]) for(let t=31;t<=69;t+=6.4){ if(Rp()>.24) continue; const x=v?j*U+t:i*U+s*8.05, z=v?i*U+s*8.05:j*U+t; if(keep.some(([a,b])=>Math.hypot(a*U-x,b*U-z)<15)) continue; const h=v?(s>0?Math.PI/2:-Math.PI/2):(s>0?Math.PI:0); const sh=['hatch','sedan','suv','sedan','muscle','suv','hatch','sport'][Rp()*8|0]; (groups[sh]??=[]).push([x,z,h,cols[Rp()*cols.length|0]]); solidBox(Math.floor(x/U),Math.floor(z/U),x,z,v?4.4:1.8,v?1.8:4.4,1.3); W.boxes[Math.floor(x/U)+','+Math.floor(z/U)].at(-1).car=1; }
    for(const sh in groups){ const G_=buildCarGeo(sh,'',true), L=groups[sh]; for(const [g,m,c] of [[G_.paint,parkedPaint(),1],[G_.trim,trimMat(),1],[G_.glass,glassMat(),0]]){ const o=new THREE.InstancedMesh(g,m,L.length); L.forEach(([x,z,h,col],i)=>{ _o.position.set(x,0,z); _o.rotation.set(0,h,0,'XYZ'); _o.scale.setScalar(1); _o.updateMatrix(); o.setMatrixAt(i,_o.matrix); if(m===parkedPaint()) o.setColorAt(i,new THREE.Color(col)); }); o.castShadow=!!c; o.receiveShadow=true; o.frustumCulled=false; thinOut(o,280); scene.add(o); } } }

  // Golden shells
  const Sh=rng(4242), sh=new THREE.TorusKnotGeometry(.5,.17,80,10,1,3), sm=new THREE.MeshStandardMaterial({color:'#ffc24a',metalness:1,roughness:.18,emissive:'#7a4700',emissiveIntensity:.5});
  for(let k=0;k<20;k++){ let x,z,t=0; do{ x=(Sh()*2-1)*(k%4===0?440:395); z=(Sh()*2-1)*(k%4===0?440:395); }while((solid(x,z,3)||(k%4===0&&Math.abs(z)<420&&Math.abs(x)<420))&&++t<300); const m=new THREE.Mesh(sh,sm); m.position.set(x,1.4,z); scene.add(m); W.shells.push({x,z,m,i:k}); }

  W.sky=skyMesh(); scene.add(W.sky);
  W.sun=new THREE.DirectionalLight('#fff',3); W.sun.castShadow=true; W.sun.shadow.mapSize.set(2048,2048); Object.assign(W.sun.shadow.camera,{left:-80,right:80,top:80,bottom:-80,near:1,far:460}); W.sun.shadow.bias=-.0004; W.sun.shadow.normalBias=.06;
  W.hemi=new THREE.HemisphereLight('#c9d8e6','#6b6258',1); scene.add(W.sun,W.sun.target,W.hemi); scene.fog=new THREE.Fog('#fff',90,1700);
  W.map=drawMap();
}
const _o=new THREE.Object3D();
function setProp(ms,p){ _o.position.set(p.x,.1,p.z); _o.rotation.set(0,p.ry,0); if(p.down){ _o.rotation.order='YXZ'; _o.rotation.y=p.fa; _o.rotation.x=Math.min(1.5,p.down); } else _o.rotation.order='XYZ'; _o.scale.setScalar(p.s); _o.updateMatrix(); for(const m of ms){ _o.matrix.toArray(m.userData.full,p.i*16); W.cullDirty=true; } }
// Draws only the street furniture, trees and parked cars near the camera and roughly in view.
function thinOut(o,range){ const u=o.userData; u.full=u.full||o.instanceMatrix.array.slice(); if(o.instanceColor) u.col=o.instanceColor.array.slice(); u.range=range; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); (W.thin??=[]).push(o); W.cullDirty=true; }
const cull={x:1e9,z:0,a:0};
function cullProps(cam,far){ cam.getWorldDirection(_o.position); const dx=_o.position.x, dz=_o.position.z, a=Math.atan2(dx,dz), l=Math.hypot(dx,dz)||1, {x,z}=cam.position; if(!W.cullDirty&&Math.hypot(x-cull.x,z-cull.z)<4&&Math.abs(Math.atan2(Math.sin(a-cull.a),Math.cos(a-cull.a)))<.08) return; W.cullDirty=false; Object.assign(cull,{x,z,a});
  const half=Math.min(1.5,Math.atan(Math.tan(cam.fov*Math.PI/360)*Math.max(1,cam.aspect))+.35), C=l<.5?-2:Math.cos(half);
  for(const o of W.thin){ const {full,col,range}=o.userData, R=range*far, out=o.instanceMatrix.array; let n=0; for(let i=0;i<full.length;i+=16){ const X=full[i+12]-x, Z=full[i+14]-z, d=Math.hypot(X,Z); if(d>R||(d>45&&(X*dx+Z*dz)/(d*l)<C)) continue; for(let k=0;k<16;k++) out[n*16+k]=full[i+k]; if(col){ const q=i/16*3; o.instanceColor.array.set([col[q],col[q+1],col[q+2]],n*3); } n++; } o.count=n; o.visible=n>0; o.instanceMatrix.needsUpdate=true; if(col) o.instanceColor.needsUpdate=true; } }

function setTime(scene,renderer,name){
  const t=TIMES[name]||TIMES.sunset, u=W.sky.material.uniforms; W.time=TIMES[name]?name:'sunset'; W.dir=new THREE.Vector3(...t.dir);
  for(const k of ['top','mid','hor','gnd']) u[k].value.set(t[k]); u.sunC.value.set(t.sun); u.sunD.value.copy(W.dir).normalize(); u.cl.value=t.cl; u.st.value=t.st;
  W.sun.color.set(t.sun); W.sun.intensity=t.si; W.hemi.intensity=t.hemi; scene.fog.color.set(t.fog); for(const m of W.lit) m.emissiveIntensity=t.glow; W.shopMat.emissiveIntensity=t.glow*1.1; W.lampMat.emissiveIntensity=t.lamp; W.pools.visible=t.lamp>5; W.sea.material.color.set(t.sea); W.foamMat.color.set(t.st?'#55636b':'#e6e8e6'); renderer.toneMappingExposure=t.ex;
  const s=new THREE.Scene(), c=W.sky.clone(); c.position.set(0,0,0); c.scale.setScalar(.02); s.add(c); u.disc.value=0; const keep=['top','mid','hor'].map(k=>u[k].value.clone()); if(!t.st) for(const k of ['top','mid','hor']){ const q=u[k].value, l=q.r*.21+q.g*.72+q.b*.07; q.lerp(new THREE.Color(l*1.06,l,l*.94),k==='top'?.62:.45); } const pm=new THREE.PMREMGenerator(renderer); W.env?.dispose(); W.env=pm.fromScene(s,0,.1,200).texture; pm.dispose(); ['top','mid','hor'].forEach((k,i)=>u[k].value.copy(keep[i])); u.disc.value=t.st?.02:1; W.envI=t.st?1.6:1.15;
}
function drawMap(){
  const c=document.createElement('canvas'); c.width=c.height=1000; const g=c.getContext('2d'); g.translate(500,500);
  g.fillStyle='#1b7f88'; g.fillRect(-500,-500,1000,1000); g.fillStyle='#e8d3a2'; g.fillRect(-SHORE,-SHORE,SHORE*2,SHORE*2); g.fillStyle='#f7f3ea'; g.fillRect(-EDGE,-EDGE,EDGE*2,EDGE*2);
  for(let i=-N;i<N;i++)for(let j=-N;j<N;j++){ const k=W.kind(i,j); g.fillStyle={park:'#8cbf6c',plaza:'#f0b79c',dock:'#a9b4b4',lot:'#c9c2b6',beach:'#f1d9bd',down:'#b9cdd0',mid:'#d8cdb9'}[k]; g.fillRect(i*U+HALF,j*U+HALF,U-HALF*2,U-HALF*2); }
  g.fillStyle='rgba(30,60,68,.22)'; for(const k in W.boxes) for(const b of W.boxes[k]) if(!b.car) g.fillRect(b.x0,b.z0,b.x1-b.x0,b.z1-b.z0);
  g.fillStyle='#ff6b4a'; for(const r of W.ramps) g.fillRect(r.x-r.L/2,r.z-r.W/2,r.L,r.W);
  return c;
}
