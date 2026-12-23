/* figures.js — interactive figures and maps for card media {type:'plot', kind:<one of these>}.
 * buildViz() in app.js hands over any kind found in window.FIGS. Uses app.js helpers (svgEl, vzCss, vzText,
 * vzScales, vzAxes, fmtNum). Every simulation is a toy model with invented parameters: captions say so.
 * Colours come from the CSS custom properties, so figures follow light and dark. */
(function(){
"use strict";
const FIGS=window.FIGS={};
const RM=()=>{ try{ return matchMedia('(prefers-reduced-motion: reduce)').matches; }catch(_){ return false; } };
const h=(tag,cls,txt)=>{ const e=document.createElement(tag); if(cls) e.className=cls; if(txt!=null) e.textContent=txt; return e; };
const clear=e=>{ while(e.firstChild) e.removeChild(e.firstChild); };
const C=()=>({a:vzCss('--accent'),b:vzCss('--second'),g:vzCss('--third'),ink:vzCss('--ink'),l2:vzCss('--l2'),l3:vzCss('--l3'),line:vzCss('--line'),card:vzCss('--card')});
const rng=s=>()=>{ s|=0; s=s+0x6D2B79F5|0; let t=Math.imul(s^s>>>15,1|s); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; };
const nice=n=>n>=1000?Math.round(n).toLocaleString('en-GB'):fmtNum(n);

// the shared shell: svg, readout and a controls column, all placed above the caption
function shell(fig,spec,height){
  const cap=fig.querySelector('figcaption'), add=e=>{ fig.insertBefore(e,cap||null); return e; };
  let svg=null, g=null;
  if(height){ svg=svgEl('svg',{viewBox:'0 0 340 '+height,class:'kvizsvg',role:'img','aria-label':spec.caption||spec.kind}); g=svgEl('g',{}); svg.appendChild(g); add(svg); }
  const read=add(h('div','kvizread')); read.setAttribute('role','status');
  let ctr=null; const ctrls=()=> ctr||(ctr=add(h('div','kvizctrls')));
  return { svg,g,read,add,ctrls,
    slider(label,min,max,step,val,fmt,cb){ const r=h('label','kvizctrl'), v=h('span','kvizcv',fmt(val)), i=document.createElement('input');
      i.type='range'; i.min=min; i.max=max; i.step=step; i.value=val; i.setAttribute('aria-label',label); i.setAttribute('aria-valuetext',fmt(val));
      i.addEventListener('input',()=>{ v.textContent=fmt(+i.value); i.setAttribute('aria-valuetext',fmt(+i.value)); cb(+i.value); });
      r.append(h('span','kvizcn',label),i,v); ctrls().appendChild(r); return i; },
    button(label,cb,cls){ const b=h('button','kvizbtn'+(cls?' '+cls:''),label); b.type='button'; b.addEventListener('click',()=>cb(b)); ctrls().appendChild(b); return b; },
    toggle(label,on,cb){ const b=h('button','figtoggle',label); b.type='button'; b.setAttribute('aria-pressed',on); b.addEventListener('click',()=>{ on=!on; b.setAttribute('aria-pressed',on); cb(on); }); ctrls().appendChild(b); return b; },
    seg(opts,val,cb){ const s=h('div','figseg'); opts.forEach(o=>{ const b=h('button','',o[1]); b.type='button'; b.setAttribute('aria-pressed',o[0]===val);
        b.addEventListener('click',()=>{ s.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x===b)); cb(o[0]); }); s.appendChild(b); }); ctrls().appendChild(s); return s; } };
}
// what the figure shows right now, for the podcast exercises
const tell=(fig,d)=>fig.dispatchEvent(new CustomEvent('figstate',{bubbles:true,detail:d}));
const line=(g,sc,pts,color,w,extra)=>g.appendChild(svgEl('path',Object.assign({d:pts.map((p,i)=>(i?'L':'M')+sc.sx(p[0]).toFixed(1)+' '+sc.sy(p[1]).toFixed(1)).join(''),fill:'none',stroke:color,'stroke-width':w||2.4,'stroke-linejoin':'round','stroke-linecap':'round'},extra||{})));
const axisNames=(g,c,x,y,dy)=>{ vzText(g,326,226+(dy||0),x,c.l2,9.5,'end'); vzText(g,38,12,y,c.l2,9.5,'start'); };

