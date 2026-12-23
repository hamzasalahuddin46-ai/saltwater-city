// Realism layer: procedural surface textures, sky, and the camera-like finishing passes.
const Q={level:2,auto:true,acc:0,n:0};
function field(n,cells,seed){ const R=rng(seed), g=Float32Array.from({length:cells*cells},()=>R()), o=new Float32Array(n*n), k=cells/n; for(let y=0;y<n;y++){ const fy=y*k,y0=fy|0,y1=(y0+1)%cells; let v=fy-y0; v=v*v*(3-2*v); for(let x=0;x<n;x++){ const fx=x*k,x0=fx|0,x1=(x0+1)%cells; let u=fx-x0; u=u*u*(3-2*u); const a=g[y0*cells+x0],b=g[y0*cells+x1],c=g[y1*cells+x0],d=g[y1*cells+x1]; o[y*n+x]=a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v; } } return o; }
function fbm(n,cells,oct,seed){ const o=new Float32Array(n*n); let a=1; for(let k=0;k<oct;k++){ const f=field(n,Math.min(n,cells<<k),seed+k*17); for(let i=0;i<o.length;i++) o[i]+=f[i]*a; a*=.5; } let lo=9,hi=-9; for(const v of o){ if(v<lo)lo=v; if(v>hi)hi=v; } for(let i=0;i<o.length;i++) o[i]=(o[i]-lo)/(hi-lo); return o; }
const sst=(a,b,v)=>{ v=clamp((v-a)/(b-a),0,1); return v*v*(3-2*v); };
function pack(n,fn,srgb){ const c=document.createElement('canvas'); c.width=c.height=n; const g=c.getContext('2d'), I=g.createImageData(n,n), d=I.data; for(let i=0,p=0;i<n*n;i++,p+=4){ const q=fn(i); d[p]=q[0]*255; d[p+1]=q[1]*255; d[p+2]=q[2]*255; d[p+3]=255; } g.putImageData(I,0,0); return finish(new THREE.CanvasTexture(c),srgb); }
function finish(t,srgb){ t.wrapS=t.wrapT=THREE.RepeatWrapping; t.anisotropy=8; if(srgb) t.colorSpace=THREE.SRGBColorSpace; return t; }
function normalOf(h,n,s){ const v=[0,0,0]; return pack(n,i=>{ const x=i%n,y=(i/n)|0,l=h[y*n+(x+n-1)%n],r=h[y*n+(x+1)%n],u=h[((y+n-1)%n)*n+x],d=h[((y+1)%n)*n+x]; const a=(l-r)*s,b=(d-u)*s,k=.5/Math.hypot(a,b,1); v[0]=a*k+.5; v[1]=b*k+.5; v[2]=k+.5; return v; }); }

