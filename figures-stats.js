/* figures-stats.js — interactive figures for probability and statistics, one per `kind` in window.FIGS.
 * Exact formulas wherever one exists. Anything drawn at random uses the seeded rng(), so a figure always opens the same way. */
(function(){
"use strict";
const K=window.FIGKIT, FIGS=window.FIGS, {shell,h,clear,C,rng,nice,RM,E,T,L,P,poly,R,O,fix,plot,row,set,tween,arr}=K;
const CH=(n,k)=>{ let r=1; for(let i=1;i<=k;i++) r=r*(n-k+i)/i; return r; }, bin=(n,k,p)=>CH(n,k)*Math.pow(p,k)*Math.pow(1-p,n-k);
const gauss=r=>{ let u=0; while(u<1e-9) u=r(); return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*r()); };
const erf=x=>{ const t=1/(1+.3275911*Math.abs(x)), y=1-(((((1.061405429*t-1.453152027)*t)+1.421413741)*t-.284496736)*t+.254829592)*t*Math.exp(-x*x); return x<0?-y:y; };
const pct=(p,n)=>fix(p*100,n==null?(p<.1||p>.9?1:0):n)+'%', mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
const plural=(n,w)=>nice(n)+' '+w+(n===1?'':'s');
// bars over whole numbers a..b; on(i) marks the coloured ones
function bars(g,c,q,vals,on,w){ vals.forEach(v=>{ const y=q.Y(v[1]); R(g,q.X(v[0])-w/2,y,w,q.b.y1-y,on(v[0])?c.a:c.l3,{rx:Math.min(4,w/4),'fill-opacity':on(v[0])?1:.45}); }); }

/* ---- a drawer of ten socks ---- */
FIGS.sockbag=function(fig,spec){
  const S=shell(fig,spec,176); let red=3, n=0, hit=0; const r=rng(77);
  function draw(){ const c=C(), g=S.g, p=red/10; clear(g);
    for(let i=0;i<10;i++){ const x=35+i*30, on=i<red; E(g,'path',{d:'M'+(x-7)+' 14h13v24l9 9q4 5 -1 9q-5 4 -10 0l-11 -11z',fill:on?c.a:c.l3,'fill-opacity':on?1:.4,'stroke-linejoin':'round'}); }
    const X=v=>30+v*280; L(g,X(0),112,X(1),112,c.l3,3); [[0,'0','never'],[.5,'0.5','as likely as not'],[1,'1','certain']].forEach(t=>{ L(g,X(t[0]),106,X(t[0]),118,c.l3,1.5); T(g,X(t[0]),134,t[1],c.ink,11,'middle'); T(g,X(t[0]),149,t[2],c.l2,9.5,'middle'); });
    if(n){ L(g,X(hit/n),98,X(hit/n),126,c.b,3); T(g,170,170,'your share so far: '+fix(hit/n),c.b,10.5,'middle'); } O(g,X(p),112,8,c.a);
    S.read.textContent='Chance of red: '+red+' out of 10, or '+fix(p)+'.'+(n?' You grabbed '+plural(n,'time')+' and got red '+hit+'.':''); }
  S.slider('Red socks',0,10,1,red,v=>v,v=>{ red=v; n=hit=0; draw(); }); const grab=k=>()=>{ for(let i=0;i<k;i++){ n++; if(r()<red/10) hit++; } draw(); }; row(S,[['Grab one',grab(1)],['Grab 100',grab(100),'plain']]); draw(); };

/* ---- AND multiplies, OR adds: a hundred days ---- */
FIGS.andor=function(fig,spec){
  const S=shell(fig,spec,238); let a=2, b=5, k='and';
  function draw(){ const c=C(), g=S.g, x0=80, y0=30, u=20; clear(g); let n=0;
    for(let i=0;i<10;i++) for(let j=0;j<10;j++){ const A=j<a, B=i<b, on=k==='and'?A&&B:A||B; if(on) n++; R(g,x0+j*u,y0+i*u,u-2.5,u-2.5,on?c.a:A||B?c.b:c.l3,{rx:4,'fill-opacity':on?1:A||B?.28:.28}); }
    if(a) { L(g,x0,y0-8,x0+a*u-3,y0-8,c.ink,2); T(g,x0,y0-14,'train late',c.ink,10.5); } if(b){ L(g,x0-8,y0,x0-8,y0+b*u-3,c.ink,2); T(g,x0-14,y0+b*u/2+1,'no milk',c.ink,10.5,'end'); }
    const A=a/10, B=b/10; S.read.textContent=k==='and'?'Both: '+fix(A)+' × '+fix(B)+' = '+fix(A*B)+', so '+n+' days in 100.':'At least one: '+fix(A)+' + '+fix(B)+' − '+fix(A*B)+' = '+fix(A+B-A*B)+'. The overlap was counted twice, so it comes off once.'; }
  S.seg([['and','Both (AND)'],['or','At least one (OR)']],k,v=>{ k=v; draw(); }); S.slider('Train is late',0,10,1,a,v=>v+' in 10',v=>{ a=v; draw(); }); S.slider('No milk',0,10,1,b,v=>v+' in 10',v=>{ b=v; draw(); }); draw(); };

/* ---- conditional probability: look at fewer evenings ---- */
FIGS.evenings=function(fig,spec){
  const S=shell(fig,spec,262), DAY=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'], FULL={2:[0],3:[4,7],4:[0,2,3,5,7,9],5:[0,1,2,3,4,5,6,7,8],6:[2,7]}; let k='all';
  const inn=(d,w)=>k==='all'||(k==='tom'?w%2===0:d===+k);
  function draw(){ const c=C(), g=S.g; clear(g); let n=0, f=0; T(g,12,18,'evening',c.l2,9.5);
    for(let d=0;d<7;d++){ T(g,72+d*39,18,DAY[d],k===String(d)?c.a:c.l2,10.5,'middle'); for(let w=0;w<10;w++){ const full=(FULL[d]||[]).includes(w), on=inn(d,w); if(on){ n++; if(full) f++; } R(g,56+d*39,28+w*22,32,18,full?c.a:c.l3,{rx:5,'fill-opacity':on?(full?1:.4):(full?.2:.12)}); } }
    for(let w=0;w<10;w++) T(g,12,41+w*22,'wk '+(w+1),k==='tom'&&w%2===0?c.a:c.l2,9.5);
    S.read.textContent=(k==='all'?'Full on '+f+' of '+n+' evenings: ':k==='tom'?'Tom works '+n+' evenings and '+f+' were full: ':'Full on '+f+' of '+n+' '+({0:'Mondays',5:'Saturdays'}[k])+': ')+fix(f/n)+'.'+(k==='tom'?' Knowing his name changes nothing.':k==='all'?' Now learn something about tonight.':''); }
  S.seg([['all','Nothing'],['5','It is Saturday'],['0','It is Monday'],['tom','Tom serves']],k,v=>{ k=v; draw(); }); draw(); };

/* ---- a random variable: the total of two dice ---- */
FIGS.dicesum=function(fig,spec){
  const S=shell(fig,spec,250); let t=7, die=null; const r=rng(5);
  function draw(){ const c=C(), g=S.g, u=21; clear(g); T(g,12,14,'every roll of two dice',c.l2,10); for(let i=1;i<=6;i++){ T(g,26+i*u,34,String(i),c.l2,10,'middle'); T(g,18,40+i*u-4,String(i),c.l2,10,'middle'); for(let j=1;j<=6;j++){ const on=i+j===t, me=die&&die[0]===j&&die[1]===i; R(g,17+i*u,22+j*u,u-3,u-3,on?c.a:c.l3,{rx:4,'fill-opacity':on?1:.25,stroke:me?c.ink:'none','stroke-width':2}); T(g,26+i*u,35+j*u,String(i+j),on?c.card:c.l2,9.5,'middle'); } }
    const x0=182, y1=172; T(g,x0,14,'rolls that give each total',c.l2,10); for(let s=2;s<=12;s++){ const n=6-Math.abs(s-7), x=x0+(s-2)*13.2; R(g,x,y1-n*22,10.5,n*22,s===t?c.a:c.l3,{rx:3,'fill-opacity':s===t?1:.4}); T(g,x+5,y1+13,String(s),s===t?c.ink:c.l2,9,'middle'); }
    const n=6-Math.abs(t-7); T(g,170,214,die?'You rolled '+die[0]+' and '+die[1]:'',c.ink,12,'middle'); S.read.textContent='X = '+t+': '+n+' of 36 rolls, a chance of '+pct(n/36)+'.'; }
  const sl=S.slider('Total, X',2,12,1,t,v=>v,v=>{ t=v; die=null; draw(); }); S.button('Roll the dice',()=>{ const a=1+Math.floor(r()*6), b=1+Math.floor(r()*6); set(sl,a+b); die=[a,b]; draw(); }); draw(); };

/* ---- expected value: a school raffle, over and over ---- */
FIGS.raffle=function(fig,spec){
  const S=shell(fig,spec,240), N=5000; let prize=50, seed=4;
  const gbp=v=>v>=1?'£'+(v%1?v.toFixed(2):v):fix(v*100,0)+'p';
  function draw(fresh){ const c=C(), g=S.g, ev=prize/100, top=Math.max(1.5,ev*2.5), r=rng(seed*331); clear(g); const q=plot(g,c,{x:[0,N],y:[0,top],xt:[0,[1000,'1,000'],[3000,'3,000'],[5000,'5,000']],yt:[0,1,...(top>2?[2]:[]),...(top>4?[4]:[])].map(v=>[v,'£'+v]),xl:'raffles played',yl:'won per £1 ticket, on average'});
    let win=0; const pts=[]; for(let i=1;i<=N;i++){ if(r()<.01) win+=prize; if(i%25===0) pts.push([q.X(i),q.Y(Math.min(top,win/i))]); }
    L(g,q.X(0),q.Y(1),q.X(N),q.Y(1),c.l2,1.4,'2 4'); T(g,q.b.x1,q.Y(1)-6,'price of a ticket',c.l2,9.5,'end'); L(g,q.X(0),q.Y(ev),q.X(N),q.Y(ev),c.b,1.8,'5 4'); P(g,pts,c.a,2.2,fresh&&!RM()?{pathLength:1,class:'figdraw'}:{});
    S.read.textContent='£'+prize+' × 1 chance in 100 = '+gbp(ev)+' back per £1 ticket. '+(ev<1?'Each ticket costs you '+gbp(Math.round((1-ev)*100)/100)+' on average.':ev===1?'On average you break even.':'On average you gain '+gbp(Math.round((ev-1)*100)/100)+'.'); }
  S.slider('Prize',10,200,10,prize,v=>'£'+v,v=>{ prize=v; draw(); }); S.button('Play again',()=>{ seed++; draw(true); }); draw(true); };

/* ---- spread: two buses with the same average ---- */
FIGS.buses=function(fig,spec){
  const S=shell(fig,spec,196), Z0=[-1.5,-1.1,-.8,-.4,-.1,.1,.4,.8,1.1,1.5], sd0=Math.sqrt(mean(Z0.map(v=>v*v))), Z=Z0.map(v=>v/sd0); let s=8;
  function draw(){ const c=C(), g=S.g, X=v=>20+v/60*300; clear(g);
    [['Bus A',2,c.b,52],['Bus B',s,c.a,122]].forEach(b=>{ R(g,X(30-b[1]),b[3]-18,X(30+b[1])-X(30-b[1]),36,b[2],{rx:8,'fill-opacity':.14}); L(g,X(0),b[3],X(60),b[3],c.line,1.5); Z.forEach(z=>O(g,X(30+z*b[1]),b[3],5,b[2],{'fill-opacity':.8})); T(g,X(0),b[3]-24,b[0],c.ink,11.5); T(g,X(60),b[3]-24,'typical miss: '+b[1]+' min',c.l2,10.5,'end'); });
    L(g,X(30),30,X(30),146,c.ink,1.4); L(g,X(36),26,X(36),146,c.l2,1.4,'3 3'); [0,15,30,45,60].forEach(v=>T(g,X(v),166,String(v),c.l2,9.5,'middle')); T(g,X(60),182,'minutes to get there',c.l2,9.5,'end');
    const late=Z.filter(z=>30+z*s>36).length; S.read.textContent='Both average 30 minutes. Bus B has a standard deviation of '+s+' (variance '+s*s+'). With 36 minutes to spare, it makes you late '+(late?'on '+late+' of 10 days.':'on none of 10 days.'); }
  S.slider('Bus B spread',0,18,1,s,v=>v+' min',v=>{ s=v; draw(); }); draw(); };

/* ---- three distributions around one dinner ---- */
FIGS.dists=function(fig,spec){
  const S=shell(fig,spec,240); let k='b', n=10, p=.5;
  function draw(){ const c=C(), g=S.g, V=k==='u'?Array.from({length:n},(_,i)=>[i+1,1/n]):k==='y'?[[0,1-p],[1,p]]:Array.from({length:n+1},(_,i)=>[i,bin(n,i,p)]), top=k==='y'?1:Math.max(.1,Math.ceil(Math.max(...V.map(v=>v[1]))*10)/10), lo=k==='u'?1:0, hi=k==='y'?1:n, step=hi>12?4:hi>6?2:1; clear(g); const xt=k==='y'?[[0,'no'],[1,'yes']]:Array.from({length:hi-lo+1},(_,i)=>lo+i).filter(v=>(v-lo)%step===0);
    const q=plot(g,c,{x:[lo-.7,hi+.7],y:[0,top],xt,yt:[[0,'0'],[top/2,pct(top/2,0)],[top,pct(top,0)]],xl:{u:'whose name is drawn',y:'does one guest come?',b:'how many come'}[k],yl:'chance'}), m=V.reduce((a,v)=>v[1]>a[1]+1e-12?v:a,V[0]); bars(g,c,q,V,v=>k==='u'||v===m[0],Math.min(60,(q.b.x1-q.b.x0)/V.length*.72));
    S.read.textContent=k==='u'?'A name from a hat: each of '+n+' has the same '+pct(1/n)+' chance of cooking.':k==='y'?'One guest, yes or no: '+pct(p,0)+' yes, '+pct(1-p,0)+' no.':'Count the guests who come: '+m[0]+' is likeliest, at '+pct(m[1])+'.'; }
  S.seg([['u','Uniform'],['y','Bernoulli'],['b','Binomial']],k,v=>{ k=v; draw(); }); S.slider('Guests invited',1,20,1,n,v=>v,v=>{ n=v; draw(); }); S.slider('Chance each comes',.1,.9,.1,p,v=>pct(v,0),v=>{ p=v; draw(); }); draw(); };

/* ---- the normal curve: loaves of bread ---- */
FIGS.loaves=function(fig,spec){
  const S=shell(fig,spec,240); let mu=800, s=10, k=1;
  function draw(){ const c=C(), g=S.g, f=x=>Math.exp(-(x-mu)*(x-mu)/2/s/s)/s; clear(g); const q=plot(g,c,{x:[740,860],y:[0,.21],xt:[740,770,800,830,860],xl:'grams',yl:'how common'}), a=Math.max(740,mu-k*s), b=Math.min(860,mu+k*s); let d='M'+q.X(a)+' '+q.b.y1; for(let i=0;i<=60;i++){ const x=a+(b-a)*i/60; d+='L'+q.X(x).toFixed(1)+' '+q.Y(f(x)).toFixed(1); } E(g,'path',{d:d+'L'+q.X(b)+' '+q.b.y1+'Z',fill:c.a,'fill-opacity':.28}); q.curve(f,c.a,2.6);
    L(g,q.X(mu),q.b.y1,q.X(mu),q.Y(f(mu)),c.b,1.6,'4 4'); const p=erf(k/Math.SQRT2); S.read.textContent=fix(p*100,p>.99?1:0)+'% of loaves weigh between '+fix(mu-k*s,1)+' and '+fix(mu+k*s,1)+' grams.'; }
  S.slider('Within',.5,3,.5,k,v=>fix(v)+' SD',v=>{ k=v; draw(); }); S.slider('Average loaf',780,820,5,mu,v=>v+' g',v=>{ mu=v; draw(); }); S.slider('Spread (SD)',5,20,1,s,v=>v+' g',v=>{ s=v; draw(); }); draw(); };

/* ---- mean, median, mode: lunch with a lobster ---- */
FIGS.lunches=function(fig,spec){
  const S=shell(fig,spec,164); let last=52;
  function draw(){ const c=C(), g=S.g, V=[5,5,6,7,last].sort((a,b)=>a-b), m=mean(V), X=v=>24+v/60*292, cnt={}; clear(g); L(g,X(0),92,X(60),92,c.l3,2); [0,15,30,45,60].forEach(v=>T(g,X(v),112,'£'+v,c.l2,9.5,'middle')); [5,5,6,7,last].forEach((v,i)=>{ const n=cnt[v]=(cnt[v]||0)+1; O(g,X(v),92-7-(n-1)*13,6,i===4?c.a:c.b,{'fill-opacity':i===4?1:.75}); });
    E(g,'path',{d:'M'+X(m).toFixed(1)+' 96l8 14h-16z',fill:c.a,transform:'translate(0 24)'}); T(g,X(m),150,'mean £'+fix(m),c.ink,11.5,m<8?'start':m>52?'end':'middle'); L(g,X(V[2]),40,X(V[2]),92,c.ink,1.5); T(g,X(V[2]),32,'median £'+V[2],c.ink,11.5,'start');
    S.read.textContent='Typical lunch: median £'+V[2]+', mode £5, mean £'+fix(m)+'. '+(last>20?'One lobster drags the mean and leaves the other two alone.':'With no lobster the three agree.'); }
  S.slider('The fifth lunch',5,60,1,last,v=>'£'+v,v=>{ last=v; draw(); }); draw(); };

/* ---- sampling: tasting the soup ---- */
FIGS.soup=function(fig,spec){
  const S=shell(fig,spec,244); let n=20, stir=false, seed=1, past=[]; const W=30, H=12, N=W*H, salt=N*.3;
  function draw(){ const c=C(), g=S.g, r=rng(909); clear(g); const cell=Array.from({length:N},(_,i)=>i>=N-salt); if(stir) for(let i=N-1;i>0;i--){ const j=Math.floor(r()*(i+1)), t=cell[i]; cell[i]=cell[j]; cell[j]=t; }
    const s=rng(seed*57+n), area=N/2, pick=new Set(); while(pick.size<n) pick.add(Math.floor(s()*area)); const hit=[...pick].filter(i=>cell[i]).length, p=hit/n; if(past.length!==seed) past.push(p); R(g,22,92,296,126,c.line,{rx:16,'fill-opacity':.5});
    cell.forEach((v,i)=>{ const x=30+(i%W)*9.65, y=100+Math.floor(i/W)*10, on=pick.has(i); if(on) O(g,x,y,4.4,'none',{stroke:c.ink,'stroke-width':1.6}); O(g,x,y,v?3:1.7,v?c.a:c.l3,{'fill-opacity':v?.9:.6}); });
    const X=v=>30+v*280; T(g,30,14,'share of salt in each spoonful',c.l2,10); L(g,X(0),52,X(1),52,c.l3,1.5); [0,.5,1].forEach(v=>T(g,X(v),70,pct(v,0),c.l2,9.5,'middle')); L(g,X(.3),28,X(.3),60,c.b,2); T(g,X(.3)+5,34,'whole pot 30%',c.ink,10); past.slice(-30).forEach((v,i,a)=>O(g,X(v),52,i===a.length-1?6:4.5,c.a,{'fill-opacity':i===a.length-1?1:.28}));
    S.read.textContent='This spoonful: '+pct(p,0)+' salt. '+(stir?(n<40?'Stirred, so it is a fair guide, give or take.':'Stirred and large: the spoonfuls agree.'):'You only reach the top, and the salt sits at the bottom. More soup from the top will not help.'); }
  const again=()=>{ past=[]; seed=1; draw(); }; S.toggle('Stir the pot first',stir,v=>{ stir=v; again(); }); S.slider('Size of the spoonful',5,150,5,n,v=>v,v=>{ n=v; again(); }); S.button('Take another spoonful',()=>{ seed++; draw(); }); draw(); };

/* ---- p-value: the cola test ---- */
FIGS.cola=function(fig,spec){
  const S=shell(fig,spec,240); let n=8, k=8;
  function draw(){ const c=C(), g=S.g, V=Array.from({length:n+1},(_,i)=>[i,bin(n,i,.5)]), top=Math.max(...V.map(v=>v[1]))*1.12, p=V.filter(v=>v[0]>=k).reduce((s,v)=>s+v[1],0), st=n>12?4:2; clear(g); const q=plot(g,c,{x:[-.7,n+.7],y:[0,top],xt:V.map(v=>v[0]).filter(v=>v%st===0),xl:'cups right by pure guessing',yl:'how often it happens'}); bars(g,c,q,V,v=>v>=k,(q.b.x1-q.b.x0)/(n+1)*.74); if(k<=n) T(g,q.X(Math.min(k,n)),q.Y(V[k][1])-7,'she got '+k,c.ink,10.5,k>n*.8?'end':'middle');
    const one=1/p; S.read.textContent='A guesser gets '+k+' or more of '+n+' right '+pct(p,p<.001?3:1)+' of the time'+(one>=2.5?', about once in '+nice(Math.round(one)):'')+'. '+(p<.05?'Hard to put down to luck.':'Luck could explain this.'); }
  const sk=S.slider('She gets right',0,20,1,k,v=>Math.min(v,n)+' of '+n,v=>{ k=Math.min(v,n); if(v>n) sk.value=n; draw(); }); sk.max=n; S.slider('Cups poured',4,20,2,n,v=>v,v=>{ n=v; sk.max=n; set(sk,Math.min(k,n)); }); draw(); };

/* ---- confidence intervals: twenty polls at once ---- */
FIGS.polls=function(fig,spec){
  const S=shell(fig,spec,262), SZ=[25,100,400,1600]; let i=1, seed=8, tot=0, ok=0;
  function draw(add){ const c=C(), g=S.g, n=SZ[i], r=rng(seed*613+i), X=v=>20+(v-.1)/.8*300; clear(g); let good=0; T(g,X(.5),14,'the true share, 50%',c.ink,10.5,'middle'); L(g,X(.5),20,X(.5),236,c.ink,1.4);
    for(let j=0;j<20;j++){ let k=0; for(let m=0;m<n;m++) if(r()<.5) k++; const p=k/n, e=1.96*Math.sqrt(p*(1-p)/n), hit=Math.abs(p-.5)<=e, y=30+j*10.4; if(hit) good++; L(g,X(Math.max(.1,p-e)),y,X(Math.min(.9,p+e)),y,hit?c.l3:c.a,hit?2:3.4); O(g,X(p),y,hit?2.8:3.6,hit?c.l2:c.a); }
    [.1,.3,.5,.7,.9].forEach(v=>T(g,X(v),252,pct(v,0),c.l2,9.5,'middle')); if(add){ tot+=20; ok+=good; } S.read.textContent=good+' of these 20 ranges contain the true share. '+(tot>20?'Over '+tot+' polls: '+pct(ok/tot,0)+'.':'Each range is built to be right about 19 times in 20.'); }
  S.slider('People asked per poll',0,3,1,i,v=>nice(SZ[v]),v=>{ i=v; tot=ok=0; draw(true); }); S.button('Run 20 more polls',()=>{ seed++; draw(true); }); draw(true); };

/* ---- regression: fit the line by hand ---- */
FIGS.fitline=function(fig,spec){
  const S=shell(fig,spec,252), D=[[24,520],[28,640],[33,600],[38,760],[42,730],[47,890],[52,860],[58,1010],[63,980],[70,1190],[76,1140],[84,1330]]; const mx=mean(D.map(d=>d[0])), my=mean(D.map(d=>d[1])), B=D.reduce((s,d)=>s+(d[0]-mx)*(d[1]-my),0)/D.reduce((s,d)=>s+(d[0]-mx)*(d[0]-mx),0), A=my-B*mx, SS=(a,b)=>D.reduce((s,d)=>s+Math.pow(d[1]-a-b*d[0],2),0), best=SS(A,B); let b=6, mid=1000, sq=true;
  function draw(){ const c=C(), g=S.g, f=x=>mid+b*(x-mx); clear(g); const q=plot(g,c,{x:[15,95],y:[300,1600],xt:[20,40,60,80],yt:[[400,'€400'],[800,'€800'],[1200,'€1,200'],[1600,'€1,600']],l:44,xl:'size, m²',yl:'monthly rent',b:200}); D.forEach(d=>{ const x=q.X(d[0]), y=q.Y(d[1]), z=q.Y(f(d[0])), e=Math.abs(y-z); if(sq) R(g,f(d[0])>d[1]?x:x-e,Math.min(y,z),e,e,c.b,{'fill-opacity':.13,stroke:c.b,'stroke-opacity':.4}); L(g,x,y,x,z,c.b,1.5); });
    q.curve(x=>f(x)>=300&&f(x)<=1600?f(x):NaN,c.a,2.8); D.forEach(d=>O(g,q.X(d[0]),q.Y(d[1]),4.2,c.ink)); const r=SS(mid-b*mx,b)/best; R(g,44,240,282,7,c.line,{rx:3.5}); R(g,44,240,Math.min(1,r/8)*282,7,c.b,{rx:3.5}); 
    S.read.textContent=r<1.01?'The best line: each extra square metre adds about €'+fix(b,1)+'. No other line has a smaller total.':'Total squared miss: '+fix(r,1)+' times the smallest possible.'; }
  const sb=S.slider('Rent per extra m²',0,20,.1,b,v=>'€'+fix(v,1),v=>{ b=v; draw(); }), sm=S.slider('Height of the line',600,1200,5,mid,v=>'€'+v,v=>{ mid=v; draw(); }); S.toggle('Show the squared misses',sq,v=>{ sq=v; draw(); });
  S.button('Find the best line',()=>{ const b0=b, m0=mid; tween(700,k=>{ sb.value=b0+(B-b0)*k; sm.value=m0+(my-m0)*k; sb.dispatchEvent(new Event('input')); sm.dispatchEvent(new Event('input')); if(k===1){ b=B; mid=my; draw(); } },S.svg); }); draw(); };

/* ---- least squares solves for its answer: one guess for three commutes ---- */
FIGS.oneguess=function(fig,spec){
  const S=shell(fig,spec,244), D=[20,22,33], f=v=>D.reduce((s,d)=>s+(d-v)*(d-v),0); let v=20;
  function draw(){ const c=C(), g=S.g; clear(g); const q=plot(g,c,{x:[16,36],y:[0,420],xt:[16,20,24,28,32,36],yt:[0,200,400],xl:'your one guess, minutes',yl:'total squared miss'}); q.curve(x=>f(x)<=420?f(x):NaN,c.l3,2.4); D.forEach(d=>O(g,q.X(d),q.b.y1,4.5,c.b)); L(g,q.X(v),q.b.y1,q.X(v),q.Y(f(v)),c.a,1.4,'3 3'); O(g,q.X(v),q.Y(f(v)),6,c.a);
    if(v===25) L(g,q.X(21.5),q.Y(f(25)),q.X(28.5),q.Y(f(25)),c.ink,1.8); S.read.textContent='Guess '+v+': '+D.map(d=>Math.abs(d-v)+'²').join(' + ')+' = '+f(v)+'. '+(v===25?'The curve is flat here, so this is the lowest point.':'The curve still '+(v<25?'falls to the right.':'falls to the left.')); }
  const sl=S.slider('Your guess',16,36,1,v,x=>x+' min',x=>{ v=x; draw(); }); S.button('Solve it: (20 + 22 + 33) ÷ 3',()=>set(sl,25)); draw(); };

/* ---- correlation with a hidden cause: shoes and reading ---- */
FIGS.shoes=function(fig,spec){
  const S=shell(fig,spec,240), AG=[5,6,7,8,9,10], D=[]; { const r=rng(21); AG.forEach(a=>{ let u=Array.from({length:14},()=>gauss(r)), w=u.map(()=>gauss(r)); const c0=x=>{ const m=mean(x); return x.map(v=>v-m); }; u=c0(u); w=c0(w); const k=u.reduce((s,v,i)=>s+v*w[i],0)/u.reduce((s,v)=>s+v*v,0); w=w.map((v,i)=>v-k*u[i]); u.forEach((v,i)=>D.push({a,x:28+(a-5)*1.7+v*.75,y:20+(a-5)*13+w[i]*6})); }); } let one=false, age=7;
  function draw(){ const c=C(), g=S.g, U=one?D.filter(d=>d.a===age):D, mx=mean(U.map(d=>d.x)), my=mean(U.map(d=>d.y)), sxy=U.reduce((s,d)=>s+(d.x-mx)*(d.y-my),0), sxx=U.reduce((s,d)=>s+(d.x-mx)**2,0), syy=U.reduce((s,d)=>s+(d.y-my)**2,0), r=sxy/Math.sqrt(sxx*syy), b=sxy/sxx; clear(g); const q=plot(g,c,{x:[25,40],y:[0,105],xt:[26,30,34,38],yt:[0,50,100],xl:'shoe size',yl:'reading score'}); D.forEach(d=>{ const on=!one||d.a===age; O(g,q.X(d.x),q.Y(d.y),4,on?c.a:c.l3,{'fill-opacity':on?.8:.3}); });
    const x0=Math.min(...U.map(d=>d.x)), x1=Math.max(...U.map(d=>d.x)); L(g,q.X(x0),q.Y(my+b*(x0-mx)),q.X(x1),q.Y(my+b*(x1-mx)),c.b,2.6); S.read.textContent=one?'Only '+age+'-year-olds: correlation '+fix(Math.abs(r)<.005?0:r)+'. Hold age still and shoes tell you nothing about reading.':'All children: correlation '+fix(r)+'. Bigger shoes go with better reading.'; }
  S.toggle('Compare children of one age only',one,v=>{ one=v; sa.closest('label').style.display=v?'':'none'; draw(); }); const sa=S.slider('Age',5,10,1,age,v=>v,v=>{ age=v; draw(); }); sa.closest('label').style.display='none'; draw(); };

/* ---- Simpson's paradox: penalties and long shots ---- */
FIGS.simpson=function(fig,spec){
  const S=shell(fig,spec,232), RT={A:[.8,.2],B:[.7,.1]}; let a=20, b=80;
  function draw(){ const c=C(), g=S.g, all=(k,p)=>RT[k][0]*p/100+RT[k][1]*(1-p/100), V=[['Penalties',RT.A[0],RT.B[0]],['Long shots',RT.A[1],RT.B[1]],['All shots',all('A',a),all('B',b)]]; clear(g); [['Ana',c.a],['Ben',c.b]].forEach((l,i)=>{ R(g,14+i*56,8,11,11,l[1],{rx:3}); T(g,30+i*56,18,l[0],c.ink,11); }); T(g,326,18,'share scored',c.l2,10,'end'); L(g,14,196,326,196,c.l3,1);
    V.forEach((v,i)=>{ const x=24+i*106; if(i===2) R(g,x-10,30,96,184,c.line,{rx:12,'fill-opacity':.6}); [[v[1],c.a],[v[2],c.b]].forEach((s,j)=>{ const H=s[0]*150; R(g,x+j*39,196-H,36,H,s[1],{rx:5}); T(g,x+18+j*39,190-H,pct(s[0],0),c.ink,11.5,'middle'); }); T(g,x+37,210,v[0],c.ink,10.5,'middle'); });
    const d=V[2][1]-V[2][2]; S.read.textContent='Ana is better at both kinds of shot. '+(d<-.005?'Overall Ben looks better, because he takes the easy ones.':d>.005?'Overall she leads too.':'Overall they look level.'); }
  S.slider('Ana’s shots that are penalties',0,100,10,a,v=>v+'%',v=>{ a=v; draw(); }); S.slider('Ben’s shots that are penalties',0,100,10,b,v=>v+'%',v=>{ b=v; draw(); }); draw(); };

/* ---- the central limit theorem: average more dice ---- */
FIGS.clt=function(fig,spec){
  const S=shell(fig,spec,240), SH={f:[1,1,1,1,1,1],l:[10,4,2,1,1,2],u:[6,1,0,0,1,6]}; let k='l', n=1;
  function draw(){ const c=C(), g=S.g, w=SH[k], s=w.reduce((a,b)=>a+b,0), one=w.map(v=>v/s); let d=one.slice(); for(let i=1;i<n;i++){ const e=Array(d.length+5).fill(0); d.forEach((v,x)=>one.forEach((u,y)=>e[x+y]+=v*u)); d=e; }
    const mu=one.reduce((a,v,i)=>a+v*(i+1),0), sd=Math.sqrt(one.reduce((a,v,i)=>a+v*(i+1-mu)**2,0)/n), top=Math.max(...d)*1.15, bell=x=>Math.exp(-(x-mu)*(x-mu)/2/sd/sd)/(sd*Math.sqrt(2*Math.PI))/n; clear(g); const q=plot(g,c,{x:[.5,6.5],y:[0,Math.max(top,bell(mu)*1.08)],xt:[1,2,3,4,5,6],xl:n===1?'one roll':'average of '+n+' rolls',yl:'how often'}); bars(g,c,q,d.map((v,i)=>[(i+n)/n,v]),()=>true,Math.max(1.6,48/n)); q.curve(bell,c.b,2.4);
    S.read.textContent=n===1?'One roll keeps the shape of the die, nothing like the bell.':n<6?plural(n,'roll')+' averaged: the middle fills up.':plural(n,'roll')+' averaged: the bars follow the bell curve, whatever die you started with.'; }
  S.slider('Rolls averaged',1,30,1,n,v=>v,v=>{ n=v; draw(); }); S.seg([['f','Fair die'],['l','Mostly ones'],['u','Ones and sixes']],k,v=>{ k=v; draw(); }); draw(); };

/* ---- a Markov chain: tomorrow depends on today ---- */
FIGS.weather=function(fig,spec){
  const S=shell(fig,spec,222); let a=.9, b=.5, start=1, seed=2;
  function draw(){ const c=C(), g=S.g, r=rng(seed*97), pi=b/(1-a+b); clear(g); let s=start, sun=0; T(g,20,14,'100 days, read like a page',c.l2,10); for(let i=0;i<100;i++){ if(i) s=r()<(s?a:b)?1:0; sun+=s; R(g,20+(i%20)*15,22+Math.floor(i/20)*17,13,15,s?c.a:c.b,{rx:4,'fill-opacity':s?.9:.8}); }
    [['Sunny days here',sun/100,130],['In the long run',pi,176]].forEach((v,i)=>{ T(g,20,v[2],v[0],c.ink,11); T(g,320,v[2],pct(v[1],0),c.ink,11.5,'end'); R(g,20,v[2]+7,300,10,c.b,{rx:5,'fill-opacity':.8}); R(g,20,v[2]+7,300*v[1],10,c.a,{rx:5}); }); T(g,20,215,'orange = sun, plum = rain',c.l2,9.5);
    S.read.textContent='Each day looks only at the day before. In the long run '+pct(pi,0)+' of days are sunny, whichever way you start.'; }
  S.slider('After sun, sun again',.1,.95,.05,a,v=>pct(v,0),v=>{ a=v; draw(); }); S.slider('After rain, sun',.05,1,.05,b,v=>pct(v,0),v=>{ b=v; draw(); }); S.seg([[1,'Start with sun'],[0,'Start with rain']],start,v=>{ start=v; draw(); }); S.button('Another 100 days',()=>{ seed++; draw(); }); draw(); };

/* ---- Monte Carlo: darts that estimate pi ---- */
FIGS.darts=function(fig,spec){
  const S=shell(fig,spec,226); let n=0, hit=0, pts=[], r=rng(314);
  function draw(){ const c=C(), g=S.g, x0=66, y0=8, W=208; clear(g); R(g,x0,y0,W,W,c.line,{rx:4,'fill-opacity':.7}); O(g,x0+W/2,y0+W/2,W/2,c.a,{'fill-opacity':.1,stroke:c.a,'stroke-width':1.5}); const rad=n>1500?1.1:n>300?1.7:2.8; [[true,c.a],[false,c.b]].forEach(k=>{ const d=pts.filter(p=>p[2]===k[0]).map(p=>'M'+(x0+p[0]*W-rad).toFixed(1)+' '+(y0+p[1]*W).toFixed(1)+'a'+rad+' '+rad+' 0 1 0 '+2*rad+' 0a'+rad+' '+rad+' 0 1 0 '+(-2*rad)+' 0').join(''); if(d) E(g,'path',{d,fill:k[1],'fill-opacity':.8}); });
    S.read.textContent=n?nice(hit)+' of '+plural(n,'dart')+' in the circle × 4 = '+(4*hit/n).toFixed(3)+'. The true value of π is 3.142.':'The circle fills π ÷ 4 of the square. Throw darts to measure it.'; }
  const go=k=>()=>{ for(let i=0;i<k;i++){ const x=r(), y=r(), q=(x-.5)**2+(y-.5)**2<=.25; n++; if(q) hit++; if(pts.length<4000) pts.push([x,y,q]); } draw(); }; row(S,[['Throw 10',go(10),'plain'],['Throw 100',go(100)],['Throw 1,000',go(1000),'plain']]); S.button('Clear the board',()=>{ n=hit=0; pts=[]; draw(); },'plain'); draw(); };

/* ---- a power law: songs and plays ---- */
FIGS.plays=function(fig,spec){
  const S=shell(fig,spec,240), N=1000; let a=1, log=false;
  function draw(){ const c=C(), g=S.g; clear(g); let tot=0, top=0; for(let i=1;i<=N;i++){ const v=Math.pow(i,-a); tot+=v; if(i<=10) top+=v; } const f=x=>Math.pow(x,-a)*1e6;
    if(log){ const lo=Math.log10(f(N)), q=plot(g,c,{x:[0,3],y:[Math.min(0,lo),6],xt:[[0,'1st'],[1,'10th'],[2,'100th'],[3,'1,000th']],yt:[[0,'1'],[2,'100'],[4,'10,000'],[6,'1 million']],l:52,xl:'song, by rank',yl:'plays',grid:true}); q.curve(x=>6-a*x,c.a,2.8); }
    else { const q=plot(g,c,{x:[1,60],y:[0,1e6],xt:[[1,'1st'],[20,'20th'],[40,'40th'],[60,'60th']],yt:[[0,'0'],[5e5,'500,000'],[1e6,'1 million']],l:56,xl:'song, by rank',yl:'plays'}); for(let i=1;i<=60;i++) R(g,q.X(i)-(i===1?0:1.6),q.Y(f(i)),3.2,q.b.y1-q.Y(f(i)),i<=10?c.a:c.l3,{'fill-opacity':i<=10?1:.6}); }
    S.read.textContent='The top 10 of 1,000 songs get '+pct(top/tot,0)+' of all plays.'+(log?' On log scales a power law is a straight line.':''); }
  S.slider('How steep',.4,2,.1,a,v=>fix(v,1),v=>{ a=v; draw(); }); S.toggle('Use log scales',log,v=>{ log=v; draw(); }); draw(); };

/* ---- Benford: first digits of growing savings ---- */
FIGS.firstdigit=function(fig,spec){
  const S=shell(fig,spec,240); let k='s', y=100, rate=10;
  function draw(){ const c=C(), g=S.g, cnt=Array(10).fill(0); clear(g); const n=k==='s'?y:900; for(let i=0;i<n;i++){ const L10=k==='s'?2+i*Math.log10(1+rate/100):0; cnt[k==='s'?Math.floor(Math.pow(10,L10-Math.floor(L10+1e-9))+1e-9):Math.floor(1+(i%9))]++; }
    const q=plot(g,c,{x:[.4,9.6],y:[0,.4],xt:[1,2,3,4,5,6,7,8,9],yt:[[0,'0%'],[.2,'20%'],[.4,'40%']],xl:'first digit',yl:'share of numbers'}); bars(g,c,q,cnt.slice(1).map((v,i)=>[i+1,Math.min(.4,v/n)]),()=>true,22); for(let d=1;d<=9;d++) L(g,q.X(d)-14,q.Y(Math.log10(1+1/d)),q.X(d)+14,q.Y(Math.log10(1+1/d)),c.b,3); T(g,q.b.x1,20,'plum line: Benford’s law',c.l2,10,'end');
    S.read.textContent=k==='s'?'£100 growing '+rate+'% a year: '+pct(cnt[1]/n,0)+' of the balances over '+n+' years start with 1.':'House numbers handed out evenly have no such pattern: every first digit is equally common.'; }
  S.seg([['s','Growing savings'],['h','Evenly spread numbers']],k,v=>{ k=v; [sy,sr].forEach(e=>e.closest('label').style.opacity=v==='s'?'':'.35'); draw(); }); const sy=S.slider('Years',10,500,10,y,v=>v,v=>{ y=v; draw(); }), sr=S.slider('Growth a year',2,30,1,rate,v=>v+'%',v=>{ rate=v; draw(); }); draw(); };

/* ---- the birthday paradox ---- */
FIGS.bday=function(fig,spec){
  const S=shell(fig,spec,240), PB=[0,0]; for(let n=2,q=1;n<=70;n++){ q*=(365-n+1)/365; PB[n]=1-q; } let n=23, seed=0, got=null;
  function draw(){ const c=C(), g=S.g; clear(g); const q=plot(g,c,{x:[0,70],y:[0,1],xt:[0,20,40,60],yt:[[0,'0%'],[.5,'50%'],[1,'100%']],xl:'people at the party',yl:'chance that two share a birthday'}); P(g,PB.map((p,i)=>[q.X(i),q.Y(p)]),c.l3,2.4); P(g,PB.slice(0,n+1).map((p,i)=>[q.X(i),q.Y(p)]),c.a,2.8); L(g,q.X(n),q.b.y1,q.X(n),q.Y(PB[n]),c.a,1.3,'3 3'); if(got!=null){ E(g,'path',{d:'M'+(q.X(n)-6)+' '+q.Y(got)+'l6 -6l6 6l-6 6z',fill:c.b}); T(g,q.X(n)+(n>45?-11:11),q.Y(got)+(PB[n]>.6?17:4),got*100+' of 100 parties',c.ink,10.5,n>45?'end':'start'); } O(g,q.X(n),q.Y(PB[n]),5.5,c.a);
    S.read.textContent=n+' people make '+nice(n*(n-1)/2)+' pairs, and the chance of a match is '+pct(PB[n],0)+'.'+(got!=null?' In 100 simulated parties, '+got*100+' had one.':''); }
  S.slider('People',2,70,1,n,v=>v,v=>{ n=v; got=null; draw(); }); S.button('Throw 100 parties',()=>{ const r=rng(++seed*71+n); let m=0; for(let i=0;i<100;i++){ const s=new Set(); for(let j=0;j<n;j++) s.add(Math.floor(r()*365)); if(s.size<n) m++; } got=m/100; draw(); }); draw(); };
})();