// shared with figures-math.js, figures-stats.js and figures-logic.js
window.FIGKIT={ shell, tell, h, clear, C, rng, nice, RM };

/* ---- the prisoner's dilemma, playable over ten rounds ---- */
FIGS.dilemma=function(fig,spec){
  const S=shell(fig,spec), YEARS={SS:[1,1],SB:[3,0],BS:[0,3],BB:[2,2]}, yr=n=>n===0?'free':n+(n===1?' year':' years'), ROUNDS=10;
  const yr2=n=>n+(n===1?' year':' years');
  let foe='copy', hist=[], me=0, them=0;
  const grid=h('div','pdgrid'); fig.insertBefore(grid,S.read);
  const cell={}; grid.append(h('span','pdh',''),h('span','pdh','They stay silent'),h('span','pdh','They betray'));
  [['S','You stay silent'],['B','You betray']].forEach(r=>{ grid.append(h('span','pdh pdr',r[1])); ['S','B'].forEach(t=>{ const k=r[0]+t, d=h('div','pdc'); d.append(h('b','','you: '+yr(YEARS[k][0])),h('span','','them: '+yr(YEARS[k][1]))); cell[k]=d; grid.append(d); }); });
  const track=h('div','pdtrack'); fig.insertBefore(track,S.read);
  const btns=h('div','pdbtns'); const bs=h('button','kvizbtn alt','Stay silent'), bb=h('button','kvizbtn','Betray'); bs.type=bb.type='button'; btns.append(bs,bb);
  const their=()=> foe==='betray'?'B' : foe==='random'?(Math.random()<.5?'S':'B') : (hist.length?hist[hist.length-1][0]:'S');
  function draw(){
    const last=hist[hist.length-1], done=hist.length>=ROUNDS;
    Object.keys(cell).forEach(k=>cell[k].classList.toggle('on',!!last&&last===k));
    clear(track); for(let i=0;i<ROUNDS;i++){ const c=h('span','pdt'), x=hist[i]; [0,1].forEach(j=>{ const m=h('i',x?(x[j]==='B'?'bet':'sil'):'',x?(x[j]==='B'?'B':'S'):''); c.append(m); }); track.append(c); }
    bs.disabled=bb.disabled=done;
    S.read.textContent = !last ? 'Ten arrests, ten choices. Fewer years in prison is better. Your moves are the top row.'
      : done ? 'In the end you served '+yr2(me)+' and they served '+yr2(them)+'. Silence on both sides every time would have meant 10 each.'
      : 'Arrest '+hist.length+' of '+ROUNDS+'. Prison so far: you '+yr2(me)+', them '+yr2(them)+'.';
    tell(fig,{foe,rounds:hist.length,me,them});
  }
  const play=m=>{ if(hist.length>=ROUNDS) return; const k=m+their(); me+=YEARS[k][0]; them+=YEARS[k][1]; hist.push(k); draw(); };
  const reset=()=>{ hist=[]; me=them=0; draw(); };
  bs.onclick=()=>play('S'); bb.onclick=()=>play('B');
  S.ctrls().appendChild(btns);
  S.seg([['copy','Copycat'],['betray','Betrayer'],['random','Coin flip']],foe,v=>{ foe=v; reset(); });
  S.button('Start again',reset,'plain'); draw();
};

/* ---- the commons: a pasture that regrows, grazed by ten families ---- */
FIGS.commons=function(fig,spec){
  const S=shell(fig,spec,240), Y=30, LIMIT=3; let per=5, rules=false;
  const run=a=>{ let s=100, gone=null; const p=[[0,100]]; for(let t=1;t<=Y;t++){ const eat=Math.min(s,10*a*.25); s=Math.max(0,s-eat); s=Math.min(100,s+.4*s*(1-s/100)); if(s<1){ s=0; if(gone==null) gone=t; } p.push([t,s]); } return {p,gone}; };
  function draw(){ const c=C(), sc=vzScales([0,Y],[0,105]); clear(S.g); vzAxes(S.g,sc,[0,Y],[0,105],{labels:false}); axisNames(S.g,c,'30 years','grass left, %');
    const r=run(rules?Math.min(per,LIMIT):per), col=r.gone?c.a:c.b;
    S.g.appendChild(svgEl('path',{d:'M'+sc.sx(0)+' '+sc.sy(0)+r.p.map(q=>'L'+sc.sx(q[0]).toFixed(1)+' '+sc.sy(q[1]).toFixed(1)).join('')+'L'+sc.sx(Y)+' '+sc.sy(0)+'Z',fill:col,'fill-opacity':.14}));
    line(S.g,sc,r.p,col);
    S.read.textContent=r.gone?'The grass is gone in year '+r.gone+'. After that, no family can keep a single cow.':'After 30 years every family still has '+(rules?Math.min(per,LIMIT):per)+(per===1?' cow.':' cows.'); tell(fig,{per,rules,gone:!!r.gone}); }
  S.slider('Cows per family',1,10,1,per,v=>String(v),v=>{ per=v; draw(); });
  S.toggle('Village rules: at most 3 cows each, checked by neighbours',rules,v=>{ rules=v; draw(); }); draw();
};

