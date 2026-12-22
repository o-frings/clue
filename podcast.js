/* podcast.js — the in-app player for podcast/index.json: audio, the card on screen, a transcript that follows
 * along, and recall questions at the end. Uses app.js globals (byId, settings, schedule, buildViz, …).
 * Listening never marks a card as learned; only a correct answer does. */
const POD=(function(){
"use strict";
let eps=[], ep=null, au=null, cur=-1, card=null, saveT=0, quiz=null, dragging=false;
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
      (s.done?'Heard · ':'')+(pc>2&&!s.done?mmss(left)+' left':mmss(e.dur))+' · '+e.cards.length+' cards</span>'+(pc>2&&!s.done?'<span class="podbar"><i style="width:'+pc.toFixed(0)+'%"></i></span>':'')+'</span><span class="podgo">'+I.play+'</span></button>'; }).join('');
  w.querySelectorAll('.podcard').forEach(b=>b.onclick=()=>open(b.dataset.ep,null,true)); }

function ensure(){ if($('pod')) return;
  const d=document.createElement('div'); d.id='pod'; d.setAttribute('role','dialog'); d.setAttribute('aria-label','Podcast player'); d.setAttribute('aria-hidden','true');
  d.innerHTML='<div class="podhead"><button class="rdIcon" id="podClose" aria-label="Minimise the player">'+I.down+'</button><div class="podtitle" id="podTitle"></div><button class="rdIcon" id="podSave" aria-label="Download for offline listening">'+I.save+'</button></div>'+
    '<div class="podbody" id="podBody"><div class="podstage" id="podStage"></div><div class="podscript" id="podScript"></div><div class="podquiz" id="podQuiz"></div></div>'+
    '<div class="podfoot"><input type="range" id="podSeek" min="0" max="1000" value="0" aria-label="Position in the episode"><div class="podtimes"><span id="podNow">0:00</span><span id="podLeft"></span></div>'+
    '<div class="podspeed" id="podSpeed" hidden><div class="podspeedhd"><b>Speed</b><span id="podSpeedV"></span></div><input type="range" id="podSpeedR" min="0.5" max="2" step="0.05" aria-label="Playback speed"><div class="figseg">'+RATES.map(r=>'<button type="button" data-r="'+r+'">'+r+'×</button>').join('')+'</div></div>'+
    '<div class="podctl"><button id="podRate" aria-controls="podSpeed" aria-expanded="false"></button><button id="podBack" aria-label="Back 15 seconds">'+I.back+'<small>15</small></button><button id="podPlay" class="podmain" aria-label="Play">'+I.play+'</button><button id="podFwd" class="fwd" aria-label="Forward 15 seconds">'+I.back+'<small>15</small></button><button id="podAsk" aria-label="Go to the questions">Recall</button></div></div>';
  document.body.appendChild(d);
  const m=document.createElement('div'); m.id='podMini'; m.innerHTML='<button id="podMiniOpen"><span class="podart">'+I.wave+'</span><span id="podMiniT"></span></button><button id="podMiniPlay" aria-label="Play">'+I.play+'</button><button id="podMiniX" aria-label="Stop and close">✕</button>'; document.body.appendChild(m);
  au=new Audio(); au.preload='metadata';
  au.addEventListener('timeupdate',tick); au.addEventListener('play',sync); au.addEventListener('pause',()=>{ sync(); keep(true); }); au.addEventListener('ended',()=>{ st(ep.id).done=true; st(ep.id).t=0; persistAll(); sync(); ask(); });
  au.addEventListener('error',()=>{ if(au.getAttribute('src')) toast(navigator.onLine===false?'You are offline. Download an episode first to hear it here.':'This episode could not be played'); });
  $('podClose').onclick=close; $('podPlay').onclick=$('podMiniPlay').onclick=toggle; $('podMiniOpen').onclick=show; $('podMiniX').onclick=()=>{ au.pause(); m.classList.remove('on'); };
  $('podBack').onclick=()=>seek(au.currentTime-15); $('podFwd').onclick=()=>seek(au.currentTime+15); $('podAsk').onclick=ask; $('podSave').onclick=download;
  $('podRate').onclick=()=>{ const s=$('podSpeed'); s.hidden=!s.hidden; $('podRate').setAttribute('aria-expanded',!s.hidden); };
  $('podSpeedR').oninput=()=>rate(+$('podSpeedR').value); $('podSpeedR').onchange=()=>persistAll();
  $('podSpeed').querySelectorAll('[data-r]').forEach(b=>b.onclick=()=>{ rate(+b.dataset.r); persistAll(); });
  const sk=$('podSeek'); sk.oninput=()=>{ dragging=true; $('podNow').textContent=mmss(sk.value/1000*ep.dur); }; sk.onchange=()=>{ dragging=false; seek(sk.value/1000*ep.dur); };
}
function open(id,at,start){ const e=eps.find(x=>x.id===id); if(!e) return; ensure();
  if(ep!==e){ ep=e; cur=-1; card=null; quiz=null; $('podQuiz').innerHTML=''; $('podTitle').textContent=e.title; au.src=url(e); rate(settings.podRate||1);
    $('podScript').innerHTML=e.turns.map((t,i)=>'<button class="podline '+(t.s==='Maya'?'m':'o')+'" data-i="'+i+'"><b>'+esc(t.s)+'</b>'+esc(t.t)+'</button>').join('')+(e.sample?'<p class="podend">The sample ends here.</p>':'');
    $('podScript').querySelectorAll('.podline').forEach(b=>b.onclick=()=>{ seek(e.turns[+b.dataset.i].at); play(); });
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
function seek(t){ t=Math.max(0,Math.min(ep.dur-.2,t)); want=t; if(au.readyState>=1){ au.currentTime=t; want=null; } else au.addEventListener('loadedmetadata',()=>{ if(want!=null){ au.currentTime=want; want=null; tick(); } },{once:true}); tick(); }
function sync(){ const p=playing(); ['podPlay','podMiniPlay'].forEach(i=>{ $(i).innerHTML=p?I.pause:I.play; $(i).setAttribute('aria-label',p?'Pause':'Play'); }); if('mediaSession' in navigator) navigator.mediaSession.playbackState=p?'playing':'paused'; }
function keep(now){ if(!ep||au.ended) return; const n=Date.now(); if(!now&&n-saveT<10000) return; saveT=n; st(ep.id).t=Math.round(au.currentTime); persistAll(); }
function tick(){ if(!ep) return; const t=want!=null?want:au.currentTime;
  if(!dragging){ $('podSeek').value=t/ep.dur*1000; $('podSeek').style.setProperty('--p',(t/ep.dur*100)+'%'); $('podNow').textContent=mmss(t); } $('podLeft').textContent='−'+mmss(ep.dur-t); $('podSeek').setAttribute('aria-valuetext',mmss(t)+' of '+mmss(ep.dur));
  let i=0; while(i+1<ep.turns.length&&ep.turns[i+1].at<=t+.05) i++;
  if(i!==cur){ cur=i; const L=$('podScript').querySelectorAll('.podline'); L.forEach((x,j)=>x.classList.toggle('on',j===i));
    if(ep.turns[i].card!==card) stage(ep.turns[i].card);
    if($('pod').classList.contains('show')) follow(true); }
  if(playing()) keep(); }
function follow(smooth){ const box=$('podScript'), el=box.querySelectorAll('.podline')[cur]; if(el) box.scrollTo({top:el.offsetTop-box.clientHeight*.25,behavior:smooth&&!matchMedia('(prefers-reduced-motion: reduce)').matches?'smooth':'auto'}); }
function stage(id){ card=id; const c=byId[id]; if(!c){ $('podStage').innerHTML=''; return; } const f=fieldById[c.field]||{};
  $('podStage').style.setProperty('--fc',f.color||'#888');
  const m=(c.media||[]).filter(x=>x.type==='plot').slice(0,1);
  $('podStage').innerHTML='<div class="podcardhd"><span class="rdField" style="--fc:'+(f.color||'#888')+'">'+esc(f.icon||'')+' '+esc(f.label||'')+'</span><button class="podlink" id="podOpen">Open card ›</button></div><div class="podct">'+esc(c.title)+'</div>'+mediaHtml({media:m});
  renderViz($('podStage')); $('podOpen').onclick=()=>{ close(); openReader(id); }; }
function media(){ if(!('mediaSession' in navigator)) return; try{ navigator.mediaSession.metadata=new MediaMetadata({title:ep.title,artist:'Clue',album:'Clue podcast',artwork:[{src:'icon-1024.png',sizes:'1024x1024',type:'image/png'}]});
  [['play',play],['pause',()=>au.pause()],['seekbackward',()=>seek(au.currentTime-15)],['seekforward',()=>seek(au.currentTime+15)]].forEach(a=>navigator.mediaSession.setActionHandler(a[0],a[1])); }catch(_){} }

// one multiple-choice question per card heard
function ask(){ au.pause(); if(!quiz){ quiz=ep.cards.map(id=>({id,qz:feedMcQuiz(byId[id]||{}),ans:null})).filter(x=>x.qz); } drawQuiz(); $('podBody').classList.add('asking'); $('podQuiz').scrollTop=0; }
function drawQuiz(){ const w=$('podQuiz'), done=quiz.filter(x=>x.ans).length, ok=quiz.filter(x=>x.ans&&x.ans.correct).length;
  w.innerHTML='<div class="podqh"><b>What stuck?</b><button id="podQBack">Back to the episode</button></div>'+quiz.map((x,i)=>'<div class="podq" data-i="'+i+'"><div class="rdLabel">'+esc(byId[x.id].title)+'</div><div class="fqq">'+esc(x.qz.q)+'</div>'+quizFieldHtml(x.qz,x.ans?{done:true,resp:x.ans.resp,correct:x.ans.correct}:{})+(x.ans?'<button class="fqopen">'+(x.ans.correct?'Added to your web':'Look at the card again')+' · open the card ›</button>':'')+'</div>').join('')+(done===quiz.length?'<p class="podend">'+ok+' of '+done+' recalled.</p>':'');
  $('podQBack').onclick=()=>$('podBody').classList.remove('asking');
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
return { load, renderHome, open, chip, get audio(){ return au; } };
})();
