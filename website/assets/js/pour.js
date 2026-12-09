/* Drinkpicks: slow-motion pour. One WebGL fragment shader, no libraries.
   <canvas data-pour data-bg="/assets/img/pour-bg.webp"> inside a sized box. */
(() => {
  const VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  const FS = `precision highp float;
uniform vec2 R;uniform float T;uniform sampler2D BG;uniform vec2 BGS;uniform vec2 M;uniform float LITE;uniform sampler2D BT;uniform vec2 BTS;uniform float BON;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*n(p);p*=2.03;a*=.5;}return s;}
vec3 bg(vec2 uv){vec2 r=R/R.y;float ba=BGS.x/BGS.y;vec2 q=uv;
 if(r.x>ba){q.y=(q.y-.5)*ba/r.x+.5;}else{q.x=(q.x-.5)*r.x/ba+.5;}
 q+=M*.012;vec3 c=texture2D(BG,vec2(q.x,1.-q.y)).rgb;return c*c*1.15;}
void main(){
 vec2 uv=gl_FragCoord.xy/R;float as=R.x/R.y;vec2 p=(uv-.5)*vec2(as,1.);
 float S=min(1.,as*.95)*.84;p/=S;
 p-=M*vec2(.018,.01);
 float cyc=mod(T,11.);
 float fill=smoothstep(.95,8.85,cyc);
 float reset=smoothstep(10.2,11.,cyc);
 float rim=-.02,base=-.42,lvl=mix(base+.09,rim-.12,fill*(1.-reset));
 vec3 col=bg(uv)*vec3(1.05,.86,.84);
 col+=vec3(.42,.2,.08)*exp(-length((p-vec2(0.,-.18))*vec2(1.,1.6))*4.2)*.55;
 col=mix(col,vec3(.42,.10,.14)*col.r*1.6,.25);
 col+=vec3(.9,.65,.35)*.05*exp(-pow((uv.x-.5-.35*sin(T*.21))*3.,2.));
 float tw=mix(.19,.215,smoothstep(base,rim,p.y));
 float inG=step(abs(p.x),tw)*step(base,p.y)*step(p.y,rim);
 float ex=abs(p.x)/tw;
 float ell=.028;
 vec2 MO=vec2(.07,.12);
 float headY=MO.y-pow(clamp((cyc-.45)/.55,0.,1.),1.6)*.9;
 float tailY=MO.y+.004-pow(clamp((cyc-8.3)/.55,0.,1.),1.6)*.9;
 float dy=max(0.,MO.y-p.y);
 float wob=MO.x-.05*sqrt(min(1.,dy/.5))+(.006*sin(p.y*5.+T*.9)+.004*sin(p.y*13.-T*1.7))*smoothstep(0.,.12,dy);
 float wobL=MO.x-.05*sqrt(min(1.,max(0.,MO.y-lvl)/.5));
 float w=.016*(.6+.4*smoothstep(lvl,MO.y,p.y))*(1.+.10*sin(p.y*34.-T*2.)*smoothstep(0.,.05,dy));
 float sx=(p.x-wob)/w;
 float onS=step(abs(sx),1.)*step(lvl,p.y)*step(headY,p.y)*step(p.y,tailY)*step(cyc,9.);
 float wave=.004*sin(p.x*46.-T*3.)*exp(-abs(p.x-wobL)*10.)*step(cyc,9.4);
 float surf=lvl+wave;
 float thickB=base+.055;
 vec3 deep=vec3(.30,.09,.025),hot=vec3(.95,.52,.16);
 vec2 ic=vec2(-.045,thickB+.085);float ir0=.085;
 float di=length(p-ic);
 if(inG>.5){
  // glass body: refract back bar through curved wall
  vec2 rq=uv+vec2(ex*ex*ex*sign(p.x)*-.05,0.);
  vec3 g=bg(rq)*1.05+vec3(.025,.02,.02);
  // cut-glass lattice on lower half
  vec2 lc=vec2(p.x*14.,p.y*14.);vec2 lf=abs(fract(lc+vec2(lc.y*.5,0.))-.5);
  float cut=smoothstep(.46,.5,max(lf.x,lf.y))*step(p.y,base+.15)*(1.-ex*.5);
  g+=vec3(.9,.8,.7)*cut*.07;
  col=mix(col,g,.92);
  // liquid
  float liqTop=surf-ell*sqrt(max(0.,1.-ex*ex));
  if(p.y<surf+ell*sqrt(max(0.,1.-ex*ex))&&p.y>thickB){
   float d=clamp((surf-p.y)/(surf-thickB),0.,1.);
   vec2 lq=uv+vec2(-p.x*.12+sin(p.y*24.+T)*.003,0.);
   vec3 tr=bg(lq);
   float back=pow(max(tr.r,max(tr.g,tr.b)),.8);
   vec3 L=mix(hot*1.08,deep*1.6,pow(d,.85))*(1.05+1.1*back);
   L+=vec3(.55,.24,.06)*smoothstep(.25,0.,abs(p.x+.06))*(1.-d)*.35;
   float cau=fbm(vec2(p.x*9.,p.y*6.-T*.22));
   L+=vec3(1.,.72,.34)*pow(cau,4.)*.9*(1.-d*.6);
   L*=1.-.55*ex*ex*ex;
   vec2 bp=vec2(p.x*34.,p.y*34.-T*1.5);vec2 bi=floor(bp);vec2 bf=fract(bp)-.5;
   float br=h(bi);float bub=step(.9,br)*smoothstep(.12,.06,length(bf+vec2(.15*sin(T+br*6.),0.)));
   L+=vec3(1.,.88,.65)*bub*.4*step(.25,fill);
   // top surface ellipse: lighter, reflective
   if(p.y>liqTop){
    float ri=fbm(vec2(p.x*20.-T*.5,p.y*60.));
    L=mix(hot*.9,vec3(1.,.82,.55),.25+.35*ri)*(.9-.3*ex);
    L+=vec3(1.,.9,.7)*smoothstep(.02,0.,abs(length(vec2((p.x-wobL)*1.,(p.y-surf)*3.4))-.03-.012*sin(T*5.)))*.5*step(cyc,9.);
   }
   col=L;
  }
  // heavy base block
  if(p.y<=thickB){
   float bb=(p.y-base)/(thickB-base);
   vec3 bv=bg(uv+vec2(-p.x*.2,.02))*1.2;
   col=mix(bv,hot*.8,.35*(1.-ex))+vec3(1.,.85,.6)*smoothstep(.15,0.,abs(bb-.85))*.25;
  }
  // ice sphere
  if(di<ir0){
   float z=sqrt(1.-pow(di/ir0,2.));
   vec2 n2=(p-ic)/ir0;
   vec3 inside=bg(uv-n2*.06*(1.-z))*0.9+vec3(.22,.24,.27);
   float under=step(p.y,surf);
   vec3 tint=mix(vec3(.85,.9,.95),hot*1.1,under*.85);
   vec3 I=inside*tint*1.3+tint*.08;
   I+=vec3(1.)*pow(1.-z,3.)*.75;
   float fr=smoothstep(.02,0.,abs(fbm(n2*3.+vec2(1.7,.3))-.5))*.35;I+=vec3(.95,.97,1.)*fr*.18*(1.-under*.4);
   I+=vec3(1.)*smoothstep(.16,.0,length(n2-vec2(-.35,.4)))*.9;
   I+=vec3(.9,.95,1.)*fbm(n2*6.)*.08;
   col=mix(col,I,smoothstep(ir0,ir0-.003,di));
  }
  // wall highlights
  col+=vec3(1.,.93,.82)*smoothstep(.04,0.,1.-ex)*.45;
  col+=vec3(1.,.92,.8)*smoothstep(.025,0.,abs(p.x+tw*.7))*.22*smoothstep(base,rim,p.y);
  col+=vec3(1.,.92,.8)*smoothstep(.015,0.,abs(p.x-tw*.8))*.10;
  col*=1.-.15*smoothstep(.6,1.,ex);
 }
 // rim ellipse
 float re=length(vec2(p.x/tw,(p.y-rim)/ell));
 col+=vec3(1.,.95,.85)*smoothstep(.07,0.,abs(re-1.))*(.25+.45*step(p.y,rim))*step(abs(p.x),tw+.01);
 float bse=length(vec2(p.x/tw,(p.y-base)/ell));
 col+=vec3(1.,.82,.55)*smoothstep(.09,0.,abs(bse-1.))*.22*step(p.y,base+.001);
 // reflection of the glass on the bar top
 if(p.y<base&&abs(p.x)<tw){col+=hot*.18*fill*smoothstep(base-.12,base,p.y)*(1.-ex);}
 // the real bottle (cut out from its photo), tilting in to pour
 if(BON>.5){
  float th=.26+.40*(smoothstep(0.,.7,cyc)-smoothstep(7.9,8.7,cyc))+.012*sin(T*1.1)*smoothstep(.7,1.3,cyc)*(1.-smoothstep(7.3,7.9,cyc));
  vec2 u=-vec2(cos(th),sin(th));
  vec2 off=vec2(.62,.58)*smoothstep(9.1,10.1,cyc)*(1.-smoothstep(10.25,11.,cyc));
  vec2 v=p-(MO+off);
  float Lb=.72;float Wb=Lb*BTS.x/BTS.y;
  float al=dot(v,-u)/Lb;float ac=dot(v,vec2(u.y,-u.x))/Wb+.5;
  if(al>0.&&al<1.&&ac>0.&&ac<1.){
   vec4 bt=texture2D(BT,vec2(ac,al));
   vec3 bc=bt.rgb*bt.rgb*1.45;
   bc+=vec3(1.,.72,.42)*.10*exp(-pow((ac-.28)*9.,2.))*bt.a;
   bc*=.82+.3*smoothstep(.9,.2,al);
   col=mix(col,bc,bt.a);
  }
 }
 // stream
 if(onS>.5){
  float th=sqrt(max(0.,1.-sx*sx));
  vec3 tr=bg(uv+vec2(sx*.03,0.));
  float back=pow(max(tr.r,max(tr.g,tr.b)),.8);
  float fl=fbm(vec2(sx*1.4,p.y*10.+T*3.4));
  vec3 S1=mix(deep*1.5,hot*1.05,.45+.55*(1.-th*.6))*(1.+1.1*back);
  S1*=.8+.4*fl;
  S1+=vec3(1.,.93,.78)*pow(smoothstep(.35,0.,abs(sx+.45)),2.5)*.95;
  S1+=vec3(1.,.82,.55)*pow(smoothstep(.25,0.,abs(sx-.62)),2.)*.3;
  col=mix(col,S1,smoothstep(1.,.8,abs(sx)));
 }
 float pouring=step(.95,cyc)*step(cyc,8.9);
 for(int i=0;i<10;i++){
  float fi=float(i);float sd=h(vec2(fi,3.7));
  float per=1.1+sd*.8;float tt=mod(T*.55+sd*per,per)/per;
  float ang=(sd-.5)*2.6;float sp=.07+.06*h(vec2(fi,9.1));
  vec2 dp=vec2(wobL+sin(ang)*sp*tt*1.6,lvl+tt*(sp*1.1)-tt*tt*(sp*2.));
  float r=.0045*(1.-tt*.6);float dd=length(p-dp);
  float drop=smoothstep(r,r*.3,dd)*pouring*step(lvl,dp.y);
  col=mix(col,mix(hot,vec3(1.,.9,.7),.5),drop*.85);
  col+=vec3(1.,.8,.5)*smoothstep(r*3.,0.,dd)*.08*pouring;
 }
 float surfd=surf;
 float rp=smoothstep(9.,9.2,cyc)*(1.-smoothstep(9.8,10.4,cyc));
 float rr=length(vec2(p.x-wobL,(p.y-surfd)*3.4));
 col+=vec3(1.,.8,.5)*smoothstep(.008,0.,abs(rr-(cyc-9.)*.1))*rp*.4*inG;
 // grade
 col=col/(1.+col*.35);
 col=pow(col,vec3(.92));
 float v=smoothstep(1.25,.35,length((uv-.5)*vec2(as*.8,1.)));
 col*=.55+.45*v;
 col+=(h(uv*R+T)-.5)*.025;
 gl_FragColor=vec4(col,1.);
}`;

  function start(cv) {
    const gl = cv.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
    if (!gl) { cv.closest('[data-pour-box]')?.classList.add('no-gl'); return; }
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
    const pr = gl.createProgram();
    try { gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); } catch (e) { cv.closest('[data-pour-box]')?.classList.add('no-gl'); return; }
    gl.linkProgram(pr); gl.useProgram(pr);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const U = (n) => gl.getUniformLocation(pr, n);
    const uR = U('R'), uT = U('T'), uM = U('M'), uS = U('BGS'), uBS = U('BTS'), uBO = U('BON');
    gl.uniform1i(U('BG'), 0); gl.uniform1i(U('BT'), 1); gl.uniform1f(uBO, 0);
    const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([20, 12, 14, 255]));
    [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach((k) => gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.uniform2f(uS, 3, 2);
    const img = new Image();
    img.onload = () => { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.uniform2f(uS, img.width, img.height); once(); };
    img.src = cv.dataset.bg || '/assets/img/pour-bg.webp';
    const btex = gl.createTexture(); const bim = new Image();
    bim.onload = () => {
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, btex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bim);
      [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach((k) => gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform2f(uBS, bim.width, bim.height); gl.uniform1f(uBO, 1); once();
    };
    bim.src = cv.dataset.bottle || '/assets/img/pour-bottle.webp?v=3';
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const lite = matchMedia('(max-width: 760px)').matches || (navigator.hardwareConcurrency || 8) <= 4;
    const dpr = Math.min(window.devicePixelRatio || 1, lite ? 1 : 1.5);
    let W = 0, H = 0, vis = true, raf = 0, t0 = performance.now(), mx = 0, my = 0, tx = 0, ty = 0;
    const size = () => { const r = cv.getBoundingClientRect(); W = Math.max(2, Math.round(r.width * dpr)); H = Math.max(2, Math.round(r.height * dpr)); cv.width = W; cv.height = H; gl.viewport(0, 0, W, H); gl.uniform2f(uR, W, H); };
    const draw = (t) => { mx += (tx - mx) * .05; my += (ty - my) * .05; gl.uniform1f(uT, t); gl.uniform2f(uM, mx, my); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    const once = () => draw(reduce ? 5.2 : (performance.now() - t0) / 1000 * .8);
    const sl = cv.closest('.slide'); const act = () => !sl || sl.classList.contains('on');
    const loop = () => { raf = 0; if (!vis || document.hidden || !act()) return; draw((performance.now() - t0) / 1000 * .8); raf = requestAnimationFrame(loop); };
    size(); once(); cv.closest('[data-pour-box]')?.classList.add('live');
    new ResizeObserver(() => { size(); once(); }).observe(cv);
    if (reduce) return;
    new IntersectionObserver((e) => { vis = e[0].isIntersecting; if (vis && !raf) raf = requestAnimationFrame(loop); }).observe(cv);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && vis && !raf) raf = requestAnimationFrame(loop); });
    addEventListener('pointermove', (e) => { tx = (e.clientX / innerWidth - .5) * 2; ty = (e.clientY / innerHeight - .5) * -2; }, { passive: true });
    if (sl) sl.addEventListener('slide:on', () => { t0 = performance.now(); if (vis && !raf) raf = requestAnimationFrame(loop); });
    raf = requestAnimationFrame(loop);
  }
  const go = () => document.querySelectorAll('canvas[data-pour]').forEach(start);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
})();