/* ---- collective action: your own share of a group benefit against your own cost ---- */
FIGS.freeride=function(fig,spec){
  const S=shell(fig,spec,240), B=1000, COST=10; let e=3.5, perk=0; const people=x=>{ const v=Math.pow(10,x), p=Math.max(1,Math.pow(10,Math.floor(x+1e-9)-1)); return Math.round(v/p)*p; }, cash=v=>v>=1?'€'+(v>=100?nice(Math.round(v)):v.toFixed(2).replace(/\.00$/,'')):v*100>=1?Math.round(v*100)+' cents':(v*100).toFixed(1)+' cents';
  const xr=[0,6], yr=[-3,3], ly=v=>Math.log10(Math.max(1e-3,v));
  function draw(){ const c=C(), sc=vzScales(xr,yr); clear(S.g); vzAxes(S.g,sc,xr,yr,{labels:false}); axisNames(S.g,c,'group size','what you get back',9);
    [['1',0],['100',2],['10,000',4],['1 million',6]].forEach(t=>vzText(S.g,sc.sx(t[1]),sc.sy(-3)+11,t[0],c.l3,8.5,t[1]===6?'end':t[1]===0?'start':'middle'));
    const p=[]; for(let i=0;i<=60;i++){ const x=6*i/60; p.push([x,ly(B/Math.pow(10,x)+perk)]); } line(S.g,sc,p,c.a);
    line(S.g,sc,[[0,ly(COST)],[6,ly(COST)]],c.b,2,{'stroke-dasharray':'5 4'}); vzText(S.g,sc.sx(6)-2,sc.sy(ly(COST))-5,'your cost',c.b,10,'end');
    const n=people(e), own=B/n+perk; S.g.appendChild(svgEl('circle',{cx:sc.sx(e),cy:sc.sy(ly(own)),r:5.5,fill:c.a,stroke:c.card,'stroke-width':2}));
    S.read.textContent='In a group of '+nice(n)+', you pay €'+COST+' to join in and get '+cash(own)+' back. '+(own>=COST?'Worth it: you join in.':'You leave it to the others.'); tell(fig,{n,perk,joins:own>=COST}); }
  S.slider('Group size',0.5,6,.1,e,v=>nice(people(v)),v=>{ e=v; draw(); });
  S.slider('Members-only perk',0,20,1,perk,v=>'€'+v,v=>{ perk=v; draw(); }); draw();
};

/* ---- security dilemma: two states reacting to each other (a Richardson arms-race model) ---- */
FIGS.armsrace=function(fig,spec){
  const S=shell(fig,spec,240), T=20; let fear=.7, clearSig=0;
  function draw(){ const c=C(), sc=vzScales([0,T],[0,42]); clear(S.g); vzAxes(S.g,sc,[0,T],[0,42],{labels:false}); axisNames(S.g,c,'20 years','arms');
    const k=fear*(1-.7*clearSig/100), a=.5, A=[[0,5]], B=[[0,1]]; let x=5,y=1;
    for(let i=1;i<=T*10;i++){ const dx=(k*y-a*x+1)/10, dy=(k*x-a*y+1)/10; x+=dx; y+=dy; if(Math.max(x,y)>41.5) break; A.push([i/10,x]); B.push([i/10,y]); }
    line(S.g,sc,A,c.a); line(S.g,sc,B,c.b);
    const ea=A[A.length-1], eb=B[B.length-1], end=ea[0]>17; vzText(S.g,sc.sx(ea[0])+(end?0:7),sc.sy(ea[1])+(end?-8:10),'State A',c.a,10,end?'end':'start'); vzText(S.g,sc.sx(eb[0])+(end?0:7),sc.sy(eb[1])+(end?14:23),'State B',c.b,10,end?'end':'start');
    S.read.textContent = k>=a-.001 ? 'A spiral: every build-up feeds the next, and neither side wanted it.' : 'It settles at about '+Math.round(1/(a-k))+' each. The reactions die down.'; tell(fig,{fear:Math.round(fear*100),clear:clearSig}); }
  S.slider('Fear of the other',10,100,5,fear*100,v=>v+'%',v=>{ fear=v/100; draw(); });
  S.slider('Can see it is defensive',0,100,5,clearSig,v=>v+'%',v=>{ clearSig=v; draw(); }); draw();
};