// Surfaces are drawn near white and tinted by vertex colour, so one texture serves many colours.
function surfaces(){
  const n=1024, S={}, out=[0,0,0], G=v=>{ out[0]=out[1]=out[2]=clamp(v,0,1); return out; }, rm=v=>{ out[0]=0; out[1]=clamp(v,0,1); out[2]=0; return out; };
  const fine=fbm(n,256,2,3), mid=fbm(n,24,4,5), big=fbm(n,4,4,8), wob=fbm(n,5,6,21), pud=fbm(n,3,5,34);
  const make=(o,col,ro,h,ns,tile)=>{ const m=new THREE.MeshStandardMaterial({vertexColors:true,map:pack(n,col,true),roughnessMap:pack(n,ro),normalMap:normalOf(h,n,ns),roughness:1,metalness:0,...o}); m.userData.tile=tile; return m; };
  { const h=new Float32Array(n*n), wet=new Float32Array(n*n), cr=new Float32Array(n*n); for(let i=0;i<n*n;i++){ wet[i]=sst(.72,.8,pud[i]); cr[i]=1-sst(.0,.003,Math.abs(wob[i]-.5)); h[i]=(fine[i]*.3+mid[i]*.03-cr[i]*.22)*(1-wet[i]*.95); }
    S.road=make({},i=>G((.8+(fine[i]-.5)*.5+(big[i]-.5)*.22+(mid[i]-.5)*.1)*(1-cr[i]*.35)*(1-wet[i]*.4)),i=>rm(.86+(fine[i]-.5)*.2-wet[i]*.8),h,1.3,22); }
  { const h=new Float32Array(n*n), j=i=>{ const x=(i%n)%256,y=((i/n)|0)%256,d=Math.min(x,y,255-x,255-y); return 1-sst(1,5,d); }; for(let i=0;i<n*n;i++) h[i]=fine[i]*.25+mid[i]*.2-j(i)*1.2; S.pave=make({},i=>G((.86+(fine[i]-.5)*.2+(big[i]-.5)*.26+(mid[i]-.5)*.2)*(1-j(i)*.45)),i=>rm(.88),h,2.4,8); }
  { const h=new Float32Array(n*n); for(let i=0;i<n*n;i++) h[i]=fine[i]+mid[i]*.7; S.grass=make({},i=>{ const v=.45+fine[i]*.7+(mid[i]-.5)*.4,b=big[i]; out[0]=clamp(v*(.8+b*.35),0,1); out[1]=clamp(v,0,1); out[2]=clamp(v*.75,0,1); return out; },()=>rm(.95),h,4,9); }
  { const h=new Float32Array(n*n); for(let i=0;i<n*n;i++){ const x=(i%n)/n,y=((i/n)|0)/n; h[i]=(.5+.5*Math.sin((y*26+mid[i]*1.6+big[i]*3)*TAU))*.5+fine[i]*.35; } S.sand=make({},i=>G(.8+(fine[i]-.5)*.22+(big[i]-.5)*.2+(h[i]-.4)*.12),()=>rm(.96),h,2.2,9); }
  { const h=new Float32Array(n*n); for(let i=0;i<n*n;i++) h[i]=fine[i]*.3+mid[i]*.4; S.plain=make({},i=>G(.86+(mid[i]-.5)*.22+(big[i]-.5)*.22),i=>rm(.72+mid[i]*.25),h,.9,6); S.plain.side=THREE.DoubleSide; }
  const w1=fbm(512,5,5,61); S.waves=normalOf(w1,512,7);
  return S;
}
// Building fronts: colour, gloss, relief and night lights are painted together so glass really reflects.
function facadeMat(kind){
  const n=1024, cv=()=>{ const c=document.createElement('canvas'); c.width=c.height=n; return c.getContext('2d',{willReadFrequently:true}); }, A=cv(),M_=cv(),H=cv(),E=cv(), R=rng({glass:3,stucco:8,brick:13,panel:21}[kind]);
  const put=(x,y,w,h,c,rough,metal,ht)=>{ if(c){ A.fillStyle=c; A.fillRect(x,y,w,h); } if(rough!=null){ M_.fillStyle=`rgb(0,${rough*255|0},${metal*255|0})`; M_.fillRect(x,y,w,h); } if(ht!=null){ const v=ht*255|0; H.fillStyle=`rgb(${v},${v},${v})`; H.fillRect(x,y,w,h); } };
  put(0,0,n,n,'#f2f0ec',.88,0,.6); E.fillStyle='#000'; E.fillRect(0,0,n,n);
  if(kind==='brick') for(let y=0;y<n;y+=11) for(let x=-24;x<n;x+=48){ const v=190+R()*60|0; put(x+(y/11%2)*24+1,y+1,46,9,`rgb(${v},${v*.93|0},${v*.88|0})`,.9,0,.62); put(x+(y/11%2)*24,y+10,48,1,'#b9b2a8',.95,0,.5); }
  const s=n/4; for(let a=0;a<4;a++) for(let b=0;b<4;b++){
    const X=a*s,Y=b*s, lit=R()<.38, L=['#ffcf8f','#ffe2b8','#cfe3ff'][R()*3|0];
    const glass=(x,y,w,h)=>{ const g=A.createLinearGradient(x,y,x+w*.4,y+h); const t=R()*22|0; g.addColorStop(0,`rgb(${120+t},${142+t},${156+t})`); g.addColorStop(1,`rgb(${70+t},${88+t},${100+t})`); A.fillStyle=g; A.fillRect(x,y,w,h); put(x,y,w,h,null,.06,.92,.3); if(R()<.45){ const q=h*(.2+R()*.5); A.fillStyle='rgba(226,220,206,.75)'; A.fillRect(x,y,w,q); put(x,y,w,q,null,.3,.35,null); } if(lit){ E.globalAlpha=.55+R()*.45; E.fillStyle=L; E.fillRect(x,y,w,h); E.globalAlpha=1; E.fillStyle='rgba(0,0,0,.45)'; E.fillRect(x+w*R()*.6,y+h*.5,w*.25,h*.5); } };
    if(kind==='glass'){ for(let k=0;k<3;k++) glass(X+k*s/3+4,Y+30,s/3-8,s-38); put(X,Y,s,30,'#8d979c',.4,.7,.7); for(let k=0;k<=3;k++) put(X+k*s/3-4,Y,8,s,'#aab2b6',.35,.8,.95); }
    else if(kind==='panel'){ put(X,Y,s,4,'#9a958d',.9,0,.35); put(X+14,Y+66,s-28,132,'#6f7376',.5,.5,.45); for(let k=0;k<2;k++) glass(X+20+k*((s-40)/2+2),Y+72,(s-44)/2,120); put(X+8,Y+200,s-16,10,'#dcd8cf',.85,0,.95); }
    else { const w=kind==='brick'?112:132,h=kind==='brick'?158:150,x=X+(s-w)/2,y=Y+46; put(x-12,y-12,w+24,h+22,'#e9e5dc',.8,0,.85); put(x-3,y-3,w+6,h+6,'#5d5f60',.6,.2,.4); glass(x,y,w,h); put(x+w/2-3,y,6,h,'#ece9e2',.6,0,.7); put(x,y+h*.45,w,6,'#ece9e2',.6,0,.7); put(x-18,y+h+8,w+36,13,'#d9d4c9',.85,0,1);
      A.fillStyle='rgba(60,50,40,.10)'; for(let k=0;k<5;k++) A.fillRect(x-14+R()*(w+20),y+h+20,3+R()*7,30+R()*30); }
  }
  // Weathering
  const g1=fbm(256,6,5,44), D=A.getImageData(0,0,n,n), d=D.data; for(let y=0;y<n;y++) for(let x=0;x<n;x++){ const f=.84+g1[(y>>2)*256+(x>>2)]*.3, i=(y*n+x)*4; d[i]=Math.min(255,d[i]*f); d[i+1]=Math.min(255,d[i+1]*f); d[i+2]=Math.min(255,d[i+2]*f*.99); } A.putImageData(D,0,0);
  const hd=H.getImageData(0,0,n,n).data, h=new Float32Array(n*n); for(let i=0;i<n*n;i++) h[i]=hd[i*4]/255;
  const T=(g,c)=>finish(new THREE.CanvasTexture(g.canvas),c), mr=T(M_);
  return new THREE.MeshStandardMaterial({vertexColors:true,map:T(A,true),roughnessMap:mr,metalnessMap:mr,roughness:1,metalness:1,normalMap:normalOf(h,n,3),emissiveMap:T(E,true),emissive:'#ffffff',emissiveIntensity:0});
}
const SHOPS=['Marea Coffee','Pelican Laundry','Tide & Twine','Casa Lumbre','Nightjar Records','Salt Bakery','Palma Pharmacy','Blue Door Deli'];
function shopMat(){
  const c=[0,1,2].map(()=>{ const q=document.createElement('canvas'); q.width=2048; q.height=512; return q.getContext('2d'); }), [A,M_,E]=c, R=rng(91);
  A.fillStyle='#cfc9bf'; A.fillRect(0,0,2048,512); M_.fillStyle='rgb(0,210,0)'; M_.fillRect(0,0,2048,512); E.fillStyle='#000'; E.fillRect(0,0,2048,512);
  SHOPS.forEach((name,i)=>{ const x=(i%4)*512,y=(i>>2)*256, col=['#1f3b3a','#7a2f26','#24324a','#8a4a1f','#1d1d22','#a8792c','#22563f','#1f4e7a'][i];
    A.fillStyle=col; A.fillRect(x+10,y+8,492,56); E.fillStyle='#fff'; for(const [g,k] of [[A,'#f6efe0'],[E,'#ffe3b0']]){ g.fillStyle=k; g.font='700 38px "Barlow","Arial",sans-serif'; g.textAlign='center'; g.textBaseline='middle'; g.fillText(name,x+256,y+37); }
    const pane=(a,w)=>{ const g=A.createLinearGradient(0,y+76,0,y+240); g.addColorStop(0,'#5a6a70'); g.addColorStop(1,'#26323a'); A.fillStyle='#2a2c2e'; A.fillRect(a-5,y+71,w+10,176); A.fillStyle=g; A.fillRect(a,y+76,w,164); M_.fillStyle='rgb(0,18,215)'; M_.fillRect(a,y+76,w,164); const l=E.createLinearGradient(0,y+76,0,y+240); l.addColorStop(0,'#ffd9a0'); l.addColorStop(1,'#7a4a1e'); E.fillStyle=l; E.fillRect(a,y+76,w,164); const it=(X,Y,W_,H_,hue,li)=>{ A.fillStyle=`hsl(${hue},16%,${li}%)`; A.fillRect(X,Y,W_,H_); E.fillStyle='rgba(38,18,4,.62)'; E.fillRect(X,Y,W_,H_); };
      for(const sy of [150,192,234]){ it(a,y+sy,w,4,30,20); for(let X=a+3;X<a+w-10;){ const W_=5+R()*11,H_=10+R()*20; if(R()<.8) it(X,y+sy-H_,W_,H_,20+R()*190,24+R()*22); X+=W_+2+R()*5; } }
      if(w>100) for(const u of [.28,.7]){ const X=a+w*u; for(const [g,k] of [[A,'#23282b'],[E,'rgba(30,14,4,.88)']]){ g.fillStyle=k; g.beginPath(); g.ellipse(X,y+132,8,10,0,0,7); g.fill(); g.beginPath(); g.moveTo(X-6,y+142); g.quadraticCurveTo(X-25,y+146,X-22,y+190); g.lineTo(X-13,y+240); g.lineTo(X+13,y+240); g.lineTo(X+22,y+190); g.quadraticCurveTo(X+25,y+146,X+6,y+142); g.fill(); } } };
    pane(x+24,186); pane(x+302,186); pane(x+226,62); A.fillStyle='#d8d2c4'; A.fillRect(x+276,y+150,5,34); });
  const mr=finish(new THREE.CanvasTexture(M_.canvas)); return new THREE.MeshStandardMaterial({map:finish(new THREE.CanvasTexture(A.canvas),true),roughnessMap:mr,metalnessMap:mr,roughness:1,metalness:1,emissiveMap:finish(new THREE.CanvasTexture(E.canvas),true),emissive:'#fff',emissiveIntensity:0});
}
function leafTex(frond){ return canvasTex(256,256,(g)=>{ const R=rng(frond?5:6); if(frond){ g.lineCap='round'; for(let i=0;i<64;i++){ const x=6+i*3.8, l=(1-Math.abs(i/64-.42)*1.15)*118; for(const s of [-1,1]){ g.strokeStyle=`rgb(${62+R()*40|0},${98+R()*44|0},${44+R()*20|0})`; g.lineWidth=3.4; g.beginPath(); g.moveTo(x,128); g.quadraticCurveTo(x+16,128+s*l*.5,x+24+R()*8,128+s*l); g.stroke(); } } g.strokeStyle='#8b8a52'; g.lineWidth=6; g.beginPath(); g.moveTo(0,128); g.lineTo(250,128); g.stroke(); }
  else for(let i=0;i<230;i++){ const a=R()*7,r=Math.sqrt(R())*106,x=128+Math.cos(a)*r,y=128+Math.sin(a)*r; g.save(); g.translate(x,y); g.rotate(R()*7); const v=R(); g.fillStyle=`rgb(${50+v*56|0},${82+v*66|0},${32+v*30|0})`; g.beginPath(); g.ellipse(0,0,13,6,0,0,7); g.fill(); g.restore(); } }); }

