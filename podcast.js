/* podcast.js — the in-app player for podcast/index.json: audio, the card on screen, a transcript that follows
 * along, and recall questions at the end. Uses app.js globals (byId, settings, schedule, buildViz, …).
 * Episodes are split into parts (index.json `parts`): the listener can start at any part, or stop after each one.
 * Listening never marks a card as learned; only a correct answer does. */
const POD=(function(){
"use strict";
let eps=[], ep=null, au=null, cur=-1, card=null, saveT=0, quiz=null, dragging=false, part=-1, lastT=0, stopT=0;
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

async function load(){ try{ const r=await fetch('podcast/index.json'); if(!r.ok) return; eps=(await r.json()).episodes||[]; renderHome(); }catch(_){} }
function renderHome(){ const w=$('podHome'); if(!w) return; const show=eps.length&&feedFilter==='all'&&feedStatus==='all'; w.innerHTML='';
  if(!show) return;
  w.innerHTML=eps.map(e=>{ const s=st(e.id), left=e.dur-(s.t||0), pc=Math.min(100,(s.t||0)/e.dur*100);
    return '<button class="podcard" data-ep="'+esc(e.id)+'"><span class="podart">'+I.wave+'</span><span class="podtxt"><span class="podkick">Listen'+(e.sample?' · sample':'')+'</span><span class="podname">'+esc(e.title)+'</span><span class="podmeta">'+
      (s.done?'Heard · ':'')+(pc>2&&!s.done?mmss(left)+' left':mmss(e.dur))+' · '+(e.parts?e.parts.length+' parts':e.cards.length+' cards')+'</span>'+(pc>2&&!s.done?'<span class="podbar"><i style="width:'+pc.toFixed(0)+'%"></i></span>':'')+'</span><span class="podgo">'+I.play+'</span></button>'; }).join('');
  w.querySelectorAll('.podcard').forEach(b=>b.onclick=()=>open(b.dataset.ep,null,true)); }

function ensure(){ if($('pod')) return;
  const d=document.createElement('div'); d.id='pod'; d.setAttribute('role','dialog'); d.setAttribute('aria-label','Podcast player'); d.setAttribute('aria-hidden','true');
  d.innerHTML='<div class="podhead"><button class="rdIcon" id="podClose" aria-label="Minimise the player">'+I.down+'</button><div class="podtitle" id="podTitle"></div><button class="rdIcon" id="podSave" aria-label="Download for offline listening">'+I.save+'</button></div>'+
    '<div class="podbody" id="podBody"><div class="podstage" id="podStage"></div><div class="podscript" id="podScript"></div><div class="podquiz" id="podQuiz"><div class="podqh"><b id="podQT"></b><button id="podQBack">Back to the episode</button></div><div id="podTry"></div><div id="podQs"></div></div><div class="podparts" id="podParts"></div></div>'+
    '<div class="podfoot"><button id="podPartBtn" aria-controls="podParts" aria-expanded="false" hidden></button><div class="podseekw"><input type="range" id="podSeek" min="0" max="1000" value="0" aria-label="Position in the episode"><span id="podMarks" aria-hidden="true"></span></div><div class="podtimes"><span id="podNow">0:00</span><span id="podLeft"></span></div>'+
    '<div class="podspeed" id="podSpeed" hidden><div class="podspeedhd"><b>Speed</b><span id="podSpeedV"></span></div><input type="range" id="podSpeedR" min="0.5" max="2" step="0.05" aria-label="Playback speed"><div class="figseg">'+RATES.map(r=>'<button type="button" data-r="'+r+'">'+r+'×</button>').join('')+'</div></div>'+
    '<div class="podctl"><button id="podRate" aria-controls="podSpeed" aria-expanded="false"></button><button id="podBack" aria-label="Back 15 seconds">'+I.back+'<small>15</small></button><button id="podPlay" class="podmain" aria-label="Play">'+I.play+'</button><button id="podFwd" class="fwd" aria-label="Forward 15 seconds">'+I.back+'<small>15</small></button><button id="podAsk" aria-label="Go to the questions">Recall</button></div></div>';
  document.body.appendChild(d);
  const m=document.createElement('div'); m.id='podMini'; m.innerHTML='<button id="podMiniOpen"><span class="podart">'+I.wave+'</span><span id="podMiniT"></span></button><button id="podMiniPlay" aria-label="Play">'+I.play+'</button><button id="podMiniX" aria-label="Stop and close">✕</button>'; document.body.appendChild(m);
  au=new Audio(); au.preload='metadata';
  au.addEventListener('timeupdate',tick); au.addEventListener('play',()=>{ sync(); if(ep&&$('podBody').classList.contains('asking')) view(''); }); au.addEventListener('pause',()=>{ sync(); keep(true); }); au.addEventListener('ended',()=>{ if(ep.parts) heard(ep.parts.length-1); st(ep.id).done=true; st(ep.id).t=0; persistAll(); sync(); ask('end'); });
  au.addEventListener('error',()=>{ if(au.getAttribute('src')) toast(navigator.onLine===false?'You are offline. Download an episode first to hear it here.':'This episode could not be played'); });
  $('podClose').onclick=close; $('podPlay').onclick=$('podMiniPlay').onclick=toggle; $('podMiniOpen').onclick=show; $('podMiniX').onclick=()=>{ au.pause(); m.classList.remove('on'); };
  $('podBack').onclick=()=>seek(au.currentTime-15); $('podFwd').onclick=()=>seek(au.currentTime+15); $('podAsk').onclick=()=>ask(); $('podSave').onclick=download;
  $('podPartBtn').onclick=()=>view($('podBody').classList.contains('listing')?'':'listing');
  $('podRate').onclick=()=>{ const s=$('podSpeed'); s.hidden=!s.hidden; $('podRate').setAttribute('aria-expanded',!s.hidden); };
  $('podSpeedR').oninput=()=>rate(+$('podSpeedR').value); $('podSpeedR').onchange=()=>persistAll();
  $('podSpeed').querySelectorAll('[data-r]').forEach(b=>b.onclick=()=>{ rate(+b.dataset.r); persistAll(); });
  const sk=$('podSeek'); sk.oninput=()=>{ dragging=true; $('podNow').textContent=mmss(sk.value/1000*ep.dur); }; sk.onchange=()=>{ dragging=false; seek(sk.value/1000*ep.dur); };
}
function open(id,at,start){ const e=eps.find(x=>x.id===id); if(!e) return; ensure();
  if(ep!==e){ ep=e; cur=-1; card=null; quiz=null; part=-1; clearTimeout(stopT); view(''); $('podTry').innerHTML=$('podQs').innerHTML=''; $('podTitle').textContent=e.title; au.src=url(e); rate(settings.podRate||1);
    $('podScript').innerHTML=e.turns.map((t,i)=>'<button class="podline '+(t.s==='Maya'?'m':'o')+'" data-i="'+i+'"><b>'+esc(t.s)+'</b>'+esc(t.t)+'</button>').join('')+(e.sample?'<p class="podend">The sample ends here.</p>':'');
    $('podScript').querySelectorAll('.podline').forEach(b=>b.onclick=()=>{ seek(e.turns[+b.dataset.i].at); play(); });
    $('podPartBtn').hidden=!e.parts; $('podMarks').innerHTML=(e.parts||[]).slice(1).map((p,i)=>'<i style="left:calc(8px + (100% - 16px)*'+(from(i+1)/e.dur).toFixed(4)+')"></i>').join('');
    media(); saved(); if(at==null) at=st(id).t||0; }
  if(at!=null) seek(at); show(); if(start) play(); }
function show(){ const d=$('pod'); d.classList.add('show'); d.setAttribute('aria-hidden','false'); document.body.classList.add('podopen'); $('podMini').classList.remove('on'); tick(); follow(); }
function close(){ const d=$('pod'); d.classList.remove('show'); d.setAttribute('aria-hidden','true'); document.body.classList.remove('podopen'); $('podMiniT').textContent=ep.title; $('podMini').classList.toggle('on',au.currentTime>0&&!au.ended); keep(true); renderHome(); }
// any speed from 0.5 to 2, kept for the next episode; the voices keep their pitch
function rate(r){ r=Math.round(Math.max(.5,Math.min(2,r))*100)/100; settings.podRate=r; au.preservesPitch=au.webkitPreservesPitch=true; au.defaultPlaybackRate=au.playbackRate=r;
  $('podRate').innerHTML='<span>'+r+'×</span><i>Speed</i>'; $('podRate').setAttribute('aria-label','Playback speed, '+r+' times'); $('podSpeedV').textContent=r+'×'; $('podSpeedR').value=r;
  $('podSpeed').querySelectorAll('[data-r]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.r===r)); }
function play(){ const p=au.play(); if(p&&p.catch) p.catch(()=>{}); }
function toggle(){ playing()?au.pause():play(); }
let want=null;
// parts: where one starts and ends, which have been heard to the end, and the optional stop after each
const from=i=>ep.turns[ep.parts[i].i].at, to=i=>i+1<ep.parts.length?from(i+1):ep.dur;
function heard(i){ const s=st(ep.id); s.h=s.h||[]; if(!s.h.includes(i)){ s.h.push(i); persistAll(); } }
function view(v){ const b=$('podBody'); b.classList.toggle('asking',v==='asking'); b.classList.toggle('listing',v==='listing'); $('podPartBtn').setAttribute('aria-expanded',v==='listing'); if(v==='listing') drawParts(); else if(!v) follow(); }
function drawParts(){ const h=st(ep.id).h||[];
  $('podParts').innerHTML='<div class="podqh"><b>Parts</b><button id="podPartsX">Back to the episode</button></div><div class="podplist">'+ep.parts.map((p,i)=>'<button class="podpart'+(i===part?' on':'')+'" data-p="'+i+'"'+(i===part?' aria-current="true"':'')+'><span class="podpn">'+(h.includes(i)?'✓':i+1)+'</span><span class="podpt">'+esc(p.title)+(h.includes(i)?'<span class="podsr"> (heard)</span>':'')+'</span><span class="podpd">'+mmss(to(i)-from(i))+'</span></button>').join('')+'</div>'+
    '<button class="figtoggle" id="podStop" aria-pressed="'+(settings.podStop!==false)+'">Pause for an exercise after each part</button><p class="podnote">With the screen locked, the episode plays on.</p>';
  $('podPartsX').onclick=()=>view('');
  $('podStop').onclick=()=>{ settings.podStop=settings.podStop===false; $('podStop').setAttribute('aria-pressed',settings.podStop); persistAll(); arm(); };
  $('podParts').querySelectorAll('.podpart').forEach(b=>b.onclick=()=>{ view(''); seek(from(+b.dataset.p)); play(); }); }
// timeupdate comes about four times a second, so the last stretch of a part gets its own timer
// an exercise needs eyes: with the screen locked the episode plays on
const stops=()=>settings.podStop!==false&&document.visibilityState==='visible';
function arm(){ clearTimeout(stopT); if(!stops()||!ep||!ep.parts||!playing()||part<0||part>=ep.parts.length-1) return;
  const left=to(part)-au.currentTime; if(left<=1.2){ const i=part; stopT=setTimeout(()=>{ if(stops()&&playing()&&i===part&&to(i)-au.currentTime<.3) endPart(i); else arm(); },Math.max(0,(left-.12)*1000/au.playbackRate)); } }
function endPart(i){ au.pause(); heard(i); seek(to(i)); keep(true); ask(i); }
function seek(t){ t=Math.max(0,Math.min(ep.dur-.2,t)); want=t; if(au.readyState>=1){ au.currentTime=t; want=null; } else au.addEventListener('loadedmetadata',()=>{ if(want!=null){ au.currentTime=want; want=null; tick(); } },{once:true}); tick(); }
function sync(){ const p=playing(); ['podPlay','podMiniPlay'].forEach(i=>{ $(i).innerHTML=p?I.pause:I.play; $(i).setAttribute('aria-label',p?'Pause':'Play'); }); if('mediaSession' in navigator) navigator.mediaSession.playbackState=p?'playing':'paused'; }
function keep(now){ if(!ep||au.ended) return; const n=Date.now(); if(!now&&n-saveT<10000) return; saveT=n; st(ep.id).t=Math.round(au.currentTime); persistAll(); }
function tick(){ if(!ep) return; const t=want!=null?want:au.currentTime;
  if(ep.parts){ let k=0; while(k+1<ep.parts.length&&from(k+1)<=t+.05) k++;
    if(k!==part){ const p=part, ran=playing()&&k===p+1&&t-lastT<2&&t>=lastT; part=k; $('podPartBtn').innerHTML='<span>Part '+(k+1)+' of '+ep.parts.length+'</span><b>'+esc(ep.parts[k].title)+'</b>'+I.down; media(); if($('podBody').classList.contains('listing')) drawParts();
      if(ran){ heard(p); if(stops()){ lastT=t; endPart(p); return; } } }
    $('podMarks').querySelectorAll('i').forEach((m,i)=>m.style.visibility=Math.abs(from(i+1)-t)/ep.dur<.025?'hidden':'');   // no mark on top of the knob
    lastT=t; arm(); }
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
function media(){ if(!('mediaSession' in navigator)) return; try{ const p=ep.parts&&ep.parts[Math.max(0,part)];
  navigator.mediaSession.metadata=new MediaMetadata({title:p?p.title:ep.title,artist:p?'Clue · '+ep.title:'Clue',album:'Clue podcast',artwork:[512,1024].map(n=>({src:new URL('icon-square-'+n+'.png',document.baseURI).href,sizes:n+'x'+n,type:'image/png'}))});
  [['play',play],['pause',()=>au.pause()],['seekbackward',()=>seek(au.currentTime-15)],['seekforward',()=>seek(au.currentTime+15)]].forEach(a=>navigator.mediaSession.setActionHandler(a[0],a[1])); }catch(_){} }

// after a part: its exercise, then one question on its card. At the end: the matching exercise and all questions
let askPart=null;
function ask(i){ au.pause(); askPart=typeof i==='number'&&ep.parts[i].card?i:null; if(!quiz){ quiz=ep.cards.map(id=>({id,qz:feedMcQuiz(byId[id]||{}),ans:null})).filter(x=>x.qz); }
  const p=i==='end'&&ep.parts?ep.parts[ep.parts.length-1]:askPart!=null?ep.parts[askPart]:null; $('podQT').textContent=p&&p.try?'Your turn':'What stuck?';
  exercise(p&&p.try,p&&p.card); drawQuiz(); view('asking'); $('podQuiz').scrollTop=0; if(!$('pod').classList.contains('show')&&askPart!=null) $('podMiniT').textContent='Your turn: '+ep.parts[askPart].title; }
const met=(g,d)=>Object.keys(g).every(k=>{ const w=g[k], v=d[k]; return w&&typeof w==='object'?(w.min==null||v>=w.min)&&(w.max==null||v<=w.max)&&(w.above==null||v>w.above):v===w; });
function exercise(x,card){ const w=$('podTry'); w.innerHTML=''; if(!x) return; if(x.match) return matching(w,x);
  const fig=((byId[card]||{}).media||[]).filter(m=>m.type==='plot').slice(0,1); if(!fig.length) return;
  w.innerHTML='<div class="podtry"><p class="podtask">'+esc(x.task)+'</p>'+mediaHtml({media:fig})+'<div class="podok" role="status"></div><button class="podhint">Show me how</button></div>'; renderViz(w);
  const ok=w.querySelector('.podok'), hint=w.querySelector('.podhint');
  hint.onclick=()=>{ ok.textContent=x.hint; hint.remove(); };
  w.querySelector('.podtry').addEventListener('figstate',e=>{ if(!w.dataset.done&&met(x.goal,e.detail)){ w.dataset.done=1; ok.innerHTML='<b>Done.</b> '+esc(x.done); hint.remove(); ok.scrollIntoView({block:'nearest',behavior:'smooth'}); } }); delete w.dataset.done; }
function matching(w,x){ const names=ep.parts.filter(p=>p.card); let i=0, first=0, tried=false;
  const draw=()=>{ const m=x.match[i]; tried=false;
    w.innerHTML='<div class="podtry"><p class="podtask">'+esc(x.task)+'</p><p class="podscene">'+esc(m.scene)+'</p><div class="podmatch">'+names.map(p=>'<button class="quizopt" data-c="'+p.card+'">'+esc(p.title)+'</button>').join('')+'</div><div class="podok" role="status"></div></div>';
    const ok=w.querySelector('.podok');
    w.querySelectorAll('.quizopt').forEach(b=>b.onclick=()=>{ if(b.dataset.c!==m.card){ tried=true; b.classList.add('wrong'); b.disabled=true; ok.textContent='Try another one.'; return; }
      if(!tried) first++; b.classList.add('correct'); w.querySelectorAll('.quizopt').forEach(o=>{ o.disabled=true; if(o!==b) o.classList.add('muted'); }); ok.textContent=m.why; i++;
      if(i<x.match.length){ const n=document.createElement('button'); n.className='btn tinted wide sm podmore'; n.textContent='Next scene'; n.onclick=draw; w.firstChild.appendChild(n); }
      else ok.innerHTML=esc(m.why)+'<br><b>'+first+' of '+x.match.length+' at the first try.</b>'; }); };
  draw(); }
function drawQuiz(){ const one=askPart!=null, only=one?ep.parts[askPart].card:null, w=$('podQs'), done=quiz.filter(x=>x.ans).length, ok=quiz.filter(x=>x.ans&&x.ans.correct).length;
  w.innerHTML=quiz.map((x,i)=>only&&x.id!==only?'':'<div class="podq" data-i="'+i+'"><div class="fqq">'+esc(x.qz.q)+'</div>'+quizFieldHtml(x.qz,x.ans?{done:true,resp:x.ans.resp,correct:x.ans.correct}:{})+(x.ans?'<button class="fqopen">'+(x.ans.correct?'Added to your web':'Look at the card again')+' · open the card ›</button>':'')+'</div>').join('')+(one?'<button class="btn wide podnext" id="podNext">Play part '+(askPart+2)+'</button>':done===quiz.length?'<p class="podend">'+ok+' of '+done+' recalled.</p>':'');
  $('podQBack').onclick=()=>view(''); if(one) $('podNext').onclick=()=>{ view(''); play(); };
  w.querySelectorAll('.podq').forEach(el=>{ const x=quiz[+el.dataset.i]; if(x.ans){ el.querySelector('.fqopen').onclick=()=>{ close(); openReader(x.id); }; return; }
    wireQuizField(el,x.qz,(resp,correct)=>{ x.ans={resp,correct}; if(correct) schedule(x.id,2,isNew(x.id)); else if(isLearned(x.id)) schedule(x.id,1,false); touchDay('quiz'); persistAll(); drawQuiz(); }); }); }

// offline copy: a separate cache that survives app updates; sw.js answers range requests from it
async function has(){ try{ return !!(await (await caches.open(AUDIO_CACHE)).match(url(ep))); }catch(_){ return false; } }
async function saved(){ const e=ep, y=await has(); if(e===ep){ $('podSave').classList.toggle('on',y); $('podSave').setAttribute('aria-label',y?'Remove the offline copy':'Download for offline listening'); } }
async function download(){ const b=$('podSave'); if(b.disabled) return; b.disabled=true;
  try{ const c=await caches.open(AUDIO_CACHE); if(await has()){ await c.delete(url(ep)); toast('Offline copy removed'); }
    else { toast('Downloading '+(ep.bytes/1e6).toFixed(1)+' MB…'); const r=await fetch(url(ep)); if(r.status!==200) throw 0; for(const k of await c.keys()) if(new URL(k.url).pathname.endsWith('/'+ep.audio)) await c.delete(k); await c.put(url(ep),r); toast('Saved for offline listening'); } }
  catch(_){ toast('The download did not work. Try again when you are online.'); } b.disabled=false; saved(); }
function chip(id){ for(const e of eps){ const t=e.turns.find(x=>x.card===id); if(t) return '<button class="podchip" data-ep="'+esc(e.id)+'" data-at="'+t.at+'">'+I.wave+'<span>Hear it explained</span></button>'; } return ''; }
return { load, renderHome, open, chip, get audio(){ return au; }, _try(x,card,id){ open(id||eps[0].id); exercise(x,card); $('podQs').innerHTML=''; view('asking'); } };   // _try: used by the tests
})();