/* ---- genetic drift: twelve populations, the same neutral gene, pure sampling luck ---- */
FIGS.drift=function(fig,spec){
  const S=shell(fig,spec,240), SIZES=[10,20,50,200,1000,20000], G=60; let si=1, seed=7;
  function draw(){ const c=C(), N=SIZES[si], n=2*N, r=rng(seed*101+si), sc=vzScales([0,G],[0,1]); clear(S.g); vzAxes(S.g,sc,[0,G],[0,1],{labels:false}); axisNames(S.g,c,'60 generations','share carrying the gene');
    vzText(S.g,30,sc.sy(1)+3,'100%',c.l3,8.5,'end'); vzText(S.g,30,sc.sy(0)+3,'0%',c.l3,8.5,'end');
    let fix=0, lost=0; const still=RM();
    for(let q=0;q<12;q++){ let p=.5; const pts=[[0,p]]; for(let t=1;t<=G;t++){
        if(p>0&&p<1){ if(n<=400){ let k=0; for(let i=0;i<n;i++) if(r()<p) k++; p=k/n; }
          else { const z=Math.sqrt(-2*Math.log(1-r()))*Math.cos(2*Math.PI*r()); p=Math.min(1,Math.max(0,p+z*Math.sqrt(p*(1-p)/n))); } }
        pts.push([t,p]); }
      if(p>=1) fix++; else if(p<=0) lost++;
      line(S.g,sc,pts,p>=1?c.a:p<=0?c.b:c.l2,1.7,Object.assign({'stroke-opacity':.85},still?{}:{pathLength:1,class:'figdraw'})); }
    S.read.textContent = fix+lost ? 'Of 12 populations, '+fix+' ended with everyone carrying it and '+lost+' lost it. Nothing was selected.' : 'All 12 populations still carry both versions. Large numbers even out the luck.'; tell(fig,{N,decided:fix+lost}); }
  S.slider('Population',0,SIZES.length-1,1,si,v=>nice(SIZES[v]),v=>{ si=v; draw(); });
  S.button('Run it again',()=>{ seed++; draw(); }); draw();
};

/* ---- a screening test on 1,000 people, one dot each; a second test follows up the positives ---- */
FIGS.screening=function(fig,spec){
  const S=shell(fig,spec,236), COLS=40, STEP=8.1; let base=spec.base||1, fa=5, again=false;
  function draw(){ const c=C(), ill=Math.round(base*10), well=1000-ill, r=fa/100; clear(S.g);
    const hit=ill, wrong=Math.round(well*r), wrong2=Math.round(well*r*r), W=again?wrong2:wrong, dots=[[],[],[]];
    // the ill come first, then the healthy; positives are the filled dots
    for(let i=0;i<1000;i++){ const x=12+(i%COLS)*STEP, y=26+Math.floor(i/COLS)*STEP, k=i<ill?0:i<ill+W?1:2; dots[k].push('M'+(x-2.9).toFixed(1)+' '+y.toFixed(1)+'a2.9 2.9 0 1 0 5.8 0a2.9 2.9 0 1 0 -5.8 0'); }
    [[2,c.l3,.32],[1,c.b,1],[0,c.a,1]].forEach(d=>{ if(dots[d[0]].length) S.g.appendChild(svgEl('path',{d:dots[d[0]].join(''),fill:d[1],'fill-opacity':d[2]})); });
    vzText(S.g,10,13,'ill, positive: '+hit,c.a,10.5); vzText(S.g,112,13,'healthy, positive: '+W,c.b,10.5); vzText(S.g,330,13,'1,000 people',c.l2,9.5,'end');
    const t=hit+W, p=hit/t, one=1/p; S.read.textContent=t+(t===1?' person tests positive':' people test positive')+(again?' twice':'')+' and '+hit+' of them '+(hit===1?'is':'are')+' ill: '+(p>.45?Math.round(p*100)+'%.':'about 1 in '+Math.round(one)+'.'); tell(fig,{base,fa,again,p}); }
  S.slider('How common it is',.1,20,.1,base,v=>(v<1?v.toFixed(1):String(Math.round(v*10)/10))+'%',v=>{ base=v; draw(); });
  S.slider('False alarms',1,10,1,fa,v=>v+' in 100',v=>{ fa=v; draw(); });
  S.toggle('Test the positives a second time',again,v=>{ again=v; draw(); }); draw();
};

