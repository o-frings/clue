/* figures-logic.js — interactive figures for formal logic and for algorithms, one per `kind` in window.FIGS.
 * truthlab, choice and tally are driven by the card's own spec, so a new card needs only JSON. See NOTES.md. */
(function(){
"use strict";
const K=window.FIGKIT, FIGS=window.FIGS, {shell,h,clear,C,rng,nice,RM,E,T,L,P,R,O,fix,plot,row,set,tween,arr}=K;

/* ---- a small reader for formulas: ¬ ∧ ∨ → ↔, letters and brackets; → and ↔ bind loosest ---- */
function parse(src){ const t=src.replace(/\s+/g,''); let i=0;
  const atom=()=>{ const ch=t[i++]; if(ch==='¬'){ const a=atom(); return v=>!a(v); } if(ch==='('){ const a=iff(); if(t[i++]!==')') throw new Error('bracket in '+src); return a; } if(!/[A-Z]/.test(ch||'')) throw new Error('formula '+src); return v=>v[ch]; };
  const bin=(next,op,f)=>()=>{ let a=next(); while(t[i]===op){ i++; const l=a, r=next(); a=v=>f(l(v),r(v)); } return a; };
  const and=bin(atom,'∧',(a,b)=>a&&b), or=bin(and,'∨',(a,b)=>a||b), imp=()=>{ const a=or(); if(t[i]!=='→') return a; i++; const b=imp(); return v=>!a(v)||b(v); }, iff=bin(imp,'↔',(a,b)=>a===b);
  const f=iff(); if(i<t.length) throw new Error('formula '+src); return f; }

/* ---- the truth-table lab: switch the facts, watch the row
 * spec.vars:[['P','it is open'],…]; spec.forms:[{name, then one of arg:[premise,…,conclusion] (is it valid?), same:[a,b] (do they agree?), show:formula with an optional note},…] ---- */
FIGS.truthlab=function(fig,spec){
  const S=shell(fig,spec), V=spec.vars, now={}; V.forEach(v=>now[v[0]]=true); let fm=spec.forms[0];
  const sw=h('div','fswitch'), tab=h('table','ftab'), seen=new Set(); fig.insertBefore(sw,S.read); fig.insertBefore(tab,S.read);
  const btn=V.map(v=>{ const b=h('button','figtoggle'); b.type='button'; b.append(h('span','',v[0]+': '+v[1])); b.onclick=()=>{ now[v[0]]=!now[v[0]]; draw(); }; sw.append(b); return b; });
  if(spec.forms.length>1){ const g=S.seg(spec.forms.map((q,i)=>[i,q.name]),0,i=>{ fm=spec.forms[i]; seen.clear(); draw(); }); fig.insertBefore(g,sw); }
  const n=1<<V.length, rowOf=i=>{ const o={}; V.forEach((v,j)=>o[v[0]]=!(i>>(V.length-1-j)&1)); return o; }, cap=t=>t[0].toUpperCase()+t.slice(1);
  function draw(){ V.forEach((v,i)=>btn[i].setAttribute('aria-pressed',now[v[0]])); const F=fm.arg||fm.same||[fm.show], f=F.map(parse), key=o=>V.map(v=>+o[v[0]]).join(''), me=key(now); seen.add(me); clear(tab);
    const hd=h('tr'), lone=F.length===1&&F[0]===V[0][0]; V.forEach(v=>hd.append(h('th','',v[0]))); if(!lone) F.forEach((x,i)=>hd.append(h('th','f',(fm.arg&&i===F.length-1?'∴ ':'')+x))); tab.append(hd); let bad=0, mine=false, allT=true, anyT=false, agree=true, my=[];
    for(let i=0;i<n;i++){ const o=rowOf(i), val=f.map(q=>q(o)), here=key(o)===me, brk=!!fm.arg&&val.slice(0,-1).every(Boolean)&&!val[val.length-1]; if(brk) bad++; if(here){ mine=brk; my=val; } if(fm.same&&val[0]!==val[1]) agree=false; allT=allT&&val[0]; anyT=anyT||val[0];
      const tr=h('tr',(here?'here':'')+(brk&&seen.has(key(o))?' brk':'')); V.forEach(v=>tr.append(h('td',o[v[0]]?'t':'',o[v[0]]?'true':'false'))); if(!lone) val.forEach(q=>tr.append(h('td','v'+(q?' t':''),q?'true':'false'))); tr.onclick=()=>{ Object.assign(now,o); draw(); }; tab.append(tr); }
    if(fm.arg){ const p=my.slice(0,-1).every(Boolean); S.read.textContent=mine?'Here every premise is true and the conclusion is false. One such row breaks the argument.':bad?(p?'This row fits the argument. Look for one that breaks it.':'A premise is false here. Look for a row with true premises and a false conclusion.'):p?'Premises true, conclusion true. No row breaks this argument, so it is valid.':'A premise is false here. Wherever all premises are true, the conclusion is too.'; }
    else if(fm.same) S.read.textContent=(my[0]===my[1]?'Both are '+my[0]+' here.':'They disagree here, so they say different things.')+(agree?' They agree in all '+n+' rows: they mean the same.':'');
    else S.read.textContent=lone?'“'+cap(V[0][1])+'” is '+my[0]+' now. '+(fm.note||'It has to be one or the other.'):(allT?'True in every row: a tautology.':!anyT?'False in every row: a contradiction.':F[0]+' is '+my[0]+' in this row.')+(fm.note?' '+fm.note:''); }
  draw(); };

/* ---- follow a choice to its end. spec.claim; spec.options:[[label,[step,…],verdict],…]; spec.start ---- */
FIGS.choice=function(fig,spec){
  const S=shell(fig,spec), card=h('div','fclaim',spec.claim), box=h('div','fsteps'), done=new Set(); let run=0; fig.insertBefore(card,S.read); fig.insertBefore(box,S.read); S.read.textContent=spec.start||'Pick one and follow it.';
  const w=h('div','figseg'); spec.options.forEach((o,i)=>{ const b=h('button','',o[0]); b.type='button'; b.setAttribute('aria-pressed','false'); b.onclick=()=>{ const id=++run; w.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x===b)); clear(box); S.read.textContent=''; o[1].forEach((s,j)=>{ const e=h('div','fstep',s); if(!RM()) e.style.animationDelay=j*.55+'s'; box.append(e); });
      done.add(i); const end=()=>{ if(id===run) S.read.textContent=o[2]+(done.size===spec.options.length&&spec.end?' '+spec.end:''); }; RM()?end():setTimeout(end,o[1].length*550); }; w.append(b); }); fig.insertBefore(w,box); };