const WIND={value:0};
const sway=(m,k)=>{ m.onBeforeCompile=s=>{ s.uniforms.uT=WIND; s.vertexShader='uniform float uT;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>\n#ifdef USE_INSTANCING\nfloat ph=instanceMatrix[3].x*.13+instanceMatrix[3].z*.17; transformed.x+=sin(uT*1.3+ph+position.y*.4)*${k}*position.y; transformed.z+=cos(uT*1.7+ph+position.x)*${k}*.7*position.y;\n#endif`); }; return m; };

function skyMesh(){
  const u={top:{value:new THREE.Color()},mid:{value:new THREE.Color()},hor:{value:new THREE.Color()},gnd:{value:new THREE.Color()},sunC:{value:new THREE.Color()},sunD:{value:new THREE.Vector3(0,1,0)},cl:{value:.7},st:{value:0},disc:{value:1},T:WIND};
  const m=new THREE.ShaderMaterial({uniforms:u,side:THREE.BackSide,depthWrite:false,fog:false,vertexShader:'varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position=p; }',
  fragmentShader:`varying vec3 d; uniform vec3 top,mid,hor,gnd,sunC,sunD; uniform float cl,st,disc,T;
  float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
  float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
  float fb(vec2 p){ float a=.5,s=0.; for(int i=0;i<6;i++){ s+=a*ns(p); p=p*2.03+vec2(17.3,9.1); a*=.5; } return s; }
  void main(){ vec3 r=normalize(d); float h=r.y; vec3 c=mix(hor,mid,smoothstep(0.,.2,h)); c=mix(c,top,smoothstep(.12,.7,h)); float s=max(dot(r,sunD),0.);
    c+=sunC*(pow(s,5.)*.16+pow(s,40.)*.3+pow(s,400.)*.8); c+=sunC*smoothstep(.9994,.9998,s)*30.*disc;
    if(h>.005){ vec2 p=r.xz/(h+.16)*1.35+T*.0035; float n=fb(p+fb(p*1.7)*.35); float l=fb(p+sunD.xz*.16+fb(p*1.7)*.35); float k=smoothstep(.46,.74,n)*cl*smoothstep(.01,.14,h); float t=clamp((n-l)*3.2+.55,0.,1.); vec3 lit=mix(mid*.72+hor*.12,sunC*.62+vec3(.38)*(1.-st)+hor*.25,t); c=mix(c,lit,k);
      if(st>0.){ vec2 q=vec2(atan(r.x,r.z)*90.,h*150.); float z=h21(floor(q)); c+=st*(1.-k)*step(.992,z)*smoothstep(.45,.1,length(fract(q)-.5))*vec3(.9,.95,1.1)*h21(floor(q)+3.); } }
    else c=mix(hor,gnd,smoothstep(0.,-.1,h)); gl_FragColor=vec4(c,1.); }`});
  const o=new THREE.Mesh(new THREE.SphereGeometry(2200,48,32),m); o.userData.noAO=true; o.frustumCulled=false; return o;
}

let composer=null, grade=null, aoPass=null, bloom=null;
function initPost(){
  const s=renderer.getDrawingBufferSize(new THREE.Vector2());
  composer=new THREE.EffectComposer(renderer,new THREE.WebGLRenderTarget(s.x,s.y,{type:THREE.HalfFloatType,samples:Q.level>0?4:0}));
  composer.addPass(new THREE.RenderPass(scene,camera));
  aoPass=null; if(Q.level===2){ aoPass=new THREE.GTAOPass(scene,camera,s.x,s.y); aoPass.updateGtaoMaterial({radius:.9,distanceExponent:1.4,thickness:1.2,scale:1.15,samples:10,distanceFallOff:1,screenSpaceRadius:false}); aoPass.normalMaterial.side=THREE.DoubleSide; const f=aoPass.overrideVisibility.bind(aoPass); aoPass.overrideVisibility=()=>{ f(); scene.traverse(o=>{ if(o.userData.noAO||o.isSprite) o.visible=false; }); }; composer.addPass(aoPass); }
  bloom=new THREE.UnrealBloomPass(new THREE.Vector2(s.x/2,s.y/2),.22,.55,1.15); if(Q.level>0) composer.addPass(bloom); composer.addPass(new THREE.OutputPass());
  grade=new THREE.ShaderPass({uniforms:{tDiffuse:{value:null},v:{value:0},t:{value:0}},vertexShader:'varying vec2 q; void main(){ q=uv; gl_Position=vec4(position.xy,0.,1.); }',
  fragmentShader:`varying vec2 q; uniform sampler2D tDiffuse; uniform float v,t; void main(){ vec2 o=q-.5; float e=smoothstep(.12,.7,length(o)); vec3 c=vec3(0.); if(v>.01){ for(int i=0;i<7;i++) c+=texture2D(tDiffuse,q-o*v*e*.1*float(i)/6.).rgb; c/=7.; } else c=texture2D(tDiffuse,q).rgb;
    c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,1.06); c=mix(c,c*c*(3.-2.*c),.22); c*=1.-.3*smoothstep(.35,.85,length(o)); float g=fract(sin(dot(gl_FragCoord.xy+t*61.,vec2(12.9898,78.233)))*43758.5453); c+=(g-.5)*.022; gl_FragColor=vec4(c,1.); }`}); composer.addPass(grade);
}
function setQuality(l){ Q.level=l; Q.acc=Q.n=0; renderer.setPixelRatio(Math.min(devicePixelRatio,[TOUCH?1.3:.8,1.1,1.5][l])); renderer.setSize(innerWidth,innerHeight,false); const s=[1024,2048,4096][l]; if(W.sun.shadow.mapSize.x!==s){ W.sun.shadow.mapSize.set(s,s); W.sun.shadow.map?.dispose(); W.sun.shadow.map=null; } composer?.renderTarget1.dispose(); composer?.renderTarget2.dispose(); aoPass?.dispose?.(); bloom?.dispose?.(); initPost(); }
function render(dt,speed){ if(G.menu||calm) speed=0; grade.uniforms.v.value=clamp((speed-18)/50,0,1); grade.uniforms.t.value=(G.t*7)%10; composer.render(dt);
  // Step quality down if this computer can't keep up
  if(Q.auto&&!G.menu&&document.hasFocus()&&dt<.2){ Q.acc+=dt; if(++Q.n>=100){ const a=Q.acc/Q.n; Q.acc=Q.n=0; if(Q.was){ const w=Q.was; Q.was=null; if(a>w.a*.88){ Q.hold=true; setQuality(w.l); return; } } if(!Q.hold&&a>1/38&&Q.level>0){ Q.was={a,l:Q.level}; setQuality(Q.level-1); } } } }