/* ---- coin flips: one fair coin followed from its first flip to its ten-thousandth, on a log axis ---- */
FIGS.coinrun=function(fig,spec){
  const S=shell(fig,spec,240), SZ=[10,30,100,1000,10000], MAX=10000; let si=2, seed=588, run=null;
  // the slider only decides how much of the same run is shown, so its start never changes under the reader
  function flip(){ const r=rng(seed*977), at={}, pts=[]; let heads=0, len=0, best=0, prev=null, next=1;
    for(let i=1;i<=MAX;i++){ const h=r()<.5; heads+=h; len=h===prev?len+1:1; prev=h; if(len>best) best=len;
      if(i>=next||SZ.includes(i)){ pts.push([i,heads/i]); next=Math.max(i+1,i*1.03); } if(SZ.includes(i)) at[i]={share:heads/i,best}; }
    run={pts,at}; }
  function draw(fresh){ const c=C(), N=SZ[si], sc=vzScales([0,4],[0,1.1]), b=sc.box, X=n=>sc.sx(Math.log10(n)); clear(S.g);
    let up='', dn=''; for(let k=0;k<=80;k++){ const n=Math.pow(10,k/20), w=Math.min(.5,.98/Math.sqrt(n)), x=X(n).toFixed(1); up+=(k?'L':'M')+x+' '+sc.sy(.5+w).toFixed(1); dn='L'+x+' '+sc.sy(.5-w).toFixed(1)+dn; }
    S.g.appendChild(svgEl('path',{d:up+dn+'Z',fill:c.a,opacity:.1}));
    [0,.5,1].forEach(v=>{ const y=sc.sy(v); S.g.appendChild(svgEl('line',{x1:b.x0,y1:y,x2:b.x1,y2:y,stroke:v===.5?c.b:c.line,'stroke-width':v===.5?1.6:1,'stroke-dasharray':v===.5?'5 4':'none'})); vzText(S.g,b.x0-5,y+3.5,v*100+'%',c.l2,9.5,'end'); });
    [1,10,100,1000,10000].forEach((n,i)=>vzText(S.g,X(n),b.y1+14,nice(n),c.l2,9.5,i===4?'end':'middle'));
    const pts=run.pts.filter(p=>p[0]<=N).map(p=>[Math.log10(p[0]),p[1]]), e=run.at[N];
    line(S.g,sc,pts,c.a,2.2,fresh&&!RM()?{pathLength:1,class:'figdraw'}:{});
    S.g.appendChild(svgEl('circle',{cx:X(N),cy:sc.sy(e.share),r:4.5,fill:c.a}));
    vzText(S.g,b.x0,sc.sy(1)-8,'share of heads',c.l2,9.5,'start'); vzText(S.g,b.x1,b.y1+28,'number of flips',c.l2,9.5,'end');
    S.read.textContent=(Math.round(e.share*1000)/10)+'% heads. The longest run of one side was '+e.best+' in a row.'; tell(fig,{N,best:e.best}); }
  S.slider('Number of flips',0,SZ.length-1,1,si,v=>nice(SZ[v]),v=>{ si=v; draw(); });
  S.button('Flip again',()=>{ seed++; flip(); draw(true); }); flip(); draw(true);
};