/* ---- all, some, none: switch each item. spec.items; spec.on, spec.off (words); spec.claims:[[text,'all'|'some'|'none'|'notall'],…]; spec.init (how many start on) ---- */
FIGS.tally=function(fig,spec){
  const S=shell(fig,spec), on=spec.items.map((_,i)=>i<(spec.init==null?spec.items.length:spec.init)), w=h('div','fcells'), list=h('div','fclaims'); w.style.gridTemplateColumns='repeat(4,1fr)'; fig.insertBefore(w,S.read); fig.insertBefore(list,S.read);
  const TEST={all:k=>k===on.length,some:k=>k>0,none:k=>k===0,notall:k=>k<on.length};
  function draw(){ const k=on.filter(Boolean).length; clear(w); clear(list); spec.items.forEach((t,i)=>{ const b=h('button','fcell two'+(on[i]?' on':'')); b.type='button'; b.setAttribute('aria-pressed',on[i]); b.append(h('b','',t),h('span','',on[i]?spec.on:spec.off)); b.onclick=()=>{ on[i]=!on[i]; draw(); w.children[i].focus({preventScroll:true}); }; w.append(b); });
    spec.claims.forEach(q=>{ const v=TEST[q[1]](k), r=h('div','fclaimrow'+(v?' t':'')); r.append(h('span','',q[0]),h('b','',v?'true':'false')); list.append(r); });
    S.read.textContent=k===on.length?spec.say[0]:k===0?spec.say[2]:spec.say[1].replace('#',on.length-k).replace('@',k); }
  draw(); };

