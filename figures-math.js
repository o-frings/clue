/* figures-math.js — interactive figures for algebra, calculus and linear algebra, one per `kind` in window.FIGS.
 * Also adds the small drawing helpers that figures-stats.js and figures-logic.js use to window.FIGKIT.
 * Two hues only: --accent for what the reader controls, --second for what it is compared with. The rest is grey. */
(function(){
"use strict";
const K=window.FIGKIT, FIGS=window.FIGS, {shell,h,clear,C,rng,nice,RM}=K;

/* ---- helpers ---- */
const E=(g,t,a)=>g.appendChild(svgEl(t,a));
const T=(g,x,y,s,col,size,anc)=>vzText(g,(+x).toFixed(1),(+y).toFixed(1),s,col,size||10.5,anc);
const L=(g,x1,y1,x2,y2,col,w,dash)=>E(g,'line',Object.assign({x1:(+x1).toFixed(1),y1:(+y1).toFixed(1),x2:(+x2).toFixed(1),y2:(+y2).toFixed(1),stroke:col,'stroke-width':w||1.5,'stroke-linecap':'round'},dash?{'stroke-dasharray':dash}:{}));
const P=(g,pts,col,w,extra)=>E(g,'path',Object.assign({d:pts.map((p,i)=>(i?'L':'M')+p[0].toFixed(1)+' '+p[1].toFixed(1)).join(''),fill:'none',stroke:col,'stroke-width':w||2.4,'stroke-linejoin':'round','stroke-linecap':'round'},extra||{}));
const poly=(g,pts,col,op,w)=>E(g,'polygon',{points:pts.map(p=>p[0].toFixed(1)+','+p[1].toFixed(1)).join(' '),fill:col,'fill-opacity':op==null?.16:op,stroke:col,'stroke-width':w==null?1.6:w,'stroke-linejoin':'round'});
const R=(g,x,y,w,ht,col,extra)=>E(g,'rect',Object.assign({x:(+x).toFixed(1),y:(+y).toFixed(1),width:Math.max(0,w).toFixed(1),height:Math.max(0,ht).toFixed(1),fill:col},extra||{}));
const O=(g,x,y,r,col,extra)=>E(g,'circle',Object.assign({cx:(+x).toFixed(1),cy:(+y).toFixed(1),r,fill:col},extra||{}));
const fix=(v,n)=>{ const s=(+v).toFixed(n==null?2:n); return (s.includes('.')?s.replace(/0+$/,'').replace(/\.$/,''):s).replace(/^-0$/,'0').replace('-','−'); };
// a plot frame with chosen ticks: o.x, o.y ranges; o.xt, o.yt ticks as numbers or [value,label]; o.xl, o.yl names
function plot(g,c,o){ const b={x0:o.l==null?36:o.l,x1:326,y0:o.t==null?28:o.t,y1:o.b==null?202:o.b}, X=v=>b.x0+(v-o.x[0])/(o.x[1]-o.x[0])*(b.x1-b.x0), Y=v=>b.y1-(v-o.y[0])/(o.y[1]-o.y[0])*(b.y1-b.y0);
  const tk=t=>Array.isArray(t)?t:[t,typeof t==='number'?fix(t):t];
  (o.yt||[]).map(tk).forEach(t=>{ L(g,b.x0,Y(t[0]),b.x1,Y(t[0]),t[0]===0&&o.y[0]<0?c.l3:c.line,1); T(g,b.x0-5,Y(t[0])+3.5,t[1],c.l2,9.5,'end'); });
  (o.xt||[]).map(tk).forEach(t=>{ if(o.grid) L(g,X(t[0]),b.y0,X(t[0]),b.y1,t[0]===0&&o.x[0]<0?c.l3:c.line,1); T(g,X(t[0]),b.y1+14,t[1],c.l2,9.5,Math.abs(X(t[0])-b.x1)<2?'end':'middle'); });
  L(g,b.x0,b.y1,b.x1,b.y1,c.l3,1);
  if(o.yl) T(g,b.x0,b.y0-10,o.yl,c.l2,9.5,'start'); if(o.xl) T(g,b.x1,b.y1+28,o.xl,c.l2,9.5,'end');
  return {X,Y,b,curve:(f,col,w,x0,x1,extra)=>{ const p=[], s=x0==null?o.x[0]:x0, e=x1==null?o.x[1]:x1; for(let i=0;i<=120;i++){ const x=s+(e-s)*i/120, y=f(x); if(isFinite(y)) p.push([X(x),Y(y)]); } P(g,p,col,w,extra); return p; }}; }
// a row of buttons: [label, callback, class]
const row=(S,list)=>{ const w=h('div','pdbtns'); S.ctrls().appendChild(w); return list.map(b=>{ const e=h('button','kvizbtn'+(b[2]?' '+b[2]:''),b[0]); e.type='button'; e.onclick=()=>b[1](e); w.appendChild(e); return e; }); };
const set=(input,v)=>{ input.value=v; input.dispatchEvent(new Event('input')); };
// run fn(0..1) once over ms; straight to the end when motion is reduced
const tween=(ms,fn,node)=>{ if(RM()){ fn(1); return; } let t0=0; const f=t=>{ if(node&&!node.isConnected) return; if(!t0) t0=t; const k=Math.min(1,(t-t0)/ms); fn(k<1?1-Math.pow(1-k,3):1); if(k<1) requestAnimationFrame(f); }; requestAnimationFrame(f); };
const arr=(g,x1,y1,x2,y2,col,w)=>{ if(Math.hypot(x2-x1,y2-y1)<2) return O(g,x1,y1,3,col); arrow(g,x1,y1,x2,y2,col,w||2.6); };
// a square plane centred on the origin, u pixels per unit
function plane(g,c,cx,cy,half,u){ const n=Math.floor(half/u); for(let i=-n;i<=n;i++){ L(g,cx+i*u,cy-half,cx+i*u,cy+half,i?c.line:c.l3,1); L(g,cx-half,cy+i*u,cx+half,cy+i*u,i?c.line:c.l3,1); } return p=>[cx+p[0]*u,cy-p[1]*u]; }
const FLAG=[[0,0],[0,1.6],[1,1.6],[1,1.25],[.35,1.25],[.35,.95],[.8,.95],[.8,.62],[.35,.62],[.35,0]];     // the letter F: turns and mirror images are easy to see
const mul=(m,p)=>[m[0]*p[0]+m[1]*p[1],m[2]*p[0]+m[3]*p[1]], mm=(a,b)=>[a[0]*b[0]+a[1]*b[2],a[0]*b[1]+a[1]*b[3],a[2]*b[0]+a[3]*b[2],a[2]*b[1]+a[3]*b[3]];
const mat=(g,x,y,m,c)=>{ T(g,x-15,y,fix(m[0]),c.ink,11,'middle'); T(g,x+15,y,fix(m[1]),c.ink,11,'middle'); T(g,x-15,y+16,fix(m[2]),c.ink,11,'middle'); T(g,x+15,y+16,fix(m[3]),c.ink,11,'middle');
  [-1,1].forEach(s=>E(g,'path',{d:'M'+(x+s*26)+' '+(y-12)+'h'+(s*5)+'v34h'+(-s*5),fill:'none',stroke:c.l2,'stroke-width':1.4})); };
Object.assign(K,{E,T,L,P,poly,R,O,fix,plot,row,set,tween,arr,plane});

/* ================= foundations and algebra ================= */

/* ---- a letter keeps the place of a number: pasta per guest ---- */
FIGS.recipe=function(fig,spec){
  const S=shell(fig,spec,120); let g=6;
  function draw(){ const c=C(), w=30; clear(S.g);
    for(let i=0;i<10;i++){ const x=22+i*w, on=i<g; R(S.g,x,52,w-5,36,on?c.a:c.line,{rx:7,'fill-opacity':on?.9:.55}); if(on) T(S.g,x+(w-5)/2,74,'75',c.card,10.5,'middle'); }
    T(S.g,170,28,'75 × '+g+' = '+75*g+' grams',c.ink,17,'middle'); T(S.g,170,108,'one box per guest',c.l2,10,'middle');
    S.read.textContent='g stands for '+g+' now. The recipe 75 × g stays the same for any table.'; }
  S.slider('Guests, g',1,10,1,g,v=>'g = '+v,v=>{ g=v; draw(); }); draw(); };

/* ---- an equation as a balance: x + 3 = 7 ---- */
FIGS.balance=function(fig,spec){
  const S=shell(fig,spec,190); let l=3, r=7, ang=0;
  function draw(){ const c=C(), g=S.g; clear(g); const a=ang*Math.PI/180, cx=170, cy=70, H=106, end=s=>[cx+s*H*Math.cos(a),cy+s*H*Math.sin(a)];
    L(g,cx,cy,cx,172,c.l3,5); L(g,130,174,210,174,c.l3,5); const A=end(-1), B=end(1); L(g,A[0],A[1],B[0],B[1],c.ink,4); O(g,cx,cy,6,c.ink);
    [[A,l,true],[B,r,false]].forEach(q=>{ const [p,n,x]=q, y=p[1]+62; L(g,p[0],p[1],p[0]-44,y,c.l3,1.2); L(g,p[0],p[1],p[0]+44,y,c.l3,1.2); L(g,p[0]-50,y,p[0]+50,y,c.ink,3);
      let sx=p[0]-44; if(x){ R(g,sx,y-30,28,28,c.a,{rx:7}); T(g,sx+14,y-11,'x',c.card,15,'middle'); sx+=32; }
      for(let i=0;i<n;i++) R(g,sx+(i%(x?3:4))*(x?18:22),y-(x?16:20)-Math.floor(i/(x?3:4))*(x?18:22),x?15:19,x?14:18,c.b,{rx:4}); }); }
  function say(){ const d=4+l-r, eq='x'+(l?' + '+l:'')+(d?' ≠ ':' = ')+r; S.read.textContent=d?eq+'. The scale tips, because only one side changed.':l?eq+'. Balanced: both sides weigh the same.':eq+'. Solved: x stands alone and the scale never tipped.';
    bt[0].disabled=l===0; bt[1].disabled=r===0; both.disabled=l===0||r===0; const from=ang, to=Math.max(-13,Math.min(13,-d*5)); tween(380,k=>{ ang=from+(to-from)*k; draw(); },S.svg); }
  const both=S.button('Take 1 off both sides',()=>{ l--; r--; say(); }); const bt=row(S,[['Left only',()=>{ l--; say(); },'plain'],['Right only',()=>{ r--; say(); },'plain'],['Reset',()=>{ l=3; r=7; say(); },'plain']]); draw(); say(); };

/* ---- one input, one output ---- */
FIGS.fmachine=function(fig,spec){
  const F={d:['Double, add 1',x=>2*x+1],s:['Square it',x=>x*x]}; const S=shell(fig,spec,262); let k='d', x=3, seen={d:[3],s:[]};
  function draw(){ const c=C(), g=S.g, f=F[k][1], y=f(x); clear(g);
    [[14,70,fix(x),c.b],[256,70,fix(y),c.a]].forEach(b=>{ R(g,b[0],8,b[1],34,b[3],{rx:10}); T(g,b[0]+b[1]/2,30,b[2],c.card,15,'middle'); }); R(g,112,8,116,34,c.line,{rx:10}); T(g,170,29,F[k][0],c.ink,11.5,'middle'); arr(g,88,25,107,25,c.l3,2); arr(g,232,25,251,25,c.l3,2);
    const q=plot(g,c,{x:[-3,3],y:[-6,10],xt:[-3,-2,-1,0,1,2,3],yt:[-5,0,5,10],t:70,b:226,xl:'input x',yl:'output f(x)',grid:true}); q.curve(f,c.l3,1.4);
    seen[k].forEach(v=>O(g,q.X(v),q.Y(f(v)),3.4,c.a,{opacity:.45})); L(g,q.X(x),q.Y(Math.min(0,y)),q.X(x),q.Y(Math.max(0,y)),c.b,1.4,'3 3'); O(g,q.X(x),q.Y(y),5.5,c.a);
    S.read.textContent='Put in '+fix(x)+' and you always get '+fix(y)+'.'+(k==='s'&&x&&seen.s.includes(-x)?' '+fix(-x)+' gives '+fix(y)+' too, and that is allowed.':''); }
  S.slider('Input',-3,3,.5,x,v=>fix(v),v=>{ x=v; if(!seen[k].includes(v)) seen[k].push(v); draw(); }); S.seg([['d','Double, add 1'],['s','Square it']],k,v=>{ k=v; if(!seen[k].includes(x)) seen[k].push(x); draw(); }); draw(); };

/* ---- folding paper: powers and roots ---- */
FIGS.fold=function(fig,spec){
  const S=shell(fig,spec,226); let n=3;
  function draw(){ const c=C(), g=S.g, N=1<<n, cols=1<<Math.ceil(n/2), rows=1<<Math.floor(n/2), W=200, cw=W/Math.max(cols,1), ch=Math.min(cw,W/rows), gap=cw>12?3:cw>7?1.2:.6; clear(g);
    const x0=170-W/2, y0=12+(W-rows*ch)/2; for(let i=0;i<rows;i++) for(let j=0;j<cols;j++) R(g,x0+j*cw+gap/2,y0+i*ch+gap/2,cw-gap,ch-gap,c.a,{rx:Math.min(6,cw/5),'fill-opacity':.88});
    const sup=String(n).replace(/\d/g,d=>'⁰¹²³⁴⁵⁶⁷⁸⁹'[d]); S.read.textContent='2'+sup+' = '+nice(N)+' layers. '+(n>1?'Backwards: the '+({2:'square',3:'cube'}[n]||n+'th')+' root of '+nice(N)+' is 2.':n?'One fold doubles the paper once.':'No fold yet: any power 0 gives 1.'); }
  S.slider('Folds',0,10,1,n,v=>v,v=>{ n=v; draw(); }); draw(); };

/* ---- the same numbers on an ordinary scale and on a log scale ---- */
FIGS.logline=function(fig,spec){
  const S=shell(fig,spec,170); let d=3;
  function draw(){ const c=C(), g=S.g, X=t=>24+t*292, v=Math.pow(10,d); clear(g);
    [[46,'Ordinary scale: equal steps add',t=>t/1e6],[126,'Log scale: equal steps multiply by 10',t=>Math.log10(t)/6]].forEach((r,k)=>{ const y=r[0]; T(g,24,y-24,r[1],c.l2,10.5); L(g,X(0),y,X(1),y,c.l3,2);
      for(let i=0;i<=6;i++){ const t=Math.pow(10,i), x=X(r[2](t)); L(g,x,y-5,x,y+5,c.l3,1.4); if(i===0||i===6||k&&i%2===0) T(g,x,y+20,i===6?'1 million':nice(t),c.l2,9.5,i===6?'end':i===0&&!k?'start':'middle'); }
      O(g,X(r[2](v)),y,7,c.a); });
    S.read.textContent='Day '+d+': '+nice(v)+' people have heard it. 10 multiplied '+d+' time'+(d===1?'':'s')+', so the logarithm is '+d+'.'; }
  S.slider('Days',0,6,1,d,v=>v,v=>{ d=v; draw(); }); draw(); };

/* ---- a straight line: the step up for each step right ---- */
FIGS.straight=function(fig,spec){
  const S=shell(fig,spec,240); let m=2, b=1;
  function draw(){ const c=C(), g=S.g, f=x=>m*x+b; clear(g); const q=plot(g,c,{x:[-5,5],y:[-8,8],xt:[-4,-2,0,2,4],yt:[-8,-4,0,4,8],xl:'x',yl:'y',grid:true}); const p=[]; for(let i=0;i<=200;i++){ const x=-5+i/20; if(Math.abs(f(x))<=8.001) p.push([q.X(x),q.Y(f(x))]); } P(g,p,c.a,2.8);
    L(g,q.X(0),q.Y(b),q.X(1),q.Y(b),c.b,2.2); if(m) L(g,q.X(1),q.Y(b),q.X(1),q.Y(b+m),c.b,2.2); O(g,q.X(0),q.Y(b),5.5,c.b); if(m) T(g,q.X(1)+7,q.Y(b+m/2)+4,fix(m),c.ink,11.5);
    S.read.textContent='y = '+(m===1?'':m===-1?'−':m===0?'0 × ':fix(m))+'x'+(b?(b>0?' + ':' − ')+fix(Math.abs(b)):'')+'. Starts at '+fix(b)+', then '+(m>0?'climbs '+fix(m):m<0?'drops '+fix(-m):'stays level')+(m?' for each step right.':'.'); }
  S.slider('Slope, m',-3,3,.5,m,v=>fix(v),v=>{ m=v; draw(); }); S.slider('Start, b',-3,3,.5,b,v=>fix(v),v=>{ b=v; draw(); }); draw(); };

/* ---- the parabola and where it crosses zero ---- */
FIGS.parabola=function(fig,spec){
  const S=shell(fig,spec,240), V={a:1,b:0,c:-2};
  function draw(){ const c=C(), g=S.g, {a,b,c:k}=V, f=x=>a*x*x+b*x+k, D=b*b-4*a*k; clear(g); const q=plot(g,c,{x:[-4,4],y:[-6,6],xt:[-4,-2,0,2,4],yt:[-6,-3,0,3,6],xl:'x',yl:'y',grid:true}); let run=[]; const flush=()=>{ if(run.length>1) P(g,run,c.a,2.8); run=[]; };
    for(let i=0;i<=320;i++){ const x=-4+i/40, y=f(x); if(Math.abs(y)<=6) run.push([q.X(x),q.Y(y)]); else flush(); } flush();
    const r=a?(D<0?[]:D===0?[-b/2/a]:[(-b-Math.sqrt(D))/2/a,(-b+Math.sqrt(D))/2/a].sort((u,v)=>u-v)):b?[-k/b]:[]; r.forEach(x=>{ if(Math.abs(x)<=4) O(g,q.X(x),q.Y(0),5.5,c.b); });
    S.read.textContent=(a===0?'With no x² the curve is a straight line. ':a>0?'Opens upward. ':'Opens downward, like a throw. ')+(a===0&&b===0?(k?'It never reaches zero.':'It is zero everywhere.'):r.length===2?'Crosses zero at '+fix(r[0])+' and '+fix(r[1])+'.':r.length?(a?'Touches':'Crosses')+' zero at '+fix(r[0])+'.':'b² − 4ac is negative, so it never reaches zero.'); }
  [['a','Bend, a',-2,2],['b','Tilt, b',-3,3],['c','Height, c',-3,3]].forEach(q=>S.slider(q[1],q[2],q[3],.5,V[q[0]],v=>fix(v),v=>{ V[q[0]]=v; draw(); })); draw(); };

/* ---- sigma: start here, stop there, add ---- */
FIGS.sigma=function(fig,spec){
  const F={i:['i',i=>i],d:['2i',i=>2*i],s:['i²',i=>i*i]}; const S=shell(fig,spec,214); let a=1, b=4, k='i';
  function draw(){ const c=C(), g=S.g, f=F[k][1], top=f(8); clear(g);
    T(g,34,92,'Σ',c.ink,46,'middle'); T(g,34,44,String(b),c.a,14,'middle'); T(g,34,116,'i = '+a,c.a,13,'middle'); T(g,56,86,F[k][0],c.ink,17,'start');
    for(let i=1;i<=8;i++){ const on=i>=a&&i<=b, x=88+(i-1)*30, H=f(i)/top*140; R(g,x,180-H,24,H,on?c.a:c.l3,{rx:4,'fill-opacity':on?1:.3}); T(g,x+12,174-H,String(f(i)),on?c.ink:c.l3,10.5,'middle'); T(g,x+12,198,'i = '+i,on?c.ink:c.l3,9,'middle'); }
    const t=[]; for(let i=a;i<=b;i++) t.push(f(i)); S.read.textContent=(t.length>1?t.join(' + ')+' = ':'Just one term: ')+t.reduce((x,y)=>x+y,0); }
  const sa=S.slider('Start at',1,8,1,a,v=>v,v=>{ a=v; if(b<a) set(sb,a); draw(); }), sb=S.slider('Stop at',1,8,1,b,v=>v,v=>{ b=v; if(a>b) set(sa,b); draw(); }); S.seg([['i','Add i'],['d','Add 2i'],['s','Add i²']],k,v=>{ k=v; draw(); }); draw(); };

/* ---- the sieve of Eratosthenes ---- */
FIGS.sieve=function(fig,spec){
  const S=shell(fig,spec,236), PR=[2,3,5,7]; let k=0;
  function draw(){ const c=C(), g=S.g; clear(g); let left=0; const now=PR[k-1];
    for(let n=1;n<=100;n++){ const i=n-1, x=12+(i%10)*31.8, y=8+Math.floor(i/10)*22.2, hit=PR.slice(0,k).find(p=>n>p&&n%p===0), out=n===1||hit, fresh=hit&&hit===now, pr=!out&&(k===4||PR.slice(0,k).includes(n)); if(!out) left++;
      R(g,x,y,29,19.5,pr?c.a:fresh?c.b:c.line,{rx:5,'fill-opacity':pr?1:fresh?.22:out?.25:.8}); T(g,x+14.5,y+13.6,String(n),pr?c.card:out?c.l3:c.ink,10,'middle'); }
    S.read.textContent=k===0?'Every number from 2 to 100 is still in.':k<4?left+' numbers left. '+now+' stays, and everything it divides goes.':'25 primes left. Any number up to 100 that can be split has a factor of 2, 3, 5 or 7.';
    btn.textContent=k<4?'Cross out multiples of '+PR[k]:'Start again'; }
  const btn=S.button('',()=>{ k=k<4?k+1:0; draw(); }); draw(); };

/* ---- Pythagoras: the two small squares fill the big one ---- */
FIGS.pythag=function(fig,spec){
  const S=shell(fig,spec,236); let a=3, b=4;
  function draw(){ const c=C(), g=S.g; clear(g); const A=[[0,0],[-a,0],[-a,a],[0,a]], B=[[0,0],[b,0],[b,-b],[0,-b]], H=[[0,a],[b,0],[b+a,b],[a,a+b]], all=[...A,...B,...H], xs=all.map(p=>p[0]), ys=all.map(p=>p[1]), x0=Math.min(...xs), x1=Math.max(...xs), y0=Math.min(...ys), y1=Math.max(...ys), u=Math.min(320/(x1-x0),222/(y1-y0)), ox=170-(x0+x1)/2*u, oy=118+(y0+y1)/2*u, M=p=>[ox+p[0]*u,oy-p[1]*u];
    [[A,c.b,a*a],[B,c.l3,b*b],[H,c.a,a*a+b*b]].forEach(q=>{ poly(g,q[0].map(M),q[1],.2); const m=q[0].reduce((s,p)=>[s[0]+p[0]/4,s[1]+p[1]/4],[0,0]), z=M(m); T(g,z[0],z[1]+5,String(q[2]),c.ink,14,'middle'); }); poly(g,[[0,0],[0,a],[b,0]].map(M),c.ink,.75,0);
    const s=Math.sqrt(a*a+b*b); S.read.textContent=a*a+' + '+b*b+' = '+(a*a+b*b)+', so the long side is '+(Number.isInteger(s)?s:'√'+(a*a+b*b)+' ≈ '+fix(s))+'.'; }
  S.slider('Short side a',1,8,1,a,v=>v,v=>{ a=v; draw(); }); S.slider('Short side b',1,8,1,b,v=>v,v=>{ b=v; draw(); }); draw(); };

/* ---- Cantor's diagonal ---- */
FIGS.cantor=function(fig,spec){
  const S=shell(fig,spec,238); let k=0, seed=11;
  function draw(){ const c=C(), g=S.g, r=rng(seed*131), N=6, D=[]; for(let i=0;i<N;i++) D.push(Array.from({length:N},()=>Math.floor(r()*10))); clear(g); const X=j=>104+j*36, Y=i=>22+i*28, nw=d=>d===5?6:5;
    D.forEach((q,i)=>{ T(g,12,Y(i)+4,'Room '+(i+1),i===k-1?c.ink:c.l2,11); q.forEach((d,j)=>{ const di=i===j&&i<k; if(di) R(g,X(j)-13,Y(i)-13,26,26,c.b,{rx:8,'fill-opacity':i===k-1?1:.25}); T(g,X(j),Y(i)+5,String(d),di&&i===k-1?c.card:c.ink,14,'middle'); }); T(g,X(N)-6,Y(i)+4,'…',c.l3,13,'middle'); });
    L(g,12,186,328,186,c.line,1.5); T(g,12,214,'New code',c.a,11); for(let j=0;j<N;j++) if(j<k){ R(g,X(j)-13,196,26,26,c.a,{rx:8,'fill-opacity':j===k-1?1:.7}); T(g,X(j),214,String(nw(D[j][j])),c.card,14,'middle'); } else T(g,X(j),214,'?',c.l3,14,'middle');
    S.read.textContent=k===0?'Someone claims this list holds every endless code. Go down the diagonal.':k<N?'Digit '+k+' of room '+k+' was '+D[k-1][k-1]+', so the new code gets '+nw(D[k-1][k-1])+'. It cannot be room '+k+'.':'The new code differs from every room so far, and the same rule runs on forever. It is missing from the list.'; }
  const sl=S.slider('Go down the diagonal',0,6,1,k,v=>v,v=>{ k=v; draw(); }); S.button('Try another list',()=>{ seed++; set(sl,0); },'plain'); draw(); };

/* ================= calculus ================= */

/* ---- a limit: closing in on the hole in sin(x)/x ---- */
FIGS.limit=function(fig,spec){
  const S=shell(fig,spec,240), D=[8,6,4,3,2,1,.5,.1,.01]; let i=2; const f=x=>Math.abs(x)<1e-9?1:Math.sin(x)/x;
  function draw(){ const c=C(), g=S.g, d=D[i]; clear(g); const q=plot(g,c,{x:[-10,10],y:[-.3,1.1],xt:[-10,-5,0,5,10],yt:[0,.5,1],xl:'x',yl:'sin(x) ÷ x'}); q.curve(f,c.l3,2);
    [-d,d].forEach(x=>{ L(g,q.X(x),q.Y(0),q.X(x),q.Y(f(x)),c.a,1.2,'3 3'); O(g,q.X(x),q.Y(f(x)),5,c.a); }); O(g,q.X(0),q.Y(1),5,c.card,{stroke:c.b,'stroke-width':2});
    S.read.textContent='At '+fix(d)+' either side of 0 the value is '+fix(f(d),5)+'. '+(d<=.1?'It heads for 1, and nobody had to divide by zero.':'At 0 itself there is a hole.'); }
  S.slider('Move in on 0',0,D.length-1,1,i,v=>'± '+fix(D[v]),v=>{ i=v; draw(); }); draw(); };

/* ---- the derivative as the slope between two points that slide together ---- */
FIGS.secant=function(fig,spec){
  const S=shell(fig,spec,240), G=[2,1.5,1,.5,.1,.01]; let x=1, i=0; const f=t=>t*t;
  function draw(){ const c=C(), g=S.g, d=G[i], m=2*x+d; clear(g); const q=plot(g,c,{x:[-3,5],y:[-8,25],xt:[-2,0,2,4],yt:[0,10,20],xl:'x',yl:'x²'});
    q.curve(f,c.l3,2.2); const id='sc'+Math.random().toString(36).slice(2,8), cp=E(g,'clipPath',{id}); R(cp,q.b.x0,q.b.y0,q.b.x1-q.b.x0,q.b.y1-q.b.y0,'#000');
    const ln=(s,col,w,dash)=>P(g,[[q.X(-3),q.Y(f(x)+s*(-3-x))],[q.X(5),q.Y(f(x)+s*(5-x))]],col,w,Object.assign({'clip-path':'url(#'+id+')'},dash?{'stroke-dasharray':dash}:{})); ln(2*x,c.b,1.8,'5 4'); ln(m,c.a,2.4);
    O(g,q.X(x+d),q.Y(f(x+d)),4.5,c.a,{opacity:.6}); O(g,q.X(x),q.Y(f(x)),5.5,c.a);
    S.read.textContent='Slope between the two points: '+fix(m)+'. '+(d>.01?'Close the gap and it settles at '+fix(2*x)+'.':'The slope right at x = '+fix(x)+' is '+fix(2*x)+'.'); }
  S.slider('Point x',-2,3,.5,x,v=>fix(v),v=>{ x=v; draw(); }); S.slider('Gap to the second point',0,G.length-1,1,i,v=>fix(G[v]),v=>{ i=v; draw(); }); draw(); };

/* ---- a running tap: thinner slices, better total ---- */
const TAP=x=>1+.6*Math.sin(x)+.25*x, FILL=x=>x+.6*(1-Math.cos(x))+.125*x*x;
FIGS.riemann=function(fig,spec){
  const S=shell(fig,spec,240), N=[2,3,6,12,24,48,96]; let i=1;
  function draw(){ const c=C(), g=S.g, n=N[i], w=6/n; clear(g); const q=plot(g,c,{x:[0,6],y:[0,3],xt:[0,2,4,6],yt:[0,1,2,3],xl:'minutes',yl:'litres per minute'}); let sum=0;
    for(let k=0;k<n;k++){ const y=TAP(k*w); sum+=y*w; R(g,q.X(k*w),q.Y(y),q.X(w)-q.X(0)-(n<48?1:0),q.b.y1-q.Y(y),c.a,{'fill-opacity':.3,stroke:c.a,'stroke-width':n<48?1:0}); } q.curve(TAP,c.b,2.4);
    S.read.textContent=n+' slices add up to '+fix(sum)+' litres. The exact amount is '+fix(FILL(6))+'.'; }
  S.slider('Slices',0,N.length-1,1,i,v=>N[v],v=>{ i=v; draw(); }); draw(); };

/* ---- the fundamental theorem: the total climbs at the rate of the curve above it ---- */
FIGS.accum=function(fig,spec){
  const S=shell(fig,spec,290); let t=3;
  function draw(){ const c=C(), g=S.g; clear(g); const a=plot(g,c,{x:[0,6],y:[0,3],yt:[0,1,2,3],t:26,b:120,yl:'flow now, litres per minute'}), b=plot(g,c,{x:[0,6],y:[0,12],xt:[0,2,4,6],yt:[0,4,8,12],t:160,b:254,xl:'minutes',yl:'water in the bath, litres'});
    const top=[]; for(let i=0;i<=60;i++){ const x=t*i/60; top.push([a.X(x),a.Y(TAP(x))]); } if(t>0) E(g,'path',{d:'M'+a.X(0)+' '+a.b.y1+top.map(p=>'L'+p[0].toFixed(1)+' '+p[1].toFixed(1)).join('')+'L'+a.X(t).toFixed(1)+' '+a.b.y1+'Z',fill:c.a,'fill-opacity':.22});
    a.curve(TAP,c.b,2.4); b.curve(FILL,c.l3,2); if(t>0) b.curve(FILL,c.a,2.8,0,t); L(g,a.X(t),a.b.y0,a.X(t),b.b.y1,c.l3,1,'3 3'); O(g,a.X(t),a.Y(TAP(t)),5,c.b); O(g,b.X(t),b.Y(FILL(t)),5,c.a);
    const d=.8, x0=Math.max(0,t-d), x1=Math.min(6,t+d), s=TAP(t); L(g,b.X(x0),b.Y(FILL(t)+s*(x0-t)),b.X(x1),b.Y(FILL(t)+s*(x1-t)),c.ink,1.8);
    S.read.textContent='After '+fix(t,1)+' minutes: '+fix(FILL(t),1)+' litres in. The lower curve climbs by '+fix(s,1)+' a minute, which is the flow above.'; }
  S.slider('Minutes',0,6,.25,t,v=>fix(v),v=>{ t=v; draw(); }); draw(); };

/* ---- the chain rule: wheat, flour, bread ---- */
FIGS.chain=function(fig,spec){
  const S=shell(fig,spec,206); let dx=1, r1=.5, r2=.2; const gbp=v=>v>=1?'£'+(Number.isInteger(Math.round(v*100)/100)?Math.round(v):v.toFixed(2)):fix(v*100,1)+'p';
  function draw(){ const c=C(), g=S.g, v=[dx,dx*r1,dx*r1*r2]; clear(g); L(g,14,166,326,166,c.l3,1);
    ['Wheat','Flour','Loaf'].forEach((n,i)=>{ const x=34+i*108, H=v[i]/4*116; R(g,x,166-H,56,H,i===2?c.a:c.b,{rx:5,'fill-opacity':i===1?.55:1}); T(g,x+28,158-H,'+'+gbp(v[i]),c.ink,12.5,'middle'); T(g,x+28,184,n,c.ink,11.5,'middle'); if(i<2){ arr(g,x+64,120,x+98,120,c.l3,2); T(g,x+82,108,'× '+fix(i?r2:r1),c.l2,11.5,'middle'); } });
    S.read.textContent=fix(r1)+' × '+fix(r2)+' = '+fix(r1*r2)+'. Each £1 on wheat adds '+gbp(r1*r2)+' to a loaf.'; }
  S.slider('Wheat goes up by',1,4,1,dx,v=>'£'+v,v=>{ dx=v; draw(); }); S.slider('Wheat to flour',.1,1,.1,r1,v=>'× '+fix(v),v=>{ r1=v; draw(); }); S.slider('Flour to loaf',.1,1,.1,r2,v=>'× '+fix(v),v=>{ r2=v; draw(); }); draw(); };

/* ---- the gradient on a hillside: two slopes make one arrow ---- */
FIGS.hill=function(fig,spec){
  const S=shell(fig,spec,262), CX=170, CY=126, U=38; let x=-2, y=1.25; S.svg.style.cursor='pointer';
  function draw(){ const c=C(), g=S.g, gx=2*x, gy=4*y, m=Math.hypot(gx,gy); clear(g);
    [18,13,9,6,3.5,1.6,.4].forEach((v,i)=>E(g,'ellipse',{cx:CX,cy:CY,rx:(Math.sqrt(v)*U).toFixed(1),ry:(Math.sqrt(v/2)*U).toFixed(1),fill:c.b,'fill-opacity':.05,stroke:c.b,'stroke-opacity':.35,'stroke-width':1}));
    T(g,CX,CY+4,'low',c.l2,10,'middle'); T(g,326,16,'high',c.l2,10,'end'); T(g,CX,257,'one ring = one height',c.l2,9.5,'middle');
    const px=CX+x*U, py=CY-y*U, s=9; if(Math.abs(gx)>.15) arr(g,px,py,px+gx*s,py,c.l3,1.8); if(Math.abs(gy)>.15) arr(g,px,py,px,py-gy*s,c.l3,1.8); if(m>.3) arr(g,px,py,px+gx*s,py-gy*s,c.a,3); O(g,px,py,6,c.ink);
    S.read.textContent=m<.3?'Flat in every direction: you are at the bottom.':'Slope to the east '+fix(gx,1)+', to the north '+fix(gy,1)+'. Together they point straight uphill, '+fix(m,1)+' steep.'; }
  const sx=S.slider('East',-2.6,2.6,.05,x,v=>fix(v,1),v=>{ x=v; draw(); }), sy=S.slider('North',-1.7,1.7,.05,y,v=>fix(v,1),v=>{ y=v; draw(); });
  S.svg.addEventListener('click',e=>{ const b=S.svg.getBoundingClientRect(), k=340/b.width; set(sx,((e.clientX-b.left)*k-CX)/U); set(sy,(CY-(e.clientY-b.top)*k)/U); });
  S.button('One step downhill',()=>{ const a=x, b=y; set(sx,a-.15*2*a); set(sy,b-.15*4*b); }); draw(); };

/* ================= linear algebra ================= */

/* ---- one vector: an arrow, a list, a length ---- */
FIGS.vec=function(fig,spec){
  const len=spec.mode==='length', S=shell(fig,spec,252); let x=3, y=len?4:2, far=false; const ST=[-2,1];
  function draw(){ const c=C(), g=S.g, o=far?ST:[0,0], dx=x-o[0], dy=y-o[1]; clear(g); const M=plane(g,c,170,126,120,24), A=M(o), B=M([x,y]);
    if(len){ const N=M([0,0]); O(g,N[0],N[1],4,c.ink); T(g,N[0]-7,N[1]+14,'flat',c.l2,10.5,'end'); const s=M(ST); O(g,s[0],s[1],4,c.ink); T(g,s[0]-7,s[1]-6,'station',c.l2,10.5,'end'); }
    L(g,A[0],A[1],B[0],A[1],c.b,2,'4 4'); L(g,B[0],A[1],B[0],B[1],c.b,2,'4 4'); arr(g,A[0],A[1],B[0],B[1],c.a,3.2);
    const n=(v,p,q)=>v===0?'':Math.abs(v)+' '+(v>0?p:q), way=[n(dx,len?'east':'right',len?'west':'left'),n(dy,len?'north':'up',len?'south':'down')].filter(Boolean).join(' and ')||'no move', sq=dx*dx+dy*dy, r=Math.sqrt(sq);
    S.read.textContent='['+fix(dx)+', '+fix(dy)+']: '+way+'.'+(len?' Length √('+dx*dx+' + '+dy*dy+') = '+fix(r)+' streets.':' The arrow and the list are the same move.'); }
  S.slider(len?'Shop, east':'Right',-5,5,1,x,v=>fix(v),v=>{ x=v; draw(); }); S.slider(len?'Shop, north':'Up',-5,5,1,y,v=>fix(v),v=>{ y=v; draw(); }); if(len) S.toggle('Measure from the station',far,v=>{ far=v; draw(); }); draw(); };

/* ---- adding vectors: two errands, one direct walk ---- */
FIGS.vecadd=function(fig,spec){
  const S=shell(fig,spec,252), V=[3,1,1,2]; let swap=false;
  function draw(){ const c=C(), g=S.g; clear(g); const M=plane(g,c,170,126,120,19), a=[V[0],V[1]], b=[V[2],V[3]], s=[a[0]+b[0],a[1]+b[1]], o=M([0,0]), mid=swap?b:a, z=M(s), w=M(mid), other=M(swap?a:b);
    L(g,...o,...other,c.line,2.4); L(g,...other,...z,c.line,2.4); arr(g,o[0],o[1],w[0],w[1],c.b,2.8); arr(g,w[0],w[1],z[0],z[1],c.b,2.8); arr(g,o[0],o[1],z[0],z[1],c.a,3.2); O(g,o[0],o[1],3.5,c.ink);
    const v=p=>'['+fix(p[0])+', '+fix(p[1])+']'; S.read.textContent=(swap?v(b)+' + '+v(a):v(a)+' + '+v(b))+' = '+v(s)+'. '+(swap?'Other way round, same place.':'The orange arrow goes straight there.'); }
  [['Baker, east',0],['Baker, north',1],['Then east',2],['Then north',3]].forEach(q=>S.slider(q[0],-3,3,1,V[q[1]],v=>fix(v),v=>{ V[q[1]]=v; draw(); })); S.toggle('Do the second walk first',swap,v=>{ swap=v; draw(); }); draw(); };

/* ---- the dot product as a shadow ---- */
FIGS.align=function(fig,spec){
  const S=shell(fig,spec,214); let th=45, la=3, lb=3;
  function draw(){ const c=C(), g=S.g, r=th*Math.PI/180, U=36, o=[170,176], B=[o[0]+lb*U*Math.cos(r),o[1]-lb*U*Math.sin(r)], pr=lb*Math.cos(r), d=Math.round(la*pr*100)/100; clear(g); L(g,14,o[1],326,o[1],c.line,1.5); L(g,o[0],o[1],o[0]+pr*U,o[1],c.a,9,0).setAttribute('stroke-opacity','.3'); L(g,B[0],B[1],B[0],o[1],c.l3,1.4,'3 3');
    arr(g,o[0],o[1],o[0]+la*U,o[1],c.b,3); arr(g,o[0],o[1],B[0],B[1],c.a,3); T(g,o[0]+la*U+9,o[1]+4,'a',c.ink,13); T(g,B[0]+(th>90?-9:9),B[1]-(th<20||th>160?13:3),'b',c.ink,13,th>90?'end':'start'); T(g,o[0]+pr*U/2,o[1]+22,Math.abs(pr)>.4?'shadow '+fix(pr):'',c.l2,10.5,'middle');
    S.read.textContent='Shadow '+fix(pr)+' × length of a '+fix(la)+' = '+fix(d)+'. '+(Math.abs(d)<.01?'At a right angle there is no shadow, so the product is 0.':d>0?'They pull the same way.':'They pull against each other.'); }
  S.slider('Angle between them',0,180,5,th,v=>v+'°',v=>{ th=v; draw(); }); S.slider('Length of a',1,4,.5,la,v=>fix(v),v=>{ la=v; draw(); }); S.slider('Length of b',1,4,.5,lb,v=>fix(v),v=>{ lb=v; draw(); }); draw(); };

/* ---- a matrix moves the whole plane; its determinant is what happens to area ---- */
FIGS.moveplane=function(fig,spec){
  const S=shell(fig,spec,240), area=spec.mode==='area', m=[1,.5,0,1], PRE={Lean:[1,1,0,1],Turn:[0,-1,1,0],Stretch:[2,0,0,1],Mirror:[-1,0,0,1],Flatten:[1,1,.5,.5]}; let inputs=[], quiet=false;
  function draw(){ const c=C(), g=S.g, U=27, cx=126, cy=120, H=108, id='mp'+Math.random().toString(36).slice(2,8); clear(g); const cp=E(g,'clipPath',{id}); R(cp,cx-H,cy-H,2*H,2*H,'#000',{rx:10}); const M=plane(g,c,cx,cy,H,U), Q=p=>M(mul(m,p)), G=E(g,'g',{'clip-path':'url(#'+id+')'});
    for(let i=-8;i<=8;i++){ L(G,...Q([i,-8]),...Q([i,8]),c.b,i?.8:1.6).setAttribute('stroke-opacity','.5'); L(G,...Q([-8,i]),...Q([8,i]),c.b,i?.8:1.6).setAttribute('stroke-opacity','.5'); } poly(G,(area?[[0,0],[1,0],[1,1],[0,1]]:FLAG).map(Q),c.a,.4,2); const o=M([0,0]), e1=Q([1,0]), e2=Q([0,1]); arr(G,o[0],o[1],e1[0],e1[1],c.ink,2.2); arr(G,o[0],o[1],e2[0],e2[1],c.ink,2.2);
    mat(g,288,90,m,c); const d=Math.round((m[0]*m[3]-m[1]*m[2])*1000)/1000; if(area) T(g,288,146,'ad − bc = '+fix(d),c.ink,11,'middle');
    S.read.textContent=area?(d===0?'Area × 0: the square is flattened onto a line, and there is no way back.':'Every area is multiplied by '+fix(Math.abs(d))+'.'+(d<0?' The minus sign says the plane was flipped over, as in a mirror.':'')):'Right now lands on ['+fix(m[0])+', '+fix(m[2])+'] and up lands on ['+fix(m[1])+', '+fix(m[3])+']. The rest of the grid follows.'; }
  const w=h('div','figseg wrap'); Object.keys(PRE).forEach(k=>{ const b=h('button','',k); b.type='button'; b.onclick=()=>{ const f=m.slice(); tween(500,q=>{ quiet=true; PRE[k].forEach((v,i)=>{ m[i]=f[i]+(v-f[i])*q; if(q===1) set(inputs[i],v); }); quiet=false; draw(); },S.svg); }; w.appendChild(b); }); S.ctrls().appendChild(w);
  inputs=['a','b','c','d'].map((n,i)=>S.slider(n,-2,2,.25,m[i],v=>fix(v),v=>{ m[i]=v; if(!quiet) draw(); })); draw(); };

/* ---- a matrix as a shopping sheet ---- */
FIGS.matgrid=function(fig,spec){
  const S=shell(fig,spec), WHO=['Sam','Ana','Leo','Mia'], IT=['Milk','Bread','Eggs'], V=[[1,2,0],[2,1,1],[0,3,1],[1,1,2]]; let r=-1, k=1; const w=h('div','fcells'); w.style.gridTemplateColumns='1.1fr 1fr 1fr 1fr'; fig.insertBefore(w,S.read);
  function draw(msg){ clear(w); w.append(h('span'));
    IT.forEach((n,j)=>{ const b=h('button','fhead'+(j===k?' on':''),n); b.type='button'; b.setAttribute('aria-label','Read down the column '+n); b.onclick=()=>{ k=j; r=-1; draw(); }; w.append(b); });
    WHO.forEach((n,i)=>{ const b=h('button','fhead l'+(i===r?' on':''),n); b.type='button'; b.setAttribute('aria-label','Read across the row '+n); b.onclick=()=>{ r=i; k=-1; draw(); }; w.append(b);
      V[i].forEach((v,j)=>{ const q=h('button','fcell'+(i===r||j===k?' hl':''),String(v)); q.type='button'; q.setAttribute('aria-label',n+', '+IT[j]+': '+v+'. Tap to add one'); q.onclick=()=>{ V[i][j]=(v+1)%6; draw('Row '+(i+1)+', column '+(j+1)+' now holds '+V[i][j]+'.'); }; w.append(q); }); });
    S.read.textContent=msg||(r>=0?'Across: '+WHO[r]+' needs '+IT.map((n,j)=>V[r][j]+' '+n.toLowerCase()).join(', ')+'.':'Down: buy '+V.reduce((s,q)=>s+q[k],0)+' '+IT[k].toLowerCase()+' in total.'); }
  draw(); };

/* ---- two edits in both orders ---- */
FIGS.twostep=function(fig,spec){
  const S=shell(fig,spec,214); let t=0; const turn=k=>{ const a=k*Math.PI/2; return [Math.cos(a),-Math.sin(a),Math.sin(a),Math.cos(a)]; }, wide=k=>[1+k,0,0,1];
  function draw(){ const c=C(), g=S.g, p=Math.min(1,t), q=Math.max(0,t-1); clear(g);
    [[86,'Turn, then stretch',mm(wide(q),turn(p)),c.a],[254,'Stretch, then turn',mm(turn(q),wide(p)),c.b]].forEach(s=>{ T(g,s[0],14,s[1],c.ink,11.5,'middle'); const M=plane(g,c,s[0],92,68,17); poly(g,FLAG.map(M),c.l3,.12,1); poly(g,FLAG.map(v=>M(mul(s[2],v))),s[3],.4,2); mat(g,s[0],184,s[2].map(v=>Math.abs(v)<1e-6?0:v),c); });
    S.read.textContent=t===0?'The same photo twice. Slide to edit it.':t<1?'First edit…':t===1?'One edit done. The other one comes next.':t<2?'Second edit…':'The same two edits, two different results. One grid of numbers now does both at once.'; }
  S.slider('Edits',0,2,.05,t,v=>v===0?'none':v<=1?'first':'both',v=>{ t=v; draw(); }); S.button('Play',()=>{ const i=fig.querySelector('input'); set(i,0); tween(2600,k=>set(i,k*2),S.svg); }); draw(); };

/* ---- undoing a transformation, when there is a way back ---- */
FIGS.inverse=function(fig,spec){
  const S=shell(fig,spec,236), M0={d:[2,0,0,2],l:[1,1,0,1],f:[1,.5,.5,.25]}, INV={d:'halving it',l:'leaning it back'}; let k='d', t=0, busy=false;
  const cur=()=>{ const m=M0[k]; return [1+(m[0]-1)*t,m[1]*t,m[2]*t,1+(m[3]-1)*t]; };
  function draw(){ const c=C(), g=S.g; clear(g); const M=plane(g,c,120,118,108,27); poly(g,FLAG.map(M),c.l3,.12,1); poly(g,FLAG.map(p=>M(mul(cur(),p))),c.a,.38,2); T(g,284,72,t<.5?'nothing (I)':'the edit A',c.l2,10.5,'middle'); mat(g,284,98,t<.5?[1,0,0,1]:M0[k],c); const m=M0[k], d=m[0]*m[3]-m[1]*m[2]; T(g,284,152,'area × '+fix(t<.5?1:d),c.ink,11.5,'middle'); }
  const say=()=>{ bt[0].disabled=t>0; bt[1].disabled=t===0||k==='f'; S.read.textContent=t===0?'The identity: the photo as it was.':k==='f'?'Squashed onto a line. Many points landed on the same spot, so no edit can tell them apart again.':'Undo it by '+INV[k]+': that edit is the inverse.'; };
  const go=to=>{ if(busy) return; busy=true; const f=t; tween(600,q=>{ t=f+(to-f)*q; draw(); if(q===1){ busy=false; say(); } },S.svg); };
  S.seg([['d','Double'],['l','Lean'],['f','Squash flat']],k,v=>{ k=v; t=0; busy=false; draw(); say(); }); const bt=row(S,[['Apply',()=>go(1)],['Undo',()=>go(0),'plain']]); S.button('New photo',()=>{ t=0; busy=false; draw(); say(); },'plain'); draw(); say(); };

/* ---- eigenvectors: turn the stripe until it stops turning ---- */
FIGS.eigen=function(fig,spec){
  const S=shell(fig,spec,250), A={s:[1.6,0,0,1],d:[1.5,.5,.5,1.5]}; let k='s', a=35, found={s:[],d:[]};
  function draw(){ const c=C(), g=S.g, r=a*Math.PI/180, v=[1.6*Math.cos(r),1.6*Math.sin(r)], w=mul(A[k],v); clear(g); const M=plane(g,c,170,124,118,34), o=M([0,0]); let b=Math.atan2(w[1],w[0])*180/Math.PI, off=b-a; if(off>180) off-=360; if(off<-180) off+=360; const hit=Math.abs(off)<.01, lam=Math.hypot(w[0],w[1])/1.6, dir=a%180;
    if(hit&&!found[k].includes(dir)) found[k].push(dir); found[k].forEach(d=>{ const q=d*Math.PI/180; L(g,...M([-3.4*Math.cos(q),-3.4*Math.sin(q)]),...M([3.4*Math.cos(q),3.4*Math.sin(q)]),c.a,1.4,'2 5'); });
    const V=M(v), W=M(w); arr(g,o[0],o[1],W[0],W[1],c.a,3.4); arr(g,o[0],o[1],V[0],V[1],c.b,3);
    S.read.textContent=hit?'No turn, only a stretch × '+fix(lam)+': an eigenvector. Found '+found[k].length+' of 2 directions.':'The pull turned this stripe by '+fix(Math.abs(off),0)+'°. Keep looking for one that holds its direction.'; }
  S.slider('Stripe direction',0,180,5,a,v=>v+'°',v=>{ a=v; draw(); }); S.seg([['s','Pull sideways'],['d','Pull diagonally']],k,v=>{ k=v; draw(); }); draw(); };

/* ---- two clues, two prices ---- */
FIGS.system=function(fig,spec){
  const S=shell(fig,spec,240); let T1=5, d=1, k='n'; const P2=v=>'£'+(Number.isInteger(v)?v:v.toFixed(2));
  function draw(){ const c=C(), g=S.g; clear(g); const q=plot(g,c,{x:[0,6],y:[0,6],xt:[0,2,4,6],yt:[0,2,4,6],grid:true,xl:'price of a tea, £',yl:'price of a cake, £'}), seg=(f,col,w,dash)=>{ const p=[]; for(let i=0;i<=120;i++){ const x=i/20, y=f(x); if(y>=-.001&&y<=6.001) p.push([q.X(x),q.Y(y)]); } if(p.length>1) P(g,p,col,w,dash?{'stroke-dasharray':dash}:{}); };
    seg(x=>T1-2*x,c.b,k==='s'?6:2.6); if(k==='n') seg(x=>x-d,c.a,2.6); else seg(x=>(k==='s'?T1:T1+2)-2*x,c.a,2.6,k==='s'?'7 6':0); const t=(T1+d)/3, y=t-d;
    if(k==='n'){ O(g,q.X(t),q.Y(y),6,c.ink); S.read.textContent='Both clues hold only where the lines cross: tea '+P2(t)+', cake '+P2(y)+'.'; }
    else S.read.textContent=k==='s'?'The second clue only repeats the first. Every point on the line fits, so there are endless answers.':'The lines never meet. The clues clash, so no prices fit both.'; }
  S.slider('Two teas and a cake',3,8,1,T1,v=>'£'+v,v=>{ T1=v; draw(); }); const sd=S.slider('A tea costs more by',0,1.5,.5,d,v=>'£'+v.toFixed(2),v=>{ d=v; draw(); });
  S.seg([['n','Two clues'],['s','Same clue twice'],['c','Clashing clues']],k,v=>{ k=v; sd.disabled=v!=='n'; sd.closest('label').style.opacity=v==='n'?'':'.35'; draw(); }); draw(); };
})();