/* ---- superposition: two waves and their sum ---- */
FIGS.superpose=function(fig,spec){
  const S=shell(fig,spec,240); let ph=0, t=0, on=false;
  function draw(){ const c=C(); clear(S.g); const row=(y0,amp,f,col,w,lab)=>{ S.g.appendChild(svgEl('line',{x1:10,y1:y0,x2:330,y2:y0,stroke:c.line,'stroke-width':1})); let d=''; for(let x=10;x<=330;x+=3) d+=(d?'L':'M')+x+' '+(y0-amp*f(x)).toFixed(1); S.g.appendChild(svgEl('path',{d,fill:'none',stroke:col,'stroke-width':w,'stroke-linejoin':'round'})); vzText(S.g,10,y0-amp*(w>2?2:1)-6,lab,col,10); };
    const p=ph*Math.PI/180, f1=x=>Math.sin(x/16-t), f2=x=>Math.sin(x/16-t+p);
    row(38,17,f1,c.b,1.8,'wave 1'); row(98,17,f2,c.g,1.8,'wave 2'); row(184,17,x=>f1(x)+f2(x),c.a,2.8,'added together');
    const A=2*Math.abs(Math.cos(p/2)); S.read.textContent='Combined height: '+Math.round(A*50)+'% of the maximum. '+(A>1.9?'Crest meets crest.':A<.1?'Crest meets trough: they cancel.':'Partly in step.'); }
  S.slider('Out of step by',0,360,5,ph,v=>v+'°',v=>{ ph=v; draw(); });
  S.button('▶ Let them travel',b=>{ on=!on; b.textContent=on?'❚❚ Pause':'▶ Let them travel'; if(!on) return; let last=0;
    const tick=ts=>{ if(!on||!S.svg.isConnected) return; if(last) t+=(ts-last)/260; last=ts; draw(); requestAnimationFrame(tick); }; requestAnimationFrame(tick); }); draw();
};

/* ---- two slits: fringe spacing = wavelength × distance / slit gap ---- */
const waveRGB=w=>{ const k=(a,b)=>Math.max(0,Math.min(1,(w-a)/(b-a))); let r=0,g=0,b=0;
  if(w<440){ r=1-k(400,440); b=1; } else if(w<490){ g=k(440,490); b=1; } else if(w<510){ g=1; b=1-k(490,510); } else if(w<580){ r=k(510,580); g=1; } else if(w<645){ r=1; g=1-k(580,645); } else r=1;
  return [r,g,b].map(v=>Math.round(40+215*v)); };
FIGS.twoslit=function(fig,spec){
  const S=shell(fig,spec,170); let gap=.25, nm=550;
  function draw(){ const c=C(), s=nm*1e-6*1000/gap, [r,g,b]=waveRGB(nm); clear(S.g); let d='';
    S.g.appendChild(svgEl('rect',{x:10,y:104,width:320,height:50,rx:8,fill:'#0b0b0d'}));
    for(let x=11;x<329;x+=2){ const mm=(x-170)/16, I=Math.pow(Math.cos(Math.PI*mm/s),2); S.g.appendChild(svgEl('rect',{x,y:105,width:2.2,height:48,fill:'rgb('+r+','+g+','+b+')','fill-opacity':I.toFixed(3)})); d+=(d?'L':'M')+x+' '+(92-I*66).toFixed(1); }
    S.g.appendChild(svgEl('path',{d,fill:'none',stroke:c.a,'stroke-width':2})); vzText(S.g,10,14,'brightness',c.l2,9.5); vzText(S.g,330,14,'20 mm of screen',c.l2,9.5,'end');
    S.read.textContent='Bright bands '+s.toFixed(1)+' mm apart on a screen 1 m away.'; }
  S.slider('Slit gap',.1,.5,.01,gap,v=>v.toFixed(2)+' mm',v=>{ gap=v; draw(); });
  S.slider('Wavelength',400,700,10,nm,v=>v+' nm',v=>{ nm=v; draw(); }); draw();
};