/* ---- a syllogism as rings: slide them and try to break it ---- */
FIGS.rings=function(fig,spec){
  const S=shell(fig,spec,216); let m=0, s=0;
  function draw(){ const c=C(), g=S.g, A=[118,108,96], B=[118+m,108,56], D=[118+m+s,118,24]; clear(g); const inn=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])+a[2]<=b[2]+.5, p1=inn(B,A), p2=inn(D,B), q=inn(D,A);
    O(g,A[0],A[1],A[2],c.b,{'fill-opacity':.1,stroke:c.b,'stroke-width':2}); O(g,B[0],B[1],B[2],c.b,{'fill-opacity':.16,stroke:c.b,'stroke-width':2}); O(g,D[0],D[1],D[2],c.a,{'fill-opacity':.85}); T(g,118,30,'half price',c.ink,11,'middle'); T(g,B[0],72,'bottom shelf',c.ink,11,'middle'); T(g,D[0],D[1]+4,'soups',c.card,11,'middle');
    S.read.textContent=p1&&p2?'All shelf goods are half price, and all soups are on the shelf. So every soup is half price, however you slide inside.':(p1?'Some soups have left the shelf':'Part of the shelf is full price')+', so a premise fails. '+(q?'The soups are half price anyway, by luck.':'Now some soup can cost full price.'); }
  S.slider('Move the shelf',0,120,2,m,v=>v<=40?'inside':v<152?'crossing':'outside',v=>{ m=v; draw(); }); S.slider('Move the soups',0,70,2,s,v=>v<=32?'inside':v<80?'crossing':'outside',v=>{ s=v; draw(); }); draw(); };

/* ---- induction as a line of dominoes ---- */
FIGS.dominoes=function(fig,spec){
  const S=shell(fig,spec,138), N=14; let first=true, gap=-1, k=0, id=0;
  function draw(){ const c=C(), g=S.g; clear(g); L(g,10,104,330,104,c.l3,2); for(let i=0;i<N;i++){ const x=20+i*21+(gap>=0&&i>gap?20:0), f=Math.max(0,Math.min(1,k-i)); R(g,x,44,8,60,f>0?c.a:c.l3,{rx:2.5,'fill-opacity':f>0?1:.6,transform:'rotate('+(f*(i===gap||i===N-1?78:60)).toFixed(1)+' '+(x+8)+' 104)'}); if(i<9||i===N-1) T(g,x+4,122,i===N-1?'…':String(i+1),c.l2,9.5,'middle'); } }
  const reach=()=>first?(gap>=0?gap+1:N):0; const wait=()=>{ id++; k=0; draw(); S.read.textContent='Two things to check: the first one falls, and each one knocks over the next.'; };
  S.toggle('The first one falls: P(1)',first,v=>{ first=v; wait(); }); S.toggle('Each knocks over the next: P(n) → P(n+1)',true,v=>{ gap=v?-1:6; wait(); });
  S.button('Push',()=>{ const me=++id, to=reach(); k=0; draw(); if(!to){ S.read.textContent='Nothing starts, so nothing falls. The base case is missing.'; return; } const end=()=>{ S.read.textContent=gap>=0?'The chain stops at '+(gap+1)+'. The step fails there, so nothing beyond it is proved.':'Both hold, so every one falls, however long the line.'; }; if(RM()){ k=to; draw(); end(); return; } let t0=0; const f=t=>{ if(me!==id||!S.svg.isConnected) return; if(!t0) t0=t; k=Math.min(to,(t-t0)/110); draw(); if(k<to) requestAnimationFrame(f); else end(); }; requestAnimationFrame(f); }); wait(); };

/* ================= algorithms ================= */

/* ---- eight lights: one number, one letter, one shade ---- */
FIGS.bits=function(fig,spec){
  const S=shell(fig,spec), B=[0,1,0,0,0,0,0,1], w=h('div','fcells bits'), out=h('div','fouts'); w.style.gridTemplateColumns='repeat(8,1fr)'; fig.insertBefore(w,S.read); fig.insertBefore(out,S.read);
  function draw(){ clear(w); clear(out); const n=B.reduce((a,b)=>a*2+b,0); B.forEach((b,i)=>{ const q=h('button','fcell two'+(b?' on':'')); q.type='button'; q.setAttribute('aria-pressed',!!b); q.setAttribute('aria-label','Light worth '+(1<<7-i)); q.append(h('b','',String(b)),h('span','',String(1<<7-i))); q.onclick=()=>{ B[i]=b?0:1; draw(); w.children[i].focus({preventScroll:true}); }; w.append(q); });
    const sh=h('i'); sh.style.background='rgb('+n+','+n+','+n+')'; [['Number',h('b','',String(n))],['Letter',h('b','',n>32&&n<127||n>160&&n!==173?String.fromCharCode(n):'none')],['Shade',sh]].forEach(o=>{ const d=h('div'); d.append(o[1],h('span','',o[0])); out.append(d); });
    const on=B.map((b,i)=>b?1<<7-i:0).filter(Boolean); S.read.textContent=(on.length?(on.length>1?on.join(' + ')+' = ':'')+n:'All off: 0')+'. The lights stay the same; the program decides what they mean.'; }
  draw(); };

