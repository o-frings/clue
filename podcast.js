/* podcast.js — the in-app player for podcast/index.json: audio, the card on screen, a transcript that follows
 * along, and an exercise at the end. Uses app.js globals (byId, settings, schedule, buildViz, …).
 * Episodes are short and stand alone. A series groups five of them, and the shelf offers the next one not yet heard.
 * Listening never marks a card as learned; only a correct answer does. */
const POD=(function(){
"use strict";
let eps=[], series=[], ep=null, au=null, cur=-1, card=null, saveT=0, quiz=null, dragging=false;
const RATES=[.8,1,1.2,1.5,2], AUDIO_CACHE='clue-audio';
const I={ play:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.2v13.6a.8.8 0 0 0 1.2.7l11-6.8a.8.8 0 0 0 0-1.4l-11-6.8A.8.8 0 0 0 8 5.2Z"/></svg>',
  pause:'<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4.2" height="14" rx="1.3"/><rect x="13.8" y="5" width="4.2" height="14" rx="1.3"/></svg>',
  down:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>',
  back:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5v5h5"/><path d="M4.6 10A8 8 0 1 1 4 13.5"/></svg>',
  save:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11"/><path d="m7.5 11 4.5 4.5 4.5-4.5"/><path d="M5 20h14"/></svg>',
  wave:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 10v4M8 6.5v11M12 3.5v17M16 7.5v9M20 10v4"/></svg>' };
const mmss=s=>{ s=Math.max(0,Math.round(s||0)); return Math.floor(s/60)+':'+String(s%60).padStart(2,'0'); };
const st=id=>{ settings.pod=settings.pod||{}; return settings.pod[id]=settings.pod[id]||{t:0}; };
const url=e=>e.audio+'?v='+e.v;
const playing=()=>!!au&&!au.paused&&!au.ended;

const sibs=e=>eps.filter(x=>x.series===e.series), after=e=>eps.find(x=>x.series===e.series&&x.n===e.n+1), show1=e=>(series.find(x=>x.id===e.series)||{}).title||'';
async function load(){ try{ const r=await fetch('podcast/index.json'); if(!r.ok) return; const d=await r.json(); eps=(d.episodes||[]).filter(e=>e.series); series=d.series||[]; migrate(); renderHome(); prune(); }catch(_){} }
// up to v153 a series was one recording with parts: keep the ticks, drop the rest
function migrate(){ const p=settings.pod||{}; let ch=false; series.forEach(x=>{ const o=p[x.id]; if(!o) return; eps.filter(e=>e.series===x.id).forEach(e=>{ if(o.done||(o.h||[]).includes(e.n-1)) st(e.id).done=true; }); delete p[x.id]; ch=true; }); if(ch) persistAll(); }
// saved recordings that no episode uses any more
async function prune(){ if(typeof caches==='undefined'||!await caches.has(AUDIO_CACHE)) return; const c=await caches.open(AUDIO_CACHE); for(const k of await c.keys()) if(!eps.some(e=>new URL(k.url).pathname.endsWith('/'+e.audio))) await c.delete(k); }
function renderHome(){ const w=$('podHome'); if(!w) return; const show=eps.length&&feedFilter==='all'&&feedStatus==='all'; w.innerHTML='';
  if(!show) return;
  w.innerHTML=series.map(x=>{ const L=eps.filter(e=>e.series===x.id), e=L.find(e=>!st(e.id).done)||L[0]; if(!e) return ''; const s=st(e.id), all=L.every(e=>st(e.id).done), pc=Math.min(100,(s.t||0)/e.dur*100), mid=pc>3&&!s.done;
    return '<button class="podcard" data-ep="'+esc(e.id)+'"><span class="podart">'+I.wave+'</span><span class="podtxt"><span class="podkick">'+esc(x.title)+'</span><span class="podname">'+esc(e.title)+'</span><span class="podmeta">'+
      (all?'All '+L.length+' heard':e.n+' of '+L.length+' · '+(mid?mmss(e.dur-s.t)+' left':mmss(e.dur)))+'</span>'+(mid?'<span class="podbar"><i style="width:'+pc.toFixed(0)+'%"></i></span>':'')+'</span><span class="podgo">'+I.play+'</span></button>'; }).join('');
  w.querySelectorAll('.podcard').forEach(b=>b.onclick=()=>open(b.dataset.ep,null,true)); }

function ensure(){ if($('pod')) return;
  const d=document.createElement('div'); d.id='pod'; d.setAttribute('role','dialog'); d.setAttribute('aria-label','Podcast player'); d.setAttribute('aria-hidden','true');
  d.innerHTML='<div class="podhead"><button class="rdIcon" id="podClose" aria-label="Minimise the player">'+I.down+'</button><div class="podtitle" id="podTitle"></div><button class="rdIcon" id="podSave" aria-label="Download for offline listening">'+I.save+'</button></div>'+
    '<div class="podbody" id="podBody"><div class="podstage" id="podStage"></div><div class="podscript" id="podScript"></div><div class="podquiz" id="podQuiz"><div class="podqh"><b id="podQT"></b><button id="podQBack">Back to the episode</button></div><div id="podTry"></div><div id="podQs"></div></div><div class="podparts" id="podParts"></div></div>'+
    '<div class="podfoot"><button id="podPartBtn" aria-controls="podParts" aria-expanded="false"></button><input type="range" id="podSeek" min="0" max="1000" value="0" aria-label="Position in the episode"><div class="podtimes"><span id="podNow">0:00</span><span id="podLeft"></span></div>'+
    '<div class="podspeed" id="podSpeed" hidden><div class="podspeedhd"><b>Speed</b><span id="podSpeedV"></span></div><input type="range" id="podSpeedR" min="0.5" max="2" step="0.05" aria-label="Playback speed"><div class="figseg">'+RATES.map(r=>'<button type="button" data-r="'+r+'">'+r+'×</button>').join('')+'</div></div>'+
    '<div class="podctl"><button id="podRate" aria-controls="podSpeed" aria-expanded="false"></button><button id="podBack" aria-label="Back 15 seconds">'+I.back+'<small>15</small></button><button id="podPlay" class="podmain" aria-label="Play">'+I.play+'</button><button id="podFwd" class="fwd" aria-label="Forward 15 seconds">'+I.back+'<small>15</small></button><button id="podAsk" aria-label="Go to the questions">Recall</button></div></div>';
  document.body.appendChild(d);
  const m=document.createElement('div'); m.id='podMini'; m.innerHTML='<button id="podMiniOpen"><span class="podart">'+I.wave+'</span><span id="podMiniT"></span></button><button id="podMiniPlay" aria-label="Play">'+I.play+'</button><button id="podMiniX" aria-label="Stop and close">✕</button>'; document.body.appendChild(m);
  au=new Audio(); au.preload='metadata';
  au.addEventListener('timeupdate',tick); au.addEventListener('play',()=>{ sync(); $('podMiniT').textContent=ep.title; if(ep&&$('podBody').classList.contains('asking')) view(''); }); au.addEventListener('pause',()=>{ sync(); keep(true); }); au.addEventListener('ended',()=>{ st(ep.id).done=true; st(ep.id).t=0; persistAll(); sync(); ended(); });
  au.addEventListener('error',()=>{ if(au.getAttribute('src')) toast(navigator.onLine===false?'You are offline. Download an episode first to hear it here.':'This episode could not be played'); });
  $('podClose').onclick=close; $('podPlay').onclick=$('podMiniPlay').onclick=toggle; $('podMiniOpen').onclick=show; $('podMiniX').onclick=()=>{ au.pause(); m.classList.remove('on'); };
  $('podBack').onclick=()=>seek(au.currentTime-15); $('podFwd').onclick=()=>seek(au.currentTime+15); $('podAsk').onclick=()=>ask(); $('podSave').onclick=download;
  $('podPartBtn').onclick=()=>view($('podBody').classList.contains('listing')?'':'listing');
  $('podRate').onclick=()=>{ const s=$('podSpeed'); s.hidden=!s.hidden; $('podRate').setAttribute('aria-expanded',!s.hidden); };
  $('podSpeedR').oninput=()=>rate(+$('podSpeedR').value); $('podSpeedR').onchange=()=>persistAll();
  $('podSpeed').querySelectorAll('[data-r]').forEach(b=>b.onclick=()=>{ rate(+b.dataset.r); persistAll(); });
  const sk=$('podSeek'); sk.oninput=()=>{ dragging=true; $('podNow').textContent=mmss(sk.value/1000*ep.dur); }; sk.onchange=()=>{ dragging=false; seek(sk.value/1000*ep.dur); };
}
function open(id,at,start,quiet){ const e=eps.find(x=>x.id===id); if(!e) return; ensure();
  if(ep!==e){ if(ep) keep(true); ep=e; cur=-1; card=null; quiz=null; $('podTry').innerHTML=$('podQs').innerHTML=''; $('podTitle').textContent=show1(e); want=null; au.src=url(e); rate(settings.podRate||1);
    $('podScript').innerHTML='<p class="podnote">The voices are computer-generated.</p>'+e.turns.map((t,i)=>'<button class="podline '+(t.s==='Maya'?'m':'o')+'" data-i="'+i+'"><b>'+esc(t.s)+'</b>'+esc(t.t)+'</button>').join('');
    $('podScript').querySelectorAll('.podline').forEach(b=>b.onclick=()=>{ seek(e.turns[+b.dataset.i].at); play(); });
    $('podPartBtn').innerHTML='<span>'+e.n+' of '+sibs(e).length+'</span><b>'+esc(e.title)+'</b>'+I.down; $('podMiniT').textContent=e.title;
    media(); saved(); if(at==null) at=st(id).t||0; }
  view(''); if(at!=null) seek(at); if(!quiet) show(); if(start) play(); }
function show(){ const d=$('pod'); d.classList.add('show'); d.setAttribute('aria-hidden','false'); document.body.classList.add('podopen'); $('podMini').classList.remove('on'); tick(); follow(); }
function close(){ const d=$('pod'); d.classList.remove('show'); d.setAttribute('aria-hidden','true'); document.body.classList.remove('podopen'); $('podMini').classList.toggle('on',au.currentTime>0&&!au.ended); keep(true); renderHome(); }
// any speed from 0.5 to 2, kept for the next episode; the voices keep their pitch
function rate(r){ r=Math.round(Math.max(.5,Math.min(2,r))*100)/100; settings.podRate=r; au.preservesPitch=au.webkitPreservesPitch=true; au.defaultPlaybackRate=au.playbackRate=r;
  $('podRate').innerHTML='<span>'+r+'×</span><i>Speed</i>'; $('podRate').setAttribute('aria-label','Playback speed, '+r+' times'); $('podSpeedV').textContent=r+'×'; $('podSpeedR').value=r;
  $('podSpeed').querySelectorAll('[data-r]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.r===r)); }
function play(){ const p=au.play(); if(p&&p.catch) p.catch(()=>{}); }
function toggle(){ playing()?au.pause():play(); }
let want=null;
function view(v){ const b=$('podBody'); b.classList.toggle('asking',v==='asking'); b.classList.toggle('listing',v==='listing'); $('podPartBtn').setAttribute('aria-expanded',v==='listing'); if(v==='listing') drawList(); else if(!v) follow(); }
function drawList(){ const L=sibs(ep);
  $('podParts').innerHTML='<div class="podqh"><b>Episodes</b><button id="podPartsX">Back</button></div><div class="podplist">'+L.map(e=>{ const h=st(e.id).done, on=e===ep; return '<button class="podpart'+(on?' on':'')+'" data-e="'+esc(e.id)+'"'+(on?' aria-current="true"':'')+'><span class="podpn">'+(h?'✓':e.n)+'</span><span class="podpt">'+esc(e.title)+(h?'<span class="podsr"> (heard)</span>':'')+'</span><span class="podpd">'+mmss(e.dur)+'</span></button>'; }).join('')+'</div>'+
    '<button class="btn tinted wide" id="podAll">Save all '+L.length+' for offline</button>';
  $('podPartsX').onclick=()=>view(''); $('podAll').onclick=()=>saveAll(L);
  $('podParts').querySelectorAll('.podpart').forEach(b=>b.onclick=()=>open(b.dataset.e,null,true)); }
// an exercise needs eyes: with the screen locked the next episode starts by itself
function ended(){ const n=after(ep); if(n&&document.visibilityState!=='visible') open(n.id,0,true,true); else ask(); }
function seek(t){ t=Math.max(0,Math.min(ep.dur-.2,t)); want=t; if(au.readyState>=1){ au.currentTime=t; want=null; } else au.addEventListener('loadedmetadata',()=>{ if(want!=null){ au.currentTime=want; want=null; tick(); } },{once:true}); tick(); }
function sync(){ const p=playing(); ['podPlay','podMiniPlay'].forEach(i=>{ $(i).innerHTML=p?I.pause:I.play; $(i).setAttribute('aria-label',p?'Pause':'Play'); }); if('mediaSession' in navigator) navigator.mediaSession.playbackState=p?'playing':'paused'; }
function keep(now){ if(!ep||au.ended) return; const n=Date.now(); if(!now&&n-saveT<10000) return; saveT=n; st(ep.id).t=Math.round(want!=null?want:au.currentTime); persistAll(); }
function tick(){ if(!ep) return; const t=want!=null?want:au.currentTime;
  if(!dragging){ $('podSeek').value=t/ep.dur*1000; $('podSeek').style.setProperty('--p',(t/ep.dur*100)+'%'); $('podNow').textContent=mmss(t); } $('podLeft').textContent='−'+mmss(ep.dur-t); $('podSeek').setAttribute('aria-valuetext',mmss(t)+' of '+mmss(ep.dur));
  let i=0; while(i+1<ep.turns.length&&ep.turns[i+1].at<=t+.05) i++;
  if(i!==cur){ cur=i; const L=$('podScript').querySelectorAll('.podline'); L.forEach((x,j)=>x.classList.toggle('on',j===i));
    if(ep.turns[i].card!==card) stage(ep.turns[i].card);
    if($('pod').classList.contains('show')) follow(true); }
  if(playing()) keep(); }
function follow(smooth){ const box=$('podScript'), el=box.querySelectorAll('.podline')[cur]; if(el) box.scrollTo({top:el.offsetTop-box.clientHeight*.25,behavior:smooth&&!matchMedia('(prefers-reduced-motion: reduce)').matches?'smooth':'auto'}); }
function stage(id){ card=id; const c=byId[id]; if(!c){ $('podStage').innerHTML=''; return; } const f=fieldById[c.field]||{};
  $('podStage').style.setProperty('--fc','var(--accent)');
  const m=(c.media||[]).filter(x=>x.type==='plot').slice(0,1);
  $('podStage').innerHTML='<div class="podcardhd"><span class="rdField" style="--fc:'+('var(--accent)')+'">'+esc(f.icon||'')+' '+esc(f.label||'')+'</span><button class="podlink" id="podOpen">Open card ›</button></div><div class="podct">'+esc(c.title)+'</div>'+mediaHtml({media:m});
  renderViz($('podStage')); $('podOpen').onclick=()=>{ close(); openReader(id); }; }
function media(){ if(!('mediaSession' in navigator)) return; try{
  navigator.mediaSession.metadata=new MediaMetadata({title:ep.title,artist:'Clue · '+show1(ep),album:show1(ep),artwork:[512,1024].map(n=>({src:new URL('icon-square-'+n+'.png',document.baseURI).href,sizes:n+'x'+n,type:'image/png'}))});
  [['play',play],['pause',()=>au.pause()],['seekbackward',()=>seek(au.currentTime-15)],['seekforward',()=>seek(au.currentTime+15)]].forEach(a=>navigator.mediaSession.setActionHandler(a[0],a[1])); }catch(_){} }

// after an episode: its exercise, a question on each of its cards, and the way on
function ask(){ au.pause(); if(!quiz) quiz=ep.cards.map(id=>({id,qz:feedMcQuiz(byId[id]||{}),ans:null})).filter(x=>x.qz);
  $('podQT').textContent=ep.try?'Your turn':'What stuck?'; exercise(ep.try,ep.card); drawQuiz(); view('asking'); $('podQuiz').scrollTop=0; if(!$('pod').classList.contains('show')) $('podMiniT').textContent='Your turn: '+ep.title; }
const met=(g,d)=>Object.keys(g).every(k=>{ const w=g[k], v=d[k]; return w&&typeof w==='object'?(w.min==null||v>=w.min)&&(w.max==null||v<=w.max)&&(w.above==null||v>w.above):v===w; });
function exercise(x,card){ const w=$('podTry'); w.innerHTML=''; if(!x) return; if(x.match) return matching(w,x);
  const fig=((byId[card]||{}).media||[]).filter(m=>m.type==='plot').slice(0,1); if(!fig.length) return;
  w.innerHTML='<div class="podtry"><p class="podtask">'+esc(x.task)+'</p>'+mediaHtml({media:fig})+'<div class="podok" role="status"></div><button class="podhint">Show me how</button></div>'; renderViz(w);
  const ok=w.querySelector('.podok'), hint=w.querySelector('.podhint');
  hint.onclick=()=>{ ok.textContent=x.hint; hint.remove(); };
  w.querySelector('.podtry').addEventListener('figstate',e=>{ if(!w.dataset.done&&met(x.goal,e.detail)){ w.dataset.done=1; ok.innerHTML='<b>Done.</b> '+esc(x.done); hint.remove(); ok.scrollIntoView({block:'nearest',behavior:'smooth'}); } }); delete w.dataset.done; }
function matching(w,x){ const names=sibs(ep).filter(p=>p.card); let i=0, first=0, tried=false;
  const draw=()=>{ const m=x.match[i]; tried=false;
    w.innerHTML='<div class="podtry"><p class="podtask">'+esc(x.task)+'</p><p class="podscene">'+esc(m.scene)+'</p><div class="podmatch">'+names.map(p=>'<button class="quizopt" data-c="'+p.card+'">'+esc(p.title)+'</button>').join('')+'</div><div class="podok" role="status"></div></div>';
    const ok=w.querySelector('.podok');
    w.querySelectorAll('.quizopt').forEach(b=>b.onclick=()=>{ if(b.dataset.c!==m.card){ tried=true; b.classList.add('wrong'); b.disabled=true; ok.textContent='Try another one.'; return; }
      if(!tried) first++; b.classList.add('correct'); w.querySelectorAll('.quizopt').forEach(o=>{ o.disabled=true; if(o!==b) o.classList.add('muted'); }); ok.textContent=m.why; i++;
      if(i<x.match.length){ const n=document.createElement('button'); n.className='btn tinted wide sm podmore'; n.textContent='Next scene'; n.onclick=draw; w.firstChild.appendChild(n); }
      else ok.innerHTML=esc(m.why)+'<br><b>'+first+' of '+x.match.length+' at the first try.</b>'; }); };
  draw(); }
function drawQuiz(){ const w=$('podQs'), n=after(ep), done=quiz.filter(x=>x.ans).length, ok=quiz.filter(x=>x.ans&&x.ans.correct).length;
  w.innerHTML=quiz.map((x,i)=>'<div class="podq" data-i="'+i+'"><div class="fqq">'+esc(x.qz.q)+'</div>'+quizFieldHtml(x.qz,x.ans?{done:true,resp:x.ans.resp,correct:x.ans.correct}:{})+(x.ans?'<button class="fqopen">'+(x.ans.correct?'Added to your web':'Look at the card again')+' · open the card ›</button>':'')+'</div>').join('')+(quiz.length>1&&done===quiz.length?'<p class="podend">'+ok+' of '+done+' recalled.</p>':'')+(n?'<button class="btn wide podnext" id="podNext">Next: '+esc(n.title)+'</button>':'');
  $('podQBack').onclick=()=>view(''); if(n) $('podNext').onclick=()=>open(n.id,0,true);
  w.querySelectorAll('.podq').forEach(el=>{ const x=quiz[+el.dataset.i]; if(x.ans){ el.querySelector('.fqopen').onclick=()=>{ close(); openReader(x.id); }; return; }
    wireQuizField(el,x.qz,(resp,correct)=>{ x.ans={resp,correct}; if(correct) schedule(x.id,2,isNew(x.id)); else if(isLearned(x.id)) schedule(x.id,1,false); touchDay('quiz'); persistAll(); drawQuiz(); }); }); }

// offline copy: a separate cache that survives app updates; sw.js answers range requests from it
async function has(e){ try{ return !!(await (await caches.open(AUDIO_CACHE)).match(url(e))); }catch(_){ return false; } }
async function saved(){ const e=ep, y=await has(e); if(e===ep){ $('podSave').classList.toggle('on',y); $('podSave').setAttribute('aria-label',y?'Remove the offline copy':'Download for offline listening'); } }
async function store(e){ const c=await caches.open(AUDIO_CACHE), r=await fetch(url(e)); if(r.status!==200) throw 0; for(const k of await c.keys()) if(new URL(k.url).pathname.endsWith('/'+e.audio)) await c.delete(k); await c.put(url(e),r); }
const FAIL='The download did not work. Try again when you are online.';
async function download(){ const b=$('podSave'), e=ep; if(b.disabled) return; b.disabled=true;
  try{ if(await has(e)){ await (await caches.open(AUDIO_CACHE)).delete(url(e)); toast('Offline copy removed'); }
    else { toast('Downloading '+(e.bytes/1e6).toFixed(1)+' MB…'); await store(e); toast('Saved for offline listening'); } }
  catch(_){ toast(FAIL); } b.disabled=false; saved(); }
async function saveAll(L){ const b=$('podAll'), say=t=>{ if(b.isConnected) b.textContent=t; }; b.disabled=true;
  try{ for(const e of L){ say('Saving '+e.n+' of '+L.length+'…'); if(!await has(e)) await store(e); } say('Saved for offline'); }
  catch(_){ toast(FAIL); say('Save all '+L.length+' for offline'); b.disabled=false; } saved(); }
function chip(id){ const e=eps.find(x=>x.card===id); return e?'<button class="podchip" data-ep="'+esc(e.id)+'">'+I.wave+'<span>Hear it explained</span></button>':''; }
return { load, renderHome, open, chip, get audio(){ return au; }, _try(x,card,id){ open(id||eps[0].id); exercise(x,card); $('podQs').innerHTML=''; view('asking'); } };   // _try: used by the tests
})();