/* ---- IS-LM: Y = 2(50+G−4r) and r = (Y/4−M)/4, with the starting position kept as a ghost ---- */
FIGS.islm=function(fig,spec){
  const S=shell(fig,spec,240), xr=[50,130], yr=[0,6]; let G=0, M=10;
  const IS=(y,g)=>(50+g-y/2)/4, LM=(y,m)=>(y/4-m)/4, eq=(g,m)=>{ const y=(50+g+m)/.75; return [y,LM(y,m)]; };
  function draw(){ const c=C(), sc=vzScales(xr,yr); clear(S.g); vzAxes(S.g,sc,xr,yr,{labels:false}); axisNames(S.g,c,'output','interest rate');
    const seg=(f,p)=>{ const o=[]; for(let i=0;i<=80;i++){ const y=50+i, r=f(y,p); if(r>=0&&r<=6) o.push([y,r]); } return o; }, dash={'stroke-dasharray':'3 4','stroke-opacity':.75};
    line(S.g,sc,seg(IS,0),c.l3,1.5,dash); line(S.g,sc,seg(LM,10),c.l3,1.5,dash);
    const i=seg(IS,G), l=seg(LM,M); line(S.g,sc,i,c.a); line(S.g,sc,l,c.b);
    const q=i[Math.floor(i.length*.86)]; vzText(S.g,sc.sx(q[0])+8,sc.sy(q[1])-2,'IS',c.a,11); const e=l[l.length-1]; vzText(S.g,sc.sx(e[0])-4,sc.sy(e[1])-7,'LM',c.b,11,'end');
    const a=eq(0,10), b=eq(G,M); S.g.appendChild(svgEl('circle',{cx:sc.sx(a[0]),cy:sc.sy(a[1]),r:3.5,fill:c.l3})); S.g.appendChild(svgEl('circle',{cx:sc.sx(b[0]),cy:sc.sy(b[1]),r:5.5,fill:c.ink,stroke:c.card,'stroke-width':2}));
    const crowd=2*4*(b[1]-LM(eq(0,M)[0],M));
    S.read.textContent='Output '+b[0].toFixed(0)+', interest rate '+b[1].toFixed(1)+'%. '+(G>0?'Spending adds '+(2*G)+' at an unchanged rate; the higher rate takes back '+crowd.toFixed(0)+'.':M>10?'More money lowers the rate and lifts output.':'Start by raising spending.'); }
  S.slider('Government spending',0,20,1,G,v=>'+'+v,v=>{ G=v; draw(); });
  S.slider('Money supply',10,20,1,M,v=>'+'+(v-10),v=>{ M=v; draw(); }); draw();
};

/* ---- big numbers, for figures that do not share a unit ---- */
FIGS.tiles=function(fig,spec){ const w=h('div','figtiles'); (spec.items||[]).forEach(i=>{ const t=h('div','figtile'); t.append(h('b','',i[0]),h('span','',i[1])); w.append(t); }); fig.insertBefore(w,fig.querySelector('figcaption')); };