/* ---- how the work grows: names, handshakes, seating plans ---- */
FIGS.growth=function(fig,spec){
  const S=shell(fig,spec,226); let n=10; const big=l=>l<6?nice(Math.round(Math.pow(10,l))):l<9?fix(Math.pow(10,l-6),1)+' million':l<12?fix(Math.pow(10,l-9),1)+' billion':'about 10'+String(Math.round(l)).replace(/\d/g,d=>'⁰¹²³⁴⁵⁶⁷⁸⁹'[d]);
  function draw(){ const c=C(), g=S.g, lg=Math.log10, V=[['Halve a sorted list','log n',lg(Math.max(1,Math.ceil(Math.log2(n))))],['Read out every name','n',lg(n)],['Everyone shakes hands','n²',lg(n*(n-1)/2)],['Try every guest list','2ⁿ',n*lg(2)]]; clear(g); V.forEach((v,i)=>{ const y=24+i*50; T(g,14,y,v[0],c.ink,11.5); T(g,326,y,v[1],c.l2,11.5,'end'); R(g,14,y+8,312,12,c.line,{rx:6}); R(g,14,y+8,Math.max(6,Math.min(1,v[2]/30.2)*312),12,i===3?c.a:c.b,{rx:6,'fill-opacity':i===3?1:.75}); T(g,14,y+33,big(v[2])+' steps',c.l2,10); });
    T(g,326,218,'each bar on the same log scale',c.l2,9.5,'end'); const sec=n*lg(2)-9, yr=sec-Math.log10(3.156e7); S.read.textContent=n+' guests: at a billion steps a second the last job takes '+(sec<0?'less than a second':yr<0?(sec<2?fix(Math.pow(10,sec),0)+' seconds':sec<4?fix(Math.pow(10,sec)/60,0)+' minutes':fix(Math.pow(10,sec)/86400,1)+' days'):big(yr)+' years')+'.'; }
  S.slider('Guests, n',2,100,1,n,v=>v,v=>{ n=v; draw(); }); draw(); };

/* ---- recursion: which row am I in? ---- */
FIGS.rows=function(fig,spec){
  const S=shell(fig,spec,238); let n=6, k=0;
  function draw(){ const c=C(), g=S.g, H=Math.min(30,200/n); clear(g); T(g,170,12,'screen',c.l2,10,'middle'); L(g,90,18,250,18,c.l3,3); for(let r=1;r<=n;r++){ const y=28+(r-1)*H, ans=k>=n-1&&r<=k-n+2, here=k<n-1?r===n-k:r===k-n+2, asked=!ans&&r>n-k; R(g,60,y,120,H-5,here?c.a:ans?c.b:c.l3,{rx:6,'fill-opacity':here?1:ans?.75:asked?.5:.22}); T(g,120,y+H/2+1,r===n?'you':r===1?'first row':'row '+(ans?r:'?'),here||ans?c.card:c.ink,10.5,'middle');
      if(ans) T(g,192,y+H/2+1,r===1?'“I am in row 1”':'“'+(r-1)+' + 1 = '+r+'”',c.ink,10.5); else if(asked) T(g,192,y+H/2+1,'“Which row are you in?”',c.l2,10.5); }
    S.read.textContent=k===0?'Too dark to count. Ask the person in front.':k<n-1?'They do not know either, so they ask the person in front.':k===n-1?'The first row knows without asking: the base case.':k<2*n-2?'The answer travels back, and everyone adds 1.':'You are in row '+n+'. Every person did the same tiny job.'; bt[0].disabled=k>=2*n-2; }
  const bt=row(S,[['Next step',()=>{ k++; draw(); }],['Start again',()=>{ k=0; draw(); },'plain']]); S.slider('Your row',2,10,1,n,v=>v,v=>{ n=v; k=0; draw(); }); draw(); };