/* ---- maps: outlines from Natural Earth (public domain), prepared in maps.json ---- */
let mapsP=null; const maps=()=> mapsP||(mapsP=fetch('maps.json').then(r=>{ if(!r.ok) throw 0; return r.json(); }).catch(e=>{ mapsP=null; throw e; }));
FIGS.map=function(fig,spec){
  const S=shell(fig,spec,220); S.svg.classList.add('figmap'); S.read.textContent='Loading the map…';
  maps().then(all=>{ if(all.views[spec.map]) return drawView(S,all,all.views[spec.map]); const m=all[spec.map]; if(!m) throw 0; S.svg.setAttribute('viewBox','0 0 '+m.w+' '+m.h); let extra=spec.map!=='malacca';
    const halo=(x,y,t,cls,an)=>{ const e=svgEl('text',{x,y,class:cls,'text-anchor':an||'middle'}); e.textContent=t; S.g.appendChild(e); };
    const route=(p,cls)=>S.g.appendChild(svgEl('path',{d:p.map((q,i)=>(i?'L':'M')+q[0]+' '+q[1]).join(''),class:cls}));
    function draw(){ clear(S.g); S.g.appendChild(svgEl('path',{d:m.land,class:'mland'})); if(m.hl) S.g.appendChild(svgEl('path',{d:m.hl,class:'mhl'}));
      if(extra&&m.east){ m.east.forEach(p=>S.g.appendChild(svgEl('circle',{cx:p[0],cy:p[1],r:2.3,class:'mdot e'}))); m.west.forEach(p=>S.g.appendChild(svgEl('circle',{cx:p[0],cy:p[1],r:2.3,class:'mdot w'}))); }
      if(m.route) route(m.route,'mroute'); if(extra&&m.alt){ route(m.alt,'mroute alt'); halo(m.altLabel[1],m.altLabel[2],m.altLabel[0],'mpt','start'); }
      if(m.line&&(extra||spec.map==='hu')) S.g.appendChild(svgEl('line',{x1:m.line[0],y1:m.line[1],x2:m.line[2],y2:m.line[3],class:'mline'}));
      if(spec.map==='sykes'&&extra){ halo(148,76,'French influence','mzone'); halo(168,116,'British influence','mzone'); }
      m.labels.forEach(l=>halo(l[1],l[2],l[0],/[a-z]/.test(l[0])?'msea':'mlab'));
      m.pts.forEach(p=>{ S.g.appendChild(svgEl('circle',{cx:p[1],cy:p[2],r:2.6,class:'mpin'})); halo(p[1]+(p[3]==='start'?6:p[3]==='end'?-6:0),p[2]+(p[3]==='middle'?-6:3.5),p[0],'mpt',p[3]); });
      S.read.textContent = spec.map==='hu' ? (extra?'Each dot is 1 person in 100: 94 east of the line, 6 west of it.':'East of the line: 43% of the land. West of it: 57%.')
        : spec.map==='malacca' ? (extra?'Dashed: the longer way round, through the Sunda Strait.':'The short way from the Indian Ocean to East Asia.')
        : spec.map==='sykes' ? (extra?'The 1916 line ran from Acre to Kirkuk. Borders shown are today’s.':'Today’s borders.') : 'The only way by sea from the Persian Gulf to the open ocean.'; }
    const T={hu:'Show 100 people',malacca:'Show the way round',sykes:'Show the 1916 line'}[spec.map];
    if(T) S.toggle(T,extra,v=>{ extra=v; draw(); }); draw();
  }).catch(()=>{ S.svg.remove(); S.read.textContent='The map could not be loaded.'; });
};
// shaded maps: one base outline per region, and per view the countries, zones and line to pick out
function drawView(S,all,v){ const b=all[v.base], el=(n,at,t)=>{ const e=svgEl(n,at); if(t) e.textContent=t; S.g.appendChild(e); }; let on=0;
  S.svg.setAttribute('viewBox','0 0 '+b.w+' '+b.h); const key=document.createElement('div'); key.className='mapkey'; S.read.after(key);
  function draw(){ const st=v.steps[on], cls={}; for(const k in st.on) st.on[k].forEach(c=>cls[c]=k); clear(S.g);
    el('path',{d:b.land,class:'mland'}); for(const c in b.c) el('path',{d:b.c[c],class:cls[c]?'mset '+cls[c]:'mland'});
    for(const k in st.zones||{}) el('path',{d:b.zones[st.zones[k]],class:'mset zone '+k});
    if(st.line){ const l=b.lines[st.line]; el('path',{d:l.reduce((s,n,i)=>s+(i%2?' ':i?'L':'M')+n,''),fill:'none',class:'mline'}); }
    v.labels.forEach(l=>el('text',{x:l[1],y:l[2],'text-anchor':'middle',class:/[a-z]/.test(l[0])?'msea':'mlab'},l[0]));
    v.pts.forEach(p=>{ el('circle',{cx:p[1],cy:p[2],r:2.6,class:'mpin'}); el('text',{x:p[1]+(p[3]==='start'?6:p[3]==='end'?-6:0),y:p[2]+(p[3]==='middle'?-6:3.5),'text-anchor':p[3],class:'mpt'},p[0]); });
    S.read.textContent=st.read; key.innerHTML=(st.key||[]).map(k=>'<span><i class="'+k[0]+'"></i>'+k[1]+'</span>').join(''); }
  if(v.toggle) S.toggle(v.toggle,false,x=>{ on=x?1:0; draw(); }); draw(); }
// kinds that respond to the reader, for the feed badge
window.figBadge=function(c){ const m=(c.media||[]).filter(x=>x&&x.type==='plot'); if(!m.length) return ''; if(m.some(x=>x.kind==='map')) return 'Map'; return m.some(x=>(x.controls||[]).length||x.kind==='descent'||(FIGS[x.kind]&&x.kind!=='tiles'))?'Interactive':'Figure'; };
})();