/* ---- finding one receipt among 64 ---- */
FIGS.lookup=function(fig,spec){
  const S=shell(fig,spec,218), N=64; let k='box', want=37, seen=[], id=0; const mix=(()=>{ const r=rng(12), a=Array.from({length:N},(_,i)=>i+1); for(let i=N-1;i>0;i--){ const j=Math.floor(r()*(i+1)), t=a[i]; a[i]=a[j]; a[j]=t; } return a; })();
  const path=()=>{ if(k==='box') return mix.slice(0,mix.indexOf(want)+1); if(k==='key') return [want]; const p=[]; let lo=1, hi=N; while(lo<=hi){ const m=lo+hi>>1; p.push(m); if(m===want) break; if(m<want) lo=m+1; else hi=m-1; } return p; };
  function draw(){ const c=C(), g=S.g, ord=k==='box'?mix:Array.from({length:N},(_,i)=>i+1); clear(g); ord.forEach((v,i)=>{ const x=14+(i%8)*39.4, y=8+Math.floor(i/8)*25.6, s=seen.includes(v), f=s&&v===want; R(g,x,y,36,22,f?c.a:s?c.b:c.l3,{rx:6,'fill-opacity':f?1:s?.8:.2}); T(g,x+18,y+15,k==='box'&&!s?'?':String(v),f||s?c.card:c.l2,10.5,'middle'); }); }
  const reset=()=>{ id++; seen=[]; draw(); S.read.textContent={box:'A shoebox: in no order, so you look at one after another.',sort:'Sorted by date: open the middle, then drop the half that cannot hold it.',key:'A labelled slot for every receipt: the label takes you straight there (a hash table).'}[k]; };
  S.seg([['box','Shoebox'],['sort','Sorted'],['key','Labelled slots']],k,v=>{ k=v; reset(); }); S.slider('Receipt you need',1,N,1,want,v=>'no. '+v,v=>{ want=v; reset(); });
  S.button('Find it',()=>{ const me=++id, p=path(); seen=[]; const end=()=>{ S.read.textContent='Found after '+p.length+' look'+(p.length===1?'':'s')+'. '+{box:'On average a shoebox of 64 takes about 32.',sort:'Sorted, 64 receipts never take more than 7.',key:'It stays at 1 even with a million receipts.'}[k]; }; if(RM()){ seen=p; draw(); end(); return; } const ms=Math.max(28,Math.min(420,1800/p.length)); const go=i=>{ if(me!==id||!S.svg.isConnected) return; seen=p.slice(0,i); draw(); if(i<p.length) setTimeout(()=>go(i+1),ms); else end(); }; go(1); }); reset(); };

/* ---- PageRank: follow recommendations, sometimes start afresh ---- */
FIGS.surf=function(fig,spec){
  const S=shell(fig,spec,250), POS={A:[80,62],B:[252,62],C:[252,178],D:[80,178]}, NM={A:'Ana',B:'Ben',C:'Cleo',D:'Dan'}; let extra=false, jump=.15, at='A', tot=0, hits={A:0,B:0,C:0,D:0}; const r=rng(404);
  const links=()=>({A:['B','C'],B:['C'],C:['A'],D:['C'],...(extra?{A:['B','C','D'],B:['C','D']}:{})});
  const exact=()=>{ const l=links(), k=Object.keys(POS); let p={A:.25,B:.25,C:.25,D:.25}; for(let i=0;i<200;i++){ const q={}; k.forEach(x=>q[x]=jump/4); k.forEach(x=>l[x].forEach(y=>q[y]+=(1-jump)*p[x]/l[x].length)); p=q; } return p; };
  function draw(){ const c=C(), g=S.g, p=exact(), l=links(), rad=x=>14+Math.sqrt(p[x])*34; clear(g); Object.keys(l).forEach(a=>l[a].forEach(b=>{ const A=POS[a], B=POS[b], d=Math.hypot(B[0]-A[0],B[1]-A[1]), ux=(B[0]-A[0])/d, uy=(B[1]-A[1])/d, two=l[b].includes(a)?6:0, nx=-uy*two, ny=ux*two; arr(g,A[0]+ux*(rad(a)+3)+nx,A[1]+uy*(rad(a)+3)+ny,B[0]-ux*(rad(b)+6)+nx,B[1]-uy*(rad(b)+6)+ny,c.l3,1.8); })); const best=Object.keys(p).reduce((a,b)=>p[b]>p[a]?b:a);
    Object.keys(POS).forEach(x=>{ const q=POS[x]; O(g,q[0],q[1],rad(x).toFixed(1),x===best?c.a:c.b,{'fill-opacity':x===best?1:.75,stroke:tot&&x===at?c.ink:'none','stroke-width':2.5}); T(g,q[0],q[1]+1,NM[x],c.card,12,'middle'); T(g,q[0],q[1]+14,fix(p[x]*100,0)+'%',c.card,10.5,'middle'); if(tot) T(g,q[0]+(q[0]<170?-1:1)*0,q[1]+rad(x)+15,'visited '+fix(hits[x]/tot*100,0)+'%',c.l2,10,'middle'); });
    S.read.textContent=NM[best]+' ranks highest with '+fix(p[best]*100,0)+'% of all visits. '+(tot?nice(tot)+' steps of asking around come out close to that.':'A tip from someone who is often visited counts for more.'); }
  const zero=()=>{ tot=0; hits={A:0,B:0,C:0,D:0}; draw(); }, walk=k=>()=>{ const l=links(), K4='ABCD'; for(let i=0;i<k;i++){ at=r()<jump?K4[Math.floor(r()*4)]:l[at][Math.floor(r()*l[at].length)]; tot++; hits[at]++; } draw(); };
  row(S,[['One step',walk(1),'plain'],['1,000 steps',walk(1000)]]); S.toggle('Ana and Ben also recommend Dan',extra,v=>{ extra=v; zero(); }); S.slider('Start afresh with a stranger',.05,.95,.05,jump,v=>fix(v*100,0)+'%',v=>{ jump=v; zero(); }); draw(); };

/* ---- P versus NP: hard to find, easy to check ---- */
FIGS.subset=function(fig,spec){
  const S=shell(fig,spec), W=[14,23,31,38,47,52,66,71,85,93], GOAL=200, on=new Set([0,3]), w=h('div','fcells'), out=h('div','fbig'); w.style.gridTemplateColumns='repeat(5,1fr)'; fig.insertBefore(out,S.read); fig.insertBefore(w,S.read); let tries=null, id=0; const sum=()=>[...on].reduce((s,i)=>s+W[i],0);
  function draw(msg){ clear(w); W.forEach((v,i)=>{ const b=h('button','fcell'+(on.has(i)?' on':''),v+' kg'); b.type='button'; b.setAttribute('aria-pressed',on.has(i)); b.onclick=()=>{ id++; on.has(i)?on.delete(i):on.add(i); draw(); w.children[i].focus({preventScroll:true}); }; w.append(b); }); const s=sum(); out.textContent=s+' of '+GOAL+' kg'; out.classList.toggle('ok',s===GOAL);
    S.read.textContent=msg||(s===GOAL?'Exactly '+GOAL+'. Checking it took one sum. Finding it took a search.':'Fill the van to exactly '+GOAL+' kg. You are '+Math.abs(GOAL-s)+' kg '+(s<GOAL?'short.':'over.')); }
  S.button('Let the computer try them all',()=>{ const me=++id; let m=0; const step=()=>{ if(me!==id||!w.isConnected) return; for(let i=0;i<(RM()?2000:3);i++){ m++; let s=0; for(let j=0;j<10;j++) if(m>>j&1) s+=W[j]; if(s===GOAL||m>=1023){ on.clear(); for(let j=0;j<10;j++) if(m>>j&1) on.add(j); draw('Found on try '+m+' of 1,023. With 30 boxes there would be over a billion loads to try.'); return; } } on.clear(); for(let j=0;j<10;j++) if(m>>j&1) on.add(j); draw('Try '+m+'…'); requestAnimationFrame(step); }; step(); }); draw(); };

/* ---- one fact in one place: linked tables ---- */
FIGS.linked=function(fig,spec){
  const S=shell(fig,spec), w=h('div','fdb'); fig.insertBefore(w,S.read); let link=false, nums=['555 0142','555 0197','555 0163'], cur=0, copies=[0,0,0]; const L3=['Class list','Trip list','Lunch list'];
  function draw(){ clear(w); const main=h('div','fdbt main'); main.append(h('span','','Parents'),h('b','',nums[cur])); w.append(main); L3.forEach((n,i)=>{ const v=link?cur:copies[i], old=v!==cur, d=h('div','fdbt'+(old?' old':'')); d.append(h('span','',n),h('b','',link?'→ '+nums[v]:nums[v])); w.append(d); }); const bad=link?0:copies.filter(v=>v!==cur).length; S.read.textContent=link?'The lists point to one entry, so a change there reaches all of them at once.':bad?bad+' list'+(bad===1?' still has':'s still have')+' the old number. Someone will ring it.':'Every list keeps its own copy, and right now they match.'; fixb.disabled=link||!bad; }
  S.seg([[false,'Copied into each list'],[true,'Linked by a key']],link,v=>{ link=v; copies=[cur,cur,cur]; draw(); }); const bt=row(S,[['The number changes',()=>{ cur=(cur+1)%3; draw(); }],['Correct one list',()=>{ const i=copies.findIndex(v=>v!==cur); if(i>=0) copies[i]=cur; draw(); },'plain']]), fixb=bt[1]; draw(); };
})();
