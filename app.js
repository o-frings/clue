/* ===========================================================================
   Clue — app engine (vanilla JS, no build step)
   Built on the Yalla blueprint: local-first storage, optional dormant cloud
   sync, an iOS-style swipe-pager UI, and gamification — adapted from "log a
   workout" to "learn a fact". Core loop: Discover → Review (spaced repetition)
   → Quiz. Plus a Library, a Debate mode, and a Me dashboard.
   =========================================================================== */

// ================= tiny helpers =================
const $  = (id) => document.getElementById(id);
const esc = (s) => String(s==null?'':s).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const escRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const truncate = (s,n) => { s=String(s==null?'':s); return s.length>n ? s.slice(0,n-1).trimEnd()+'…' : s; };
const DAY = 86400000;
const clamp = (v,a,b)=> v<a?a:(v>b?b:v);
const BUILD = "v157";   // bumped each deploy; shown in the error banner so we know the running build
// visible on-screen error reporter — surfaces a real, actionable error (auto-dismisses)
let __errBanner=null, __errSeen=new Set(), __errT=null;
function showError(msg){
  try{
    msg=String(msg||'error').slice(0,400);
    if(__errSeen.has(msg)) return; __errSeen.add(msg);
    if(!__errBanner){
      __errBanner=document.createElement('div'); __errBanner.id='errBanner';
      __errBanner.style.cssText='position:fixed;left:8px;right:8px;bottom:84px;z-index:100000;background:#b00020;color:#fff;padding:11px 14px;border-radius:12px;font:13px/1.45 -apple-system,system-ui,sans-serif;box-shadow:0 8px 28px rgba(0,0,0,.35);white-space:pre-wrap;word-break:break-word;';
      __errBanner.addEventListener('click',()=>{ __errBanner.style.display='none'; });
      (document.body||document.documentElement).appendChild(__errBanner);
    }
    __errBanner.style.display='block';
    __errBanner.textContent='⚠︎ Clue '+BUILD+' — '+msg+'\n(tap to dismiss)';
    clearTimeout(__errT); __errT=setTimeout(()=>{ if(__errBanner) __errBanner.style.display='none'; }, 7000);
  }catch(_){}
}
// error boundary: a thrown view must never blank or freeze the whole app — and the error is surfaced
function safe(fn, label){ try{ return fn(); }catch(e){ console.error('[clue] '+(label||'render')+' failed:', e); showError('couldn’t render “'+(label||'?')+'”: '+(e&&e.message||e)); return null; } }
if(typeof window!=='undefined'){
  window.addEventListener('error', e=>{
    // a sanitised cross-origin "Script error." (no location) is unactionable CDN noise — log only
    if(!e.filename || e.message==='Script error.' || !e.message){ console.error('[clue] cross-origin script error (ignored):', e.message||e); return; }
    showError((e.message||'error')+' @ '+String(e.filename).split('/').pop()+':'+e.lineno);
  });
  // async rejections are usually a slow/blocked CDN or the (now paused) cloud sync — log, don't alarm
  window.addEventListener('unhandledrejection', e=>{ console.error('[clue] unhandled rejection (ignored):', (e&&e.reason)||e); });
}
function hashStr(s){ let h=2166136261; s=String(s); for(let i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,16777619); } return (h>>>0); }
function todayStr(d){ d=d||new Date(); const p=n=>String(n).padStart(2,'0'); return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate()); }
function dayOffsetStr(n){ const d=new Date(); d.setDate(d.getDate()+n); return todayStr(d); }
function fmtDate(ts){ try{ return new Date(ts).toLocaleDateString(undefined,{month:'short',day:'numeric'}); }catch(e){ return ''; } }
function relDue(ts){ const dd=Math.round((ts-Date.now())/DAY);
  if(dd<=0) return 'now'; if(dd===1) return 'tomorrow'; if(dd<30) return 'in '+dd+' days';
  const m=Math.round(dd/30); return 'in '+m+(m>1?' months':' month'); }

let tT; function toast(m,big){ const t=$("toast"); if(!t) return; t.textContent=m; t.classList.toggle("big",!!big); t.classList.add("show"); clearTimeout(tT); tT=setTimeout(()=>t.classList.remove("show"), big?2600:2100); }
function coach(id,msg){ if(!settings.seenTips) settings.seenTips={};
  if(settings.seenTips[id] || $("coach").classList.contains("show")) return;
  settings.seenTips[id]=1; sset("settings",settings);
  $("coachTxt").textContent=msg; $("coach").classList.add("show"); }
function celebrate(big){
  if(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const N=big?70:46, colors=["#ff7a18","#ff2f3d","#ffd60a","#fb923c","#f5a040","#e8551c","#ff375f"];
  const c=document.createElement("div"); c.className="confetti";
  for(let i=0;i<N;i++){ const s=document.createElement("i");
    s.style.left=Math.random()*100+"%"; s.style.background=colors[i%colors.length];
    s.style.animationDelay=(Math.random()*0.3)+"s";
    s.style.setProperty("--dx",((Math.random()*2-1)*(big?210:150))+"px");
    s.style.setProperty("--sz",(0.7+Math.random()*(big?1.2:0.8)).toFixed(2));
    s.style.setProperty("--dur",(1.3+Math.random()*0.9).toFixed(2)+"s");
    if(Math.random()>.5) s.style.borderRadius="50%"; c.appendChild(s); }
  document.body.appendChild(c); setTimeout(()=>c.remove(), big?2600:2200);
}
function openSheet(s){ const sc=$("scrim"+s), sh=$("sheet"+s); if(sc) sc.classList.add("show"); if(sh) sh.classList.add("show"); }
function closeSheet(s){ const sc=$("scrim"+s), sh=$("sheet"+s); if(sc) sc.classList.remove("show"); if(sh) sh.classList.remove("show"); }

const ICON = {
  source: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
  deploy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 5 5L20 7"/></svg>',
  counter:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v6h6"/><path d="M21 21v-6h-6"/><path d="M21 9A9 9 0 0 0 6 5.6L3 9M3 15a9 9 0 0 0 15 3.4L21 15"/></svg>',
  lock:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4.5" y="11" width="15" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>'
};

// ================= storage: durable, redundant, on-device =================
// All user data lives on the device. iOS/WebKit can EVICT a web/PWA origin's script-writable
// storage (the "7-day cap" on inactive origins, plus low-disk eviction) — the historical cause
// of lost progress here. Two defenses, layered:
//   1. requestPersistence() asks the browser not to evict this origin (navigator.storage.persist).
//   2. Every write goes to BOTH IndexedDB and localStorage; every read adopts whichever copy
//      survives and backfills the other. If one store is cleared, the other still has the data.
// Priority order stays: Claude's window.storage (artifact runtime) → IndexedDB+localStorage → memory.
const _mem={};
function hasWS(){ try{ return !!(window.storage && window.storage.get); }catch(e){ return false; } }
function hasLS(){ try{ return !!window.localStorage; }catch(e){ return false; } }

// ---- IndexedDB key-value store (primary durable store) ----
const IDB_NAME="clue", IDB_STORE="kv", IDB_VER=1;
let _idbPromise=null;
function idbOpen(){
  if(_idbPromise) return _idbPromise;
  _idbPromise=new Promise((resolve)=>{
    try{
      if(!window.indexedDB){ resolve(null); return; }
      const req=indexedDB.open(IDB_NAME, IDB_VER);
      req.onupgradeneeded=()=>{ try{ req.result.createObjectStore(IDB_STORE); }catch(_){} };
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>resolve(null);
      req.onblocked=()=>resolve(null);
    }catch(e){ resolve(null); }
  });
  return _idbPromise;
}
async function idbGet(k){
  const db=await idbOpen(); if(!db) return null;
  return new Promise((res)=>{
    try{ const rq=db.transaction(IDB_STORE,"readonly").objectStore(IDB_STORE).get(k);
      rq.onsuccess=()=>res(rq.result===undefined?null:rq.result); rq.onerror=()=>res(null);
    }catch(e){ res(null); }
  });
}
async function idbSet(k,v){
  const db=await idbOpen(); if(!db) return false;
  return new Promise((res)=>{
    try{ const tx=db.transaction(IDB_STORE,"readwrite"); tx.objectStore(IDB_STORE).put(v,k);
      tx.oncomplete=()=>res(true); tx.onerror=()=>res(false); tx.onabort=()=>res(false);
    }catch(e){ res(false); }
  });
}

// Ask the browser to keep this origin's storage from being evicted. Best-effort and idempotent;
// silent (heuristic) on Chrome/Safari, so it never interrupts the user.
async function requestPersistence(){
  try{
    if(navigator.storage && navigator.storage.persist){
      const already = navigator.storage.persisted ? await navigator.storage.persisted() : false;
      if(!already) await navigator.storage.persist();
    }
  }catch(e){}
}

async function sget(k){
  if(hasWS()){ try{ const r=await window.storage.get(k); return r?JSON.parse(r.value):null; }catch(e){ return null; } }
  // Read both stores; adopt whichever copy is present and repair the other (self-healing).
  let idbVal=null, lsVal=null;
  try{ idbVal=await idbGet(k); }catch(e){}
  if(hasLS()){ try{ const s=localStorage.getItem(k); lsVal=s?JSON.parse(s):null; }catch(e){} }
  if(idbVal!=null && lsVal==null){ if(hasLS()){ try{ localStorage.setItem(k, JSON.stringify(idbVal)); }catch(_){} } return idbVal; }
  if(lsVal!=null && idbVal==null){ idbSet(k,lsVal); return lsVal; }   // backfill IDB from surviving LS copy
  if(idbVal!=null) return idbVal;    // both present → prefer IndexedDB (larger quota, structured)
  if(lsVal!=null) return lsVal;
  return (k in _mem)?_mem[k]:null;
}
async function sset(k,v){ await _localSet(k,v); cloudMark(k,v); }
async function _localSet(k,v){
  if(hasWS()){ try{ await window.storage.set(k, JSON.stringify(v), false); return; }catch(e){} }
  let wrote=false;
  try{ if(await idbSet(k,v)) wrote=true; }catch(e){}
  if(hasLS()){ try{ localStorage.setItem(k, JSON.stringify(v)); wrote=true; }catch(e){} }
  if(!wrote) _mem[k]=v;   // last resort: keep it for this session even if both stores refused
}

// ================= accounts & cloud sync (Supabase) =================
// Same structure as Yalla: localStorage is the live, offline-first store; Supabase is a sync layer
// on top, last-write-wins per key via an updated_at timestamp. Magic-link (email code) auth.
// Feature-flagged: with blank keys the whole layer stays dormant and the app is 100% local.
// To turn it on, fill SUPA.url/key (see ACCOUNTS.md) and run supabase/schema.sql in your project.
const SUPA = { url: "https://giupopvtpthqnidagfsi.supabase.co", key: "sb_publishable_eyYJYRAU3DJLeYNyzofOnw_oFC77BC-" };
const CLOUD_KEYS = ["settings","progress"];     // draft/UI-only keys stay device-local
let sb=null, cloudUser=null, _syncMeta={}, _pushTimers={};

// The account layer waits until the app has loaded: init() saves once at launch, and with an account already
// connected that save would make an old local copy look newer than the progress in the account.
let appLoaded; const appReady=new Promise(r=>{ appLoaded=r; });
let _syncing=false; const _late=new Set();      // saves made during the first comparison with the account wait for its result
function cloudConfigured(){ return !!(SUPA.url && SUPA.key); }
function cloudReady(){ return !!(sb && cloudUser); }
function cloudAvailable(){ return !!sb; }
async function _persistMeta(){ await _localSet("_syncMeta", _syncMeta); }

// Called once the Supabase SDK script has loaded (index.html invokes window.__cloudInit).
window.__cloudInit = async function(){
  if(sb || !cloudConfigured() || !window.supabase) return;
  await appReady; if(sb) return;
  try{
    sb = window.supabase.createClient(SUPA.url, SUPA.key, {
      auth:{ persistSession:true, autoRefreshToken:true, detectSessionInUrl:true }
    });
  }catch(e){ sb=null; return; }
  _syncMeta = (await sget("_syncMeta")) || {};
  sb.auth.onAuthStateChange((_evt, session)=>{ handleAuth(session && session.user ? session.user : null); });
  try{ const { data } = await sb.auth.getSession(); await handleAuth(data && data.session ? data.session.user : null); }
  catch(e){ await handleAuth(null); }
};

async function handleAuth(user){
  const was = cloudUser && cloudUser.id;
  cloudUser = user || null;
  renderAccount();
  if(cloudUser && cloudUser.id !== was){
    _syncing=true;
    try{ await ensureProfile(); await cloudReconcile(); } finally{ _syncing=false; }
    for(const k of _late) cloudMark(k, await sget(k));
    _late.clear(); renderAccount();
  }
}

// ---- auth actions (passwordless: email a 6-digit code, then verify) ----
let _lastOtpSend=0;
async function cloudLogin(email){
  if(!sb){ await window.__cloudInit(); }
  if(!sb){ toast("Couldn’t reach the cloud — check your connection."); return; }
  email=(email||"").trim();
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)){ toast("Enter a valid email address."); return; }
  const wait=Math.ceil((60000-(Date.now()-_lastOtpSend))/1000);
  if(wait>0){ toast("Hold on "+wait+"s before requesting another code."); return; }
  try{
    // Code (not link): a magic link opens Safari and never reaches an installed PWA.
    const { error } = await sb.auth.signInWithOtp({ email, options:{ shouldCreateUser:true } });
    if(error) throw error;
    _lastOtpSend=Date.now(); _pendingEmail=email;
    renderAccount();
    const ci=$("acctCode"); if(ci){ ci.value=""; ci.focus(); }
    toast("Check your email for a 6-digit code.", true);
  }catch(e){ toast(cloudDown(e)||"Sign-in failed: "+((e&&e.message)||e)); }
}
// No answer at all from the account server (a paused Supabase project loses its address): say so plainly.
function cloudDown(e){
  if(!e || !(e.name==="AuthRetryableFetchError" || e instanceof TypeError)) return "";
  return navigator.onLine===false ? "You are offline. Connect to sign in." : "The account server is not answering. Your progress is safe on this device.";
}
let _pendingEmail="";
async function cloudVerify(code){
  if(!sb){ toast("Couldn’t reach the cloud — try again."); return; }
  code=(code||"").replace(/\D/g,"");
  if(code.length<6){ toast("Enter the 6-digit code from your email."); return; }
  try{
    const { error } = await sb.auth.verifyOtp({ email:_pendingEmail, token:code, type:"email" });
    if(error) throw error;
    _pendingEmail="";   // onAuthStateChange takes over from here
  }catch(e){ toast(cloudDown(e)||"That code didn’t work — check it or send a new one."); }
}
async function cloudLogout(){
  if(sb){ try{ await sb.auth.signOut(); }catch(e){} }
  cloudUser=null; renderAccount();
  toast("Signed out. Your data stays on this device.");
}

// Make THIS device the source of truth: push every local key up with a fresh timestamp.
async function cloudForcePush(){
  if(!cloudReady()){ toast("Sign in first to save to your account."); return; }
  const now=Date.now(); let n=0;
  for(const k of CLOUD_KEYS){ const v=await sget(k); if(v!=null){ _syncMeta[k]=now; await cloudPush(k,v,now); n++; } }
  await _persistMeta();
  toast(n?"Saved this device’s progress to your account.":"Nothing to save yet.", true);
}
// GDPR: wipe everything this user has in the cloud. Local data is untouched.
async function cloudDeleteData(){
  if(!cloudReady()) return;
  if(!confirm("Delete all your data from the cloud (synced progress + profile)? The copy on this device stays. This can’t be undone.")) return;
  const uid=cloudUser.id;
  try{
    await sb.from("user_data").delete().eq("user_id",uid);
    await sb.from("profiles").delete().eq("user_id",uid);
    _syncMeta={}; await _persistMeta();
    await sb.auth.signOut(); cloudUser=null; renderAccount();
    toast("Your cloud data was deleted. This device is untouched.", true);
  }catch(e){ toast("Couldn’t delete cloud data: "+((e&&e.message)||e)); }
}

async function ensureProfile(){
  if(!cloudReady()) return;
  try{
    const { data } = await sb.from("profiles").select("user_id,display_name").eq("user_id",cloudUser.id).maybeSingle();
    const name = settings.name || (cloudUser.email||"Learner").split("@")[0];
    if(!data) await sb.from("profiles").upsert({ user_id:cloudUser.id, display_name:name });
    else if(!settings.name && data.display_name){ settings.name=data.display_name; await _localSet("settings",settings); }
  }catch(e){}
}

// ---- sync engine (offline-first, last-write-wins per key) ----
// Mark a key dirty and debounce-push it. Called on every sset.
function cloudMark(k,v){
  if(k==="_syncMeta" || !cloudReady() || CLOUD_KEYS.indexOf(k)<0) return;
  if(_syncing){ _late.add(k); return; }
  _syncMeta[k]=Date.now(); _persistMeta();
  clearTimeout(_pushTimers[k]); const ts=_syncMeta[k];
  _pushTimers[k]=setTimeout(()=>cloudPush(k,v,ts), 1200);
}
async function cloudPush(k,v,ts){
  if(!cloudReady()) return;
  try{
    await sb.from("user_data").upsert(
      { user_id:cloudUser.id, key:k, value:v, updated_at:new Date(ts).toISOString() },
      { onConflict:"user_id,key" });
  }catch(e){ /* left dirty; next change or reconcile retries */ }
}
// On login / launch: pull cloud rows, adopt any newer than local, push any local that are newer/missing.
async function cloudReconcile(){
  if(!cloudReady()) return;
  let rows=[];
  try{ const { data, error } = await sb.from("user_data").select("key,value,updated_at"); if(error) throw error; rows=data||[]; }
  catch(e){ return; }
  const server={}; rows.forEach(r=>{ server[r.key]={ v:r.value, ts:Date.parse(r.updated_at) }; });
  const count=(v)=> v && typeof v==="object" ? Object.keys(v).length : 0;
  let adopted=false;
  for(const k of CLOUD_KEYS){
    const localTs=_syncMeta[k]||0, s=server[k];
    if(s && s.ts>localTs){
      // Safety: never let an EMPTY cloud record silently wipe non-empty local progress, even if
      // its timestamp is newer. Push local up instead and keep what's on the device.
      const lv=await sget(k);
      if(k==="progress" && count(s.v)===0 && count(lv)>0){ await cloudPush(k,lv,Date.now()); continue; }
      await _localSet(k,s.v); _syncMeta[k]=s.ts; adopted=true;
    }
    else { const lv=await sget(k); if(lv!=null && (!s || localTs>s.ts)) await cloudPush(k,lv,localTs||Date.now()); }
  }
  await _persistMeta();
  if(adopted) await reloadFromStore();
}
// Re-hydrate the in-memory globals after the sync layer changed storage, then repaint.
async function reloadFromStore(){
  settings = Object.assign(settings, (await sget("settings"))||{});
  progress = (await sget("progress")) || {};
  applyTheme(); refreshAll(); renderWeb();
}

function renderAccount(){
  const sub=$("acctSub"), body=$("acctBody"); if(!body) return;
  if(!cloudConfigured()){
    sub.textContent=" — local only";
    body.innerHTML='<p class="acctp">Everything is stored privately on this device. To turn on an account and sync your progress across devices, add your Supabase keys — see <b>ACCOUNTS.md</b>. Until then the app is 100% local and offline.</p>';
    return;
  }
  if(cloudReady()){
    sub.textContent=" — synced";
    body.innerHTML=
      '<p class="acctp">Signed in as <b>'+esc(cloudUser.email||"you")+'</b>. Your progress syncs automatically across your devices.</p>'+
      '<button class="btn tinted wide sm" id="acctForce" style="margin-top:6px;">Save this device’s progress now</button>'+
      '<button class="btn plain wide sm" id="acctSignOut" style="margin-top:8px;">Sign out</button>'+
      '<button class="btn red wide sm" id="acctDelete" style="margin-top:2px;">Delete my cloud data</button>';
    $("acctForce").onclick=cloudForcePush;
    $("acctSignOut").onclick=cloudLogout;
    $("acctDelete").onclick=cloudDeleteData;
    return;
  }
  // configured but signed out → email-code login (OPTIONAL — the app is fully local without it)
  sub.textContent=" — on this device";
  const sent=!!_pendingEmail;
  body.innerHTML=
    '<p class="acctp">Your progress is saved <b>on this device</b> and works offline — no sign-in needed. Signing in is optional: it adds a cloud backup and sync across devices. Email delivery can be flaky right now; if a code doesn’t arrive you can keep using the app as-is, and there’s an <b>Export a backup</b> option under <b>Your data</b>.</p>'+
    '<input id="acctEmail" type="email" inputmode="email" autocapitalize="off" autocorrect="off" placeholder="you@email.com" style="margin-top:10px;">'+
    '<button class="btn wide sm" id="acctSend" style="margin-top:10px;">'+(sent?'Resend code':'Email me a code')+'</button>'+
    '<div id="acctCodeRow" style="display:'+(sent?'block':'none')+';margin-top:12px;">'+
      '<input id="acctCode" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="8" placeholder="6-digit code">'+
      '<button class="btn tinted wide sm" id="acctVerify" style="margin-top:10px;">Verify & sign in</button>'+
    '</div>';
  const em=$("acctEmail"); if(em && _pendingEmail) em.value=_pendingEmail;
  $("acctSend").onclick=()=>cloudLogin(($("acctEmail").value||"").trim());
  const vb=$("acctVerify"); if(vb) vb.onclick=()=>cloudVerify(($("acctCode").value||""));
}

// ================= state =================
let KN = { fields:[], cards:[], motions:[], depths:[] };
let EV = {};                     // evidence registry: id -> {who,year,title,where,url,kind,strength}
let GL = {};                     // glossary registry: id -> {term,symbol,def,field}
let byId={}, byField={}, fieldById={}, depthById={};
let progress = {};               // cardId -> SRS record
let session = null;              // active learn session
let settings = {
  name:"", objective:"everything", focus:[], pace:5, theme:"auto",
  xp:0, streak:0, bestStreak:0, lastSessionDay:"", sessionsDone:0,
  quizCorrectTotal:0, debatesBuilt:0, achUnlocked:null, seenTips:{}, saved:[],
  daily:{ day:"", count:0 }, activity:{}, fotd:null, onboarded:false
};

// ---- progress accessors ----
function getProg(id){ return progress[id]||null; }
function isNew(id){ return !progress[id]; }
function isLearned(id){ const p=progress[id]; return !!(p && p.learned); }
function isDue(id){ const p=progress[id]; return !!(p && p.due<=Date.now()); }
function dueCards(){ return Object.keys(progress).filter(id=>byId[id] && progress[id].due<=Date.now()); }
function learnedIds(){ return Object.keys(progress).filter(id=>byId[id] && progress[id].learned); }
// A card belongs to its primary field plus any cross-listed `xfields` (multi-discipline concepts).
function inField(c,f){ return c.field===f || (!!c.xfields && c.xfields.indexOf(f)>=0); }
function learnedInField(f){ return (byField[f]||[]).filter(c=>isLearned(c.id)).length; }

// ================= academic hierarchy: division → discipline → field =================
// Canonical division of disciplines. Economics is a social science, so its eight sub-fields
// live under the Economics discipline; finance & law are professional fields. A discipline with
// a single field is shown as that field directly (no redundant middle layer).
const TAXONOMY = [
  { id:'formal', label:'Formal sciences', icon:'∑', disciplines:[
    { id:'math',    label:'Mathematics',      icon:'∑',  fields:['mathfnd','mathcalc','linalg'] },
    { id:'stats',   label:'Statistics',       icon:'📊', fields:['prob'] },
  ]},
  { id:'natural', label:'Natural sciences', icon:'🔬', disciplines:[
    { id:'physics', label:'Physics',          icon:'⚛️', fields:['phys-mech','phys-em','phys-thermo','phys-waves','phys-rel','phys-quantum','phys-particle','phys-condensed','phys-astro'] },
    { id:'biology', label:'Biology',          icon:'🧬', fields:['biocell','biogen','bioevo','biophysio','biomicro','biodev','bioneuro'] },
    { id:'ecology', label:'Ecology',          icon:'🌿', fields:['eco'] },
    { id:'systems', label:'Systems science',  icon:'🕸️', fields:['systems'] },
  ]},
  { id:'computing', label:'Computer science', icon:'🖥️', disciplines:[
    { id:'cs',      label:'Computing',         icon:'🖥️', fields:['cs','code'] },
    { id:'ml',      label:'Machine learning',  icon:'🤖', fields:['ml'] },
    { id:'cyber',   label:'Cybersecurity',     icon:'🔐', fields:['cyber'] },
  ]},
  { id:'social', label:'Social sciences', icon:'👥', disciplines:[
    { id:'econ',    label:'Economics',         icon:'📊', fields:['micro','macro','behavioral','game','deveco','polecon','pubfin','echist'] },
    { id:'polsci',  label:'Political science', icon:'🏛️', fields:['polth','polidea','polcomp','polelec','polmeth','ir'] },
    { id:'socio',   label:'Sociology',         icon:'🕸️', fields:['socth','socstrat','socident','socdev','socecon','socnet'] },
    { id:'anthro',  label:'Anthropology',      icon:'🗿', fields:['anthsoc','antharch','anthbio','anthling','anthmed'] },
    { id:'psych',   label:'Psychology',        icon:'🧠', fields:['cogpsy','socpsy','devpsy','lrnpsy','perspsy','clinpsy','biopsy','pospsy','methpsy'] },
    { id:'geog',    label:'Geography',         icon:'🌍', fields:['geopol','geohuman','georegion'] },
  ]},
  { id:'humanities', label:'Humanities', icon:'📜', disciplines:[
    { id:'philo',   label:'Philosophy',        icon:'🤔', fields:['logic','rhetoric','epist','metaph','phmind','phlang','phsci','ethics','phpol','phhist'] },
    { id:'history', label:'History',           icon:'🏛️', fields:['histanc','histmed','histearly','histmod','histcontemp','histglobal','histideas','histmethod'] },
  ]},
  { id:'applied', label:'Applied & professional', icon:'💼', disciplines:[
    { id:'finance', label:'Finance',           icon:'💰', fields:['qfin','refin'] },
    { id:'law',     label:'Law',               icon:'⚖️', fields:['lawth','lawpub','lawpriv'] },
  ]},
  { id:'fun', label:'Fun & dates', icon:'✨', disciplines:[
    { id:'funx',    label:'Fun & dates',       icon:'✨', fields:['fun'] },
  ]},
];
const divisionById={}, disciplineById={}, _discDiv={};
TAXONOMY.forEach(v=>{ divisionById[v.id]=v; (v.disciplines||[]).forEach(d=>{ disciplineById[d.id]=d; _discDiv[d.id]=v; }); });
// one canonical colour per division — shared by the web graph AND the topic list so the app reads as one palette
// one palette for the whole app: the accent's sunset run from amber to plum. Used on surfaces only (ring, discs, bars); text stays ink or grey
const DIVCOLORS={ formal:'#f5a623', natural:'#f2841b', computing:'#e8551c', social:'#f02a5a', humanities:'#b8256f', applied:'#7b2d6e', fun:'#f7c26b', _other:'#8a8794' };
function divColor(id){ return DIVCOLORS[id]||'#8a8794'; }
function disciplineOf(fid){ for(const d of Object.values(disciplineById)){ if(d.fields.includes(fid)) return d; } return null; }
function divisionOf(fid){ const d=disciplineOf(fid); return d?_discDiv[d.id]:null; }
function groupOf(fid){ return divisionOf(fid); }            // back-compat alias → division
function fieldObjsOf(ids){ return (ids||[]).map(id=>fieldById[id]).filter(Boolean); }
function aggOf(fieldObjs){ let total=0,done=0,ready=0; (fieldObjs||[]).forEach(f=>{
    total+=(byField[f.id]||[]).length; done+=learnedInField(f.id);
    ready+=(byField[f.id]||[]).filter(c=>isNew(c.id)&&prereqsMet(c)).length; }); return {total,done,ready}; }
// child nodes of a division for display: a multi-field discipline stays grouped (type 'disc'),
// a single-field discipline collapses to its field (type 'field').
function divisionChildren(v){
  const out=[];
  (v.disciplines||[]).forEach(d=>{ const fs=fieldObjsOf(d.fields); if(!fs.length) return;
    if(fs.length>1) out.push({ type:'disc', id:d.id, label:d.label, icon:d.icon, fieldObjs:fs });
    else out.push({ type:'field', id:fs[0].id, label:fs[0].label, icon:fs[0].icon, color:fs[0].color, fieldObjs:fs }); });
  return out;
}
// divisions with at least one present field, plus a catch-all "Other" for any unassigned field.
function divisionsPresent(){
  const out=[], seen=new Set();
  TAXONOMY.forEach(v=>{ const kids=divisionChildren(v); if(!kids.length) return;
    kids.forEach(k=> k.fieldObjs.forEach(f=>seen.add(f.id)));
    out.push({ ...v, children:kids }); });
  const orphans=(KN.fields||[]).filter(f=>!seen.has(f.id));
  if(orphans.length) out.push({ id:'other', label:'Other', icon:'•',
    children:orphans.map(f=>({ type:'field', id:f.id, label:f.label, icon:f.icon, color:f.color, fieldObjs:[f] })) });
  return out;
}
function divisionAgg(v){ const fs=[]; (v.children||divisionChildren(v)).forEach(k=> fs.push(...k.fieldObjs)); return aggOf(fs); }

// ================= knowledge-level degrees =================
// Cards carry a difficulty level 1–6. A "degree" reflects the deepest level you've MASTERED in a
// field — "mastered a level" = ≥70% of that field's cards at that level are learned, AND every
// shallower level present is mastered too (a degree certifies you covered the field to that depth).
const DEGREES = [
  { key:0, name:'—',           short:'',      hint:'not started' },
  { key:1, name:'Foundations', short:'Found.', hint:'foundational, level 1–2' },
  { key:2, name:'Bachelor’s',  short:'BSc',   hint:'level 3' },
  { key:3, name:'Master’s',    short:'MSc',   hint:'level 4' },
  { key:4, name:'Doctorate',   short:'PhD',   hint:'level 5–6' },
];
function levelsInField(fid){ const m={}; (byField[fid]||[]).forEach(c=>{ const L=c.level||1; m[L]=(m[L]||0)+1; }); return m; }
function learnedAtLevel(fid,L){ return (byField[fid]||[]).filter(c=>(c.level||1)===L && isLearned(c.id)).length; }
function levelClearNeed(fid,L){ return Math.ceil(0.7*((levelsInField(fid))[L]||0)); }
// deepest contiguous level mastered from the bottom (0 if the field's shallowest level isn't cleared)
function fieldMastery(fid){
  const counts=levelsInField(fid); const present=Object.keys(counts).map(Number).sort((a,b)=>a-b);
  let attained=0;
  for(const L of present){
    if(learnedAtLevel(fid,L) >= Math.ceil(0.7*counts[L])) attained=L; else break;   // contiguous from the bottom
  }
  return attained;   // an absolute card level 1–6, or 0
}
function degreeKeyForLevel(L){ if(L>=5) return 4; if(L===4) return 3; if(L===3) return 2; if(L>=1) return 1; return 0; }
function degreeFor(fid){ return DEGREES[degreeKeyForLevel(fieldMastery(fid))]; }
function fieldComplete(fid){ const t=(byField[fid]||[]).length; return t>0 && learnedInField(fid) >= Math.ceil(0.9*t); }
function degreeCounts(){ const c={1:0,2:0,3:0,4:0}; (KN.fields||[]).forEach(f=>{ const k=degreeFor(f.id).key; if(k) c[k]++; }); return c; }
// overall academic standing: depth (highest degree reached) × breadth (how many fields)
function overallDegree(){
  const c=degreeCounts();
  const phd=c[4], msc=c[4]+c[3], bsc=c[4]+c[3]+c[2], any=c[4]+c[3]+c[2]+c[1];
  if(phd>=3 || msc>=8)  return { name:'Polymath', rank:5 };
  if(phd>=1)            return { name:'Doctor',   rank:4 };
  if(msc>=1 || bsc>=5)  return { name:'Master',   rank:3 };
  if(bsc>=1)            return { name:'Graduate', rank:2 };
  if(any>=1)            return { name:'Scholar',  rank:1 };
  return { name:'Curious', rank:0 };
}
function degreeSummary(){
  const c=degreeCounts(); const bits=[];
  if(c[4]) bits.push(c[4]+' doctorate'+(c[4]>1?'s':''));
  if(c[3]) bits.push(c[3]+'× Master’s');
  if(c[2]) bits.push(c[2]+'× Bachelor’s');
  if(c[1]) bits.push(c[1]+'× Foundations');
  return bits.join(' · ');
}
// celebrate a newly-earned degree or a higher overall title (idempotent — fires once per gain)
function checkDegrees(){
  try{
    const prev = settings.degrees || {};
    const hadSnapshot = Object.keys(prev).length>0;
    const now={}; let gained=null;
    (KN.fields||[]).forEach(f=>{ const k=degreeFor(f.id).key; now[f.id]=k; if(k>(prev[f.id]||0)){ if(!gained || k>gained.key) gained={field:f,key:k}; } });
    const od=overallDegree(); const prevRank=settings.titleRank||0;
    settings.degrees=now; settings.titleRank=od.rank; settings.titleName=od.name; persistAll();
    if(!hadSnapshot) return;                 // first run after this feature shipped: record silently
    if(od.rank>prevRank){ celebrate(true); toast('New academic title — '+od.name+'!', true); }
    else if(gained){ celebrate(true); toast(gained.field.label+': '+DEGREES[gained.key].name+' earned!', true); }
  }catch(e){ console.error('[clue] checkDegrees', e); }
}

// ================= knowledge load =================
async function loadKnowledge(){
  let data=null;
  // let the browser/service-worker cache serve this instantly (the SW revalidates in the
  // background); forcing no-cache made the 700 KB file re-download on every open and could
  // fail on a flaky connection, leaving the app blank/"offline".
  try{ const r=await fetch("knowledge.json"); data=await r.json(); }
  catch(e){ try{ const r=await fetch("knowledge.json",{cache:"force-cache"}); data=await r.json(); }catch(e2){ data=null; } }
  if(!data){ return false; }
  KN.fields=data.fields||[]; KN.cards=data.cards||[]; KN.motions=data.motions||[]; KN.depths=data.depths||[];
  // evidence registry (optional, separate file — every source logged once, referenced by card.src[])
  try{ const r=await fetch("evidence.json"); const ev=await r.json(); EV=ev.sources||ev||{}; }
  catch(e){ EV={}; }
  // glossary registry (optional, separate file — jargon & canonical symbols)
  try{ const r=await fetch("glossary.json"); const gl=await r.json(); GL=gl.terms||gl||{}; }
  catch(e){ GL={}; }
  glossIndex=null;
  byId={}; byField={}; fieldById={}; depthById={};
  KN.fields.forEach(f=>{ fieldById[f.id]=f; byField[f.id]=[]; });
  // FULL homogenisation: every field takes its division's canonical colour, so the whole app —
  // thread cards, chips, reader, degrees, feed, radar — shares one palette with the web graph.
  KN.fields.forEach(f=>{ const v=divisionOf(f.id); if(v) f.color=divColor(v.id); });
  (KN.depths||[]).forEach(d=> depthById[d.id]=d);
  KN.cards.forEach(c=>{ byId[c.id]=c;
    [c.field].concat(c.xfields||[]).forEach(fid=>{ if(byField[fid] && byField[fid].indexOf(c)<0) byField[fid].push(c); });
  });
  return true;
}

// ================= spaced repetition (SM-2 lite) =================
// grade q: 0 again · 1 hard · 2 good · 3 easy. Returns the new record.
function schedule(id, q, firstExposure){
  const now=Date.now();
  let p = progress[id] || { ease:2.5, interval:0, due:now, reps:0, lapses:0, learned:false, seen:now, last:now };
  p.last=now;
  if(q===0){                              // Again — relearn; resurface this session + soon
    if(p.learned) p.lapses++;
    p.reps=0; p.ease=clamp(p.ease-0.2,1.3,2.8); p.interval=0; p.due=now + 60*1000;
  } else {
    p.reps++;
    if(q===1){ p.ease=clamp(p.ease-0.15,1.3,2.8); p.interval = p.reps<=1 ? 1 : Math.max(1, Math.round(p.interval*1.2)); }
    else if(q===2){ p.interval = p.reps<=1 ? 1 : (p.reps===2 ? 3 : Math.round(Math.max(1,p.interval)*p.ease)); }
    else { p.ease=clamp(p.ease+0.15,1.3,2.8); p.interval = p.reps<=1 ? 2 : Math.round(Math.max(1,p.interval)*p.ease*1.3); }
    p.learned=true;
    p.due = now + p.interval*DAY;
  }
  progress[id]=p; return p;
}

// ================= session builder =================
function resetDailyIfNeeded(){
  const d=todayStr();
  if(!settings.daily || settings.daily.day!==d){ settings.daily={ day:d, count:0 }; }
}
function newAllowedToday(){ resetDailyIfNeeded(); return Math.max(0, (settings.pace||5) - settings.daily.count); }

function candidateScore(c){
  let s = 100 - (c.level||1)*8;                                  // easier first
  if((settings.focus||[]).includes(c.field)) s += 40;            // focus fields surface sooner
  if(settings.objective==="debate"){ if(c.deploy) s+=20; if(c.depth==="concept"||c.depth==="book") s+=10; }
  if(settings.objective==="specialise" && (settings.focus||[]).includes(c.field)) s+=30;
  if(settings.objective==="sharp") s += (cardQuizzes(c).length?15:0);
  s += (hashStr(c.id+todayStr())%12);                            // gentle daily shuffle
  return s;
}
// a card is unlocked once everything it BUILDS ON is learned (missing/unknown prereq ids count as met)
function prereqsMet(c){ return (c.prereq||[]).every(id=> !byId[id] || isLearned(id)); }
function lockedBy(c){ return (c.prereq||[]).filter(id=> byId[id] && !isLearned(id)).map(id=>byId[id]); }
// round-robin the (already score-sorted) cards by field so a session mixes subjects
// (interleaving/mixed practice beats blocked practice for retention)
function interleaveByField(cards){
  const byF={}, order=[];
  cards.forEach(c=>{ if(!byF[c.field]){ byF[c.field]=[]; order.push(c.field); } byF[c.field].push(c); });
  const out=[];
  while(out.length<cards.length){ for(const f of order){ if(byF[f].length) out.push(byF[f].shift()); } }
  return out;
}
function buildDiscoverQueue(limit){
  // prerequisite-aware: only surface cards whose prereqs are already learned, so the
  // "builds on" chain unlocks in order. Foundational cards (no prereq) are always eligible.
  const cand = KN.cards.filter(c=> isNew(c.id) && prereqsMet(c));
  const rk=learnRank(); cand.sort((a,b)=> rk.get(a.id)-rk.get(b.id));      // same order as the feed
  // specialise = stay blocked on the focus field; every other objective interleaves
  const ordered = settings.objective==="specialise" ? cand : interleaveByField(cand);
  return ordered.slice(0,limit).map(c=>c.id);
}
function buildReviewQueue(){
  // most-overdue first sets the field order; round-robin then interleaves reviews across fields
  const due=dueCards().sort((a,b)=> progress[a].due-progress[b].due).map(id=>byId[id]);
  return interleaveByField(due).slice(0,40).map(c=>c.id);
}
function buildQuizQueue(){
  const pool = new Set([...(session?session.justLearned:[]), ...learnedIds()]);
  const arr=[...pool].filter(id=> byId[id] && cardQuizzes(byId[id]).length);
  arr.sort((a,b)=> (hashStr(a+todayStr())%100)-(hashStr(b+todayStr())%100));
  return arr.slice(0,5);
}
function startSession(){
  const review=buildReviewQueue();
  const discover=buildDiscoverQueue(newAllowedToday());
  session={ phase:null, review, reviewIdx:0, discover, discoverIdx:0, quiz:[], quizIdx:0,
            revealed:false, justLearned:[], answered:null,
            stats:{ learned:0, reviewed:0, quizCorrect:0, quizTotal:0, xp:0 } };
  session.phase = review.length ? 'review' : (discover.length ? 'discover' : (function(){ session.quiz=buildQuizQueue(); return session.quiz.length?'quiz':'done'; })());
  renderLearn();
}
function advancePhase(){
  if(session.phase==='review'){
    if(session.reviewIdx < session.review.length-1){ session.reviewIdx++; session.revealed=false; return; }
    if(session.discover.length){ session.phase='discover'; session.revealed=false; return; }
    session.quiz=buildQuizQueue(); session.phase = session.quiz.length?'quiz':'done'; session.answered=null; return;
  }
  if(session.phase==='discover'){
    if(session.discoverIdx < session.discover.length-1){ session.discoverIdx++; session.revealed=false; return; }
    session.quiz=buildQuizQueue(); session.phase = session.quiz.length?'quiz':'done'; session.answered=null; return;
  }
  if(session.phase==='quiz'){
    if(session.quizIdx < session.quiz.length-1){ session.quizIdx++; session.answered=null; return; }
    session.phase='done'; return;
  }
}

// ================= XP / level / streak / achievements =================
function awardXp(n){ settings.xp=(settings.xp||0)+n; if(session) session.stats.xp+=n; }
function levelFor(xp){ return Math.floor(Math.sqrt((xp||0)/100))+1; }
function levelFloor(L){ return 100*(L-1)*(L-1); }
function levelCeil(L){ return 100*L*L; }
function touchDay(kind){
  const d=todayStr();
  if(settings.lastSessionDay!==d){
    settings.streak = (settings.lastSessionDay===dayOffsetStr(-1)) ? (settings.streak||0)+1 : 1;
    settings.bestStreak=Math.max(settings.bestStreak||0, settings.streak);
    settings.lastSessionDay=d;
  }
  if(!settings.activity) settings.activity={};
  const a = settings.activity[d] || (settings.activity[d]={l:0,r:0,q:0});
  if(kind==='learn') a.l++; else if(kind==='review') a.r++; else if(kind==='quiz') a.q++;
}

const ACHIEVEMENTS=[
  {id:"first",   icon:"🌱", t:"First Fact",   d:"Learn your first card",         test:s=>s.learned>=1},
  {id:"ten",     icon:"🔥", t:"Curious",      d:"Learn 10 cards",                test:s=>s.learned>=10},
  {id:"fifty",   icon:"📚", t:"Well-Read",    d:"Learn 50 cards",                test:s=>s.learned>=50},
  {id:"streak7", icon:"📆", t:"Habit",        d:"7-day streak",                  test:s=>s.best>=7},
  {id:"streak30",icon:"🗓️", t:"Devoted",      d:"30-day streak",                 test:s=>s.best>=30},
  {id:"poly",    icon:"🌐", t:"Polymath",     d:"Learn in every field",          test:s=>s.fields>=s.fieldTotal && s.fieldTotal>0},
  {id:"quiz25",  icon:"⚡", t:"Sharp",        d:"25 quiz answers correct",       test:s=>s.quiz>=25},
  {id:"deep",    icon:"📖", t:"Deep Diver",   d:"Learn a book-depth insight",    test:s=>s.book>=1},
  {id:"debater", icon:"⚖️", t:"Debater",      d:"Build a case in Debate mode",   test:s=>s.debates>=1},
  {id:"level5",  icon:"🎓", t:"Scholar",      d:"Reach level 5",                 test:s=>s.level>=5},
  {id:"steel",   icon:"🛡️", t:"Steelman",     d:"Read 10 counter-arguments",     test:s=>s.counters>=10},
  {id:"focused", icon:"🎯", t:"Focused",      d:"Set a learning objective",      test:s=>s.objSet},
  {id:"half",    icon:"🧭", t:"Broadening",   d:"Start learning in half the fields", test:s=>s.fieldTotal>0 && s.fields>=Math.ceil(s.fieldTotal/2)},
  {id:"bookworm",icon:"📚", t:"Bookworm",     d:"Learn 5 book-depth insights",   test:s=>s.book>=5},
  {id:"quiz100", icon:"🧠", t:"Quiz Master",  d:"100 quiz answers correct",      test:s=>s.quiz>=100},
  {id:"level10", icon:"🏆", t:"Master",       d:"Reach level 10",                test:s=>s.level>=10},
  {id:"counter50",icon:"⚔️", t:"Devil's Advocate", d:"Read 50 counter-arguments", test:s=>s.counters>=50}
];
function achStats(){
  const lids=learnedIds(); const fieldsTouched=new Set(lids.map(id=>byId[id].field));
  return { learned:lids.length, best:settings.bestStreak||0, fields:fieldsTouched.size, fieldTotal:KN.fields.length,
           quiz:settings.quizCorrectTotal||0, book:lids.filter(id=>byId[id].depth==="book").length,
           debates:settings.debatesBuilt||0, level:levelFor(settings.xp), counters:settings.countersRead||0,
           objSet: (settings.objective && settings.objective!=="everything") || (settings.focus||[]).length>0 };
}
function unlockedIds(){ const s=achStats(); return ACHIEVEMENTS.filter(a=>a.test(s)).map(a=>a.id); }
function checkAchievements(){
  const have=new Set(settings.achUnlocked||[]); const now=unlockedIds();
  const fresh=now.filter(id=>!have.has(id)); settings.achUnlocked=now;
  if(fresh.length){ const a=ACHIEVEMENTS.find(x=>x.id===fresh[0]); celebrate(); toast("Unlocked  "+a.icon+"  "+a.t+(fresh.length>1?"  +"+(fresh.length-1)+" more":""), true); }
  return fresh;
}

// ================= LEARN tab =================
function fieldTag(f){ const fl=fieldById[f]||{label:f,icon:"•",color:"#888"};
  return '<span class="kfieldtag" style="background:'+fl.color+'">'+fl.icon+' '+esc(fl.label)+'</span>'; }
function depthLabel(d){ return (depthById[d]&&depthById[d].label)||d; }
// a card's badge label: 'finding' cards (a specific result from a book/paper/report,
// used as a concrete example of a concept) read as "Finding"; otherwise use the depth label.
function kindLabel(c){ return c&&c.kind==='finding' ? 'Finding' : depthLabel(c.depth); }

// progressive depth: the Reader peels these open one at a time, starting at the gist.
// New cards carry an explicit `layers` array; older cards fall back to fact → detail.
function layersOf(c){
  const L=[]; const t=(c.fact||c.title||'').trim();
  if(t) L.push({ d:'gist', t:'In one line', body:t });
  if(Array.isArray(c.layers) && c.layers.length){ c.layers.forEach(x=> L.push({ d:x.d||'deeper', t:x.t||'More', body:x.body||'' })); }
  else if(c.detail){ L.push({ d:'basics', t:'The basics', body:c.detail }); }
  return L;
}
function teaser(c){ return c.fact || c.title || ''; }
// 'date' card kind: a date to remember. `when` (free text like "14 Jul 1789") overrides `year`.
function yearText(y){ return +y<0 ? Math.abs(+y)+' BC' : String(y); }
function cardDate(c){ return c.when || (c.year? yearText(c.year):''); }
// a card's quiz can be a single {q,choices,answer} or an array of them; pickQuiz rotates daily
function cardQuizzes(c){ const q=c&&c.quiz; return Array.isArray(q)?q.filter(Boolean):(q?[q]:[]); }
function pickQuiz(c){ const qs=cardQuizzes(c); return qs.length? qs[hashStr(c.id+todayStr())%qs.length] : null; }
// lightweight markdown emphasis: **bold** and *italic* (book titles, key terms). Runs on the
// already-escaped string. Inline KaTeX (\(...\)) is shielded first so a "*" used as multiplication
// inside maths is never mistaken for emphasis. The italic rule needs a word boundary before "*" and
// non-space just inside, so "5*2", "alpha*x", "L*log2(N)" are left alone.
function mdInline(s){
  const math=[]; s=s.replace(/\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\]/g, m=>{ math.push(m); return ''+(math.length-1)+''; });
  s=s.replace(/\*\*([^*\n]+?)\*\*/g,'<strong>$1</strong>');
  s=s.replace(/(^|[\s(])\*(\S(?:[^*\n]*?\S)?)\*(?=[\s.,;:?!)\]]|$)/g,'$1<em>$2</em>');
  return s.replace(/(\d+)/g,(_,i)=>math[+i]);
}
function paras(s){ return esc(s).split(/\n\n+/).map(p=>'<p>'+mdInline(p)+'</p>').join(''); }

function setSub(){ const obj={everything:"Learn everything",general:"General foundations",specialise:"Specialise",debate:"Debate prep",sharp:"Stay sharp"}[settings.objective]||"";
  const due=dueCards().length, na=newAllowedToday();
  $("lnSub").textContent = obj + (due?(" · "+due+" due"):"") + (na?(" · "+na+" new"):""); }

function recentlyLearned(n){
  return learnedIds().filter(id=>byId[id])
    .sort((a,b)=> (progress[b].last||0)-(progress[a].last||0))
    .slice(0,n).map(id=>byId[id]);
}
// Learn home = the "Today" dashboard: streak ring + session CTA, day tiles,
// fact-of-the-day (the old "surprise" tile), and recently-learned. Reuses the
// streakrow / daytiles / fotd / learnlist components already in the stylesheet.
function renderTodayHome(stage){
  const due=dueCards().length, na=newAllowedToday(), streak=settings.streak||0;
  const learned=learnedIds().length, pace=settings.pace||5;
  const caughtUp = !due && !na;
  const infoLine = (due||na)
    ? [ due?('<b>'+due+'</b> to review'):'', na?('<b>'+na+'</b> new'):'' ].filter(Boolean).join(' · ')
    : (learned ? 'You’re all caught up' : 'Nothing queued — set your pace in Me');
  const btn = (due||na)
    ? '<button class="btn wide" id="lnStart">Start</button>'
    : (learned ? '<button class="btn tinted wide" id="lnExtra">Learn extra anyway</button>' : '');

  let html = '<div class="group"><div class="streakrow">'
    +   '<div class="streakring"><canvas id="lnRing" width="176" height="176"></canvas>'
    +     '<div class="srnum"><div class="srn">'+streak+'</div><div class="srk">day'+(streak===1?'':'s')+'</div></div></div>'
    +   '<div class="streakinfo"><div class="sit">'+(caughtUp&&learned?'All done today':'Today’s session')+'</div>'
    +     '<div class="sis">'+infoLine+'</div></div>'
    + '</div>'
    + (btn ? '<div class="pad" style="padding-top:0;">'+btn+'</div>' : '')
    + '</div>';

  html += '<div class="daytiles">'
    + '<div class="daytile"><div class="dtn'+(due?' hot':'')+'">'+due+'</div><div class="dtk">To review</div></div>'
    + '<div class="daytile"><div class="dtn">'+na+'</div><div class="dtk">New today</div></div>'
    + '<div class="daytile"><div class="dtn">'+learned+'</div><div class="dtk">Learned</div></div>'
    + '</div>';

  const fc=factOfDay();
  if(fc){ const fl=fieldById[fc.field]||{};
    html += '<div class="group fotd" id="lnFotd" data-id="'+fc.id+'" style="cursor:pointer;"><div class="pad">'
      + '<div class="fk">Fact of the day</div><div class="ft">'+esc(fc.title)+'</div>'
      + '<div class="fm">'+(fl.icon?esc(fl.icon)+' ':'')+esc(fl.label||'')+' · '+esc(teaser(fc))+'</div></div></div>';
  }

  const rec=recentlyLearned(5);
  if(rec.length){
    html += '<div class="mezone">Recently learned</div><div class="group"><div class="learnlist">'
      + rec.map(c=>{ const fl=fieldById[c.field]||{};
          return '<div class="lrow" data-id="'+c.id+'" style="cursor:pointer;">'
            + '<span class="ldot" style="background:'+(fl.color||'#888')+'"></span>'
            + '<span class="lnm">'+esc(c.title)+'</span>'
            + '<span class="lfield">'+esc(fl.label||'')+'</span></div>'; }).join('')
      + '</div></div>';
  }

  stage.innerHTML=html;
  drawRing($("lnRing"), pace ? clamp(((settings.daily&&settings.daily.count)||0)/pace,0,1) : 0);
  const sb=$("lnStart"); if(sb) sb.onclick=startSession;
  const ex=$("lnExtra"); if(ex) ex.onclick=()=>{ session={phase:'discover',review:[],reviewIdx:0,discover:buildDiscoverQueue(5),discoverIdx:0,quiz:[],quizIdx:0,revealed:false,justLearned:[],answered:null,stats:{learned:0,reviewed:0,quizCorrect:0,quizTotal:0,xp:0}}; if(!session.discover.length){ session.quiz=buildQuizQueue(); session.phase=session.quiz.length?'quiz':'done'; } renderLearn(); };
  const ft=$("lnFotd"); if(ft) ft.onclick=()=>{ feedReaderList=[]; openReader(ft.dataset.id); };
  document.querySelectorAll("#lnStage .lrow").forEach(r=> r.onclick=()=>{ feedReaderList=[]; openReader(r.dataset.id); });
}
function renderLearn(){
  setSub();
  const t=$("lnTitle"); if(t) t.textContent=greeting();
  const stage=$("lnStage"), bar=$("lnSessBar"), phaseEl=$("lnPhase"), restart=$("lnRestart");
  if(!session){
    bar.style.display="none"; phaseEl.style.display="none"; restart.style.display="none";
    renderTodayHome(stage);
    return;
  }
  restart.style.display="block"; restart.textContent="end";
  if(session.phase==='done'){ bar.style.display="none"; phaseEl.style.display="none"; return renderDone(); }

  bar.style.display="flex"; phaseEl.style.display="block";
  const total=session.review.length+session.discover.length+session.quiz.length;
  const done=session.reviewIdx + (session.phase!=='review'?session.review.length:0)
           + (session.phase==='discover'?session.discoverIdx:(session.phase==='quiz'||session.phase==='done'?session.discover.length:0))
           + (session.phase==='quiz'?session.quizIdx:0);
  $("lnProg").style.width = (total? Math.round(done/total*100):0)+"%";
  $("lnCount").textContent = Math.min(done+1,total)+"/"+total;
  phaseEl.textContent = session.phase==='review'?'Review':(session.phase==='discover'?'Discover':'Quiz');

  if(session.phase==='quiz') return renderQuiz();
  // review or discover → a card
  const id = session.phase==='review' ? session.review[session.reviewIdx] : session.discover[session.discoverIdx];
  renderCardPlayer(byId[id], session.phase);
}

function renderCardPlayer(c, mode){
  const back = session.revealed ? `
    <div class="kback">
      <div class="kdetail">${esc(c.detail)}</div>
      ${sourceLine(c)}
      ${debateBox(c)}
    </div>` : '';
  const controls = !session.revealed
    ? `<div class="kreveal"><button class="btn wide" id="lnReveal">${mode==='review'?'Show answer':'Reveal'}</button></div>`
    : (mode==='review'
        ? `<div class="grades">
             <button class="grade again" data-q="0"><b>Again</b><span>&lt;1d</span></button>
             <button class="grade hard"  data-q="1"><b>Hard</b><span>soon</span></button>
             <button class="grade good"  data-q="2"><b>Good</b><span>${schedPeek(c,2)}</span></button>
             <button class="grade easy"  data-q="3"><b>Easy</b><span>${schedPeek(c,3)}</span></button>
           </div>`
        : `<div class="row" style="margin-top:4px;">
             <button class="btn tinted wide" id="lnKnew">Knew it</button>
             <button class="btn wide" id="lnGot">Got it →</button>
           </div>`);
  $("lnStage").innerHTML = `
    <div class="cardstage"><div class="kcard">
      <div class="ktop">${fieldTag(c.field)}<span class="kdepth">${esc(kindLabel(c))}</span><span class="klevel">L${c.level||1}</span></div>
      <div class="kfact">${esc(c.fact)}</div>
      ${c.year?('<div class="kyear">'+c.year+'</div>'):''}
      ${back}
      ${controls}
    </div></div>`;
  if(!session.revealed){ $("lnReveal").onclick=()=>{ session.revealed=true; renderLearn(); }; return; }
  if(mode==='review'){
    document.querySelectorAll("#lnStage .grade").forEach(b=> b.onclick=()=>gradeCurrent(+b.dataset.q));
  } else {
    $("lnGot").onclick=()=>discoverCurrent(2);
    $("lnKnew").onclick=()=>discoverCurrent(3);
  }
}
function schedPeek(c,q){ const cur=progress[c.id]; const save=cur?JSON.parse(JSON.stringify(cur)):null;
  const p=schedule(c.id,q,true); const days=p.interval; if(save) progress[c.id]=save; else delete progress[c.id];
  return days>=1?(days+'d'):'soon'; }
// resolve a card's sources from the evidence registry (falls back to a legacy inline source)
function cardSources(c){
  if(Array.isArray(c.src)) return c.src.map(id=>EV[id]).filter(Boolean);
  if(c.source) return [c.source];
  return [];
}
function cardSourceText(c){ return cardSources(c).map(s=>(s.who||'')+' '+(s.title||'')).join(' '); }
function fmtSource(s){
  const bits=[]; if(s.who) bits.push(esc(s.who)); if(s.year) bits.push(yearText(s.year));
  let txt=bits.join(', '); if(s.title) txt+= (txt?' — ':'')+'<i>'+esc(s.title)+'</i>'; if(s.where) txt+=', '+esc(s.where);
  if(s.url) txt='<a href="'+esc(s.url)+'" target="_blank" rel="noopener">'+txt+'</a>';
  if(s.strength) txt+=' <span class="ksrcstr">· '+esc(s.strength)+'</span>';
  return txt;
}
function sourceLine(c){
  const srcs=cardSources(c).filter(s=> s.who||s.title);
  if(!srcs.length) return '';
  return '<details class="ksrc"><summary>'+ICON.source+(srcs.length===1?'Source':srcs.length+' sources')+'</summary><div class="ksource"><span>'+srcs.map(fmtSource).join('<br>')+'</span></div></details>';
}
function debateBox(c){ if(!c.deploy && !c.counter) return '';
  return '<div class="kdebate">'+
    (c.deploy?('<div class="karg deploy"><div class="klabel">'+ICON.deploy+'Use it</div><p>'+esc(c.deploy)+'</p></div>'):'')+
    (c.counter?('<div class="karg counter"><div class="klabel">'+ICON.counter+'But…</div><p>'+esc(c.counter)+'</p></div>'):'')+
    '</div>'; }

// media slots: schema v3 {type:'equation'|'image'|'figure'|'map', tex|src, caption, alt}.
// Equations show as plain TeX for now — KaTeX rendering arrives in Phase 2.
function mediaHtml(c){
  if(!Array.isArray(c.media) || !c.media.length) return '';
  return c.media.map(m=>{
    if(!m || !m.type) return '';
    if(m.type==='equation'){ const tex=m.tex||m.body||'', plain=m.plain||tex;
      return '<div class="kmedia eq"><span class="katexeq" data-tex="'+esc(tex)+'" data-display="1">'+esc(plain)+'</span>'+(m.say?'<div class="kmsay"><span>reads as</span> '+esc(m.say)+'</div>':'')+(m.caption?'<div class="kmcap">'+esc(m.caption)+'</div>':'')+'</div>'; }
    if(m.type==='image'||m.type==='figure'||m.type==='map'){ if(!m.src) return '';
      return '<figure class="kmedia"><img src="'+esc(m.src)+'" alt="'+esc(m.alt||m.caption||'')+'" loading="lazy">'+(m.caption?'<figcaption>'+esc(m.caption)+'</figcaption>':'')+'</figure>'; }
    if(m.type==='plot'){ // dynamic SVG graph; spec rendered by renderViz()
      return '<figure class="kmedia kviz" data-viz="'+esc(JSON.stringify(m))+'">'+(m.caption?'<figcaption>'+esc(m.caption)+'</figcaption>':'')+'</figure>'; }
    return '';
  }).join('');
}
// cross-reference web: prereq (what this builds on) + xref (what it connects to)
function cardLinkChip(id, showState){ const t=byId[id]; if(!t) return ''; const fl=fieldById[t.field]||{};
  let mark='', cls='rdrel';
  if(showState){ const done=isLearned(id); cls+=done?' met':' unmet'; mark='<span class="rdrelmark">'+(done?'✓':'🔒')+'</span>'; }
  return '<button class="'+cls+'" data-id="'+esc(id)+'" style="--fc:'+(fl.color||'#888')+'">'+mark+(fl.icon?esc(fl.icon)+' ':'')+esc(t.title)+'</button>'; }
function relatedHtml(c){
  const pre=(c.prereq||[]).filter(id=>byId[id]);
  const xr=(c.xref||[]).filter(id=>byId[id]&&id!==c.id);
  let h='';
  if(pre.length) h+='<div class="rdrelblock"><div class="rdrelh">Builds on</div><div class="rdrelrow">'+pre.map(id=>cardLinkChip(id,true)).join('')+'</div></div>';
  if(xr.length) h+='<div class="rdrelblock"><div class="rdrelh">Connects to</div><div class="rdrelrow">'+xr.map(id=>cardLinkChip(id)).join('')+'</div></div>';
  return h;
}

// ================= glossary tooltips (Phase 2) =================
// Wrap the first occurrence of each known glossary term/symbol in rendered text
// with a tappable chip that opens a definition popover. Pure DOM pass — safe against
// the already-escaped HTML, and conservative (one link per term per render).
let glossIndex=null;
function buildGlossIndex(){
  const entries=[];
  for(const id in GL){ const g=GL[id]||{};
    if(g.term) entries.push({id, text:g.term, sym:false});
    // only auto-link distinctive symbols (math glyphs, multi-char); single Latin letters
    // like entropy's "S" are far too ambiguous and would match ordinary prose.
    if(g.symbol && !/^[A-Za-z]$/.test(g.symbol)) entries.push({id, text:g.symbol, sym:true}); }
  entries.sort((a,b)=> b.text.length-a.text.length); // longest first so "GDP" wins over "GD"
  glossIndex=entries;
}
function decorateGlossary(root){
  if(!root) return;
  if(!glossIndex) buildGlossIndex();
  if(!glossIndex.length) return;
  const used=new Set();
  const walker=document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode(n){
    if(!n.nodeValue || !n.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
    const p=n.parentElement;
    if(!p || p.closest('a,button,.glossterm,.rdLabel,.rdField,.kmedia,.ksource,.rdrel,.katex')) return NodeFilter.FILTER_REJECT;
    return NodeFilter.FILTER_ACCEPT; } });
  const nodes=[]; let n; while((n=walker.nextNode())) nodes.push(n);
  for(const node of nodes){
    const text=node.nodeValue;
    let best=null;
    for(const e of glossIndex){
      if(used.has(e.id)) continue;
      let idx;
      if(e.sym){ idx=text.indexOf(e.text);
        // a symbol must stand alone — not be wedged against letters or digits
        if(idx>=0){ const b=text[idx-1]||' ', a=text[idx+e.text.length]||' ';
          if(/[A-Za-z0-9]/.test(b) || /[A-Za-z0-9]/.test(a)) idx=-1; } }
      else { const m=text.match(new RegExp('\\b'+escRe(e.text)+'\\b','i')); idx=m?m.index:-1; }
      if(idx>=0 && (!best || idx<best.idx)) best={e, idx};
    }
    if(!best) continue;
    const {e, idx}=best, len=e.text.length;
    const span=document.createElement('button'); span.className='glossterm'; span.dataset.gl=e.id; span.textContent=text.slice(idx,idx+len);
    const frag=document.createDocumentFragment();
    if(idx>0) frag.appendChild(document.createTextNode(text.slice(0,idx)));
    frag.appendChild(span);
    if(idx+len<text.length) frag.appendChild(document.createTextNode(text.slice(idx+len)));
    node.parentNode.replaceChild(frag, node);
    used.add(e.id);
  }
  root.querySelectorAll('.glossterm').forEach(b=> b.onclick=(ev)=>{ ev.stopPropagation(); showGloss(b.dataset.gl, b); });
}
function showGloss(id, anchor){
  const g=GL[id]; if(!g) return;
  const fl=fieldById[g.field]||{};
  let pop=$("glossPop");
  if(!pop){ pop=document.createElement('div'); pop.id='glossPop'; pop.className='glosspop'; document.body.appendChild(pop);
    pop.addEventListener('click', e=>e.stopPropagation()); }
  pop.style.setProperty('--fc', fl.color||'var(--accent)');
  pop.innerHTML='<div class="gpterm">'+(g.symbol?('<span class="gpsym">'+esc(g.symbol)+'</span>'):'')+esc(g.term)+'</div><div class="gpdef">'+esc(g.def||'')+'</div>';
  const pw=Math.min(300, window.innerWidth-24);
  pop.style.width=pw+'px'; pop.style.display='block';
  const r=anchor.getBoundingClientRect();
  const left=clamp(r.left+r.width/2-pw/2, 12, window.innerWidth-pw-12);
  pop.style.left=left+'px';
  const ph=pop.offsetHeight;
  const below=r.bottom+8, above=r.top-8-ph;
  pop.style.top=(below+ph>window.innerHeight-12 && above>12 ? above : below)+'px';
  setTimeout(()=> document.addEventListener('click', dismissGloss, {once:true}), 0);
}
function dismissGloss(){ const p=$("glossPop"); if(p) p.style.display='none'; }

// ================= math rendering (Phase 2, KaTeX — progressive enhancement) =================
// Renders media equation slots and \(...\)/$$...$$/\[...\] delimiters in prose.
// Single-$ is intentionally NOT a delimiter (it collides with dollar amounts).
function renderMath(root){
  if(!root) return;
  if(window.katex){ root.querySelectorAll('.katexeq[data-tex]').forEach(el=>{
    if(el.dataset.rendered) return;
    try{ window.katex.render(el.dataset.tex, el, {throwOnError:false, displayMode: el.dataset.display==='1'}); el.dataset.rendered='1'; }catch(e){}
  }); }
  if(window.renderMathInElement){ try{ window.renderMathInElement(root, {
    delimiters:[{left:'$$',right:'$$',display:true},{left:'\\[',right:'\\]',display:true},{left:'\\(',right:'\\)',display:false}],
    throwOnError:false, ignoredTags:['script','noscript','style','textarea','pre','code','button']
  }); }catch(e){} }
}
// re-render the open Reader once KaTeX finishes loading after the fact
window.__mathReady=()=>{ if(rdId) renderMath($("rdBody")); };

// ================= dynamic graphs (SVG viz engine — no dependencies) =================
// Renders media {type:'plot', kind, ...} slots into themed SVG. Static kinds draw once;
// interactive kinds add slider controls (and, for 'descent', a Play button) that redraw.
// All colours come from CSS vars so it tracks light/dark. Falls back to caption-only on error.
const SVGNS="http://www.w3.org/2000/svg";
function svgEl(tag,attrs){ const e=document.createElementNS(SVGNS,tag); for(const k in (attrs||{})) e.setAttribute(k,attrs[k]); return e; }
const VZ_W=340, VZ_H=240, VZ_PAD={l:34,r:14,t:14,b:30};
function vzCss(name){ try{ return getComputedStyle(document.documentElement).getPropertyValue(name).trim()||name; }catch(_){ return name; } }
// named curves f(x, params)
const VIZ_FN={
  line:(x,p)=>(p.m==null?1:+p.m)*x+(p.b==null?0:+p.b),
  quadratic:(x,p)=>(p.a==null?1:+p.a)*x*x+(p.b==null?0:+p.b)*x+(p.c==null?0:+p.c),
  sigmoid:(x,p)=>1/(1+Math.exp(-(p.k==null?1:+p.k)*x)),
  gaussian:(x,p)=>{const mu=p.mu==null?0:+p.mu,s=Math.max(1e-6,p.sigma==null?1:+p.sigma);return Math.exp(-((x-mu)*(x-mu))/(2*s*s))/(s*Math.sqrt(2*Math.PI));},
  exp:(x,p)=>Math.exp((p.k==null?1:+p.k)*x),
  log:(x)=>Math.log(x),
  sine:(x)=>Math.sin(x),
  sinc:(x)=>Math.abs(x)<1e-9?1:Math.sin(x)/x,
  call:(x,p)=>Math.max(0,x-(p.k==null?0:+p.k)),   // long-call option payoff
  put:(x,p)=>Math.max(0,(p.k==null?0:+p.k)-x),    // long-put option payoff
};
// two-input surfaces, for the contour/heatmap kind
const VIZ_FN2D={
  bowl:(x,y)=>x*x+y*y,
  saddle:(x,y)=>x*x-y*y,
};
function renderViz(root){
  if(!root) return;
  root.querySelectorAll('.kviz[data-viz]').forEach(el=>{
    if(el.dataset.vizDone) return; el.dataset.vizDone='1';
    let spec; try{ spec=JSON.parse(el.dataset.viz); }catch(e){ return; }
    try{ buildViz(el, spec); }catch(e){ /* leave caption only */ }
  });
}
function buildViz(fig, spec){
  if(window.FIGS && FIGS[spec.kind]) return FIGS[spec.kind](fig, spec);   // interactive figures and maps: figures.js
  const svg=svgEl('svg',{viewBox:'0 0 '+VZ_W+' '+VZ_H,class:'kvizsvg',role:'img','aria-label':(spec.caption||('graph: '+(spec.kind||'plot')))});
  const plot=svgEl('g',{}); svg.appendChild(plot);
  // controls/state
  const state={}; (spec.controls||[]).forEach(c=>state[c.name]=(c.value==null?0:+c.value));
  // insert svg before the caption (figcaption is last child if present)
  const cap=fig.querySelector('figcaption');
  fig.insertBefore(svg, cap||null);
  const readout=document.createElement('div'); readout.className='kvizread';
  if(cap) fig.insertBefore(readout, cap); else fig.appendChild(readout);
  const draw=()=>{ while(plot.firstChild) plot.removeChild(plot.firstChild); drawViz(plot, spec, state, readout); };
  // controls UI
  if((spec.controls||[]).length || spec.kind==='descent'){
    const ctr=document.createElement('div'); ctr.className='kvizctrls';
    (spec.controls||[]).forEach(c=>{
      const row=document.createElement('label'); row.className='kvizctrl';
      const nm=document.createElement('span'); nm.className='kvizcn'; nm.textContent=c.label||c.name;
      const val=document.createElement('span'); val.className='kvizcv'; val.textContent=fmtNum(state[c.name]);
      const inp=document.createElement('input'); inp.type='range'; inp.min=c.min; inp.max=c.max; inp.step=(c.step==null?0.1:c.step); inp.value=state[c.name];
      inp.setAttribute('aria-label', c.label||c.name);
      inp.addEventListener('input',()=>{ state[c.name]=+inp.value; val.textContent=fmtNum(state[c.name]); draw(); });
      row.appendChild(nm); row.appendChild(inp); row.appendChild(val); ctr.appendChild(row);
    });
    if(spec.kind==='descent'){
      const btn=document.createElement('button'); btn.type='button'; btn.className='kvizbtn'; btn.textContent='▶ Step downhill';
      btn.addEventListener('click',()=>descentStep(spec,state,draw,btn)); ctr.appendChild(btn);
    }
    fig.insertBefore(ctr, cap||null);
  }
  draw();
}
function fmtNum(v){ const n=+v; if(!isFinite(n)) return '—'; return (Math.abs(n)>=100||Number.isInteger(n))?String(Math.round(n*100)/100):n.toFixed(2); }
// coordinate scales for a data box
function vzScales(xr,yr){
  const x0=VZ_PAD.l,x1=VZ_W-VZ_PAD.r,y0=VZ_PAD.t,y1=VZ_H-VZ_PAD.b;
  return { sx:v=>x0+(v-xr[0])/(xr[1]-xr[0])*(x1-x0), sy:v=>y1-(v-yr[0])/(yr[1]-yr[0])*(y1-y0), box:{x0,x1,y0,y1} };
}
function niceStep(r){ const span=Math.abs(r[1]-r[0])||1, raw=span/4, mag=Math.pow(10,Math.floor(Math.log10(raw))), n=raw/mag; return (n<1.5?1:n<3?2:n<7?5:10)*mag; }
function vzAxes(g,sc,xr,yr,opts){
  opts=opts||{};
  const line=vzCss('--line'), l3=vzCss('--l3');
  const bx=sc.box;
  // soft graph-paper gridlines (skipped where a plot draws its own grid)
  if(opts.grid!==false){
    const xs=niceStep(xr), ys=niceStep(yr);
    for(let x=Math.ceil(xr[0]/xs)*xs; x<=xr[1]+1e-9; x+=xs){ const px=sc.sx(x); g.appendChild(svgEl('line',{x1:px.toFixed(1),y1:bx.y0,x2:px.toFixed(1),y2:bx.y1,stroke:line,'stroke-width':1})); }
    for(let y=Math.ceil(yr[0]/ys)*ys; y<=yr[1]+1e-9; y+=ys){ const py=sc.sy(y); g.appendChild(svgEl('line',{x1:bx.x0,y1:py.toFixed(1),x2:bx.x1,y2:py.toFixed(1),stroke:line,'stroke-width':1})); }
  }
  // zero axes, a touch stronger than the grid
  if(yr[0]<0&&yr[1]>0){ const y=sc.sy(0); g.appendChild(svgEl('line',{x1:bx.x0,y1:y,x2:bx.x1,y2:y,stroke:l3,'stroke-width':1.2})); }
  if(xr[0]<0&&xr[1]>0){ const x=sc.sx(0); g.appendChild(svgEl('line',{x1:x,y1:bx.y0,x2:x,y2:bx.y1,stroke:l3,'stroke-width':1.2})); }
  // muted extent labels (kept minimal for a clean look)
  if(opts.labels!==false){
    const tick=(vx,vy,txt,dx,dy,anchor)=>{ const t=svgEl('text',{x:(sc.sx(vx)+(dx||0)).toFixed(1),y:(sc.sy(vy)+(dy||0)).toFixed(1),fill:l3,'font-size':8.5,'text-anchor':anchor||'middle','font-weight':500}); t.textContent=txt; g.appendChild(t); };
    tick(xr[0],yr[0],fmtNum(xr[0]),2,12,'start'); tick(xr[1],yr[0],fmtNum(xr[1]),-2,12,'end');
    tick(xr[0],yr[1],fmtNum(yr[1]),-4,3,'end'); tick(xr[0],yr[0],fmtNum(yr[0]),-4,3,'end');
  }
}
function vzPath(sc,fn,p,xr,n){ n=n||80; let d=''; for(let i=0;i<=n;i++){ const x=xr[0]+(xr[1]-xr[0])*i/n, y=fn(x,p); if(!isFinite(y)) continue; d+=(d?'L':'M')+sc.sx(x).toFixed(1)+' '+sc.sy(y).toFixed(1)+' '; } return d; }
function arrow(g,x1,y1,x2,y2,color,w){ g.appendChild(svgEl('line',{x1,y1,x2,y2,stroke:color,'stroke-width':w||2,'stroke-linecap':'round'}));
  const a=Math.atan2(y2-y1,x2-x1),h=7; [a+2.7,a-2.7].forEach(ang=>g.appendChild(svgEl('line',{x1:x2,y1:y2,x2:x2+h*Math.cos(ang),y2:y2+h*Math.sin(ang),stroke:color,'stroke-width':w||2,'stroke-linecap':'round'}))); }
function vzText(g,x,y,txt,color,size,anchor){ const t=svgEl('text',{x,y,fill:color,'font-size':size||10,'text-anchor':anchor||'start','font-weight':600}); t.textContent=txt; g.appendChild(t); }

function drawViz(g, spec, st, readout){
  const accent=vzCss('--accent'), ink=vzCss('--ink'), l2=vzCss('--l2');
  const kind=spec.kind;
  if(readout) readout.textContent='';
  // ---- function family (function / linline / sigmoid / gaussian) ----
  if(kind==='function'||kind==='linline'||kind==='sigmoid'||kind==='gaussian'){
    const fnName = kind==='linline'?'line':(kind==='gaussian'?'gaussian':(kind==='sigmoid'?'sigmoid':spec.fn||'line'));
    const fn=VIZ_FN[fnName]||VIZ_FN.line;
    const xr=spec.domain||[-6,6]; const p=Object.assign({},spec.params||{},st);
    // y-range: explicit or sampled
    let yr=spec.yrange; if(!yr){ let lo=Infinity,hi=-Infinity; for(let i=0;i<=60;i++){ const y=fn(xr[0]+(xr[1]-xr[0])*i/60,p); if(isFinite(y)){lo=Math.min(lo,y);hi=Math.max(hi,y);} } if(!isFinite(lo)){lo=-1;hi=1;} const pad=(hi-lo||1)*0.15; yr=[lo-pad,hi+pad]; }
    const sc=vzScales(xr,yr); vzAxes(g,sc,xr,yr);
    if(spec.shade){ // area under curve to y=0 (or yr[0])
      const base=Math.max(yr[0],0); let d='M'+sc.sx(xr[0])+' '+sc.sy(base)+' ';
      for(let i=0;i<=80;i++){ const x=xr[0]+(xr[1]-xr[0])*i/80,y=fn(x,p); if(isFinite(y)) d+='L'+sc.sx(x).toFixed(1)+' '+sc.sy(y).toFixed(1)+' '; }
      d+='L'+sc.sx(xr[1])+' '+sc.sy(base)+' Z'; g.appendChild(svgEl('path',{d,fill:accent,'fill-opacity':0.14,stroke:'none'})); }
    g.appendChild(svgEl('path',{d:vzPath(sc,fn,p,xr),fill:'none',stroke:accent,'stroke-width':2.4,'stroke-linejoin':'round'}));
    if(kind==='linline'&&readout) readout.textContent='y = '+fmtNum(p.m==null?1:p.m)+'·x '+((p.b==null?0:+p.b)>=0?'+ ':'− ')+fmtNum(Math.abs(p.b==null?0:p.b));
    if(kind==='gaussian'&&readout) readout.textContent='μ = '+fmtNum(p.mu||0)+',  σ = '+fmtNum(p.sigma==null?1:p.sigma);
    return;
  }
  // ---- tangent: curve + draggable point + tangent line (derivative) ----
  if(kind==='tangent'){
    const fn=VIZ_FN[spec.fn||'quadratic'], p=spec.params||{a:0.25,b:0,c:0};
    const xr=spec.domain||[-6,6]; let lo=Infinity,hi=-Infinity; for(let i=0;i<=60;i++){const y=fn(xr[0]+(xr[1]-xr[0])*i/60,p);lo=Math.min(lo,y);hi=Math.max(hi,y);} const pad=(hi-lo||1)*0.12; const yr=spec.yrange||[lo-pad,hi+pad];
    const sc=vzScales(xr,yr); vzAxes(g,sc,xr,yr);
    g.appendChild(svgEl('path',{d:vzPath(sc,fn,p,xr),fill:'none',stroke:l2,'stroke-width':2}));
    const x0=st.x==null?1:st.x, h=0.001, slope=(fn(x0+h,p)-fn(x0-h,p))/(2*h), y0=fn(x0,p);
    const tx0=xr[0],tx1=xr[1]; // tangent across view
    g.appendChild(svgEl('line',{x1:sc.sx(tx0),y1:sc.sy(y0+slope*(tx0-x0)),x2:sc.sx(tx1),y2:sc.sy(y0+slope*(tx1-x0)),stroke:accent,'stroke-width':2.2}));
    g.appendChild(svgEl('circle',{cx:sc.sx(x0),cy:sc.sy(y0),r:4.5,fill:accent}));
    if(readout) readout.textContent='slope at x='+fmtNum(x0)+'  →  dy/dx = '+fmtNum(slope);
    return;
  }
  // ---- points: scatter (+ optional least-squares fit) ----
  if(kind==='points'){
    const pts=spec.pts||[]; const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);
    const xr=spec.domain||[Math.min(...xs)-1,Math.max(...xs)+1], yr=spec.yrange||[Math.min(...ys)-1,Math.max(...ys)+1];
    const sc=vzScales(xr,yr); vzAxes(g,sc,xr,yr);
    if(spec.fit&&pts.length>1){ const n=pts.length,sX=xs.reduce((a,b)=>a+b,0),sY=ys.reduce((a,b)=>a+b,0),sXY=pts.reduce((a,p)=>a+p[0]*p[1],0),sXX=xs.reduce((a,x)=>a+x*x,0);
      const m=(n*sXY-sX*sY)/(n*sXX-sX*sX), b=(sY-m*sX)/n;
      g.appendChild(svgEl('line',{x1:sc.sx(xr[0]),y1:sc.sy(m*xr[0]+b),x2:sc.sx(xr[1]),y2:sc.sy(m*xr[1]+b),stroke:accent,'stroke-width':2.2}));
      if(readout) readout.textContent='best fit: y = '+fmtNum(m)+'·x '+(b>=0?'+ ':'− ')+fmtNum(Math.abs(b)); }
    pts.forEach(pt=>g.appendChild(svgEl('circle',{cx:sc.sx(pt[0]),cy:sc.sy(pt[1]),r:3.5,fill:ink,'fill-opacity':0.75})));
    return;
  }
  // ---- bars: values or softmax(values) ----
  if(kind==='bars'){
    let vals=(spec.values||[]).slice(); const labels=spec.labels||vals.map((_,i)=>String(i+1));
    if(spec.softmax){ const mx=Math.max(...vals); const ex=vals.map(v=>Math.exp(v-mx)); const s=ex.reduce((a,b)=>a+b,0); vals=ex.map(v=>v/s); }
    const hi=Math.max(...vals,spec.softmax?1:0.0001); const x0=VZ_PAD.l,x1=VZ_W-VZ_PAD.r,y0=VZ_PAD.t,y1=VZ_H-VZ_PAD.b;
    g.appendChild(svgEl('line',{x1:x0,y1:y1,x2:x1,y2:y1,stroke:vzCss('--l3'),'stroke-width':1}));
    const n=vals.length, gap=8, bw=(x1-x0-gap*(n+1))/n;
    vals.forEach((v,i)=>{ const bx=x0+gap+i*(bw+gap), bh=(v/hi)*(y1-y0);
      g.appendChild(svgEl('rect',{x:bx,y:y1-bh,width:bw,height:bh,rx:3,fill:accent,'fill-opacity':0.85}));
      vzText(g,bx+bw/2,y1+11,labels[i],vzCss('--l2'),9,'middle');
      vzText(g,bx+bw/2,y1-bh-4,spec.softmax?v.toFixed(2):fmtNum(v),ink,9,'middle'); });
    return;
  }
  // ---- vectors: arrows from origin ----
  if(kind==='vectors'||kind==='vectoradd'||kind==='dotproduct'){
    const R=spec.range||5; const xr=[-R,R],yr=[-R,R]; const sc=vzScales(xr,yr); vzAxes(g,sc,xr,yr);
    const colors=[accent,vzCss('--l2'),vzCss('--second'),vzCss('--fourth')];
    if(kind==='vectors'){ (spec.vecs||[]).forEach((v,i)=>{ arrow(g,sc.sx(0),sc.sy(0),sc.sx(v[0]),sc.sy(v[1]),colors[i%colors.length],2.4); if(v[2])vzText(g,sc.sx(v[0])+4,sc.sy(v[1]),v[2],colors[i%colors.length],11);}); return; }
    if(kind==='vectoradd'){ const ax=st.ax==null?3:st.ax,ay=st.ay==null?1:st.ay,bx=st.bx==null?1:st.bx,by=st.by==null?2:st.by;
      arrow(g,sc.sx(0),sc.sy(0),sc.sx(ax),sc.sy(ay),accent,2.4); vzText(g,sc.sx(ax)+3,sc.sy(ay),'a',accent,11);
      arrow(g,sc.sx(ax),sc.sy(ay),sc.sx(ax+bx),sc.sy(ay+by),colors[1],2); vzText(g,sc.sx(ax+bx/2)+3,sc.sy(ay+by/2),'b',colors[1],10);
      arrow(g,sc.sx(0),sc.sy(0),sc.sx(ax+bx),sc.sy(ay+by),vzCss('--second'),2.4); vzText(g,sc.sx(ax+bx)+3,sc.sy(ay+by),'a+b',vzCss('--second'),11);
      if(readout) readout.textContent='a+b = ('+fmtNum(ax+bx)+', '+fmtNum(ay+by)+')'; return; }
    if(kind==='dotproduct'){ const la=st.la==null?3:st.la, lb=st.lb==null?3:st.lb, th=(st.theta==null?45:st.theta)*Math.PI/180;
      const ax=la,ay=0,bx=lb*Math.cos(th),by=lb*Math.sin(th);
      arrow(g,sc.sx(0),sc.sy(0),sc.sx(ax),sc.sy(ay),accent,2.4); vzText(g,sc.sx(ax)+3,sc.sy(ay)+12,'a',accent,11);
      arrow(g,sc.sx(0),sc.sy(0),sc.sx(bx),sc.sy(by),colors[1],2.4); vzText(g,sc.sx(bx)+3,sc.sy(by),'b',colors[1],11);
      const proj=lb*Math.cos(th); g.appendChild(svgEl('line',{x1:sc.sx(proj),y1:sc.sy(0),x2:sc.sx(bx),y2:sc.sy(by),stroke:vzCss('--l3'),'stroke-width':1,'stroke-dasharray':'3 3'}));
      if(readout) readout.textContent='a·b = '+fmtNum(la*lb*Math.cos(th))+'   (|a||b|cosθ, θ='+fmtNum(st.theta==null?45:st.theta)+'°)'; return; }
  }
  // ---- lintransform: unit grid + square under a 2x2 matrix ----
  if(kind==='lintransform'){
    const R=spec.range||4; const xr=[-R,R],yr=[-R,R]; const sc=vzScales(xr,yr);
    const a=st.a==null?1:st.a,b=st.b==null?0:st.b,c=st.c==null?0:st.c,d=st.d==null?1:st.d;
    const line=vzCss('--line'); // faint original grid
    for(let i=-R;i<=R;i++){ g.appendChild(svgEl('line',{x1:sc.sx(i),y1:sc.sy(-R),x2:sc.sx(i),y2:sc.sy(R),stroke:line,'stroke-width':1})); g.appendChild(svgEl('line',{x1:sc.sx(-R),y1:sc.sy(i),x2:sc.sx(R),y2:sc.sy(i),stroke:line,'stroke-width':1})); }
    vzAxes(g,sc,xr,yr,{grid:false,labels:false});
    const T=(x,y)=>[a*x+b*y,c*x+d*y]; // transformed grid (a few lines)
    const tcol=vzCss('--l3');
    for(let i=-R;i<=R;i++){ const p1=T(i,-R),p2=T(i,R),p3=T(-R,i),p4=T(R,i);
      g.appendChild(svgEl('line',{x1:sc.sx(p1[0]),y1:sc.sy(p1[1]),x2:sc.sx(p2[0]),y2:sc.sy(p2[1]),stroke:tcol,'stroke-width':i===0?1.5:0.7,'stroke-opacity':0.6}));
      g.appendChild(svgEl('line',{x1:sc.sx(p3[0]),y1:sc.sy(p3[1]),x2:sc.sx(p4[0]),y2:sc.sy(p4[1]),stroke:tcol,'stroke-width':i===0?1.5:0.7,'stroke-opacity':0.6})); }
    // transformed unit square (area = |det|)
    const sq=[[0,0],[1,0],[1,1],[0,1]].map(P=>T(P[0],P[1]));
    g.appendChild(svgEl('polygon',{points:sq.map(P=>sc.sx(P[0])+','+sc.sy(P[1])).join(' '),fill:accent,'fill-opacity':0.18,stroke:accent,'stroke-width':1.5}));
    const e1=T(1,0),e2=T(0,1); arrow(g,sc.sx(0),sc.sy(0),sc.sx(e1[0]),sc.sy(e1[1]),accent,2.4); arrow(g,sc.sx(0),sc.sy(0),sc.sx(e2[0]),sc.sy(e2[1]),vzCss('--second'),2.4);
    if(readout) readout.textContent='det = ad − bc = '+fmtNum(a*d-b*c)+'   (area of the shaded square)';
    return;
  }
  // ---- descent: convex curve with a ball that steps downhill ----
  if(kind==='descent'){
    const fn=VIZ_FN.quadratic, p=spec.params||{a:0.5,b:0,c:0}; const xr=spec.domain||[-5,5];
    let lo=Infinity,hi=-Infinity; for(let i=0;i<=60;i++){const y=fn(xr[0]+(xr[1]-xr[0])*i/60,p);lo=Math.min(lo,y);hi=Math.max(hi,y);} const yr=spec.yrange||[lo-0.5,hi*1.05];
    const sc=vzScales(xr,yr); vzAxes(g,sc,xr,yr);
    g.appendChild(svgEl('path',{d:vzPath(sc,fn,p,xr),fill:'none',stroke:l2,'stroke-width':2}));
    if(st._x==null) st._x=(spec.start==null?-4:spec.start);
    const x=st._x, y=fn(x,p); g.appendChild(svgEl('circle',{cx:sc.sx(x),cy:sc.sy(y),r:5.5,fill:accent}));
    const slope=2*p.a*x+(p.b||0);
    if(readout) readout.textContent='x = '+fmtNum(x)+',  loss = '+fmtNum(y)+',  slope = '+fmtNum(slope)+',  η = '+fmtNum(st.eta==null?0.1:st.eta);
    return;
  }
  // ---- contour: a 2-D surface f(x,y) as a heatmap, with the gradient arrow ----
  if(kind==='contour'){
    const R=spec.range||3; const xr=[-R,R],yr=[-R,R]; const sc=vzScales(xr,yr);
    const f2=VIZ_FN2D[spec.fn||'bowl']; const N=spec.cells||16;
    const bx=sc.box, cw=(bx.x1-bx.x0)/N, ch=(bx.y1-bx.y0)/N;
    let mx=1e-9; const vals=[];
    for(let i=0;i<N;i++){ vals[i]=[]; for(let j=0;j<N;j++){
      const xv=xr[0]+(i+0.5)/N*(xr[1]-xr[0]), yv=yr[1]-(j+0.5)/N*(yr[1]-yr[0]);
      const v=f2(xv,yv); vals[i][j]=v; if(v>mx)mx=v; } }
    for(let i=0;i<N;i++)for(let j=0;j<N;j++){ const op=Math.max(0,Math.min(0.85,vals[i][j]/mx));
      g.appendChild(svgEl('rect',{x:(bx.x0+i*cw).toFixed(1),y:(bx.y0+j*ch).toFixed(1),width:(cw+0.5).toFixed(1),height:(ch+0.5).toFixed(1),fill:accent,'fill-opacity':op.toFixed(3),stroke:'none'})); }
    vzAxes(g,sc,xr,yr,{grid:false,labels:false});
    if(spec.arrow!==false){ const px=spec.point?spec.point[0]:1.4, py=spec.point?spec.point[1]:1.1, h=0.01;
      const gx=(f2(px+h,py)-f2(px-h,py))/(2*h), gy=(f2(px,py+h)-f2(px,py-h))/(2*h);
      const len=Math.hypot(gx,gy)||1, L=R*0.32;
      g.appendChild(svgEl('circle',{cx:sc.sx(px),cy:sc.sy(py),r:3.5,fill:ink}));
      arrow(g,sc.sx(px),sc.sy(py),sc.sx(px+gx/len*L),sc.sy(py+gy/len*L),ink,2.4);
      vzText(g,sc.sx(px+gx/len*L)+3,sc.sy(py+gy/len*L),'∇f',ink,11); }
    if(readout) readout.textContent='darker = higher ground; ∇f points straight uphill';
    return;
  }
  // ---- lines: several straight lines, marking where the first two cross (a linear system) ----
  if(kind==='lines'){
    const R=spec.range||6, xr=[-R,R], lines=spec.lines||[]; let lo=Infinity,hi=-Infinity;
    lines.forEach(L=>[xr[0],xr[1]].forEach(x=>{ const y=L[0]*x+L[1]; lo=Math.min(lo,y); hi=Math.max(hi,y); }));
    if(!isFinite(lo)){lo=-R;hi=R;} const pad=(hi-lo||1)*0.12; const yr=spec.yrange||[lo-pad,hi+pad];
    const sc=vzScales(xr,yr); vzAxes(g,sc,xr,yr);
    const cols=[accent,vzCss('--second'),vzCss('--third')];
    lines.forEach((L,i)=>g.appendChild(svgEl('line',{x1:sc.sx(xr[0]),y1:sc.sy(L[0]*xr[0]+L[1]),x2:sc.sx(xr[1]),y2:sc.sy(L[0]*xr[1]+L[1]),stroke:cols[i%cols.length],'stroke-width':2.2})));
    if(lines.length>=2){ const[m1,b1]=lines[0],[m2,b2]=lines[1]; if(Math.abs(m1-m2)>1e-9){ const ix=(b2-b1)/(m1-m2), iy=m1*ix+b1;
      g.appendChild(svgEl('circle',{cx:sc.sx(ix),cy:sc.sy(iy),r:4.5,fill:ink}));
      if(readout) readout.textContent='solution: x = '+fmtNum(ix)+',  y = '+fmtNum(iy); } }
    return;
  }
  // ---- curves: several named functions overlaid, with a legend ----
  if(kind==='curves'){
    const curves=spec.curves||[], xr=spec.domain||[-6,6];
    let lo=Infinity,hi=-Infinity;
    curves.forEach(cv=>{ const fn=VIZ_FN[cv.fn||'line']; for(let i=0;i<=60;i++){ const y=fn(xr[0]+(xr[1]-xr[0])*i/60,cv.params||{}); if(isFinite(y)){lo=Math.min(lo,y);hi=Math.max(hi,y);} } });
    if(!isFinite(lo)){lo=-1;hi=1;} const pad=(hi-lo||1)*0.12; const yr=spec.yrange||[lo<0?lo-pad:0, hi+pad];
    const sc=vzScales(xr,yr); vzAxes(g,sc,xr,yr);
    const cols=[accent,vzCss('--third'),vzCss('--second'),vzCss('--fourth')];
    curves.forEach((cv,i)=> g.appendChild(svgEl('path',{d:vzPath(sc,VIZ_FN[cv.fn||'line'],cv.params||{},xr),fill:'none',stroke:cols[i%cols.length],'stroke-width':2.4,'stroke-linejoin':'round'})));
    curves.forEach((cv,i)=>{ if(!cv.label) return; const ly=sc.box.y0+11+i*14, lx=sc.box.x0+8;
      g.appendChild(svgEl('line',{x1:lx,y1:ly,x2:lx+14,y2:ly,stroke:cols[i%cols.length],'stroke-width':3,'stroke-linecap':'round'}));
      vzText(g,lx+19,ly+3.5,cv.label,ink,9.5); });
    return;
  }
  // ---- network: a neuron / layered neural net as nodes-and-edges ----
  if(kind==='network'){
    const layers=spec.layers||[3,4,2], nL=layers.length;
    const x0=VZ_PAD.l, x1=VZ_W-VZ_PAD.r, y0=VZ_PAD.t+8, y1=VZ_H-VZ_PAD.b-(spec.labels?12:0);
    const colX=i=> nL===1? (x0+x1)/2 : x0+i/(nL-1)*(x1-x0);
    const pos=layers.map((n,i)=>{ const x=colX(i); const col=[];
      for(let j=0;j<n;j++){ const y= n===1? (y0+y1)/2 : y0+j/(n-1)*(y1-y0); col.push([x,y]); } return col; });
    const card=vzCss('--card');
    for(let i=0;i<nL-1;i++) for(const a of pos[i]) for(const b of pos[i+1])
      g.appendChild(svgEl('line',{x1:a[0].toFixed(1),y1:a[1].toFixed(1),x2:b[0].toFixed(1),y2:b[1].toFixed(1),stroke:vzCss('--line'),'stroke-width':1}));
    pos.forEach((col,i)=> col.forEach(p=> g.appendChild(svgEl('circle',{cx:p[0].toFixed(1),cy:p[1].toFixed(1),r:8,fill:(i===nL-1?accent:card),stroke:accent,'stroke-width':2})) ));
    if(spec.labels) spec.labels.forEach((lab,i)=> vzText(g,colX(i),y1+13,lab,l2,9,'middle'));
    return;
  }
  // ---- states: a Markov / state-transition diagram (nodes + directed, labelled edges + self-loops) ----
  // spec.states:[label,...]; spec.edges:[[fromIdx,toIdx,'prob'],...]
  if(kind==='states'){
    const S=spec.states||[]; const n=S.length; if(!n) return;
    const cx=VZ_W/2, cy=VZ_H/2-4, R=Math.min(VZ_W,VZ_H)*0.31;
    const nr=clamp(Math.min(R*0.62, (VZ_W-44)/(n+1)), 18, 32);
    const ang=i=> n===2 ? (i?0:Math.PI) : (-Math.PI/2 + i/n*Math.PI*2);
    const pos=S.map((_,i)=>{ if(n===1) return [cx,cy]; const a=ang(i); return [cx+Math.cos(a)*R, cy+Math.sin(a)*R]; });
    const card=vzCss('--card');
    const arrowhead=(x,y,a)=>{ const hs=7; [a+2.6,a-2.6].forEach(an=> g.appendChild(svgEl('line',{x1:x.toFixed(1),y1:y.toFixed(1),x2:(x+hs*Math.cos(an)).toFixed(1),y2:(y+hs*Math.sin(an)).toFixed(1),stroke:l2,'stroke-width':1.6,'stroke-linecap':'round'}))); };
    (spec.edges||[]).forEach(e=>{ const fi=e[0], ti=e[1], lab=(e[2]==null?'':String(e[2]));
      if(fi===ti){                                   // self-loop just outside the node, pointing away from centre
        const [x,y]=pos[fi]; const oa=(n===1)?(-Math.PI/2):ang(fi); const ox=Math.cos(oa), oy=Math.sin(oa);
        const lr=nr*0.62, lx=x+ox*(nr+lr*0.7), ly=y+oy*(nr+lr*0.7);
        g.appendChild(svgEl('circle',{cx:lx.toFixed(1),cy:ly.toFixed(1),r:lr.toFixed(1),fill:'none',stroke:l2,'stroke-width':1.6}));
        arrowhead(x+ox*nr, y+oy*nr, oa+Math.PI*0.6);
        if(lab) vzText(g,(lx+ox*lr).toFixed(1),(ly+oy*lr+3).toFixed(1),lab,ink,9.5,'middle');
      } else {                                       // curved directed edge (offset so reverse edges separate)
        const a=pos[fi], b=pos[ti]; const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy)||1; const ux=dx/len,uy=dy/len, px=-uy,py=ux, off=13;
        const sx=a[0]+ux*nr+px*4, sy=a[1]+uy*nr+py*4, ex=b[0]-ux*nr+px*4, ey=b[1]-uy*nr+py*4;
        const mx=(sx+ex)/2+px*off, my=(sy+ey)/2+py*off;
        g.appendChild(svgEl('path',{d:'M'+sx.toFixed(1)+' '+sy.toFixed(1)+' Q'+mx.toFixed(1)+' '+my.toFixed(1)+' '+ex.toFixed(1)+' '+ey.toFixed(1),fill:'none',stroke:l2,'stroke-width':1.6}));
        arrowhead(ex,ey,Math.atan2(ey-my,ex-mx));
        if(lab) vzText(g,(mx+px*3).toFixed(1),(my+py*3+3).toFixed(1),lab,ink,9.5,'middle');
      }
    });
    pos.forEach((p,i)=>{ g.appendChild(svgEl('circle',{cx:p[0].toFixed(1),cy:p[1].toFixed(1),r:nr.toFixed(1),fill:card,stroke:accent,'stroke-width':2}));
      vzText(g,p[0].toFixed(1),(p[1]+3.5).toFixed(1),S[i],ink,11,'middle'); });
    return;
  }
  // ---- flow: a boxes-and-arrows flowchart. spec.nodes:[{label,col,row,hl?}]; spec.edges:[[from,to,'label'?],...] ----
  // Nodes sit on a col×row grid (0-indexed); edges draw directed arrows between box edges. Good for
  // chains, branches and 2×2s. Labels wrap to two short lines; `hl` fills a box with the accent colour.
  if(kind==='flow'){
    const N=spec.nodes||[]; if(!N.length) return;
    const card=vzCss('--card');
    const ncol=Math.max(1,...N.map(n=>(n.col||0)+1)), nrow=Math.max(1,...N.map(n=>(n.row||0)+1));
    const padL=12,padR=12,padT=16,padB=16, cw=(VZ_W-padL-padR)/ncol, chh=(VZ_H-padT-padB)/nrow;
    const bw=Math.min(cw-12, 132), bh=Math.min(chh-14, 46);
    const rowH=nrow===1?bh+14:chh;                  // a single row needs no tall empty frame
    const P=N.map(n=>[padL+((n.col||0)+0.5)*cw, padT+((n.row||0)+0.5)*rowH]);
    if(nrow===1&&g.ownerSVGElement) g.ownerSVGElement.setAttribute('viewBox','0 0 '+VZ_W+' '+(padT+padB+rowH).toFixed(0));
    const wrap=(s,mx)=>{ const out=[]; let cur=''; String(s).split(/\s+/).forEach(w=>{
      if((cur+' '+w).trim().length>mx){ if(cur) out.push(cur); cur=w; } else cur=(cur+' '+w).trim(); });
      if(cur) out.push(cur); return out.slice(0,2); };
    const ahead=(x,y,a)=>{ const hs=6.5; [a+2.6,a-2.6].forEach(an=> g.appendChild(svgEl('line',{x1:x.toFixed(1),y1:y.toFixed(1),x2:(x+hs*Math.cos(an)).toFixed(1),y2:(y+hs*Math.sin(an)).toFixed(1),stroke:l2,'stroke-width':1.6,'stroke-linecap':'round'}))); };
    const edge=(p,ux,uy)=>{ const tx=Math.abs(ux)<1e-6?1e9:(bw/2)/Math.abs(ux), ty=Math.abs(uy)<1e-6?1e9:(bh/2)/Math.abs(uy), t=Math.min(tx,ty); return [p[0]+ux*t, p[1]+uy*t]; };
    (spec.edges||[]).forEach(e=>{ const a=P[e[0]], b=P[e[1]]; if(!a||!b) return;
      const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy)||1, ux=dx/len,uy=dy/len;
      const s=edge(a,ux,uy), en=edge(b,-ux,-uy);
      g.appendChild(svgEl('line',{x1:s[0].toFixed(1),y1:s[1].toFixed(1),x2:en[0].toFixed(1),y2:en[1].toFixed(1),stroke:l2,'stroke-width':1.6}));
      ahead(en[0],en[1],Math.atan2(en[1]-s[1],en[0]-s[0]));
      if(e[2]!=null&&e[2]!==''){ const lab=String(e[2]), mx=(s[0]+en[0])/2, my=(s[1]+en[1])/2, w=lab.length*4.9+10;  // a pill keeps the edge label legible over boxes/lines
        g.appendChild(svgEl('rect',{x:(mx-w/2).toFixed(1),y:(my-8).toFixed(1),width:w.toFixed(1),height:'14',rx:'7',fill:card,stroke:vzCss('--line'),'stroke-width':'0.75'}));
        vzText(g,mx.toFixed(1),(my+2).toFixed(1),lab,l2,8.5,'middle'); } });
    N.forEach((n,i)=>{ const p=P[i], hl=!!n.hl;
      g.appendChild(svgEl('rect',{x:(p[0]-bw/2).toFixed(1),y:(p[1]-bh/2).toFixed(1),width:bw.toFixed(1),height:bh.toFixed(1),rx:9,fill:hl?accent:card,stroke:accent,'stroke-width':2}));
      const lines=wrap(n.label||'',17), tc=hl?'#fff':ink, y0=p[1]-(lines.length-1)*6+3.5;
      lines.forEach((ln,k)=> vzText(g,p[0].toFixed(1),(y0+k*12).toFixed(1),ln,tc,9.5,'middle')); });
    return;
  }
  // ---- series: plot a given list of y-values as a line, with an optional dashed reference line ----
  // spec.ys:[...]; spec.ref (a horizontal guide); spec.refLabel; spec.domain/yrange optional
  if(kind==='series'){
    const ys=(spec.ys||[]).map(Number).filter(v=>isFinite(v)); const n=ys.length; if(!n) return;
    const xr=spec.domain||[0, n>1?n-1:1];
    let lo=Math.min(...ys), hi=Math.max(...ys); if(spec.ref!=null){ lo=Math.min(lo,spec.ref); hi=Math.max(hi,spec.ref); }
    if(!isFinite(lo)){ lo=0; hi=1; } const pad=(hi-lo||1)*0.12; const yr=spec.yrange||[lo-pad,hi+pad];
    const sc=vzScales(xr,yr); vzAxes(g,sc,xr,yr);
    if(spec.ref!=null){ const y=sc.sy(spec.ref); g.appendChild(svgEl('line',{x1:sc.box.x0,y1:y.toFixed(1),x2:sc.box.x1,y2:y.toFixed(1),stroke:l2,'stroke-width':1.2,'stroke-dasharray':'4 3'}));
      if(spec.refLabel) vzText(g,sc.box.x1-2,(y-4).toFixed(1),spec.refLabel,l2,9,'end'); }
    let d=''; ys.forEach((v,i)=>{ const x=xr[0]+(xr[1]-xr[0])*(n>1?i/(n-1):0); d+=(d?'L':'M')+sc.sx(x).toFixed(1)+' '+sc.sy(v).toFixed(1)+' '; });
    g.appendChild(svgEl('path',{d,fill:'none',stroke:accent,'stroke-width':2.2,'stroke-linejoin':'round'}));
    return;
  }
}
function descentStep(spec,st,draw,btn){
  const p=spec.params||{a:0.5,b:0,c:0}; const eta=st.eta==null?0.1:st.eta;
  if(st._x==null) st._x=(spec.start==null?-4:spec.start);
  const reduce=(typeof window!=='undefined'&&window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  if(reduce){ for(let k=0;k<12;k++){ st._x-=eta*(2*p.a*st._x+(p.b||0)); } draw(); return; }
  let i=0; const tick=()=>{ const slope=2*p.a*st._x+(p.b||0); st._x=st._x-eta*slope; draw(); i++;
    if(i<12 && Math.abs(eta*slope)>0.002) requestAnimationFrame(()=>setTimeout(tick,90)); };
  tick();
}

function gradeCurrent(q){
  const id=session.review[session.reviewIdx]; schedule(id,q,false);
  session.stats.reviewed++; touchDay('review');
  awardXp(q===0?2:(q===1?6:(q===2?10:12)));
  if(q===0){ session.review.push(id); }           // resurface later this session
  if(q>=2 && !session.justLearned.includes(id)) session.justLearned.push(id);
  afterCardAction();
}
function discoverCurrent(q){
  const id=session.discover[session.discoverIdx]; const wasNew=isNew(id);
  schedule(id,q,true);
  if(wasNew){ resetDailyIfNeeded(); settings.daily.count++; session.stats.learned++; touchDay('learn'); }
  session.justLearned.push(id); awardXp(q===3?6:10);
  afterCardAction();
}
function afterCardAction(){ advancePhase(); persistAll(); checkAchievements(); renderLearn(); }

// ===== quiz types: mc (multiple-choice, default) · num (type a number) · detail (type the answer) =====
function quizType(qz){ return (qz && qz.type) || 'mc'; }
function normAns(s){ return String(s==null?'':s).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9%]+/g,' ').trim(); }
// what a typed number can mean. Comma and point both work as the decimal sign. "1,250" can be 1.25 or 1250, so both count.
function decReadings(t){
  t=t.replace(/[.,]+$/,''); const seps=t.match(/[.,]/g)||[], last=seps[seps.length-1];
  if(!seps.length) return [Number(t)];
  if(new Set(seps).size===2) return seps.indexOf(last)<seps.length-1?[]:[Number(t.split(last==='.'?',':'.').join('').replace(last,'.'))];   // 1.234,5 and 1,234.5
  if(seps.length>1) return /^\d{1,3}([.,]\d{3})+$/.test(t)?[Number(t.replace(/[.,]/g,''))]:[];
  const out=[Number(t.replace(',','.'))]; if(/^[1-9]\d{0,2}[.,]\d{3}$/.test(t)) out.push(Number(t.replace(/[.,]/,'')));
  return out;
}
const plainMinus=s=>String(s==null?'':s).replace(/[\u2010-\u2015\u2212\uFE63\uFF0D]/g,'-').replace(/\bminus\s*/gi,'-');
// all readings of an answer such as "−2,5", "$20,000", "x = 3", "1/6" or "11 %"; empty when there is no number in it
function numReadings(s){
  const m=plainMinus(s).replace(/^.*=/,'').replace(/[\s'’$€£¥]/g,'').match(/^[^\d.,+-]*([+-]?)(\d[\d.,]*|[.,]\d+)(?:e([+-]?\d+))?(?:\/(\d[\d.,]*))?(%?)/i); if(!m) return [];
  let v=decReadings(m[2]); if(m[3]) v=v.map(x=>x*Math.pow(10,+m[3])); if(m[4]){ const d=decReadings(m[4]); v=v.flatMap(x=>d.map(y=>x/y)); }
  return v.map(x=>m[1]==='-'?-x:x).filter(isFinite).map(x=>({v:x,pct:!!m[5]}));
}
// formulas: "F = m·a" equals "F=ma", "½ m v²" equals "1/2mv^2"
function normFormula(s){ return plainMinus(s).toLowerCase().normalize('NFKD').replace(/\u2044/g,'/').replace(/(\d),(\d)/g,'$1.$2').replace(/[\s*·×⋅^()]/g,''); }
// grade a response. mc: resp is the chosen index. num: resp is a string/number (tolerance, default ±2%).
// detail: resp is free text, matched leniently against qz.answer + qz.accept[].
function gradeQuizAnswer(qz, resp){
  const t=quizType(qz);
  if(t==='num'){ const a=Number(qz.answer), share=Math.abs(a)<=1&&!/%|percent/i.test(qz.unit||'');   // "11%" is a right way to write 0.11
    const tol=(qz.tol!=null)?Math.abs(qz.tol):Math.max(1e-9, Math.abs(a)*0.02);
    return numReadings(resp).some(r=>Math.abs((r.pct&&share?r.v/100:r.v)-a)<=tol+1e-9); }
  if(t==='detail'){ const got=normAns(resp); if(!got) return false;
    const ans=plainMinus(qz.answer); if(/-/.test(ans)&&/^[\s\d,()[\]-]+$/.test(ans)) return (plainMinus(resp).match(/-?\d+/g)||[]).join()===ans.match(/-?\d+/g).join();   // number pairs: the signs count
    const f=normFormula(resp), fs=[qz.answer].concat(qz.accept||[]).filter(x=>x!=null).map(normFormula); if(/=|\^/.test(qz.answer)) return fs.includes(f.replace(/^[^=]*=/,''))||fs.some(x=>x===f||(x.length>3&&f.includes(x)));
    const accept=[qz.answer].concat(qz.accept||[]).filter(x=>x!=null).map(normAns).filter(Boolean);
    return accept.some(a=> a===got || (a.length>3 && got.includes(a)) || (got.length>3 && a.includes(got)) ); }
  return Number(resp)===Number(qz.answer);
}
function fmtNum(n){ const p=String(n).replace('-','−').split('.'); if(Math.abs(n)>=1e4) p[0]=p[0].replace(/\B(?=(\d{3})+$)/g,'\u202f'); return p.join('.'); }
// a typed answer. Number pads on phones have no minus key, so numbers get a ± button.
function answerInput(id,isNum,ph){ const i='<input id="'+id+'" class="qzin" type="text" inputmode="'+(isNum?'decimal':'text')+'" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="'+ph+'">';
  return isNum?'<div class="qznum">'+i+'<button type="button" class="qzsign" aria-label="Switch between plus and minus">±</button></div>':i; }
// calls cb(text) on the button or Enter; asks again when a number question gets no number
function wireAnswer(inp,btn,isNum,cb){
  const go=()=>{ const r=inp.value||''; if(!r.trim()) return; if(isNum&&!numReadings(r).length){ toast('Type a number, for example 2.5 or −3.'); return; } cb(r); };
  btn.onclick=go; inp.onkeydown=(e)=>{ if(e.key==='Enter'){ e.preventDefault(); go(); } };
  const s=inp.parentNode.querySelector('.qzsign'); if(s){ s.onmousedown=e=>e.preventDefault(); s.onclick=()=>{ const v=plainMinus(inp.value).trim(); inp.value=v[0]==='-'?v.slice(1).trim():'−'+v; inp.focus(); inp.setSelectionRange(inp.value.length,inp.value.length); }; }
}
function quizSolution(qz){ const t=quizType(qz);
  if(t==='mc') return (qz.choices&&qz.choices[qz.answer])||'';
  if(t==='num') return fmtNum(qz.answer)+(qz.unit?(' '+qz.unit):'');
  return String(qz.answer); }
// Options are shown in a shuffled order that is stable for the day, so the redraw after answering keeps them in
// place. data-i and st.resp stay indices into qz.choices; only the display order changes.
function optionOrder(qz){ const day=todayStr(), key=i=>hashStr(day+'|'+(qz.q||'')+'|'+i+'|'+qz.choices[i]+'|');
  return (qz.choices||[]).map((_,i)=>i).sort((a,b)=>key(a)-key(b)||a-b); }
// true when the right option is the longest one, which lets a reader guess it without knowing the card
function lengthGivesAway(qz){ if(quizType(qz)!=='mc') return false; const n=qz.choices.map(c=>String(c).length); return n[qz.answer]>Math.max(...n.filter((_,i)=>i!==qz.answer)); }
// the answer area HTML. st={done, resp, correct}. The input (num/detail) carries id="qzInput".
function quizFieldHtml(qz, st){
  st=st||{}; const t=quizType(qz);
  if(t==='mc'){ return '<div class="quizopts">'+optionOrder(qz).map(i=>{ const opt=qz.choices[i]; let cls='quizopt', mark='';
      if(st.done){ if(i===qz.answer){cls+=' correct'; mark='<span class="qmark">✓</span>';} else if(i===st.resp){cls+=' wrong'; mark='<span class="qmark">✕</span>';} else cls+=' muted'; }
      return '<button class="'+cls+'" data-i="'+i+'"'+(st.done?' disabled':'')+'>'+esc(opt)+mark+'</button>'; }).join('')+'</div>'; }
  const isNum=t==='num', ph=isNum?(qz.unit?('a number ('+esc(qz.unit)+')'):'Type a number'):'Type your answer';
  if(!st.done){ return '<div class="quiztype">'+answerInput('qzInput',isNum,ph)+'<button class="btn wide sm qzcheck" id="qzCheck">Check</button></div>'; }
  const v=esc(String(st.resp==null?'':st.resp));
  return '<div class="quiztype done"><div class="qzin '+(st.correct?'correct':'wrong')+'">'+(v||'—')+(st.correct?' <span class="qmark">✓</span>':' <span class="qmark">✕</span>')+'</div>'+
    (st.correct?'':'<div class="qzsol">Answer: <b>'+esc(quizSolution(qz))+'</b></div>')+'</div>';
}
// wire the answer area after innerHTML is set. cb(resp, correct): mc resp=index, num/detail resp=string.
function wireQuizField(scope, qz, cb){
  const t=quizType(qz), root=scope||document;
  if(t==='mc'){ root.querySelectorAll('.quizopt').forEach(b=> b.onclick=()=>{ const i=+b.dataset.i; cb(i, gradeQuizAnswer(qz,i)); }); return; }
  const inp=$("qzInput"), btn=$("qzCheck"); if(!inp||!btn) return;
  wireAnswer(inp,btn,t==='num',resp=>cb(resp, gradeQuizAnswer(qz,resp)));
  try{ inp.focus(); }catch(e){}
}
function renderQuiz(){
  const id=session.quiz[session.quizIdx], c=byId[id], qz=pickQuiz(c);
  const ans=session.answered;                              // {resp,correct} once answered, else null
  const st = ans!=null ? {done:true, resp:ans.resp, correct:ans.correct} : {done:false};
  $("lnStage").innerHTML=`
    <div class="cardstage"><div class="kcard">
      <div class="ktop">${fieldTag(c.field)}<span class="kdepth">Quiz</span></div>
      <div class="quizq">${esc(qz.q)}</div>
      ${quizFieldHtml(qz, st)}
      ${ans!=null?('<div class="kback" style="margin-top:16px;padding-top:16px;"><div class="kdetail">'+esc(c.detail)+'</div>'+sourceLine(c)+'</div><button class="btn wide" id="qzNext" style="margin-top:16px;">'+(session.quizIdx<session.quiz.length-1?'Next':'Finish')+'</button>'):''}
    </div></div>`;
  if(ans==null){ wireQuizField($("lnStage"), qz, (resp,correct)=> answerQuiz(resp,correct)); }
  else { $("qzNext").onclick=()=>{ advancePhase(); renderLearn(); }; }
}
function answerQuiz(resp, correct){
  const id=session.quiz[session.quizIdx];
  session.answered={resp, correct}; session.stats.quizTotal++; touchDay('quiz');
  if(correct){ session.stats.quizCorrect++; settings.quizCorrectTotal=(settings.quizCorrectTotal||0)+1; awardXp(8); }
  else { awardXp(2); if(progress[id]) schedule(id,1,false); }   // miss → review sooner
  persistAll(); checkAchievements(); renderLearn();
}
function renderDone(){
  const st=session.stats;
  settings.sessionsDone=(settings.sessionsDone||0)+1; persistAll(); celebrate(true); checkDegrees();
  $("lnStage").innerHTML=`<div class="emptystate"><div class="ei">🎉</div><h3>Session complete</h3>
    <p>+${st.xp} XP · ${st.learned} learned · ${st.reviewed} reviewed${st.quizTotal?(' · '+st.quizCorrect+'/'+st.quizTotal+' quiz'):''}</p>
    <button class="btn wide" id="lnAgain">Done</button></div>`;
  $("lnAgain").onclick=()=>{ session=null; renderLearn(); showTab('learn'); };
}

// ================= EXAMS & PLACEMENT TEST =================
// A self-contained quiz runner in the #examWrap overlay. A level exam draws mixed-type questions
// from a field and, on passing (≥70%), "tests you out" of that level — certifying the degree. The
// placement test is the same machinery sampled across many fields, to seed where you start.
let examState=null;
// exams and placement prefer questions whose right answer cannot be guessed from its length
function quizForCard(cid, salt){ let qs=cardQuizzes(byId[cid]); const fair=qs.filter(q=>!lengthGivesAway(q)); if(fair.length) qs=fair; return qs.length? qs[(hashStr(cid+(salt||''))>>>0)%qs.length] : null; }
// the next level a field hasn't mastered yet (the one an exam would certify); null if fully mastered
function nextExamLevel(fid){ const counts=levelsInField(fid); const present=Object.keys(counts).map(Number).sort((a,b)=>a-b);
  for(const L of present){ if(learnedAtLevel(fid,L) < Math.ceil(0.7*counts[L])) return L; } return null; }
function examableCount(fid, target){ return (byField[fid]||[]).filter(c=>(c.level||1)<=target && cardQuizzes(c).length).length; }
function buildExamPool(fid, target, n){
  const cards=(byField[fid]||[]).filter(c=>(c.level||1)<=target && cardQuizzes(c).length);
  const srt=a=>a.slice().sort((x,y)=>hashStr(x.id+'ex')-hashStr(y.id+'ex'));
  const pick=srt(cards.filter(c=>(c.level||1)===target)).concat(srt(cards.filter(c=>(c.level||1)<target)));  // target level first
  return pick.slice(0, Math.max(1, Math.min(n||10, pick.length))).map(c=>({cardId:c.id, qz:quizForCard(c.id,'exam')})).filter(s=>s.qz);
}
function startLevelExam(fid){
  const f=fieldById[fid]; if(!f) return;
  const target=nextExamLevel(fid);
  if(target==null){ toast(f.label+': every level already mastered ✓'); return; }
  const pool=buildExamPool(fid, target, 10);
  if(pool.length<3){ toast('Not enough questions in '+f.label+' yet'); return; }
  examState={mode:'level', field:fid, target, pool, idx:0, correct:0, answers:[], answered:null};
  openExam(); renderExamStep();
}
function startPlacement(){
  const fields=(KN.fields||[]).filter(f=>(byField[f.id]||[]).some(c=>cardQuizzes(c).length));
  const order=fields.slice().sort((a,b)=>hashStr(a.id+'pl')-hashStr(b.id+'pl'));
  const pool=[];
  order.forEach(f=>{ const cs=(byField[f.id]||[]).filter(c=>cardQuizzes(c).length && (c.level||1)<=3)
      .sort((x,y)=>(x.level||1)-(y.level||1) || hashStr(x.id+'pl')-hashStr(y.id+'pl'));
    cs.slice(0,2).forEach(c=>{ const qz=quizForCard(c.id,'place'); if(qz) pool.push({cardId:c.id, qz}); }); });
  if(!pool.length){ toast('No questions available yet'); return; }
  examState={mode:'placement', pool:pool.slice(0,14), idx:0, correct:0, answers:[], answered:null};
  openExam(); renderExamStep();
}
function openExam(){ const w=$("examWrap"); if(w) w.classList.add("show"); }
function closeExam(){ const w=$("examWrap"); if(w) w.classList.remove("show"); examState=null; }
function renderExamStep(){
  const s=examState; if(!s) return;
  if(s.idx>=s.pool.length) return finishExam();
  const step=s.pool[s.idx], c=byId[step.cardId], qz=step.qz;
  const title = s.mode==='placement' ? 'Placement test'
              : (fieldById[s.field].label+' · '+DEGREES[degreeKeyForLevel(s.target)].name+' exam');
  const ans=s.answered, st = ans!=null ? {done:true, resp:ans.resp, correct:ans.correct} : {done:false};
  const pct=Math.round(s.idx/s.pool.length*100);
  $("examCard").innerHTML=
    '<div class="exhd"><span class="extitle">'+esc(title)+'</span><button class="exx" id="exClose" aria-label="Close">✕</button></div>'+
    '<div class="exbar"><i style="width:'+pct+'%"></i></div>'+
    '<div class="exmeta">Question '+(s.idx+1)+' of '+s.pool.length+'  ·  '+fieldTag(c.field)+'</div>'+
    '<div class="quizq exq">'+esc(qz.q)+'</div>'+
    quizFieldHtml(qz, st)+
    (ans!=null?('<button class="btn wide" id="exNext" style="margin-top:18px;">'+(s.idx<s.pool.length-1?'Next →':'See result')+'</button>'):'');
  $("exClose").onclick=()=>{ if(confirm('End the '+(s.mode==='placement'?'placement test':'exam')+'? Progress so far is kept.')){ finishExam(); } };
  if(ans==null){ wireQuizField($("examCard"), qz, (resp,correct)=>{ s.answered={resp,correct}; s.answers.push({cardId:step.cardId, correct}); if(correct) s.correct++; renderExamStep(); }); }
  else { $("exNext").onclick=()=>{ s.idx++; s.answered=null; renderExamStep(); }; }
}
function finishExam(){
  const s=examState; if(!s){ closeExam(); return; }
  const total=s.answers.length, correct=s.correct, pct=total?Math.round(correct/total*100):0;
  const completed = total>=s.pool.length;                                  // bailing out early can't certify
  s.answers.forEach(a=>{ if(a.correct) schedule(a.cardId, 2, true); });     // credit every correct answer
  let icon, headline, sub;
  if(s.mode==='level'){
    const pass = completed && pct>=70;
    if(pass){ (byField[s.field]||[]).filter(c=>(c.level||1)<=s.target).forEach(c=>{ if(!isLearned(c.id)) schedule(c.id,2,true); });   // test out
      icon='🎓'; headline='Passed — '+pct+'%'; sub=DEGREES[degreeKeyForLevel(s.target)].name+' in '+fieldById[s.field].label+' certified. The whole level is now in your web.'; }
    else if(!completed){ icon='📚'; headline='Exam ended'; sub='You answered '+total+' of '+s.pool.length+'. Finish the whole exam to certify — your correct answers are saved.'; }
    else { icon='📚'; headline='Almost — '+pct+'%'; sub='You need 70% to certify. Your correct answers are saved to your web; study a little and try again.'; }
  } else {
    const added=s.answers.filter(a=>a.correct).length;
    icon='🎓'; headline='Placement complete'; sub='Added '+added+' card'+(added===1?'':'s')+' you already know to your web — your starting degrees are set. Explore from here.';
  }
  persistAll();
  const fid=s.field, mode=s.mode, retry = mode==='level' && !(completed && pct>=70);
  $("examCard").innerHTML='<div class="exresult"><div class="exbig">'+icon+'</div>'+
    '<h3>'+esc(headline)+'</h3><p>'+esc(sub)+'</p><div class="exscore">'+correct+' / '+total+' correct</div>'+
    '<button class="btn wide" id="exDone" style="margin-top:18px;">Done</button>'+
    (retry?'<button class="btn plain wide sm" id="exRetry" style="margin-top:10px;">Try again</button>':'')+'</div>';
  examState=null;
  $("exDone").onclick=()=>{ closeExam(); checkDegrees(); refreshAll(); };   // checkDegrees celebrates any new degree/title
  const rt=$("exRetry"); if(rt) rt.onclick=()=>{ closeExam(); startLevelExam(fid); };
}

// ================= TODAY =================
function greeting(){ const h=new Date().getHours(); const t=h<12?'Good morning':(h<18?'Good afternoon':'Good evening');
  return settings.name? (t+', '+esc(settings.name)) : t; }
function factOfDay(){ const d=todayStr();
  if(settings.fotd && settings.fotd.day===d && byId[settings.fotd.id]) return byId[settings.fotd.id];
  if(!KN.cards.length) return null;
  const idx=hashStr(d)%KN.cards.length; const c=KN.cards[idx];
  settings.fotd={day:d, id:c.id}; return c; }
// ================= FEED (explore) =================
let feedFilter="all";   // "all" | "__saved" | "v:<divId>" | "g:<disciplineId>" | a field id
let feedStatus="all";   // "all" | "unlearned" | "learned"
// fields covered by a division-filter ("v:") or discipline-filter ("g:")
function filterFieldIds(){
  if(feedFilter.indexOf("v:")===0){ const v=divisionById[feedFilter.slice(2)]; return v? (v.disciplines||[]).flatMap(d=>d.fields) : []; }
  if(feedFilter.indexOf("g:")===0){ const d=disciplineById[feedFilter.slice(2)]; return d? d.fields.slice() : []; }
  return null;
}
// does a card pass the current filter? ("all" passes everything)
function inFeedFilter(c){
  if(feedFilter==="all") return true;
  const ids=filterFieldIds(); if(ids) return ids.some(f=>inField(c,f));
  return inField(c,feedFilter);
}
function feedFilterLabel(){
  if(feedFilter==="all") return "For you"; if(feedFilter==="__saved") return "Saved";
  if(feedFilter.indexOf("v:")===0){ const v=divisionById[feedFilter.slice(2)]; return v?v.label:"Topic"; }
  if(feedFilter.indexOf("g:")===0){ const d=disciplineById[feedFilter.slice(2)]; return d?d.label:"Topic"; }
  return (fieldById[feedFilter]||{}).label || feedFilter;
}
const FEED_PAGE=36; let feedShown=FEED_PAGE;   // virtualise the feed: render a window, not all 380+ cards (iOS memory)
let feedOrder=[];       // current visible order, for the Reader's "next"
const feedQuizState=new Map();   // cardId -> {resp,correct} for quizzes answered inline in the feed this session

// how "heavy" a card is to digest, 0 (quick fun fact) .. 1 (dense concept/book).
// Drives the slot-machine weave: level + depth-kind + layer count, with the dedicated
// "fun" field always treated as a light hit.
function cardHeft(c){
  let h = (((c.level||1)-1)/5);
  h += ({fact:0, event:0.05, concept:0.30, book:0.45})[c.depth] || 0;
  const L=(layersOf(c)||[]).length; if(L>=4) h+=0.15; else if(L>=3) h+=0.08;
  if(c.field==='fun') h*=0.25;
  return clamp(h,0,1);
}
// ---- the order cards come in: short threads of one field, where every card follows the ones it builds on ----
let _paths={}, _rank=null;
// one field as a path: foundations first, then whichever unlocked card continues the one just placed
function pathOrder(fid){
  if(_paths[fid]) return _paths[fid];
  const left=KN.cards.filter(c=>c.field===fid), ids=new Set(left.map(c=>c.id)), out=[], placed=new Set(); let last=null;
  const open=c=>(c.prereq||[]).every(p=>!ids.has(p)||placed.has(p));
  const kids={}, up=(c,seen)=>(c.prereq||[]).forEach(p=>{ if(ids.has(p)&&!seen.has(p)){ seen.add(p); kids[p]=(kids[p]||0)+1; up(byId[p],seen); } });   // how many cards rest on each one
  left.forEach(c=>up(c,new Set())); left.sort((a,b)=>(a.level||1)-(b.level||1)||(kids[b.id]||0)-(kids[a.id]||0));
  while(left.length){
    const can=left.filter(open), low=Math.min(...can.map(c=>c.level||1));
    const next=can.find(c=>last&&(c.prereq||[]).includes(last)&&(c.level||1)<=low+1) || can.find(c=>(c.level||1)===low);
    out.push(next); placed.add(next.id); last=next.id; left.splice(left.indexOf(next),1);
  }
  return _paths[fid]=out;
}
// Fields you have begun come first, then your focus fields, then new ones, which rotate daily. Neighbouring threads come from different areas.
function fieldQueue(list){
  const focus=new Set(settings.focus||[]), have=new Set(list.map(c=>c.field));
  const w=f=>{ const d=learnedInField(f); return (d?0:200)+(focus.has(f)?-100:0)+(f==='fun'?90:0)+hashStr(f+todayStr())%100; };
  const left=[...have].sort((a,b)=>w(a)-w(b)), out=[]; let prev=null;
  while(left.length){ let i=left.findIndex(f=>{ const v=divisionOf(f); return !v||v.id!==prev; }); if(i<0) i=0; const f=left.splice(i,1)[0], v=divisionOf(f); prev=v?v.id:null; out.push(f); }
  return out;
}
function buildThreads(list, open){          // open browsing pulls a missing foundation in from another field; a filtered view stays inside its filter
  const want=new Set(list.filter(c=>!isLearned(c.id)).map(c=>c.id)), seen=new Set(), threads=[];
  const taxo=[]; if(!open) TAXONOMY.forEach(v=>v.disciplines.forEach(d=>taxo.push(...d.fields)));
  const fields=open?fieldQueue(list):[...new Set(list.map(c=>c.field))].sort((a,b)=>taxo.indexOf(a)-taxo.indexOf(b));
  const rest={}; fields.forEach(f=>rest[f]=pathOrder(f).filter(c=>want.has(c.id)));
  const need=(c,acc)=>{ if(seen.has(c.id)||acc.includes(c)) return acc; (c.prereq||[]).forEach(p=>{ const x=byId[p]; if(x&&!isLearned(p)&&(open||want.has(p))) need(x,acc); }); acc.push(c); return acc; };
  let force=false, turn={};
  while(fields.some(f=>rest[f].length)){
    let any=false;
    fields.forEach(f=>{ const cards=[], max=open?3:1e4;
      for(let i=0;i<rest[f].length&&cards.length<max;){ const c=rest[f][i]; if(seen.has(c.id)){ rest[f].splice(i,1); continue; }
        const n=need(c,[]); if(open&&n.length>3&&!force){ i++; continue; }      // a card with a long run-up waits until its foundations have had their own threads
        n.forEach(x=>{ seen.add(x.id); cards.push(x); }); rest[f].splice(i,1); if(force) break; }
      if(cards.length){ any=true; const d=learnedInField(f); threads.push({ f, sub:turn[f]?'Next':d?d+' of '+(byField[f]||[]).length+' learned':'Start here', cards }); turn[f]=1; } });
    force=!any;
  }
  return threads;
}
function learnRank(){ const k=learnedIds().length+todayStr()+(settings.focus||[]).join(); if(!_rank||_rank.k!==k){ const m=new Map(); buildThreads(KN.cards,true).forEach(t=>t.cards.forEach(c=>m.set(c.id,m.size))); _rank={k,m}; } return _rank.m; }
function feedThreads(){
  let list;
  if(feedFilter==="__saved"){ const s=new Set(settings.saved||[]); list=KN.cards.filter(c=>s.has(c.id)); }
  else list=KN.cards.filter(inFeedFilter);
  const known=list.filter(c=>isLearned(c.id)), t=feedStatus==="learned"?[]:buildThreads(list, feedFilter==="all");
  if(feedStatus!=="unlearned"&&known.length) t.push({ f:null, sub:'', cards:[...new Set(known.map(c=>c.field))].flatMap(f=>pathOrder(f).filter(c=>known.includes(c))) });
  return t;
}
function renderFeed(){
  $("feedSub").textContent = greeting();
  feedShown=FEED_PAGE;
  renderFeedFilter(); renderFeedStatus(); renderFeedList();
}
function renderPodHome(){ if(typeof POD!=='undefined') safe(POD.renderHome,'podcast'); }
let feedSegOpen=false;
function renderFeedStatus(){
  const on=feedSegOpen||feedStatus!=="all"; $("feedStatus").hidden=!on; $("feedFilterBtn").setAttribute("aria-expanded",on);
  document.querySelectorAll("#feedStatus .s").forEach(s=>{
    s.classList.toggle("active", s.dataset.s===feedStatus);
    s.onclick=()=>{ feedStatus=s.dataset.s; feedShown=FEED_PAGE; renderFeedStatus(); renderFeedList(); };
  });
}
// a division's children rendered as chips (multi-field discipline → "g:" chip; single field → field chip)
function childChips(v){ return divisionChildren(v).map(k=> k.type==='disc'
  ? {id:"g:"+k.id, label:k.label, icon:k.icon}
  : {id:k.id, label:k.label, icon:k.icon}); }
function renderFeedFilter(){
  const saved=(settings.saved||[]).length;
  let chips;
  if(feedFilter.indexOf("v:")===0){            // in a division: ‹ Topics · [division] · its disciplines/fields
    const v=divisionById[feedFilter.slice(2)];
    chips=[{id:"all",label:"Topics",icon:"‹",cls:"back"},{id:feedFilter,label:(v?v.label:"Topic"),icon:(v?v.icon:"")}]
      .concat(v?childChips(v):[]);
  } else if(feedFilter.indexOf("g:")===0){      // in a discipline: ‹ [division] · [discipline] · its fields
    const d=disciplineById[feedFilter.slice(2)], v=d?_discDiv[d.id]:null;
    chips=[{id:(v?"v:"+v.id:"all"),label:(v?v.label:"Topics"),icon:(v?v.icon:"‹"),cls:"back"},{id:feedFilter,label:(d?d.label:"Topic"),icon:(d?d.icon:"")}]
      .concat(d?fieldObjsOf(d.fields).map(f=>({id:f.id,label:f.label,icon:f.icon})):[]);
  } else if(feedFilter!=="all" && feedFilter!=="__saved" && fieldById[feedFilter]){
    const d=disciplineOf(feedFilter), v=divisionOf(feedFilter), sibs=d?fieldObjsOf(d.fields):[];
    if(d && sibs.length>1){                     // a field inside a multi-field discipline → show siblings
      chips=[{id:(v?"v:"+v.id:"all"),label:(v?v.label:"Topics"),icon:(v?v.icon:"‹"),cls:"back"},{id:"g:"+d.id,label:d.label,icon:d.icon}]
        .concat(sibs.map(f=>({id:f.id,label:f.label,icon:f.icon})));
    } else {                                    // a collapsed single-field discipline → show division siblings
      chips=[{id:"all",label:"Topics",icon:"‹",cls:"back"},{id:(v?"v:"+v.id:"all"),label:(v?v.label:"Topic"),icon:(v?v.icon:"")}]
        .concat(v?childChips(v):[]);
    }
  } else {                                      // top level: For you · Saved · the divisions
    chips=[{id:"all",label:"For you",icon:"✨"}].concat(saved?[{id:"__saved",label:"Saved",icon:"🔖"}]:[])
      .concat(divisionsPresent().map(v=>({id:"v:"+v.id,label:v.label,icon:v.icon})));
  }
  $("feedFilter").innerHTML=chips.map(f=>'<button class="chip'+(feedFilter===f.id?' on':'')+(f.cls?' '+f.cls:'')+'" data-f="'+f.id+'">'+(f.icon?esc(f.icon)+' ':'')+esc(f.label)+'</button>').join('');
  document.querySelectorAll("#feedFilter .chip").forEach(ch=> ch.onclick=()=>{ feedFilter=ch.dataset.f; feedShown=FEED_PAGE; renderFeedFilter(); renderFeedList(); });
}
// a card in a thread says only what the thread heading doesn't: its title, one line, and a state worth knowing
function feedCardHtml(c, featured, t, prev){
  const fl=fieldById[c.field]||{}, saved=(settings.saved||[]).includes(c.id), fig=window.figBadge&&figBadge(c);
  const on=isNew(c.id)?lockedBy(c).filter(p=>!prev||p.id!==prev.id):[], first=!t||t.cards[0]===c, end=!t||t.cards[t.cards.length-1]===c;
  const foot=(isDue(c.id)?'<span class="fcstate due">Due</span>':'')+(fig?'<span class="fcfig">'+fig+'</span>':'')+(saved?'<span class="fcfig">Saved</span>':'');
  return '<button class="fcard'+(featured?' feat':'')+(first?' tf':'')+(end?' tl':'')+'" data-id="'+c.id+'">'+
    (!t||t.f!==c.field?'<span class="fcfield">'+(fl.icon?esc(fl.icon)+' ':'')+esc(fl.label||'')+'</span>':'')+
    (c.kind==='date'?'<div class="fcdate">'+esc(cardDate(c))+'</div>':'')+
    '<div class="fctitle">'+esc(c.title)+'</div><div class="fchook">'+esc(teaser(c))+'</div>'+
    (on.length?'<div class="fclock">Builds on '+esc(on.map(p=>p.title).join(' and '))+'</div>':'')+(foot?'<div class="fcfoot">'+foot+'</div>':'')+'</button>';
}
// pick a multiple-choice quiz for a card (feed quizzes are tap-only — no keyboard in a scroll feed)
function feedMcQuiz(c){
  const qs=cardQuizzes(c).filter(q=>(q.type||'mc')==='mc' && Array.isArray(q.choices) && q.choices.length>=2);
  return qs.length? qs[(hashStr(c.id+'fq'+todayStr())>>>0)%qs.length] : null;
}
// learned cards eligible to resurface as a feed quiz (within the current filter); due ones first
function feedQuizPool(){
  return learnedIds().map(id=>byId[id]).filter(c=> c && inFeedFilter(c) && feedMcQuiz(c))
    .sort((a,b)=> (isDue(b.id)-isDue(a.id)) || (hashStr(a.id+todayStr())%100)-(hashStr(b.id+todayStr())%100));
}
// the feed = cards with retrieval quizzes woven in (every 4–7 cards), drawn from what you've learned.
// returns {items:[{type:'card'|'quiz', c, qz?}], order:[cardId]} — order excludes quizzes (Reader queue)
function buildFeedItems(){
  const threads=feedThreads(), order=threads.flatMap(t=>t.cards.map(c=>c.id)), out=[];
  // a recall question sits between two threads, never inside one; only in open browsing
  const pool=(feedStatus==="unlearned"||feedFilter==="__saved")?[]:feedQuizPool(); let pi=0;
  threads.forEach((t,ti)=>{
    if(ti&&ti%2===0&&t.f&&pi<pool.length){ const c=pool[pi++]; out.push({type:'quiz', c, qz:feedMcQuiz(c)}); }
    out.push({type:'head', t}); t.cards.forEach((c,i)=>out.push({type:'card', c, t, prev:t.cards[i-1]})); });
  return { items:out, order };
}
function feedHeadHtml(t){ const f=fieldById[t.f]; return '<div class="fthead"><b>'+(f?esc(f.icon||'')+' '+esc(f.label):'Already learned')+'</b><span>'+esc(t.sub)+'</span></div>'; }
// a feed quiz blends in: field tag + question + tappable options, no loud "QUIZ" banner
function feedQuizHtml(c, qz){
  const fl=fieldById[c.field]||{}, col=fl.color||'#888';
  const ans=feedQuizState.get(c.id);
  const st = ans? {done:true, resp:ans.resp, correct:ans.correct} : {done:false};
  return '<div class="fqitem" data-id="'+c.id+'" style="--fc:'+col+';">'+
    '<div class="fctop"><span class="fcfield">'+(fl.icon?esc(fl.icon)+' ':'')+esc(fl.label||'')+'</span><span class="fqhint">↻ recall</span></div>'+
    '<div class="fqq">'+esc(qz.q)+'</div>'+
    quizFieldHtml(qz, st)+
    (ans? '<button class="fqopen" data-open="'+c.id+'">'+(ans.correct?'✓ got it':'✕ '+esc(quizSolution(qz)))+'  ·  open the card →</button>' : '')+
  '</div>';
}
function renderFeedList(){
  renderPodHome();
  const { items, order }=buildFeedItems();
  feedOrder=order;
  if(!items.length){
    const hasLocked = feedStatus!=="learned" && feedFilter!=="__saved" &&
      KN.cards.some(c=> inFeedFilter(c) && isNew(c.id) && !prereqsMet(c));
    $("feedList").innerHTML='<div class="emptystate"><div class="ei">'+(hasLocked?'🔒':'🔍')+'</div><p>'+
      (hasLocked?'Learn the foundations first — these cards unlock as you go.':'Nothing here yet.')+'</p></div>'; return; }
  const n=Math.min(feedShown, items.length);
  let html=''; for(let i=0;i<n;i++){ const it=items[i];
    html += it.type==='quiz' ? feedQuizHtml(it.c, it.qz) : it.type==='head' ? feedHeadHtml(it.t) : feedCardHtml(it.c, i===1 && feedFilter==='all', it.t, it.prev); }
  if(n<items.length) html+='<button class="btn plain wide sm" id="feedMore" style="margin-top:10px;">Show more</button>';
  $("feedList").innerHTML=html;
  document.querySelectorAll("#feedList .fcard").forEach(el=> el.onclick=()=>{ feedReaderList=feedOrder.slice(); openReader(el.dataset.id); });
  document.querySelectorAll("#feedList .fqitem").forEach(el=> wireFeedQuiz(el));
  const more=$("feedMore"); if(more) more.onclick=()=>{ feedShown+=FEED_PAGE; renderFeedList(); };
}
function wireFeedQuiz(el){
  const cid=el.dataset.id, c=byId[cid]; if(!c) return; const qz=feedMcQuiz(c); if(!qz) return;
  const wireOpen=node=>{ const op=node.querySelector('.fqopen'); if(op) op.onclick=()=>{ feedReaderList=feedOrder.slice(); openReader(cid); }; };
  if(feedQuizState.has(cid)){ wireOpen(el); return; }
  wireQuizField(el, qz, (resp,correct)=>{
    feedQuizState.set(cid,{resp,correct});
    if(isLearned(cid)) schedule(cid, correct?2:1, false);          // feed retrieval feeds the scheduler
    if(correct) settings.quizCorrectTotal=(settings.quizCorrectTotal||0)+1;
    touchDay('quiz'); persistAll();
    el.outerHTML=feedQuizHtml(c, qz);                              // surgical re-render of just this item
    const ne=document.querySelector('#feedList .fqitem[data-id="'+cid+'"]'); if(ne) wireOpen(ne);
  });
}

// ================= LIBRARY =================
let libFieldFilter="all", libQuery="";
function openLibrary(){ renderLibChips(); renderLibList(); openSheet("Library"); }
function renderLibChips(){
  const chips=[{id:"all",label:"All",icon:"•"}].concat(KN.fields);
  $("libFieldChips").innerHTML=chips.map(f=>'<button class="chip'+(libFieldFilter===f.id?' on':'')+'" data-f="'+f.id+'">'+(f.icon?esc(f.icon)+' ':'')+esc(f.label)+'</button>').join('');
  document.querySelectorAll("#libFieldChips .chip").forEach(ch=> ch.onclick=()=>{ libFieldFilter=ch.dataset.f; renderLibChips(); renderLibList(); });
}
function cardState(id){ const c=byId[id];
  if(isNew(id)) return (c && !prereqsMet(c)) ? {cls:"locked",txt:"Locked"} : {cls:"new",txt:"New"};
  if(isDue(id)) return {cls:"due",txt:"Due"}; return {cls:"learned",txt:"Learned"}; }
function renderLibList(){
  const q=libQuery.trim().toLowerCase();
  let list=KN.cards.filter(c=> libFieldFilter==="all" || inField(c,libFieldFilter));
  if(q){ list=list.filter(c=> (c.title+' '+c.fact+' '+(c.detail||'')+' '+cardSourceText(c)+' '+(c.tags||[]).join(' ')).toLowerCase().includes(q)); }
  if(!list.length){ $("libList").innerHTML='<div class="emptystate"><div class="ei">🔍</div><p>No cards match.</p></div>'; return; }
  $("libList").innerHTML=list.map(c=>{ const fl=fieldById[c.field]||{}, st=cardState(c.id);
    const lk = st.cls==='locked' ? lockedBy(c) : [];
    const meta = lk.length ? ('🔒 builds on '+esc(lk.map(p=>p.title).join(', '))) : (esc(fl.label||'')+' · '+esc(kindLabel(c)));
    return '<div class="libcard'+(lk.length?' islocked':'')+'" data-id="'+c.id+'"><span class="lcdot" style="background:'+(fl.color||'#888')+'"></span>'+
      '<div class="lcinfo"><div class="lctitle">'+esc(c.title)+'</div><div class="lcmeta">'+meta+'</div></div>'+
      '<span class="lcstate '+st.cls+'">'+st.txt+'</span></div>'; }).join('');
  document.querySelectorAll("#libList .libcard").forEach(r=> r.onclick=()=>openCard(r.dataset.id));
}

// ================= IMMERSIVE READER (peel-to-deepen) =================
let rdId=null, rdRevealed=1, feedReaderList=[], rdSwipeInit=false, rdSwiping=false, rdTouch=null;

function openReader(id){
  const c=byId[id]; if(!c) return;
  rdId=id; rdRevealed=1;
  if(!feedReaderList.length) feedReaderList = feedOrder.length? feedOrder.slice() : KN.cards.map(x=>x.id);
  if(feedReaderList.indexOf(id)<0) feedReaderList.unshift(id);
  if(!rdSwipeInit){ initReaderSwipe(); rdSwipeInit=true; }
  renderReader();
  const r=$("reader"); r.classList.add("show"); r.setAttribute("aria-hidden","false");
  document.body.classList.add("reading"); $("rdBody").scrollTop=0;
}
function closeReader(){ const r=$("reader"); r.classList.remove("show"); r.setAttribute("aria-hidden","true");
  document.body.classList.remove("reading"); rdId=null; refreshAll(); }
function readerNext(){ const i=feedReaderList.indexOf(rdId); let n=(i>=0?i+1:0); if(n>=feedReaderList.length) n=0; openReader(feedReaderList[n]); }
function readerPrev(){ const i=feedReaderList.indexOf(rdId); let n=(i>=0?i-1:0); if(n<0) n=feedReaderList.length-1; openReader(feedReaderList[n]); }
// swipe the reader left/right to move to the next/previous card (ignores sliders, equations, buttons)
function initReaderSwipe(){
  const r=$("reader"); if(!r) return;
  r.addEventListener("touchstart",e=>{
    if(e.touches.length!==1 || (e.target.closest && e.target.closest(".kviz,input,button,a,textarea"))){ rdTouch=null; return; }
    const t=e.touches[0]; rdTouch={x:t.clientX,y:t.clientY}; rdSwiping=false;
  },{passive:true});
  r.addEventListener("touchmove",e=>{
    if(!rdTouch || e.touches.length!==1) return;
    const t=e.touches[0], dx=t.clientX-rdTouch.x, dy=t.clientY-rdTouch.y;
    if(Math.abs(dx)>28 && Math.abs(dx)>Math.abs(dy)*1.4) rdSwiping=true;
  },{passive:true});
  r.addEventListener("touchend",e=>{
    if(!rdTouch){ return; }
    const t=e.changedTouches[0], dx=t.clientX-rdTouch.x, dy=t.clientY-rdTouch.y; rdTouch=null;
    if(Math.abs(dx)>60 && Math.abs(dx)>Math.abs(dy)*1.4){ (dx<0?readerNext:readerPrev)(); setTimeout(()=>{rdSwiping=false;},80); }
    else rdSwiping=false;
  },{passive:true});
}

function renderReader(){
  const c=byId[rdId]; if(!c) return;
  const fl=fieldById[c.field]||{}, col='var(--accent)';
  const layers=layersOf(c), L=layers.length;
  const hasUC=!!(c.deploy||c.counter);
  // peel order: content layers → (its own step) "Use it / contest it" → wrap-up (source, related, quiz, actions)
  const total=L+(hasUC?1:0)+1;
  rdRevealed=clamp(rdRevealed,1,total);
  const stepTitle=(i)=> i<L ? (layers[i].t||'More') : ((hasUC&&i===L)?'Use it & contest it':'Source & quick check');
  $("rdHead").style.setProperty('--fc',col);
  $("rdProg").innerHTML=Array.from({length:total},(_,i)=>'<span class="rddot'+(i<rdRevealed?' on':'')+'"></span>').join('');
  $("rdSave").classList.toggle("on",(settings.saved||[]).includes(rdId));

  let body='<div class="rdField" style="--fc:'+col+'">'+(fl.icon?esc(fl.icon)+' ':'')+esc(fl.label||'')+(c.kind!=='date'&&c.year?(' · '+yearText(c.year)):'')+'</div>';
  if(c.kind==='date') body+='<div class="rddate" style="--fc:'+col+'">'+esc(cardDate(c))+'</div>';
  body+='<h1 class="rdTitle">'+esc(c.title)+'</h1>';
  if(isNew(rdId) && !prereqsMet(c)){ const lk=lockedBy(c);
    body+='<div class="rdlocked"><span class="rdlockednote">Builds on</span>'+lk.map(p=>cardLinkChip(p.id,false)).join('')+'</div>'; }
  if(typeof POD!=='undefined') body+=POD.chip(rdId);
  // a figure sits right under the one-line gist; equations wait until the words have introduced them
  const isEq=m=>m&&m.type==='equation', media=Array.isArray(c.media)?c.media:[], fh=mediaHtml({media:media.filter(m=>!isEq(m))}), eh=mediaHtml({media:media.filter(isEq)});
  const figs=fh?'<div class="rdMedia rdFig" data-card="'+esc(rdId)+'">'+fh+'</div>':'';
  const ex=c.example?'<div class="rdExample"><div class="rdLabel">In everyday life</div><p>'+esc(c.example)+'</p></div>':'';
  for(let i=0;i<Math.min(rdRevealed,L);i++){ const l=layers[i];
    body+='<div class="rdLayer d-'+esc(l.d||'')+'"><div class="rdLabel">'+esc(l.t||'')+'</div>'+paras(l.body||'')+'</div>'; if(i===0) body+=figs; if(i===Math.min(1,L-1)&&c.example) body+=ex; }
  if(!L) body+=figs;
  if(eh) body+='<div class="rdMedia">'+eh+'</div>';
  // "Use it / contest it" gets its own peel, separate from the explanatory text
  if(hasUC && rdRevealed>=L+1) body+='<div class="rdEnd">'+debateBox(c)+'</div>';
  // final peel: source, related, quiz, actions
  if(rdRevealed>=total){
    body+='<div class="rdEnd">'+sourceLine(c)+relatedHtml(c)+'</div>';
    if(cardQuizzes(c).length) body+='<button class="btn tinted wide sm" id="rdQuiz" style="margin-top:12px;">Quick check ⚡</button>';
    if(isNew(rdId)) body+='<button class="btn wide" id="rdLearn" style="margin-top:10px;">＋ Add to my learning</button>';
    else body+='<div class="rddone">'+(isLearned(rdId)?('✓ In your deck · next review '+relDue(progress[rdId].due)):'In progress')+'</div>';
    body+='<div class="rdnav"><button class="btn plain sm" id="rdPrev">‹ Prev</button><button class="btn plain sm" id="rdNext">Next ›</button></div>';
  }
  const keep=$("rdBody").querySelector('.rdFig');                  // peeling a layer must not reset a figure in use
  $("rdBody").innerHTML=body;
  const slot=$("rdBody").querySelector('.rdFig'); if(keep&&slot&&keep.dataset.card===rdId) slot.replaceWith(keep);
  // tap anywhere on the card to peel the next layer (links / buttons excepted)
  $("rdBody").onclick = (rdRevealed<total) ? (e=>{ if(rdSwiping||e.target.closest('a')||e.target.closest('button')||e.target.closest('.rdFig')) return; rdRevealed++; renderReader(); }) : null;
  renderMath($("rdBody"));
  renderViz($("rdBody"));
  decorateGlossary($("rdBody"));
  // related-card chips (prereq / xref) navigate the reader to that card
  document.querySelectorAll("#rdBody .rdrel").forEach(b=> b.onclick=(e)=>{ e.stopPropagation(); openReader(b.dataset.id); });
  // foot: a persistent "go deeper" affordance while peeling; empty once fully open
  $("rdFoot").innerHTML = (rdRevealed<total)
    ? '<button class="btn wide rddeeper" id="rdDeeper"><span>'+(rdRevealed>=L?'Reveal':'Go deeper')+'</span><span class="rddsub">'+esc(stepTitle(rdRevealed))+' · '+(rdRevealed+1)+' of '+total+'</span></button>'
    : '';
  const dp=$("rdDeeper"); if(dp) dp.onclick=()=>{ rdRevealed++; renderReader(); };
  const pc=$("rdBody").querySelector('.podchip'); if(pc) pc.onclick=(e)=>{ e.stopPropagation(); POD.open(pc.dataset.ep,null,true); };
  const lr=$("rdLearn"); if(lr) lr.onclick=()=>{ schedule(rdId,2,true); persistAll(); toast("Added to your web — "+esc(c.title)); renderReader(); };
  const nn=$("rdNext"); if(nn) nn.onclick=readerNext;
  const pv=$("rdPrev"); if(pv) pv.onclick=readerPrev;
  const qz=$("rdQuiz"); if(qz) qz.onclick=()=>readerQuiz(c);
}
function readerQuiz(c){
  const qz=pickQuiz(c); if(!qz) return; let answered=null;          // {resp,correct} once answered
  function draw(){
    const st = answered!=null ? {done:true, resp:answered.resp, correct:answered.correct} : {done:false};
    $("rdFoot").innerHTML=''; $("rdBody").onclick=null;
    $("rdBody").innerHTML='<div class="rdField" style="--fc:'+((fieldById[c.field]||{}).color||'#888')+'">Quick check ⚡</div>'+
      '<div class="rdquiz"><div class="quizq">'+esc(qz.q)+'</div>'+quizFieldHtml(qz, st)+
      (answered!=null?'<button class="btn wide sm" id="rdQzBack" style="margin-top:14px;">Back to card</button>':'')+'</div>';
    if(answered==null){ wireQuizField($("rdBody"), qz, (resp,correct)=>{ answered={resp,correct};
      if(correct){                                  // correct → add it to your web (if new) and move on
        const wasNew=isNew(rdId);
        schedule(rdId, 2, wasNew); persistAll(); draw();
        toast(wasNew?'✓ Added to your web · next card':'✓ Correct · next card');
        setTimeout(()=>{ if(rdId) readerNext(); }, 950);
      } else {                                       // a miss feeds the scheduler but keeps you on the card
        if(isLearned(rdId)) schedule(rdId, 1, false);
        persistAll(); draw();
      } }); }
    else { $("rdBody").scrollTop=0; $("rdQzBack").onclick=()=>{ rdRevealed=layersOf(c).length; renderReader(); }; }
  }
  draw();
}
function toggleSave(){ if(!rdId) return; settings.saved=settings.saved||[]; const i=settings.saved.indexOf(rdId);
  if(i>=0){ settings.saved.splice(i,1); toast("Removed from saved"); } else { settings.saved.push(rdId); toast("Saved 🔖"); }
  persistAll(); renderReader(); }
function shareCard(){ const c=byId[rdId]; if(!c) return; const text=c.title+' — '+teaser(c)+'  · via Clue';
  try{ if(navigator.share){ navigator.share({title:c.title, text}); return; } }catch(e){}
  try{ if(navigator.clipboard){ navigator.clipboard.writeText(text).then(()=>toast("Copied to clipboard")); return; } }catch(e){}
  toast("Share: "+c.title); }

// keep older call sites working — every card opens in the immersive reader now
function openCard(id){ feedReaderList=[]; openReader(id); }

// zero-friction launch: drop straight into the first "For you" card (not the list overview),
// with the rest of the feed queued behind it for "Next concept →". Close to see the feed.
function openFirstFeedCard(){
  const list=feedCandidates(); if(!list.length) return;
  feedOrder=list.map(c=>c.id); feedReaderList=feedOrder.slice();
  openReader(feedOrder[0]);
}

// ================= DEBATE =================
// Three stages off a motion: a hub (null) → either "case" (browse your sourced
// points by side) or "spar" (a scripted bout against a persona built from the
// motion's `spar` block). dbBack steps back one stage at a time.
let dbMotion=null, dbSide="for", dbSparSide="for", dbStage=null, spar=null;

function renderDebate(){
  if(!dbMotion){ renderMotionList(); return; }
  const m=KN.motions.find(x=>x.id===dbMotion); if(!m){ dbMotion=null; return renderDebate(); }
  if(dbStage==='spar' && m.spar) return renderSpar(m);
  if(dbStage==='case') return renderCase(m);
  return renderMotionHome(m);
}

function renderMotionList(){
  $("dbTitle").textContent="Debate"; $("dbSub").textContent="Pick a motion";
  $("dbBack").style.cursor="default";
  $("dbBody").innerHTML=KN.motions.map(m=>
    '<div class="motionpick" data-m="'+m.id+'"><span class="mpt">'+esc(m.text)+'</span>'+
    '<span class="mpchev">›</span></div>').join('');
  document.querySelectorAll("#dbBody .motionpick").forEach(el=> el.onclick=()=>pickMotion(el.dataset.m));
}

// pool of usable cards in a motion's fields (each carries a deploy or counter line)
function motionPool(m){ return KN.cards.filter(c=> (m.fields||[]).includes(c.field) && (c.deploy||c.counter)); }

function renderMotionHome(m){
  $("dbTitle").textContent="‹ Motions"; $("dbBack").style.cursor="pointer"; $("dbSub").textContent="Choose how to take it on.";
  const pool=motionPool(m); const ready=pool.filter(c=>isLearned(c.id)).length;
  const hasAgainst = !!(m.spar && m.spar.against);
  const side = (m.spar && m.spar[dbSparSide]) ? dbSparSide : 'for';
  const sparBtns = m.spar ? (function(){ const p=m.spar[side].persona;
    const sideSeg = hasAgainst ? '<div class="seg" id="dbSparSideSeg"><div class="s'+(side==='for'?' active':'')+'" data-side="for">Defend the motion</div><div class="s'+(side==='against'?' active':'')+'" data-side="against">Oppose it</div></div>' : '';
    return sideSeg+
      '<button class="dbhub spar" id="dbGoSpar">'+
      '<div class="dbhubic">'+esc(p.emoji||'⚔️')+'</div>'+
      '<div class="dbhubmain"><div class="dbhubt">Spar — take on '+esc(p.name)+'</div>'+
      '<div class="dbhubd">'+(side==='against'?'Argue against the motion':'Defend the motion')+'. Trade moves in a live bout — pick the right rebuttal under pressure.</div></div>'+
      '<span class="mpchev">›</span></button>'+
      '<button class="dbhub hard" id="dbGoHard">'+
      '<div class="dbhubic">🎓</div>'+
      '<div class="dbhubmain"><div class="dbhubt">Hard mode<span class="dbhardtag">no hints</span></div>'+
      '<div class="dbhubd">'+esc(p.name)+' takes you seriously: moves unlabelled, no multiple-choice — recall the fact or concede.</div></div>'+
      '<span class="mpchev">›</span></button>'; })() : '';
  $("dbBody").innerHTML=
    '<div class="motioncard"><div class="mk">Motion</div><div class="mt">'+esc(m.text)+'</div></div>'+
    sparBtns+
    '<button class="dbhub" id="dbGoCase">'+
      '<div class="dbhubic">📋</div>'+
      '<div class="dbhubmain"><div class="dbhubt">Build your case</div>'+
      '<div class="dbhubd">Browse your sourced points for and against — '+ready+' of '+pool.length+' unlocked.</div></div>'+
      '<span class="mpchev">›</span></button>'+
    (m.spar?'':'<div class="foot">A sparring partner for this motion is coming soon — for now, build your case.</div>');
  document.querySelectorAll("#dbSparSideSeg .s").forEach(s=> s.onclick=()=>{ dbSparSide=s.dataset.side; renderDebate(); });
  const gs=$("dbGoSpar"); if(gs) gs.onclick=()=>{ startSpar(m,'spar',side); };
  const gh=$("dbGoHard"); if(gh) gh.onclick=()=>{ startSpar(m,'pro',side); };
  $("dbGoCase").onclick=()=>{ dbStage='case'; renderDebate(); };
}

function renderCase(m){
  $("dbTitle").textContent="‹ "+esc(truncate(m.text,22)); $("dbBack").style.cursor="pointer"; $("dbSub").textContent="Tap a point to read the full card.";
  const pool=motionPool(m);
  pool.sort((a,b)=> (isLearned(b.id)-isLearned(a.id)) || ((a.level||1)-(b.level||1)));   // learned first, then by level
  const side=dbSide;
  const items=pool.map(c=>{
    const locked=!isLearned(c.id); const body = side==="for"? c.deploy : c.counter; if(!body) return '';
    return '<div class="argcard '+side+'" data-id="'+c.id+'">'+
      '<div class="actitle">'+esc(c.title)+'</div>'+
      '<div class="acbody">'+(locked?'<span style="filter:blur(4px)">'+esc(body)+'</span>':esc(body))+'</div>'+
      (locked?('<div class="aclock">'+ICON.lock+'Learn this card to unlock</div>'):(function(){ const s0=cardSources(c)[0]||{}; return '<div class="acsrc">'+esc(s0.who||'')+(s0.year?(', '+s0.year):'')+'</div>'; })())+
      '</div>'; }).join('');
  $("dbBody").innerHTML=`
    <div class="motioncard"><div class="mk">Motion</div><div class="mt">${esc(m.text)}</div></div>
    <div class="seg" id="dbSideSeg"><div class="s${side==='for'?' active':''}" data-side="for">Arguments for</div><div class="s${side==='against'?' active':''}" data-side="against">Against / rebuttal</div></div>
    <div class="steelman"><div class="smk">${side==='for'?'Make your case':'Steelman the other side'}</div><p>${side==='for'?'Lead with your strongest sourced point, then stack support. The opponent will attack your weakest link — pick points you can defend.':'Before you argue, state the other side as strongly as they would. Anticipating these is how you win the rebuttal.'}</p></div>
    ${items||'<div class="emptystate"><div class="ei">📭</div><p>No cards in this motion’s fields yet.</p></div>'}`;
  document.querySelectorAll("#dbSideSeg .s").forEach(s=> s.onclick=()=>{ dbSide=s.dataset.side; renderDebate(); });
  document.querySelectorAll("#dbBody .argcard").forEach(el=> el.onclick=()=>openCard(el.dataset.id));
}

function pickMotion(id){ dbMotion=id; dbSide="for"; dbSparSide="for"; dbStage=null; spar=null; renderDebate(); }

// ---------- sparring ring ----------
// spar = { side, tier, round, tried:[[moveIdx,…]], rc:[{revealed,tries,done}], hits, done, failed }.
// Each round has two beats: pick the right MOVE, then (if it carries a `recall`)
// back it with a remembered fact. tier 'spar' shows full move labels and a
// reveal-to-multiple-choice fallback; tier 'pro' hides the labels to the move
// name only and removes the reveal — recall the fact or concede the bout.
function startSpar(m, tier, side){ side = (side && m.spar[side]) ? side : (m.spar.for?'for':Object.keys(m.spar)[0]);
  // a persisted, ever-incrementing counter rotates which recall variant each round
  // demands, so a rematch isn't identical. `vidx` is fixed for the life of this bout.
  const vidx = (settings.sparPlays=(settings.sparPlays||0)+1); persistAll();
  spar={ side, tier:tier||'spar', vidx, round:0, tried:[], rc:[], hits:0, done:false, failed:false }; dbStage='spar'; renderDebate(); }
// in hard mode a move shows only its tactic name (the part before the em dash)
function sparLabel(label){ return spar && spar.tier==='pro' ? label.split(' — ')[0] : label; }

// round helpers
function rightIdx(rd){ return rd.moves.findIndex(mv=>mv.right); }
function rightMove(rd){ return rd.moves[rightIdx(rd)]; }
function pickedRight(r,rd){ return (spar.tried[r]||[]).indexOf(rightIdx(rd))>=0; }
function rcOf(r){ return spar.rc[r] || (spar.rc[r]={revealed:false,tries:[],done:false}); }
// the recall demanded this round: rotates through the right move's variant pool
// (`recalls`), falling back to the single legacy `recall`. Stable within a bout.
function roundRecall(rd, r){ const rm=rightMove(rd); const pool = (rm.recalls && rm.recalls.length) ? rm.recalls : (rm.recall ? [rm.recall] : []);
  return pool.length ? pool[((spar.vidx||0)+r) % pool.length] : null; }

// stable per-round shuffle so the right answer isn't always first
function sparMoveOrder(m,r){ const moves=m.spar[spar.side].rounds[r].moves;
  return moves.map((mv,i)=>i).sort((a,b)=> (hashStr(dbMotion+'·'+r+'·'+a)%997) - (hashStr(dbMotion+'·'+r+'·'+b)%997)); }

function renderSpar(m){
  const S=m.spar[spar.side], rounds=S.rounds, p=S.persona;
  $("dbTitle").textContent="‹ Quit bout"; $("dbBack").style.cursor="pointer";
  $("dbSub").textContent=(spar.side==='against'?'Opposing: ':'Defending: ')+truncate(m.text,40);
  let html='<div class="sparhead"><div class="sparav">'+esc(p.emoji||'⚔️')+'</div>'+
    '<div><div class="sparname">'+esc(p.name)+(spar.tier==='pro'?' <span class="sparhard">🎓 Hard</span>':'')+'</div><div class="sparrole">'+(spar.side==='against'?'Arguing for the motion':'Arguing against the motion')+'</div></div></div>';
  html+='<div class="sparlog">';
  html+=bubble('opp', esc(p.intro), 'intro');
  // transcript: every round up to and including the current one
  for(let r=0; r<=spar.round && r<rounds.length; r++){
    const rd=rounds[r]; html+=bubble('opp', esc(rd.attack), 'attack');
    (spar.tried[r]||[]).forEach(i=>{ const mv=rd.moves[i];
      html+=bubble('me', esc(mv.label), mv.right?'land-pick':'wrong-pick');
      if(mv.right){ html+=bubble('me', esc(mv.land), 'land', mv.tactic);
        html+=bubble('opp', esc(mv.reply), 'concede'); }
      else html+=bubble('opp', esc(mv.reply), 'jab');
    });
    // recall beat — only after the right move is on the table
    if(pickedRight(r,rd)){ const rec=roundRecall(rd,r); if(rec){ const rc=rcOf(r);
      html+=bubble('opp', esc(rec.demand), 'attack');
      const nag = spar.tier==='pro' ? 'Not quite. Try again — there are no hints in here.' : 'Not quite. Again — or reveal the options.';
      rc.tries.forEach(t=>{ html+=bubble('me', esc(t.resp), t.ok?'land':'wrong-pick');
        html+=bubble('opp', esc(t.ok? rec.good : nag), t.ok?'concede':'jab'); });
      if(rc.revealed && !rc.done && rec.miss) html+=bubble('opp', esc(rec.miss), 'jab');
    } }
  }
  html+='</div>';
  // controls
  if(spar.done && spar.failed){
    html+='<div class="sparverdict failed">'+
      '<div class="svk">✋ The floor slipped away</div>'+
      '<p>'+esc(S.lose)+'</p>'+
      '<div class="svhits">The fact you couldn’t cite: <b>'+esc(spar.failedAnswer)+'</b></div>'+
      '<div class="sparbtns"><button class="sparbtn primary" id="sparRematch">↻ Rematch</button>'+
      '<button class="sparbtn" id="sparDone">Back to motion</button></div></div>';
  } else if(spar.done){
    const flawless = spar.hits===0;
    const hard = spar.tier==='pro';
    const used=[]; rounds.forEach(rd=> rd.moves.forEach(mv=>{ if(mv.right && mv.tactic && used.indexOf(mv.tactic)<0) used.push(mv.tactic); }));
    const cards=[]; rounds.forEach((rd,ri)=>{ const rec=roundRecall(rd,ri); if(rec && rec.card && byId[rec.card] && cards.indexOf(rec.card)<0) cards.push(rec.card); });
    html+='<div class="sparverdict '+(flawless?'flawless':'')+'">'+
      '<div class="svk">'+(flawless?'🏆 Flawless — not a hit landed':'✅ You held the floor')+(hard?' <span class="sparhard">🎓 Hard mode</span>':'')+'</div>'+
      '<p>'+esc(S.win)+'</p>'+
      (spar.hits?('<div class="svhits">Took '+spar.hits+' hit'+(spar.hits>1?'s':'')+' — a wrong move or a fact you couldn’t cite.</div>'):'')+
      '<div class="svtactics"><div class="svtk">Moves &amp; facts in play — tap to study</div>'+
      used.concat(cards).map(id=>{ const c=byId[id]; return c?'<button class="svtac" data-id="'+id+'">'+esc(c.title)+'</button>':''; }).join('')+'</div>'+
      '<div class="sparbtns"><button class="sparbtn primary" id="sparRematch">↻ Rematch</button>'+
      '<button class="sparbtn" id="sparDone">Back to motion</button></div></div>';
  } else {
    const r=spar.round, rd=rounds[r];
    if(!pickedRight(r,rd)){
      const tried=spar.tried[r]||[]; const order=sparMoveOrder(m,r).filter(i=>tried.indexOf(i)<0);
      html+='<div class="sparmovetip">Your move — '+(spar.tier==='pro'?'name the right tactic':'pick the strongest answer')+'</div>';
      html+='<div class="sparmoves">'+order.map(i=>{ const mv=rd.moves[i];
        return '<button class="sparmove" data-i="'+i+'">'+esc(sparLabel(mv.label))+'</button>'; }).join('')+'</div>';
    } else { const rec=roundRecall(rd,r), rc=rcOf(r); if(rec && !rc.done){
      html+='<div class="sparrc">';
      const inputHtml='<div class="quiztype">'+answerInput('rcInput',rec.qz.type==='num',rec.qz.type==='num'?'Type a number':'Type a name, number or date')+'<button class="btn wide sm qzcheck" id="rcCheck">Cite it</button></div>';
      if(spar.tier==='pro'){
        html+='<div class="sparmovetip">Cite the fact — no options, no hints</div>'+inputHtml;
        if((rc.tries||[]).length>=2) html+='<button class="rcreveal" id="rcConcede">Can’t recall it? Concede the bout</button>';
      } else if(!rc.revealed){
        html+='<div class="sparmovetip">Back it up — cite the fact</div>'+inputHtml+
          '<button class="rcreveal" id="rcReveal">Forgot? Show options — costs a hit</button>';
      } else {
        const triedC=rc.tries.filter(t=>t.choice!=null).map(t=>t.choice);
        html+='<div class="sparmovetip">Pick the right one</div><div class="quizopts">'+
          optionOrder({q:rec.demand,choices:rec.choices}).map(ci=> triedC.indexOf(ci)>=0?'':'<button class="quizopt rcopt" data-c="'+ci+'">'+esc(rec.choices[ci])+'</button>').join('')+'</div>';
      }
      html+='</div>';
    } }
  }
  $("dbBody").innerHTML=html;
  document.querySelectorAll("#dbBody .sparmove").forEach(b=> b.onclick=()=>sparPick(m, +b.dataset.i));
  document.querySelectorAll("#dbBody .svtac, #dbBody .blandchip").forEach(b=> b.onclick=()=>openCard(b.dataset.id));
  document.querySelectorAll("#dbBody .rcopt").forEach(b=> b.onclick=()=>sparRecallPick(m, +b.dataset.c));
  const rcI=$("rcInput"), rcC=$("rcCheck"); if(rcI&&rcC) wireAnswer(rcI,rcC,rcI.inputMode==='decimal',r=>sparRecallSubmit(m,r));
  const rcR=$("rcReveal"); if(rcR) rcR.onclick=()=>sparReveal(m);
  const rcCon=$("rcConcede"); if(rcCon) rcCon.onclick=()=>sparConcede(m);
  const rm=$("sparRematch"); if(rm){ const tier=spar.tier, side=spar.side; rm.onclick=()=>startSpar(m, tier, side); }
  const dn=$("sparDone"); if(dn) dn.onclick=()=>{ dbStage=null; spar=null; renderDebate(); };
  const lg=$("dbBody").querySelector('.sparlog'); if(lg) lg.scrollTop=lg.scrollHeight;
}

// one bubble in the transcript. `tactic` adds a study chip to a landed reply.
function bubble(who, text, kind, tactic){
  const chip = tactic && byId[tactic] ? '<button class="blandchip" data-id="'+tactic+'">'+ICON.deploy+esc(byId[tactic].title)+'</button>' : '';
  return '<div class="sparbub '+who+' '+(kind||'')+'"><p>'+text+'</p>'+chip+'</div>';
}

// advance past a fully-resolved round (right move landed + any recall answered)
function resolveRound(m){ const rounds=m.spar[spar.side].rounds;
  if(spar.round >= rounds.length-1){ spar.done=true; settings.debatesBuilt=(settings.debatesBuilt||0)+1; persistAll(); checkAchievements(); }
  else spar.round++; }

function sparPick(m, i){
  const rd=m.spar[spar.side].rounds[spar.round];
  spar.tried[spar.round]=spar.tried[spar.round]||[]; spar.tried[spar.round].push(i);
  const mv=rd.moves[i];
  if(mv.right){ toast('🎯 Landed — '+(byId[mv.tactic]? byId[mv.tactic].title : 'good move'), true);
    if(!roundRecall(rd, spar.round)) resolveRound(m);   // no fact to cite → round done
  } else { spar.hits++; toast('✋ '+(m.spar[spar.side].persona.name)+' counters'); }
  renderDebate();
}

function sparRecallSubmit(m, resp){ if(!String(resp).trim()) return;
  const rd=m.spar[spar.side].rounds[spar.round], rec=roundRecall(rd,spar.round), rc=rcOf(spar.round);
  const ok=gradeQuizAnswer(rec.qz, resp); rc.tries.push({resp:String(resp).trim(), ok:ok});
  if(ok){ rc.done=true; toast('🧠 Nailed it', true); resolveRound(m); }
  else { spar.hits++; toast('✋ '+m.spar[spar.side].persona.name+' presses'); }
  renderDebate();
}
function sparReveal(m){ const rc=rcOf(spar.round); if(rc.revealed||rc.done) return;
  rc.revealed=true; spar.hits++; toast('Options revealed — costs a hit'); renderDebate(); }
// hard mode only: give up the recall, ending the bout as a loss but showing the answer to learn
function sparConcede(m){ const rd=m.spar[spar.side].rounds[spar.round], rec=roundRecall(rd,spar.round);
  spar.failed=true; spar.failedAnswer=String(rec.qz.answer); spar.done=true;
  toast('Conceded the bout'); renderDebate(); }
function sparRecallPick(m, ci){
  const rd=m.spar[spar.side].rounds[spar.round], rec=roundRecall(rd,spar.round), rc=rcOf(spar.round);
  const ok = ci===rec.correctChoice; rc.tries.push({resp:rec.choices[ci], ok:ok, choice:ci});
  if(ok){ rc.done=true; toast('🧠 Got it', true); resolveRound(m); }
  else { spar.hits++; toast('✋ Not that one'); }
  renderDebate();
}

// ================= YOU =================
// ---- generative abstract avatars (ported from Yalla): a seeded PRNG paints deterministic
// art — colour blends, diagonal bands, or facets. Same seed → same art, so it's stable. ----
function _avRng(seed){ let a=hashStr(seed)||1; return function(){ a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
function genAvatarSVG(seed){
  const r=_avRng(seed), rnd=(a,b)=>a+(b-a)*r(), ri=(a,b)=>Math.floor(rnd(a,b+1));
  const baseHue=ri(0,359), sat=ri(62,86), lig=ri(46,60);
  const hue=o=>'hsl('+(((baseHue+o)%360+360)%360)+','+sat+'%,'+lig+'%)';
  const pal=[hue(0),hue(ri(20,55)),hue(ri(-55,-20)),hue(ri(120,210))];
  const v=ri(0,2); let s='<rect width="100" height="100" fill="'+pal[0]+'"/>';
  if(v===0){ for(let i=0;i<4;i++) s+='<circle cx="'+ri(8,92)+'" cy="'+ri(8,92)+'" r="'+ri(26,54)+'" fill="'+pal[1+(i%3)]+'" fill-opacity="0.55"/>'; }
  else if(v===1){ s+='<g transform="rotate('+ri(-42,42)+' 50 50)">'; let x=-40,i=0; while(x<140){ const w=ri(9,24); s+='<rect x="'+x+'" y="-40" width="'+w+'" height="180" fill="'+pal[1+(i%3)]+'" fill-opacity="0.85"/>'; x+=w; i++; } s+='</g>'; }
  else { for(let i=0;i<5;i++){ const p=[[ri(0,100),ri(0,100)],[ri(0,100),ri(0,100)],[ri(0,100),ri(0,100)]]; s+='<polygon points="'+p.map(q=>q.join(',')).join(' ')+'" fill="'+pal[1+(i%3)]+'" fill-opacity="0.72"/>'; } }
  return s;
}
function avatarArtHTML(seed,size){ return '<svg viewBox="0 0 100 100" width="'+size+'" height="'+size+'" preserveAspectRatio="xMidYMid slice" style="display:block">'+genAvatarSVG(seed)+'</svg>'; }
// avatar inner markup for the .pcav badge: generated art if one's picked, else the initials monogram
function avatarBadgeHTML(size){
  if(settings.avatarIcon) return '<div class="pcav art" style="width:'+size+'px;height:'+size+'px;">'+avatarArtHTML(settings.avatarIcon,size)+'</div>';
  const initials=(settings.name||'').trim().split(/\s+/).filter(Boolean).map(s=>s[0]).slice(0,2).join('').toUpperCase()||'🙂';
  return '<div class="pcav">'+esc(initials)+'</div>';
}

// ---- avatar picker (lives in the Profile settings card): a shuffled grid of generated art + reset ----
let _avSeeds=[];
function freshAvSeeds(){ _avSeeds=Array.from({length:12},(_,i)=> hashStr((settings.name||'me')+'·'+i+'·'+(_avSeeds.length?_avSeeds[0]:'')+Math.floor(performance.now())).toString(36)); }
function renderAvatarPicker(){
  const prev=$("avPreview"); if(prev) prev.innerHTML=avatarBadgeHTML(64);
  const ag=$("avArt"); if(!ag) return;
  const seeds=[]; if(settings.avatarIcon) seeds.push(settings.avatarIcon);
  _avSeeds.forEach(s=>{ if(seeds.indexOf(s)<0) seeds.push(s); });
  ag.innerHTML=seeds.slice(0,12).map(s=>'<button type="button" class="artbtn'+(s===settings.avatarIcon?' sel':'')+'" data-s="'+esc(s)+'">'+avatarArtHTML(s,44)+'</button>').join('');
  ag.querySelectorAll(".artbtn").forEach(b=> b.onclick=()=>{ settings.avatarIcon=b.dataset.s; persistAll(); renderAvatarPicker(); renderMe(); });
  const ini=$("avInitials"); if(ini) ini.classList.toggle("on", !settings.avatarIcon);
}

function renderMe(){
  checkDegrees();   // keep the degree snapshot fresh + fire any pending celebration
  const learned=learnedIds().length, fieldsStarted=new Set(learnedIds().map(id=>byId[id].field)).size;
  const od=overallDegree(), summ=degreeSummary();
  // profile: name + overall academic title (the headline of the page)
  const titleLine = learned
    ? '<span class="petitle">'+esc(od.name)+'</span>'+(summ?' <span class="pchint">· '+esc(summ)+'</span>':'')
    : '<span class="pchint">Your web is empty — pull a thread to begin</span>';
  $("meProfile").innerHTML=avatarBadgeHTML(54)+'<div style="flex:1;min-width:0;"><div class="pcname">'+(esc(settings.name)||'Set your name')+'</div><div class="pchint" style="margin-top:5px;">'+titleLine+'</div></div>';
  $("meProfile").onclick=()=>{ openSheet("Settings"); };
  // per-field degrees as a readable DOM list. Replaces the canvas radar: it couldn't show 26 fields
  // legibly, and the <canvas> pages were what crashed iOS Safari — DOM is far lighter.
  const rw=document.querySelector('#pageMe .radarwrap'); if(rw){ rw.innerHTML=degreeListHtml();
    rw.querySelectorAll('.degexam').forEach(b=> b.onclick=(e)=>{ e.stopPropagation(); startLevelExam(b.dataset.f); });
    rw.querySelectorAll('.degrow').forEach(el=> el.onclick=()=>{ feedFilter=el.dataset.f; feedStatus="all"; feedShown=FEED_PAGE; showTab("feed"); }); }
  $("meRadarFoot").textContent = learned
    ? (fieldsStarted+' of '+KN.fields.length+' fields started · master each level to earn its degree')
    : 'Master a field’s levels to earn degrees — from Foundations to a Doctorate.';
  renderObjUI();
}
function renderObjUI(){
  document.querySelectorAll("#objChips .chip").forEach(ch=> ch.classList.toggle("on", ch.dataset.v===settings.objective));
  $("objSub").textContent=' — '+({everything:"Learn everything",general:"General foundations",specialise:"Specialise",debate:"Debate prep",sharp:"Stay sharp"}[settings.objective]||'');
  $("focusChips").innerHTML=KN.fields.map(f=>'<button class="chip'+((settings.focus||[]).includes(f.id)?' on':'')+'" data-f="'+f.id+'">'+esc(f.icon)+' '+esc(f.label)+'</button>').join('');
  document.querySelectorAll("#focusChips .chip").forEach(ch=> ch.onclick=()=>{ const f=ch.dataset.f; settings.focus=settings.focus||[];
    const i=settings.focus.indexOf(f); if(i>=0) settings.focus.splice(i,1); else { if(settings.focus.length>=3){ toast("Up to 3 focus fields"); return; } settings.focus.push(f); }
    persistAll(); renderObjUI(); setSub(); });
}

// ================= canvas drawing =================
function drawRing(cv, frac, opt){ if(!cv) return; const ctx=cv.getContext("2d"); const w=cv.width, h=cv.height, cx=w/2, cy=h/2, r=w*0.4;
  ctx.clearRect(0,0,w,h); ctx.lineWidth=w*0.085; ctx.lineCap="round";
  const css=getComputedStyle(document.documentElement);
  ctx.strokeStyle=css.getPropertyValue('--track')||'#eee'; ctx.beginPath(); ctx.arc(cx,cy,r,0,Math.PI*2); ctx.stroke();
  const grad=ctx.createLinearGradient(0,0,w,h); grad.addColorStop(0,"#ff7a18"); grad.addColorStop(1,"#ff2f3d");
  ctx.strokeStyle=grad; ctx.beginPath(); ctx.arc(cx,cy,r,-Math.PI/2,-Math.PI/2+Math.PI*2*clamp(frac,0,1)); ctx.stroke();
}
// per-field degrees as a readable, sorted DOM list (replaces the unreadable 26-axis canvas radar).
// Each row: field icon + label, the degree badge earned, level pips showing depth, and coverage.
function degRowData(f){
  const total=(byField[f.id]||[]).length; if(!total) return null;
  const counts=levelsInField(f.id);
  return { f, total, done:learnedInField(f.id), att:fieldMastery(f.id), deg:degreeFor(f.id),
           counts, present:Object.keys(counts).map(Number).sort((a,b)=>a-b), complete:fieldComplete(f.id) };
}
function degRowHtml(r){
  const col=(r.f.color||'#888');
  const pips=r.present.map(L=>{ const need=Math.ceil(0.7*r.counts[L]), got=learnedAtLevel(r.f.id,L);
    const cls = got>=need ? 'on' : (got>0 ? 'half' : ''); return '<i class="degpip '+cls+'" title="Level '+L+': '+got+'/'+r.counts[L]+'">'+L+'</i>'; }).join('');
  const badge = r.deg.key ? '<span class="degbadge" style="--dc:'+col+'">'+esc(r.deg.short||r.deg.name)+'</span>'
                          : '<span class="degbadge none">·</span>';
  const nx=nextExamLevel(r.f.id);
  const exam = (nx!=null && examableCount(r.f.id,nx)>=3)
    ? '<button class="degexam" data-f="'+r.f.id+'" title="Sit the exam to certify this degree">🎓 Sit '+esc(DEGREES[degreeKeyForLevel(nx)].name)+' exam</button>' : '';
  return '<div class="degrow" data-f="'+r.f.id+'" style="--fc:'+col+'">'+
    '<span class="degic">'+esc(r.f.icon||'')+'</span>'+
    '<span class="degmain"><span class="degtop"><span class="deglab">'+esc(r.f.label)+(r.complete?' <span class="degstar" title="field complete">★</span>':'')+'</span>'+badge+'</span>'+
      exam+'</span>'+
    '<span class="degnum">'+r.done+'/'+r.total+'</span></div>';
}
// per-field degrees, nested division → discipline → field; rows keep .degrow/.degexam so renderMe wiring still binds.
// A multi-field discipline gets a sub-header (.degsub); a single-field discipline shows its field row directly.
function degreeListHtml(){
  let any=false;
  const sortRows=rows=> rows.sort((a,b)=> b.deg.key-a.deg.key || (b.done/b.total)-(a.done/a.total) || b.done-a.done || a.f.label.localeCompare(b.f.label));
  const html=divisionsPresent().map(v=>{
    let inner='', total=0, done=0;
    (v.children||[]).forEach(k=>{
      const rows=sortRows(k.fieldObjs.map(degRowData).filter(Boolean));
      if(!rows.length) return;
      rows.forEach(r=>{ total+=r.total; done+=r.done; });
      if(k.type==='disc'){
        let dt=0,dd=0; rows.forEach(r=>{ dt+=r.total; dd+=r.done; });
        inner+='<div class="degsub"><span class="dgs-ic">'+esc(k.icon||'')+'</span>'+
          '<span class="dgs-lab">'+esc(k.label)+'</span><span class="dgs-num">'+dd+'/'+dt+'</span></div>'+
          rows.map(degRowHtml).join('');
      } else inner+=rows.map(degRowHtml).join('');
    });
    if(!inner) return '';
    any=true;
    return '<details class="degroup" style="--fc:'+divColor(v.id)+'"><summary><span class="degic">'+esc(v.icon||'')+'</span><span class="dgh-main"><span class="dgh-lab">'+esc(v.label)+'</span>'+
      '<span class="dgh-bar"><i style="width:'+(done?Math.max(3,done/total*100):0).toFixed(1)+'%"></i></span></span><span class="dgh-num">'+done+' of '+total+'</span></summary>'+inner+'</details>';
  }).join('');
  return any? '<div class="deglist">'+html+'</div>' : '<div class="fbempty">Learn cards to start earning degrees.</div>';
}
function drawFieldRadar(){ try{ const cv=$("fieldRadar"); if(!cv) return; const ctx=cv.getContext("2d");
  const w=cv.width,h=cv.height,cx=w/2,cy=h/2, R=w*0.34; const fields=KN.fields; const n=fields.length; if(!n) return;
  ctx.clearRect(0,0,w,h);
  const css=getComputedStyle(document.documentElement);
  const line=css.getPropertyValue('--sep')||'rgba(0,0,0,.1)', l3=css.getPropertyValue('--l3')||'#999', accent=(css.getPropertyValue('--accent')||'#e8551c').trim();
  // grid rings
  ctx.strokeStyle=line; ctx.lineWidth=1;
  [0.33,0.66,1].forEach(g=>{ ctx.beginPath(); for(let i=0;i<n;i++){ const a=-Math.PI/2+i/n*Math.PI*2; const x=cx+Math.cos(a)*R*g, y=cy+Math.sin(a)*R*g; i?ctx.lineTo(x,y):ctx.moveTo(x,y);} ctx.closePath(); ctx.stroke(); });
  // spokes + labels
  ctx.fillStyle=l3; ctx.font='600 '+(w*0.038)+'px -apple-system,sans-serif'; ctx.textAlign="center"; ctx.textBaseline="middle";
  for(let i=0;i<n;i++){ const a=-Math.PI/2+i/n*Math.PI*2; const x=cx+Math.cos(a)*R, y=cy+Math.sin(a)*R;
    ctx.strokeStyle=line; ctx.beginPath(); ctx.moveTo(cx,cy); ctx.lineTo(x,y); ctx.stroke();
    const lx=cx+Math.cos(a)*(R+w*0.06), ly=cy+Math.sin(a)*(R+w*0.06); ctx.fillText(fields[i].icon||'', lx, ly); }
  // data polygon
  const scores=fields.map(f=> byField[f.id].length? clamp(learnedInField(f.id)/byField[f.id].length,0,1):0);
  ctx.beginPath(); for(let i=0;i<n;i++){ const a=-Math.PI/2+i/n*Math.PI*2; const v=Math.max(scores[i],0.02); const x=cx+Math.cos(a)*R*v, y=cy+Math.sin(a)*R*v; i?ctx.lineTo(x,y):ctx.moveTo(x,y);} ctx.closePath();
  ctx.fillStyle=hexA(accent,0.22); ctx.fill(); ctx.strokeStyle=accent; ctx.lineWidth=2; ctx.stroke();
  for(let i=0;i<n;i++){ const a=-Math.PI/2+i/n*Math.PI*2; const v=Math.max(scores[i],0.02); ctx.beginPath(); ctx.arc(cx+Math.cos(a)*R*v, cy+Math.sin(a)*R*v, 3, 0, Math.PI*2); ctx.fillStyle=accent; ctx.fill(); }
}catch(e){ console.error('[clue] drawFieldRadar failed:', e); } }
function openFields(){ renderFieldsSheet(); openSheet("Fields"); }
function renderFieldsSheet(){
  // nested: division header (filters the whole division) → discipline sub-header (multi-field) → field rows
  const fieldRow=f=>{ const total=byField[f.id].length, done=learnedInField(f.id), pct=total?Math.round(done/total*100):0;
    return total?'<button class="fieldrow" data-f="'+f.id+'" style="--fc:'+(f.color||'#888')+';">'+
      '<span class="frico">'+esc(f.icon||'')+'</span>'+
      '<span class="frmain"><span class="frtop"><span class="frlabel">'+esc(f.label)+'</span>'+
        '<span class="frcount">'+done+' / '+total+'</span></span>'+
        '<span class="frbar"><i style="width:'+Math.max(pct,2)+'%"></i></span></span>'+
    '</button>':''; };
  const sortF=fs=> fs.slice().sort((a,b)=> learnedInField(b.id)-learnedInField(a.id) || a.label.localeCompare(b.label));
  $("fieldsBody").innerHTML = divisionsPresent().map(v=>{
    let inner='';
    (v.children||[]).forEach(k=>{
      const rows=sortF(k.fieldObjs).map(fieldRow).filter(Boolean);
      if(!rows.length) return;
      if(k.type==='disc'){ const a=aggOf(k.fieldObjs);
        inner+='<button class="fsgroup fssub" data-filter="g:'+k.id+'"><span class="fsg-ic">'+esc(k.icon||'')+'</span>'+
          '<span class="fsg-lab">'+esc(k.label)+'</span><span class="fsg-num">'+a.done+' / '+a.total+'</span><span class="fsg-go">›</span></button>'; }
      inner+=rows.join('');
    });
    if(!inner) return '';
    const a=divisionAgg(v);
    return '<button class="fsgroup" data-filter="v:'+v.id+'"><span class="fsg-ic">'+esc(v.icon||'')+'</span>'+
        '<span class="fsg-lab">'+esc(v.label)+'</span><span class="fsg-num">'+a.done+' / '+a.total+'</span><span class="fsg-go">›</span></button>'+
      inner;
  }).join('');
  const go=(filter)=>{ feedFilter=filter; feedStatus="all"; feedShown=FEED_PAGE; closeSheet("Fields"); showTab("feed"); };
  document.querySelectorAll("#fieldsBody .fsgroup").forEach(el=> el.onclick=()=> go(el.dataset.filter));
  document.querySelectorAll("#fieldsBody .fieldrow").forEach(el=> el.onclick=()=> go(el.dataset.f));
}
function hexA(hex,a){ hex=hex.trim(); if(hex[0]!=='#'||hex.length<7) return 'rgba(232,85,28,'+a+')'; const r=parseInt(hex.slice(1,3),16),g=parseInt(hex.slice(3,5),16),b=parseInt(hex.slice(5,7),16); return 'rgba('+r+','+g+','+b+','+a+')'; }
function lastNDaysActivity(n){ const out=[]; for(let i=n-1;i>=0;i--){ const d=dayOffsetStr(-i); const a=(settings.activity||{})[d]||{l:0,r:0,q:0}; out.push({d, l:a.l||0, r:a.r||0, q:a.q||0}); } return out; }
function drawProgress(){ const cv=$("progChart"); if(!cv) return; const ctx=cv.getContext("2d"); const w=cv.width,h=cv.height;
  ctx.clearRect(0,0,w,h); const data=lastNDaysActivity(14); const max=Math.max(1,...data.map(d=>d.l+d.r+d.q));
  const css=getComputedStyle(document.documentElement); const accent=(css.getPropertyValue('--accent')||'#e8551c').trim(); const l3=css.getPropertyValue('--l3')||'#999';
  const pad=w*0.02, bw=(w-pad*2)/data.length, gap=bw*0.28;
  data.forEach((d,i)=>{ const v=d.l+d.r+d.q; const bh=(h-24)*(v/max); const x=pad+i*bw+gap/2, y=h-20-bh, bwi=bw-gap;
    const grad=ctx.createLinearGradient(0,y,0,h); grad.addColorStop(0,"#ff7a18"); grad.addColorStop(1,"#ff2f3d");
    ctx.fillStyle=v?grad:(css.getPropertyValue('--track')||'#eee'); roundRect(ctx,x,v?y:h-22,bwi,v?bh:2,Math.min(5,bwi/2)); ctx.fill(); });
  ctx.fillStyle=l3; ctx.font='600 '+(w*0.022)+'px -apple-system,sans-serif'; ctx.textAlign="center"; ctx.textBaseline="top";
  data.forEach((d,i)=>{ if(i%2===0){ const dd=new Date(); dd.setDate(dd.getDate()-(13-i)); ctx.fillText(dd.getDate(), pad+i*bw+bw/2, h-16); } });
}
function roundRect(ctx,x,y,w,h,r){ r=Math.min(r,w/2,h/2); ctx.beginPath(); ctx.moveTo(x+r,y); ctx.arcTo(x+w,y,x+w,y+h,r); ctx.arcTo(x+w,y+h,x,y+h,r); ctx.arcTo(x,y+h,x,y,r); ctx.arcTo(x,y,x+w,y,r); ctx.closePath(); }

// ================= THE WEB (your living knowledge map — North star) =================
// Renders ONLY your known region + its frontier, so it never becomes a hairball:
//  - learned cards  = bright field-coloured nodes
//  - due-for-refresh = faded nodes (the soft-retrieval invitation)
//  - frontier        = dim hollow stubs (unlearned neighbours of what you know — the open loops)
// Deterministic cluster layout (no physics): fields sit around a circle, their cards spiral
// out from the field centroid. Pan by dragging; tap a node to open it.
let webPan={x:0,y:0}, webZoom=1, _webNodes=[], _webView=null;
// ===== the living web: a field-level constellation that densifies as you learn =====
// Kept deliberately bounded (one node per field, capped) so it never repeats the
// iOS-Safari crash that a full card-level <canvas> graph caused (see NOTES.md).
let _chordModel=null, _chordFocus=null, _chordGT=1, _chordRAF=0, _chordGeom=null, _chordAutoPlayed=false, _chordResizeWired=false;
// cross-field connections you've actually made: a learned card xref'd to a learned card in another field.
function crossFieldEdges(){
  const w={};
  learnedIds().forEach(id=>{ const c=byId[id]; if(!c) return;
    (c.xref||[]).forEach(t=>{ const o=byId[t]; if(!o||!isLearned(t)||o.field===c.field) return;
      const k=c.field<o.field ? c.field+'|'+o.field : o.field+'|'+c.field; w[k]=(w[k]||0)+1; }); });
  return w;
}
// --- colour helpers that accept both #hex and rgb() (so mixed results can be re-mixed) ---
function cparse(col){ col=String(col).trim(); if(col[0]==='#') return [parseInt(col.slice(1,3),16),parseInt(col.slice(3,5),16),parseInt(col.slice(5,7),16)];
  const m=col.match(/[\d.]+/g); return m?[+m[0]||0,+m[1]||0,+m[2]||0]:[136,136,136]; }
function cwithA(col,a){ const v=cparse(col); return 'rgba('+v[0]+','+v[1]+','+v[2]+','+a+')'; }
function cmix(A,B,t){ const a=cparse(A),b=cparse(B); return 'rgb('+Math.round(a[0]+(b[0]-a[0])*t)+','+Math.round(a[1]+(b[1]-a[1])*t)+','+Math.round(a[2]+(b[2]-a[2])*t)+')'; }
const CHORD_NB=6;                                   // time is split into 6 bands (the tree rings)
// best-effort "when did you learn this card" — first-seen, else last-studied, else now
function learnTime(id){ const p=progress[id]; if(!p) return Date.now(); return p.seen || p.last || Date.now(); }
// Build the growth-chord model: fields on a ring (grouped by division), each a stack of dated
// bands (oldest inside), plus cross-field ribbons. Capped for legibility + iOS memory.
function buildChordModel(){
  const learned=new Set((KN.fields||[]).filter(f=>learnedInField(f.id)>0).map(f=>f.id));
  if(!learned.size) return null;
  const divs=divisionsPresent();
  // pick granularity so the ring never has too many bars: subfields → disciplines → divisions
  let nDisc=0; divs.forEach(v=> (v.children||[]).forEach(k=>{ if((k.fieldObjs||[]).some(f=>learned.has(f.id))) nDisc++; }));
  // keep it coarse: group subfields into their discipline (fewer, cleaner bars). Only fall back to
  // whole divisions if there are a great many disciplines. (Discipline level keeps cross-links visible.)
  const level = nDisc<=18 ? 'disc' : 'div';
  // build units (one bar each), grouped by division and coloured by division (preview-style)
  const units=[], divisions=[], covered=new Set();
  divs.forEach(v=>{ if(!(v.children||[]).some(k=>(k.fieldObjs||[]).some(f=>learned.has(f.id)))) return;
    const col=divColor(v.id); divisions.push({id:v.id,label:v.label,color:col});
    if(level==='div'){ const ids=[]; (v.children||[]).forEach(k=>(k.fieldObjs||[]).forEach(f=>{ if(learned.has(f.id)){ ids.push(f.id); covered.add(f.id); } }));
      units.push({id:'d:'+v.id, label:v.label, color:col, div:v.id, fieldIds:ids}); }
    else if(level==='disc'){ (v.children||[]).forEach(k=>{ const ids=(k.fieldObjs||[]).filter(f=>learned.has(f.id)).map(f=>f.id); if(!ids.length) return;
      ids.forEach(id=>covered.add(id)); units.push({id:'k:'+k.id, label:k.label, color:col, div:v.id, fieldIds:ids}); }); }
    else { (v.children||[]).forEach(k=>(k.fieldObjs||[]).forEach(f=>{ if(learned.has(f.id)){ covered.add(f.id); units.push({id:'f:'+f.id, label:f.label||f.id, color:col, div:v.id, fieldIds:[f.id]}); } })); }
  });
  const orphans=[...learned].filter(id=>!covered.has(id));
  if(orphans.length){ const oc=divColor('_other'); divisions.push({id:'_other',label:'Other',color:oc});
    if(level==='field') orphans.forEach(id=>{ const f=fieldById[id]||{}; units.push({id:'f:'+id,label:f.label||id,color:oc,div:'_other',fieldIds:[id]}); });
    else units.push({id:'other',label:'Other',color:oc,div:'_other',fieldIds:orphans}); }
  const unitCards=u=>{ const out=[]; u.fieldIds.forEach(fid=>(byField[fid]||[]).forEach(c=>{ if(isLearned(c.id)) out.push(c); })); return out; };
  let U=units; if(U.length>40) U=U.slice().sort((a,b)=>unitCards(b).length-unitCards(a).length).slice(0,40);
  // time window across everything learned
  let earliest=Infinity; const now=Date.now();
  U.forEach(u=> unitCards(u).forEach(c=>{ const t=learnTime(c.id); if(t<earliest) earliest=t; }));
  if(!isFinite(earliest)) earliest=now;
  const span=Math.max(1, now-earliest), bucket=t=> clamp(Math.floor((t-earliest)/span*CHORD_NB),0,CHORD_NB-1);
  let maxLearned=1; const f2u={};
  U.forEach((u,ui)=>{ const cards=unitCards(u), bands=new Array(CHORD_NB).fill(0); cards.forEach(c=>{ bands[bucket(learnTime(c.id))]++; });
    let fb=CHORD_NB-1; for(let b=0;b<CHORD_NB;b++){ if(bands[b]>0){ fb=b; break; } }
    u.bands=bands; u.firstBucket=fb; u.total=cards.length; if(cards.length>maxLearned) maxLearned=cards.length; u.fieldIds.forEach(fid=>f2u[fid]=ui); });
  // angular slots grouped by division — EQUAL wedges (prototype); magnitude is shown by bar HEIGHT
  const nU=U.length, TAU=Math.PI*2, ST=-Math.PI/2, GG=0.12, FG=0.03;
  const nDivP=new Set(U.map(u=>u.div)).size, gaps=nDivP*GG+Math.max(0,nU-nDivP)*FG, avail=Math.max(0.5,TAU-gaps), sp=avail/Math.max(1,nU);
  let ang=ST, prevDiv=null; U.forEach(u=>{ if(prevDiv!==null&&u.div!==prevDiv) ang+=GG; else if(prevDiv!==null) ang+=FG;
    u.a0=ang; u.a1=ang+sp; u.mid=ang+sp/2; u.half=sp/2; ang=u.a1; prevDiv=u.div; });
  // ribbons: aggregate cross-field links up to the chosen unit level
  const wmap=crossFieldEdges(), pm={};
  Object.keys(wmap).forEach(k=>{ const ab=k.split('|'), ua=f2u[ab[0]], ub=f2u[ab[1]]; if(ua==null||ub==null||ua===ub) return;
    const key=ua<ub?ua+'|'+ub:ub+'|'+ua; pm[key]=(pm[key]||0)+wmap[k]; });
  let pairs=Object.keys(pm).map(key=>{ const ij=key.split('|').map(Number);
    return { ia:ij[0], ib:ij[1], a:U[ij[0]].id, b:U[ij[1]].id, w:pm[key], born:Math.max(U[ij[0]].firstBucket,U[ij[1]].firstBucket) }; });
  pairs.sort((x,y)=>y.w-x.w); pairs=pairs.slice(0,120);
  const inc={}; U.forEach((u,i)=>inc[i]=[]); pairs.forEach(p=>{ inc[p.ia].push(p); inc[p.ib].push(p); });
  U.forEach((u,ui)=>{ const list=inc[ui].slice().sort((p,q)=>{ const oa=U[p.ia===ui?p.ib:p.ia].mid, ob=U[q.ia===ui?q.ib:q.ia].mid; return oa-ob; });
    const kk=list.length, m=(u.a1-u.a0)*0.18; list.forEach((p,j)=>{ const fr=kk>1?(j+0.5)/kk:0.5, a=u.a0+m+(u.a1-u.a0-2*m)*fr; if(p.ia===ui)p.angA=a; else p.angB=a; }); });
  return { fields:U, pairs, maxLearned, nb:CHORD_NB, divisions, level };
}
function drawChord(){ try{
  const cv=$("chordCanvas"); if(!cv||!_chordModel) return;
  const cssW=cv.clientWidth||window.innerWidth, cssH=cv.clientHeight||360;
  let DPR=Math.min(window.devicePixelRatio||1, 2);
  const MAXPX=1.8e6; if(cssW*cssH*DPR*DPR>MAXPX) DPR=Math.max(1, Math.sqrt(MAXPX/Math.max(1,cssW*cssH)));
  const pw=Math.round(cssW*DPR), ph=Math.round(cssH*DPR);
  if(cv.width!==pw||cv.height!==ph){ cv.width=pw; cv.height=ph; }
  const ctx=cv.getContext("2d"); ctx.setTransform(DPR,0,0,DPR,0,0); ctx.clearRect(0,0,cssW,cssH);
  const css=getComputedStyle(document.documentElement);
  const ink=(css.getPropertyValue('--ink')||'#111').trim(), cardc=(css.getPropertyValue('--card')||'#fff').trim(), accent=(css.getPropertyValue('--accent')||'#e8551c').trim();
  const cx=cssW/2, cy=cssH*0.53, rad=Math.min(cssW,cssH*1.02)/2, Ri=rad*0.34, Hmax=rad*0.40, rIn=Ri-3;   // prototype geometry
  _chordGeom={cx,cy,Ri,Hmax};
  const M=_chordModel, NB=M.nb, TAU=Math.PI*2, month=_chordGT*NB, focus=_chordFocus, conn={};
  if(focus){ M.pairs.forEach(p=>{ if((p.a===focus||p.b===focus)&&p.born<=month){ conn[p.a]=1; conn[p.b]=1; } }); }
  const pt=(ang,r)=>({x:cx+Math.cos(ang)*r, y:cy+Math.sin(ang)*r});
  // base ring
  ctx.beginPath(); ctx.arc(cx,cy,Ri,0,TAU); ctx.strokeStyle=cwithA(ink,0.06); ctx.lineWidth=1; ctx.stroke();
  // ribbons (inside the ring), brighter the more recently formed
  M.pairs.forEach(p=>{ if(p.born>month) return;
    const A=pt(p.angA,rIn), B=pt(p.angB,rIn), cpx=cx+((A.x+B.x)/2-cx)*0.14, cpy=cy+((A.y+B.y)/2-cy)*0.14;
    const rec=clamp(1-(month-p.born)/2.5,0,1), alpha= focus ? ((p.a===focus||p.b===focus)?0.85:0.05) : (0.12+rec*0.5);
    const g=ctx.createLinearGradient(A.x,A.y,B.x,B.y); g.addColorStop(0,cwithA(M.fields[p.ia].color,alpha)); g.addColorStop(1,cwithA(M.fields[p.ib].color,alpha));
    ctx.beginPath(); ctx.moveTo(A.x,A.y); ctx.quadraticCurveTo(cpx,cpy,B.x,B.y); ctx.strokeStyle=g; ctx.lineWidth=1+Math.min(p.w,4)*0.9; ctx.lineCap='round'; ctx.stroke(); });
  // bars: each field grows outward, banded by time (tree rings)
  // ABSOLUTE height reference (cards to fill a bar) — bars stay small until you've really
  // learned a lot in an area, instead of always filling because you divided by your own max.
  // bars: each field grows outward, banded by month (tree rings). Height is ABSOLUTE — cards learned
  // vs a fixed "deep" reference — so one card is a shallow stub and bars grow only as you go deep.
  const REF = M.level==='field' ? 25 : (M.level==='div' ? 90 : 45);
  M.fields.forEach(fo=>{ const dim= focus ? (fo.id===focus?1:(conn[fo.id]?0.92:0.24)) : 1; let r=Ri;
    const fh=Math.max(rad*0.025, clamp(Math.sqrt(fo.total/REF),0,1)*Hmax);
    for(let b=0;b<NB;b++){ const vis=clamp(month-b,0,1); if(vis<=0) break; const cnt=fo.bands[b]; if(cnt<=0) continue;
      const dr=(cnt/Math.max(1,fo.total))*fh*vis, r1=r+dr, ageFrac=NB>1?b/(NB-1):1;
      const col=cmix(cmix(fo.color,'#000000',0.26), cmix(fo.color,'#ffffff',0.34), ageFrac);
      ctx.beginPath(); ctx.arc(cx,cy,r1,fo.a0,fo.a1,false); ctx.arc(cx,cy,r,fo.a1,fo.a0,true); ctx.closePath(); ctx.fillStyle=cwithA(col,dim); ctx.fill();
      ctx.beginPath(); ctx.arc(cx,cy,r1,fo.a0,fo.a1); ctx.strokeStyle=cwithA(cardc,0.5*dim); ctx.lineWidth=1; ctx.stroke(); r=r1; }
    fo._tip=r;
    if(!focus && (fo.bands[NB-1]||0)>0 && month>=NB-0.001){ ctx.beginPath(); ctx.arc(cx,cy,r+2,fo.a0,fo.a1); ctx.strokeStyle=cwithA(accent,0.7); ctx.lineWidth=2.2; ctx.stroke(); }
  });
  // text labels at each spike tip (preview style) — shortened to fit, thinned to avoid overlap
  const shortLbl=s=>{ let t=String(s).split(/\s*[&/]\s*/)[0].trim(); if(t.length>13) t=(t.split(' ')[0]); if(t.length>13) t=t.slice(0,12)+'…'; return t; };
  ctx.textBaseline="middle";
  [true,false].forEach(rightSide=>{
    const list=M.fields.filter(fo=>(fo._tip||Ri)>Ri+1 && (Math.cos(fo.mid)>=0)===rightSide)
      .map(fo=>{ const p=pt(fo.mid,(fo._tip)+10); return {fo, x:p.x, y:p.y}; }).sort((a,b)=>a.y-b.y);
    let lastY=-1e9;
    list.forEach(it=>{ const fo=it.fo, must=focus&&(fo.id===focus||conn[fo.id]);
      if(focus&&!must) return; if(!focus && it.y-lastY<15) return; lastY=it.y;
      const bold=fo.id===focus, t=shortLbl(fo.label), aw=t.length*6.0;
      ctx.font=(bold?'700 ':'600 ')+'11px -apple-system,system-ui,sans-serif';
      let lx=it.x, ly=clamp(it.y,12,cssH-12);
      if(rightSide){ ctx.textAlign='left'; lx=clamp(lx,4,cssW-4-aw); } else { ctx.textAlign='right'; lx=clamp(lx,4+aw,cssW-4); }
      ctx.lineWidth=3; ctx.strokeStyle=cwithA(cardc,0.9); ctx.strokeText(t,lx,ly); ctx.fillStyle=cwithA(ink,bold?1:0.82); ctx.fillText(t,lx,ly); });
  });
  // count — total at the currently-shown point in time
  const ideas = _chordGT>=1 ? learnedIds().length : Math.round(M.fields.reduce((s,fo)=>{ let c=0; for(let b=0;b<NB;b++){ c+=fo.bands[b]*clamp(month-b,0,1); } return s+c; },0));
  const cE=$("chordCount"); if(cE) cE.textContent=ideas;
}catch(e){ console.error('[clue] drawChord failed:', e); } }
// animate the six-band growth: rings accrete outward and ribbons snap in
function chordPlay(){ const cv=$("chordCanvas"); if(!cv||!_chordModel) return;
  if(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches){ _chordGT=1; drawChord(); return; }
  cancelAnimationFrame(_chordRAF); _chordFocus=null; _chordGT=0; const t0=Date.now();
  const step=()=>{ _chordGT=clamp((Date.now()-t0)/2200,0,1); drawChord(); if(_chordGT<1) _chordRAF=requestAnimationFrame(step); };
  step();
}
// which field wedge (if any) a tap landed on; {clear:true} for a tap in the middle
function chordHit(cv, ev){ if(!_chordModel||!_chordGeom) return null;
  const rect=cv.getBoundingClientRect(), X=ev.clientX-rect.left, Y=ev.clientY-rect.top;
  const {cx,cy,Ri,Hmax}=_chordGeom, dx=X-cx, dy=Y-cy, dist=Math.hypot(dx,dy), pa=Math.atan2(dy,dx), TAU=Math.PI*2;
  if(dist<Ri-6) return {clear:true};
  let best=null, bd=1e9; _chordModel.fields.forEach(fo=>{ const d=Math.abs(((pa-fo.mid+Math.PI*3)%TAU)-Math.PI); if(d<bd){bd=d;best=fo;} });
  return (best && bd<=best.half+0.04 && dist<Ri+Hmax+16) ? {field:best.id} : null;
}
function chordHeroHtml(){
  const total=learnedIds().length;
  if(!total) return '<div class="chordhero"><div class="chordhero-empty">Learn your first cards and your web starts here — each field grows outward, band by band, and links form as you connect ideas across subjects.</div></div>';
  return '<div class="chordhero"><canvas id="chordCanvas"></canvas>'+
    '<div class="chordhud"><div class="ch-n" id="chordCount">'+total+'</div><div class="ch-k">ideas learned</div></div>'+
    '<button class="ch-replay" id="chordReplay" aria-label="Replay growth"><svg width="11" height="12" viewBox="0 0 12 13" aria-hidden="true"><path d="M1 1 L11 6.5 L1 12 Z" fill="currentColor"/></svg>Replay</button>'+
    '<div class="ch-cue"></div>'+
    '<div class="ch-legend" id="chordLegend"></div></div>';
}
function neighborsOf(id){ const c=byId[id]; if(!c) return []; return [...(c.prereq||[]),...(c.xref||[])].filter(n=>byId[n]&&n!==id); }
function buildWebNodes(){
  const learned=new Set(learnedIds());
  const shown=new Map();                 // id -> state
  learned.forEach(id=> shown.set(id, isDue(id)?'due':'learned'));
  // frontier: unlearned neighbours of learned cards (the threads to pull)
  if(learned.size){
    learned.forEach(id=> neighborsOf(id).forEach(n=>{ if(!learned.has(n)&&!shown.has(n)) shown.set(n,'frontier'); }));
  } else {
    // cold start: seed with foundational cards (no prereqs) so there's something to pull
    KN.cards.filter(c=>!(c.prereq||[]).length).slice(0,24).forEach(c=> shown.set(c.id,'frontier'));
  }
  // group by field, lay each field's nodes on a spiral around a centroid on a big circle
  const fids=[...new Set([...shown.keys()].map(id=>byId[id].field))];
  const FR=Math.max(150, fids.length*42);          // field-ring radius
  const nodes=[]; const pos={};
  fids.forEach((f,fi)=>{
    const a=-Math.PI/2 + fi/fids.length*Math.PI*2;
    const fcx=Math.cos(a)*FR, fcy=Math.sin(a)*FR;
    const ids=[...shown.keys()].filter(id=>byId[id].field===f).sort((x,y)=>hashStr(x)-hashStr(y));
    ids.forEach((id,i)=>{
      const ring=Math.floor((Math.sqrt(i+0.5))*1.6), step=2.399963*i;     // golden-angle phyllotaxis
      const rr=ring? 30+Math.sqrt(i)*16 : 0;
      const x=fcx+Math.cos(step)*rr, y=fcy+Math.sin(step)*rr;
      pos[id]={x,y};
      nodes.push({id, state:shown.get(id), field:f, x, y});
    });
  });
  // edges between shown nodes (prereq + xref), de-duped
  const edges=[], seen=new Set();
  nodes.forEach(n=> neighborsOf(n.id).forEach(m=>{ if(!pos[m]) return; const k=n.id<m?n.id+'|'+m:m+'|'+n.id; if(seen.has(k)) return; seen.add(k);
    edges.push({a:pos[n.id], b:pos[m], dim:(shown.get(n.id)==='frontier'||shown.get(m)==='frontier')}); }));
  _webNodes=nodes;
  return {nodes, edges};
}
function drawWeb(){ try{
  const cv=$("webCanvas"); if(!cv) return;
  const cssW=cv.clientWidth||$("pageLearn").clientWidth||window.innerWidth, cssH=cv.clientHeight||clamp(window.innerHeight*0.78,360,1000);
  // a schematic node graph doesn't need retina; DPR 1 quarters the GPU buffer vs DPR 2 (iOS memory)
  let DPR=1;
  const MAXPX=1.6e6; if(cssW*cssH*DPR*DPR>MAXPX) DPR=Math.max(0.75, Math.sqrt(MAXPX/Math.max(1,cssW*cssH)));
  const pw=Math.round(cssW*DPR), ph=Math.round(cssH*DPR);
  if(cv.width!==pw||cv.height!==ph){ cv.width=pw; cv.height=ph; }
  const ctx=cv.getContext("2d"); ctx.setTransform(DPR,0,0,DPR,0,0); ctx.clearRect(0,0,cssW,cssH);
  const css=getComputedStyle(document.documentElement);
  const l3=(css.getPropertyValue('--l3')||'#999').trim();
  const {nodes,edges}=buildWebNodes();
  // auto-fit: scale + centre the graph's bounding box into the canvas, then apply the user's zoom/pan
  let minX=1e9,maxX=-1e9,minY=1e9,maxY=-1e9;
  nodes.forEach(n=>{ if(n.x<minX)minX=n.x; if(n.x>maxX)maxX=n.x; if(n.y<minY)minY=n.y; if(n.y>maxY)maxY=n.y; });
  if(!nodes.length){ minX=maxX=minY=maxY=0; }
  const bw=Math.max(1,maxX-minX), bh=Math.max(1,maxY-minY), pad=64;
  const fit=clamp(Math.min((cssW-pad*2)/bw,(cssH-pad*2)/bh), 0.25, 3.2);
  const scale=fit*webZoom, gcx=(minX+maxX)/2, gcy=(minY+maxY)/2;
  const SX=x=>(x-gcx)*scale + cssW/2 + webPan.x, SY=y=>(y-gcy)*scale + cssH/2 + webPan.y;
  _webView={scale,gcx,gcy,cssW,cssH};
  // edges
  edges.forEach(e=>{ ctx.beginPath(); ctx.moveTo(SX(e.a.x),SY(e.a.y)); ctx.lineTo(SX(e.b.x),SY(e.b.y));
    ctx.strokeStyle=e.dim?hexA('#888888',0.12):hexA('#888888',0.32); ctx.lineWidth=e.dim?1:1.4; ctx.stroke(); });
  // nodes — radii are fixed in screen px so they stay tappable & legible at any zoom
  ctx.textAlign="center"; ctx.textBaseline="top"; ctx.font='600 12px -apple-system,sans-serif';
  const showLabels = scale>=0.5;
  nodes.forEach(n=>{ const c=byId[n.id], fl=fieldById[n.field]||{color:'#888'}, col=(fl.color||'#888').trim();
    const x=SX(n.x), y=SY(n.y); let r;
    if(n.state==='frontier'){ r=6; ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.fillStyle=hexA(col,0.10); ctx.fill(); ctx.strokeStyle=hexA(col,0.5); ctx.lineWidth=1.6; ctx.setLineDash([2,3]); ctx.stroke(); ctx.setLineDash([]); }
    else if(n.state==='due'){ r=9; ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.fillStyle=hexA(col,0.35); ctx.fill(); ctx.strokeStyle=hexA(col,0.65); ctx.lineWidth=1.6; ctx.stroke(); }
    else { r=9; ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.fillStyle=col; ctx.fill(); }
    n._sx=x; n._sy=y; n._r=r;
    if(showLabels && n.state!=='frontier'){ const t=(c.title||'').length>18?c.title.slice(0,17)+'…':c.title; ctx.fillStyle=l3; ctx.fillText(t, x, y+r+3); }
  });
}catch(e){ console.error('[clue] drawWeb failed:', e); } }
// ---- map helpers: a card's state on the web, and the "ready to pull" frontier ----
function webCardState(c){
  if(isLearned(c.id)) return isDue(c.id)?'due':'learned';
  if(!prereqsMet(c)) return 'locked';
  return 'ready';                                   // unlearned, every prereq met — pull it now
}
function builtOnLearned(c){
  const nb=[...(c.prereq||[]),...(c.xref||[])].filter(id=>byId[id]&&isLearned(id));
  return nb.length? byId[nb[0]] : null;
}
// the threads you can pull next: unlearned, prereqs met, connected to what you already know.
// cold start (nothing learned) → the foundational cards with no prerequisites.
function webFrontier(){
  const learned=new Set(learnedIds());
  let f;
  if(learned.size) f=KN.cards.filter(c=> isNew(c.id) && prereqsMet(c) && neighborsOf(c.id).some(n=>learned.has(n)));
  else f=KN.cards.filter(c=> !(c.prereq||[]).length);
  if(!f.length) f=KN.cards.filter(c=> isNew(c.id) && prereqsMet(c));   // fallback: any unlocked new card
  const rk=learnRank(), at=c=>rk.has(c.id)?rk.get(c.id):1e6; return f.sort((a,b)=>at(a)-at(b));
}
function fieldChipsHtml(fid){
  const cards=(byField[fid]||[]).slice().sort((a,b)=>(a.level||1)-(b.level||1) || (a.title||'').localeCompare(b.title||''));
  const byL={}; cards.forEach(c=>{ (byL[c.level||1]=byL[c.level||1]||[]).push(c); });
  return Object.keys(byL).map(Number).sort((a,b)=>a-b).map(L=>
    '<div class="fp-lvlrow"><span class="fp-lvl">L'+L+'</span><div class="fp-chips">'+
    byL[L].map(c=>'<button class="chipx '+webCardState(c)+'" data-id="'+c.id+'">'+esc(c.title)+'</button>').join('')+
    '</div></div>').join('');
}
function fieldPathRowHtml(f){
  const total=(byField[f.id]||[]).length, col=f.color||'#888', deg=degreeFor(f.id);
  const doneN=learnedInField(f.id), frN=(byField[f.id]||[]).filter(c=>isNew(c.id)&&prereqsMet(c)).length;
  const counts=levelsInField(f.id), present=Object.keys(counts).map(Number).sort((a,b)=>a-b);
  const pips=present.map(L=>{ const need=Math.ceil(0.7*counts[L]), got=learnedAtLevel(f.id,L);
    return '<i class="degpip '+(got>=need?'on':(got>0?'half':''))+'">'+L+'</i>'; }).join('');
  const badge=deg.key?'<span class="degbadge" style="--dc:'+col+'">'+esc(deg.short||deg.name)+'</span>':'';
  const ready=frN?'<span class="fp-ready">'+frN+' ready</span>':'';
  return '<div class="fpath" data-f="'+f.id+'" style="--fc:'+col+'">'+
    '<button class="fpath-hd"><span class="fp-ic">'+esc(f.icon||'')+'</span>'+
      '<span class="fp-main"><span class="fp-top"><span class="fp-lab">'+esc(f.label)+'</span>'+badge+'</span>'+
        '<span class="degpips">'+pips+'</span></span>'+
      '<span class="fp-right"><span class="fp-num">'+doneN+'/'+total+'</span>'+ready+'</span>'+
      '<span class="fp-chev" aria-hidden="true">›</span></button>'+
    '<div class="fpath-body" hidden></div></div>';
}
function topicFieldsHtml(gid){
  const v=divisionsPresent().find(x=>x.id===gid); if(!v) return '';
  const sortF=fs=> fs.filter(f=>(byField[f.id]||[]).length).sort((a,b)=>
    learnedInField(b.id)-learnedInField(a.id)
    || (byField[b.id]||[]).filter(c=>isNew(c.id)&&prereqsMet(c)).length-(byField[a.id]||[]).filter(c=>isNew(c.id)&&prereqsMet(c)).length
    || a.label.localeCompare(b.label));
  // multi-field discipline → a sub-header above its field rows; single-field discipline → field row directly
  return (v.children||[]).map(k=>{
    const fs=sortF(k.fieldObjs); if(!fs.length) return '';
    const rows=fs.map(fieldPathRowHtml).join('');
    if(k.type==='disc'){ const a=aggOf(k.fieldObjs);
      return '<div class="topsub"><span class="tsub-ic">'+esc(k.icon||'')+'</span><span class="tsub-lab">'+esc(k.label)+
        '</span><span class="tsub-num">'+a.done+'/'+a.total+'</span></div>'+rows; }
    return rows;
  }).join('');
}
function topicsHtml(){
  return divisionsPresent().map(g=>{ const a=divisionAgg(g); const pct=a.total?Math.round(a.done/a.total*100):0;
    return '<div class="topic" data-g="'+g.id+'" style="--dc:'+divColor(g.id)+'">'+
      '<button class="topic-hd"><span class="topic-ic">'+esc(g.icon||'')+'</span>'+
        '<span class="topic-main"><span class="topic-lab">'+esc(g.label)+'</span>'+
          '<span class="topic-bar"><i style="width:'+Math.max(pct,2)+'%"></i></span></span>'+
        '<span class="fp-right"><span class="fp-num">'+a.done+'/'+a.total+'</span>'+(a.ready?'<span class="fp-ready">'+a.ready+' ready</span>':'')+'</span>'+
        '<span class="fp-chev" aria-hidden="true">›</span></button>'+
      '<div class="topic-body" hidden></div></div>';
  }).join('');
}
function webHtml(){
  const learned=learnedIds().length;
  const fr=webFrontier(), frTop=fr.filter((c,i)=>fr.findIndex(x=>x.field===c.field)===i).slice(0,4), due=dueCards().length;
  const frHtml = frTop.length
    ? '<div class="frontier">'+frTop.map(c=>{ const fl=fieldById[c.field]||{};
        return '<button class="fcx" data-id="'+c.id+'" style="--fc:'+(fl.color||'#888')+'">'+
          '<span class="fcx-field">'+esc(fl.icon||'')+' '+esc(fl.label||c.field)+'</span>'+
          '<span class="fcx-title">'+esc(c.title)+'</span></button>'; }).join('')+'</div>'
    : '<div class="webempty">You’ve pulled every unlocked thread for now — review what you know, or open the feed to roam.</div>';
  return '<div class="webpage">'+
    '<div class="websearch"><input id="webSearch" type="search" inputmode="search" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="Search '+KN.cards.length+' cards…"></div>'+
    '<div id="webResults" class="webresults" hidden></div>'+
    '<div id="webMain">'+
      chordHeroHtml()+
      '<div class="webhd">Learn next</div>'+frHtml+
      (due?'<button class="webdue" id="webReview">↻ Review '+due+' due card'+(due===1?'':'s')+'</button>':'')+
      '<div class="webhd webhd2">Your topics</div><div class="topics">'+topicsHtml()+'</div>'+
    '</div></div>';
}
function renderWeb(){
  $("lnTitle").textContent="Web";
  const learned=learnedIds().length;
  const sub=$("lnSub"); if(sub) sub.textContent = learned? '' : 'Learn your first card to start your web';
  $("lnSessBar").style.display="none"; $("lnPhase").style.display="none";
  const restart=$("lnRestart"); if(restart) restart.style.display="none";
  if(!KN.cards.length){ $("lnStage").innerHTML='<div class="emptystate"><div class="ei">🕸️</div><p>The library didn’t load.</p></div>'; return; }
  const stage=$("lnStage"); stage.innerHTML=webHtml();
  const openFrom=(id, listIds)=>{ feedReaderList=(listIds&&listIds.length)?listIds.slice():[id]; openReader(id); };
  const fr=webFrontier().map(c=>c.id);
  stage.querySelectorAll('.fcx').forEach(b=> b.onclick=()=> openFrom(b.dataset.id, fr));
  const rev=$("webReview"); if(rev) rev.onclick=()=> startSession();
  // field row: expand → cards (chips)
  function wireField(fp){ const body=fp.querySelector('.fpath-body');
    fp.querySelector('.fpath-hd').onclick=()=>{ const open=fp.classList.toggle('open');
      if(open){ if(!body.dataset.filled){ body.innerHTML=fieldChipsHtml(fp.dataset.f); body.dataset.filled='1';
          const ids=(byField[fp.dataset.f]||[]).map(c=>c.id);
          body.querySelectorAll('.chipx').forEach(ch=> ch.onclick=()=> openFrom(ch.dataset.id, ids)); }
        body.hidden=false; } else body.hidden=true; }; }
  // topic (domain): expand → field rows (lazy), each then expandable to cards
  stage.querySelectorAll('.topic-hd').forEach(hd=> hd.onclick=()=>{
    const tp=hd.closest('.topic'), body=tp.querySelector('.topic-body'), open=tp.classList.toggle('open');
    if(open){ if(!body.dataset.filled){ body.innerHTML=topicFieldsHtml(tp.dataset.g); body.dataset.filled='1';
        body.querySelectorAll('.fpath').forEach(wireField); }
      body.hidden=false; } else body.hidden=true;
  });
  const si=$("webSearch"), res=$("webResults"), main=$("webMain");
  if(si) si.oninput=()=>{ const q=si.value.trim().toLowerCase();
    if(!q){ res.hidden=true; main.hidden=false; res.innerHTML=''; return; }
    const hits=KN.cards.filter(c=> (c.title||'').toLowerCase().includes(q) || (c.tags||[]).some(t=>String(t).toLowerCase().includes(q))).slice(0,24);
    main.hidden=true; res.hidden=false;
    res.innerHTML = hits.length
      ? hits.map(c=>{ const fl=fieldById[c.field]||{}; return '<button class="wres '+webCardState(c)+'" data-id="'+c.id+'"><span class="wres-t">'+esc(c.title)+'</span><span class="wres-f" style="--fc:'+(fl.color||'#888')+'">'+esc(fl.icon||'')+' '+esc(fl.label||c.field)+'</span></button>'; }).join('')
      : '<div class="webempty">No cards match “'+esc(q)+'”.</div>';
    const ids=hits.map(c=>c.id);
    res.querySelectorAll('.wres').forEach(b=> b.onclick=()=> openFrom(b.dataset.id, ids));
  };
  // ---- the living web: a growth chord (fields grow outward in dated rings; ribbons = shared ideas) ----
  const cvCh=$("chordCanvas");
  if(cvCh){
    _chordModel=buildChordModel(); _chordFocus=null; _chordGT=1;
    const leg=$("chordLegend");
    if(leg && _chordModel){ leg.innerHTML=(_chordModel.level==='div') ? '' : (_chordModel.divisions||[]).map(d=>'<span><i style="background:'+d.color+'"></i>'+esc(d.label)+'</span>').join(''); }
    requestAnimationFrame(()=>{ if(!_chordAutoPlayed){ _chordAutoPlayed=true; chordPlay(); } else drawChord(); });
    cvCh.onclick=(ev)=>{ const h=chordHit(cvCh,ev); if(!h) return;
      _chordFocus = h.clear ? null : (_chordFocus===h.field ? null : h.field); drawChord();
      const cue=cvCh.parentElement && cvCh.parentElement.querySelector('.ch-cue');
      if(cue){ const fo=_chordFocus && _chordModel && _chordModel.fields.filter(f=>f.id===_chordFocus)[0]; cue.textContent = fo? fo.label : ''; } };
    const rep=$("chordReplay"); if(rep) rep.onclick=()=> chordPlay();
    if(!_chordResizeWired){ _chordResizeWired=true; window.addEventListener('resize', ()=>{ if($("chordCanvas")) drawChord(); }); }
  }
}

// ================= appearance =================
function applyTheme(){ const m=settings.theme||'auto';
  const dark = m==='dark' || (m!=='light' && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark',dark);
  document.documentElement.style.background = dark?'#121214':'#f2f2f7';
  document.querySelectorAll("#themeSeg .s").forEach(s=> s.classList.toggle("active", s.dataset.theme===m));
}

// ================= persistence helpers =================
function persistAll(){ sset("settings",settings); sset("progress",progress); }
function refreshAll(){ safe(checkDegrees,'degrees'); safe(renderFeed,'feed'); if($("pageMe").classList.contains("active")) safe(renderMe,'me'); if($("sheetLibrary").classList.contains("show")) safe(renderLibList,'library'); }

// ================= onboarding =================
function renderOnboarding(step){
  step=step||1;
  const ob=$("obCard");
  if(step===1){
    ob.innerHTML=`<div class="obbrand"><span class="wordmark">Clue</span></div>
      <p class="obtag">A feed for your brain. Scroll real ideas across every field, tap to go as deep as you like — from the basics to where the experts still disagree. No streaks, no targets — just follow your curiosity.</p>
      <div class="oblabel">First, your name</div>
      <input id="obName" type="text" autocapitalize="words" placeholder="Your first name">
      <button class="btn wide" id="obNext" style="margin-top:18px;">Continue</button>`;
    $("obName").value=settings.name||"";
    $("obNext").onclick=()=>{ settings.name=($("obName").value||"").trim().slice(0,24); renderOnboarding(2); };
  } else if(step===2){
    const opts=[{v:"everything",b:"Just show me everything",s:"No focus needed — explore it all, from the basics up"},
                {v:"specialise",b:"Specialise",s:"Go deep in the fields you choose"},
                {v:"debate",b:"Debate prep",s:"Arguments, evidence and rebuttals"},
                {v:"sharp",b:"Stay sharp",s:"Resurface what you’ve seen so it sticks"}];
    ob.innerHTML=`<div class="obtitle">How do you want to learn?</div>
      <p class="obp">This only nudges what your feed surfaces — change it or ignore it anytime in You. Not sure? Leave it on “everything”.</p>
      <div class="obopts">${opts.map(o=>'<button class="obopt'+(settings.objective===o.v?' on':'')+'" data-v="'+o.v+'"><b>'+o.b+'</b><span>'+o.s+'</span></button>').join('')}</div>
      <button class="btn wide" id="obNext" style="margin-top:18px;">Continue</button>`;
    document.querySelectorAll("#obCard .obopt").forEach(o=> o.onclick=()=>{ settings.objective=o.dataset.v; document.querySelectorAll("#obCard .obopt").forEach(x=>x.classList.toggle("on",x===o)); });
    $("obNext").onclick=()=> renderOnboarding(3);
  } else {
    ob.innerHTML=`<div class="obtitle">Pick a few favourites</div>
      <p class="obp">Fields you tap show up more often in your feed. Optional — skip to get a balanced mix.</p>
      <div class="chips wrap" id="obFocus">${KN.fields.map(f=>'<button class="chip'+((settings.focus||[]).includes(f.id)?' on':'')+'" data-f="'+f.id+'">'+esc(f.icon)+' '+esc(f.label)+'</button>').join('')}</div>
      <button class="btn wide" id="obDone" style="margin-top:18px;">Start learning</button>
      <button class="btn plain wide sm" id="obPlace" style="margin-top:10px;">Already know some of this? Take a 2-min placement test</button>`;
    document.querySelectorAll("#obFocus .chip").forEach(ch=> ch.onclick=()=>{ const f=ch.dataset.f; settings.focus=settings.focus||[]; const i=settings.focus.indexOf(f); if(i>=0) settings.focus.splice(i,1); else { if(settings.focus.length>=3){ toast("Up to 3"); return; } settings.focus.push(f); } ch.classList.toggle("on"); });
    $("obDone").onclick=async()=>{ settings.onboarded=true; await persistAll(); $("onboardWrap").classList.remove("show"); refreshAll(); openFirstFeedCard(); };
    $("obPlace").onclick=async()=>{ settings.onboarded=true; await persistAll(); $("onboardWrap").classList.remove("show"); refreshAll(); startPlacement(); };
  }
}

// ================= settings wiring =================
function wireSettings(){
  $("openSettings").onclick=()=>{ $("nameIn").value=settings.name||""; if(!_avSeeds.length) freshAvSeeds(); renderAvatarPicker(); renderAccount(); renderAbout(); openSheet("Settings"); };
  $("settingsClose").onclick=()=>{ closeSheet("Settings"); renderMe(); };
  $("scrimSettings").onclick=()=>{ closeSheet("Settings"); renderMe(); };
  $("nameIn").onchange=()=>{ settings.name=($("nameIn").value||"").trim().slice(0,24); persistAll(); renderMe(); renderFeed(); renderAvatarPicker(); };
  if($("avShuffle")) $("avShuffle").onclick=()=>{ freshAvSeeds(); renderAvatarPicker(); };
  if($("avInitials")) $("avInitials").onclick=()=>{ settings.avatarIcon=null; persistAll(); renderAvatarPicker(); renderMe(); };
  document.querySelectorAll("#themeSeg .s").forEach(s=> s.onclick=()=>{ settings.theme=s.dataset.theme; applyTheme(); persistAll(); refreshAll(); });
  $("placeBtn").onclick=()=>{ closeSheet("Settings"); startPlacement(); };
  // export / import / reset
  $("exportBtn").onclick=doExport;
  $("importBtn").onclick=()=> $("importFile").click();
  $("importFile").onchange=doImport;
  $("resetBtn").onclick=async()=>{ if(!confirm("Reset your whole web? Every card goes back to unlearned. Your library stays. This cannot be undone.")) return;
    progress={}; settings=Object.assign(settings,{ saved:[], fotd:null });
    await persistAll(); toast("Your web was reset"); refreshAll(); renderWeb(); };
}
function renderAbout(){ $("aboutBody").innerHTML='<p style="font-size:14px;color:var(--l2);line-height:1.55;margin:14px 0;">'+
  '<b>Clue</b> is a place to follow ideas as far as you like. Scroll the feed, pull a thread, and watch your web of understanding grow — no streaks, no targets, no homework. What you learn quietly resurfaces so it sticks, and you can assemble the facts into a case in Debate mode.</p>'+
  '<p style="font-size:14px;color:var(--l2);line-height:1.55;">'+KN.cards.length+' cards across '+KN.fields.length+' fields in this build ('+BUILD+'). Content is a curated seed — verify and expand it in <b>knowledge.json</b>.</p>'; }
async function doExport(){ const blob=new Blob([JSON.stringify({ _app:"clue", _v:1, when:new Date().toISOString(), settings, progress },null,2)],{type:"application/json"});
  const url=URL.createObjectURL(blob); const a=document.createElement("a"); a.href=url; a.download="debate-backup-"+todayStr()+".json"; a.click(); setTimeout(()=>URL.revokeObjectURL(url),1000); toast("Backup downloaded"); }
function doImport(e){ const f=e.target.files&&e.target.files[0]; if(!f) return; const r=new FileReader();
  r.onload=async()=>{ try{ const d=JSON.parse(r.result); if(d.settings) settings=Object.assign(settings,d.settings); if(d.progress) progress=d.progress; await persistAll(); applyTheme(); toast("Backup restored"); refreshAll(); renderWeb(); }catch(err){ toast("Couldn’t read that file"); } };
  r.readAsText(f); e.target.value=""; }

// ================= pages / tab bar / swipe pager =================
function showTab(name){
  if(window.__revealBar) window.__revealBar();
  document.querySelectorAll(".page").forEach(p=> p.classList.toggle("active", p.dataset.tab===name));
  document.querySelectorAll(".tabitem").forEach(t=> t.classList.toggle("active", t.dataset.tab===name));
  if(window.__pageGo) window.__pageGo(name); else { try{ window.scrollTo(0,0); }catch(e){} }
  if(name==="feed") safe(renderFeed,'feed');
  else if(name==="learn") safe(renderWeb,'web');
  else if(name==="debate") safe(renderDebate,'debate');
  else if(name==="me") safe(renderMe,'me');
}
function wireNav(){
  document.querySelectorAll(".tabitem").forEach(t=> t.onclick=()=> showTab(t.dataset.tab));
  $("openLibrary").onclick=openLibrary;
  $("feedFilterBtn").onclick=()=>{ if(feedSegOpen||feedStatus!=="all"){ feedSegOpen=false; if(feedStatus!=="all"){ feedStatus="all"; feedShown=FEED_PAGE; renderFeedList(); } } else feedSegOpen=true; renderFeedStatus(); };
  $("libClose").onclick=()=>closeSheet("Library"); $("scrimLibrary").onclick=()=>closeSheet("Library");
  const rw=document.querySelector("#pageMe .radarwrap"); if(rw){ rw.style.cursor="pointer"; rw.onclick=openFields; }
  $("fieldsClose").onclick=()=>closeSheet("Fields"); $("scrimFields").onclick=()=>closeSheet("Fields");
  $("libSearch").oninput=(e)=>{ libQuery=e.target.value; renderLibList(); };
  // immersive reader chrome
  $("rdClose").onclick=closeReader; $("rdSave").onclick=toggleSave; $("rdShare").onclick=shareCard;
  $("coachX").onclick=()=> $("coach").classList.remove("show");
  $("lnRestart").onclick=()=>{ if(session && session.phase!=='done'){ if(!confirm("End this session?")) return; } session=null; renderLearn(); };
  $("dbBack").onclick=()=>{ if(dbStage){ dbStage=null; spar=null; renderDebate(); } else if(dbMotion){ dbMotion=null; renderDebate(); } };
  // objective chips (a soft feed-weighting preference — no targets, no achievements)
  document.querySelectorAll("#objChips .chip").forEach(ch=> ch.onclick=()=>{ settings.objective=ch.dataset.v; persistAll(); renderObjUI(); renderFeed(); });
}
// scroll-linked tab bar (reveal on scroll down, hide on scroll up; stays at bottom of content)
(function(){
  const bar=document.querySelector(".tabbar"); if(!bar) return; let offset=0, maxOff=120;
  const EASE="transform .3s cubic-bezier(.4,0,.2,1)";
  // px needed to tuck the bar fully off-screen. Re-measured whenever the height can change (safe-area inset
  // resolves after first paint, orientation, viewport chrome) so the bar always clears — and keep it clamped.
  function measure(){ const m=Math.round((bar.offsetHeight||100)*1.18); maxOff=m; if(offset>m){ offset=m; render(false); } }
  window.__barMeasure=measure;
  function render(snap){ bar.style.transition=snap?EASE:"none"; bar.style.transform=offset>0?"translateY("+offset+"px)":""; bar.style.pointerEvents=offset>=maxOff-1?"none":""; }
  window.__revealBar=function(){ offset=0; render(true); const a=document.querySelector(".page.active"); if(a) a._barLastY=a.scrollTop; };
  function onScroll(e){ const el=e.target; if(!el||!el.classList||!el.classList.contains("page")||!el.classList.contains("active")) return;
    const y=el.scrollTop, prev=(el._barLastY==null)?y:el._barLastY; el._barLastY=y;
    if(y+el.clientHeight>=el.scrollHeight-4){ if(offset!==0){ offset=0; render(true); } return; }
    const dy=y-prev; if(dy===0) return; offset=clamp(offset-dy,0,maxOff); render(false); }
  measure();
  window.addEventListener("resize",measure);
  window.addEventListener("load",measure);
  window.addEventListener("orientationchange",()=>setTimeout(measure,300));
  if(window.visualViewport) window.visualViewport.addEventListener("resize",measure);
  document.querySelectorAll(".page").forEach(p=> p.addEventListener("scroll",onScroll,{passive:true}));
})();
// finger-drag the four pages 1:1, snapping to nearest on release
(function(){
  const ORDER=["learn","feed","debate","me"];
  const pages=ORDER.map(n=>document.querySelector('.page[data-tab="'+n+'"]')); if(pages.some(p=>!p)) return;
  const shell=document.createElement("div"); shell.id="shell";
  const pager=document.createElement("div"); pager.id="pager";
  const track=document.createElement("div"); track.id="track"; pager.appendChild(track);
  pages[0].parentNode.insertBefore(shell,pages[0]); shell.appendChild(pager);
  pages.forEach(p=> track.appendChild(p));
  const tabbar=document.querySelector(".tabbar"); if(tabbar) shell.appendChild(tabbar);
  const N=ORDER.length, last=N-1;
  const W=()=> pager.clientWidth||window.innerWidth;
  const curTab=()=>{ const a=document.querySelector(".page.active"); return a?a.dataset.tab:"feed"; };
  const rubber=(over,dim)=> (1-1/(Math.abs(over)*0.55/dim+1))*dim*(over<0?-1:1);
  let idx=Math.max(0,ORDER.indexOf(curTab())), tx=0, raf=0;
  const apply=()=> track.style.transform="translateX("+tx+"px)";
  function place(i,animate,ms){ cancelAnimationFrame(raf); idx=clamp(i,0,last); track.style.transition=animate?("transform "+(ms||340)+"ms cubic-bezier(.32,.72,0,1)"):"none"; tx=-idx*W(); apply(); }
  window.__pageGo=(name)=>{ const i=ORDER.indexOf(name); if(i>=0&&i!==idx) place(i,false); };
  place(idx,false); window.addEventListener("resize",()=>place(idx,false));
  const blocked=el=>{ for(let n=el;n&&n!==document.body;n=n.parentElement){ if(n.matches&&n.matches('input,textarea,select,canvas,.seg,.chips,.tabbar,.sheet,.quizopts,.radarwrap,.progwrap')) return true;
    const ox=getComputedStyle(n).overflowX; if((ox==="auto"||ox==="scroll")&&n.scrollWidth>n.clientWidth+4) return true; } return false; };
  const EDGE=32;   // px from either side where a horizontal page-turn wins more readily (iOS-style)
  let x0=0,y0=0,armed=false,locked=false,dragging=false,lastX=0,lastT=0,vx=0,fromEdge=false;
  pager.addEventListener("touchstart",e=>{ if(e.touches.length!==1||document.querySelector(".sheet.show, #onboardWrap.show, .reader.show")||blocked(e.target)){ armed=false; return; }
    cancelAnimationFrame(raf); x0=lastX=e.touches[0].clientX; y0=e.touches[0].clientY; fromEdge=(x0<EDGE||x0>W()-EDGE); lastT=Date.now(); vx=0; armed=true; locked=false; dragging=false; track.style.transition="none"; },{passive:true});
  pager.addEventListener("touchmove",e=>{ if(!armed) return; const x=e.touches[0].clientX,y=e.touches[0].clientY,dx=x-x0,dy=y-y0;
    // Lock to a horizontal page-turn at the natural 45° boundary (adx>ady); from a screen edge,
    // lock with far less horizontal dominance so the gesture is reliable on the scrollable feed.
    if(!locked){ const adx=Math.abs(dx),ady=Math.abs(dy); if(adx<5&&ady<5) return; const ratio=fromEdge?0.4:1.0; if(adx<=ady*ratio){ armed=false; return; } locked=true; dragging=true; }
    e.preventDefault(); const tm=Date.now(),dt=tm-lastT; if(dt>0){ vx=0.8*((x-lastX)/dt)+0.2*vx; lastX=x; lastT=tm; }
    const W0=W(); let nx=-idx*W0+dx; if(nx>0) nx=rubber(nx,W0); else if(nx<-last*W0) nx=-last*W0+rubber(nx+last*W0,W0); tx=nx; apply(); },{passive:false});
  const end=e=>{ if(!armed) return; armed=false; if(!dragging) return; dragging=false;
    const W0=W(),dxe=(e.changedTouches?e.changedTouches[0].clientX-x0:0),proj=dxe+vx*150,flick=Math.abs(vx)>0.3; let target=idx;
    if((proj<=-W0*0.3||(flick&&vx<0))&&idx<last) target=idx+1; else if((proj>=W0*0.3||(flick&&vx>0))&&idx>0) target=idx-1;
    const remain=Math.abs(-target*W0-tx), ms=clamp(Math.round(remain/Math.max(Math.abs(vx),0.9)),200,420); place(target,true,ms);
    if(ORDER[target]!==curTab()) showTab(ORDER[target]); };
  pager.addEventListener("touchend",end,{passive:true}); pager.addEventListener("touchcancel",end,{passive:true});
})();
// hide tab bar while a field is focused (keyboard up)
(function(){ const isField=el=> el&&el.matches&&el.matches('input,textarea,select');
  const show=()=>{ if(!isField(document.activeElement)) document.body.classList.remove("kb"); };
  document.addEventListener("focusin",e=>{ if(isField(e.target)) document.body.classList.add("kb"); },true);
  document.addEventListener("focusout",()=> setTimeout(show,80),true);
  document.addEventListener("touchend",()=> setTimeout(show,0),{passive:true});
  if(window.visualViewport) window.visualViewport.addEventListener("resize",show);
})();
// portrait-only guard
function updateRotateGuard(){ const land=window.matchMedia&&matchMedia("(orientation: landscape)").matches; const small=Math.min(window.innerWidth,window.innerHeight)<540;
  $("rotateGuard").style.display=(land&&small)?"flex":"none"; }
window.addEventListener("resize",updateRotateGuard); window.addEventListener("orientationchange",updateRotateGuard);

// ================= boot =================
// One-time migration for the v120 taxonomy split: Philosophy and Psychology became multi-field
// disciplines, and Logic moved under Philosophy. Card progress is keyed by card id (not field),
// so learned cards are preserved automatically — only field-keyed settings need remapping.
function migrateTaxonomyV120(){
  if(settings._taxo120) return;
  const expand={
    philo:['epist','metaph','phmind','phlang','phsci','ethics','phpol','phhist'],   // logic already its own field
    psych:['cogpsy','socpsy','devpsy','lrnpsy','perspsy','clinpsy','biopsy','pospsy','methpsy'],
    pe:['polecon'],                                                                  // fixed orphan field
  };
  if(Array.isArray(settings.focus)){
    const out=[]; settings.focus.forEach(f=>{ (expand[f]||[f]).forEach(x=>out.push(x)); });
    settings.focus=[...new Set(out)];
  }
  delete settings.degrees;   // stale field-keyed snapshot; checkDegrees reseeds it silently this load
  settings._taxo120=true;
  persistAll();
}

// v121: History split into period + thematic sub-fields (like Economics). Card progress is keyed
// by card id, so nothing learned is lost; only field-keyed settings are remapped.
function migrateTaxonomyV121(){
  if(settings._taxo121) return;
  const HIST=['histanc','histmed','histearly','histmod','histcontemp','histglobal','histideas','histmethod'];
  if(Array.isArray(settings.focus)){
    const out=[]; settings.focus.forEach(f=>{ (f==='history'?HIST:[f]).forEach(x=>out.push(x)); });
    settings.focus=[...new Set(out)];
  }
  delete settings.degrees;
  settings._taxo121=true;
  persistAll();
}

// v122: Physics split into 9 sub-fields (mechanics, EM, thermo, waves, relativity,
// quantum, particle/nuclear, condensed matter, astrophysics). Progress is card-id keyed.
function migrateTaxonomyV122(){
  if(settings._taxo122) return;
  const PHYS=['phys-mech','phys-em','phys-thermo','phys-waves','phys-rel','phys-quantum','phys-particle','phys-condensed','phys-astro'];
  if(Array.isArray(settings.focus)){
    const out=[]; settings.focus.forEach(f=>{ (f==='physics'?PHYS:[f]).forEach(x=>out.push(x)); });
    settings.focus=[...new Set(out)];
  }
  delete settings.degrees;
  settings._taxo122=true;
  persistAll();
}

// v123: Biology split into 7 sub-fields (molecular/cell, genetics, evolution, physiology,
// microbiology/immunology, developmental, neuroscience). Progress is card-id keyed.
function migrateTaxonomyV123(){
  if(settings._taxo123) return;
  const BIO=['biocell','biogen','bioevo','biophysio','biomicro','biodev','bioneuro'];
  if(Array.isArray(settings.focus)){
    const out=[]; settings.focus.forEach(f=>{ (f==='bio'?BIO:[f]).forEach(x=>out.push(x)); });
    settings.focus=[...new Set(out)];
  }
  delete settings.degrees;
  settings._taxo123=true;
  persistAll();
}

// v124: Anthropology split into the four-field model + medical/applied. Progress is card-id keyed.
function migrateTaxonomyV124(){
  if(settings._taxo124) return;
  const ANTH=['anthsoc','antharch','anthbio','anthling','anthmed'];
  if(Array.isArray(settings.focus)){
    const out=[]; settings.focus.forEach(f=>{ (f==='anthro'?ANTH:[f]).forEach(x=>out.push(x)); });
    settings.focus=[...new Set(out)];
  }
  delete settings.degrees;
  settings._taxo124=true;
  persistAll();
}

// v125: Sociology split into 6 sub-fields (theory, stratification, identity, deviance,
// urban/economic, networks & methods). Progress is card-id keyed.
function migrateTaxonomyV125(){
  if(settings._taxo125) return;
  const SOC=['socth','socstrat','socident','socdev','socecon','socnet'];
  if(Array.isArray(settings.focus)){
    const out=[]; settings.focus.forEach(f=>{ (f==='socio'?SOC:[f]).forEach(x=>out.push(x)); });
    settings.focus=[...new Set(out)];
  }
  delete settings.degrees;
  settings._taxo125=true;
  persistAll();
}

// v126: Mathematics generic field split into Foundations & Calculus; rhetoric re-homed under
// Philosophy; CS fields relabelled (ids unchanged). Progress is card-id keyed.
function migrateTaxonomyV126(){
  if(settings._taxo126) return;
  const MATH=['mathfnd','mathcalc'];
  if(Array.isArray(settings.focus)){
    const out=[]; settings.focus.forEach(f=>{ (f==='math'?MATH:[f]).forEach(x=>out.push(x)); });
    settings.focus=[...new Set(out)];
  }
  delete settings.degrees;
  settings._taxo126=true;
  persistAll();
}

// v127: final cleanup — Political science (theory/ideologies/comparative/elections/methods),
// Law (theory/public/private), Geography (geopolitics/human/regional). Progress is card-id keyed.
function migrateTaxonomyV127(){
  if(settings._taxo127) return;
  const map={ polisci:['polth','polidea','polcomp','polelec','polmeth'],
              law:['lawth','lawpub','lawpriv'],
              geo:['geopol','geohuman','georegion'] };
  if(Array.isArray(settings.focus)){
    const out=[]; settings.focus.forEach(f=>{ (map[f]||[f]).forEach(x=>out.push(x)); });
    settings.focus=[...new Set(out)];
  }
  delete settings.degrees;
  settings._taxo127=true;
  persistAll();
}

async function init(){
  await requestPersistence();   // ask the browser not to evict our on-device data (before first read)
  settings=Object.assign(settings,(await sget("settings"))||{});
  progress=(await sget("progress"))||{};
  migrateTaxonomyV120();
  migrateTaxonomyV121();
  migrateTaxonomyV122();
  migrateTaxonomyV123();
  migrateTaxonomyV124();
  migrateTaxonomyV125();
  migrateTaxonomyV126();
  migrateTaxonomyV127();
  applyTheme();
  const ok=await loadKnowledge();
  if(!ok){ $("lnStage")&&($("lnStage").innerHTML='<div class="emptystate"><div class="ei">⚠️</div><h3>Couldn’t load the library</h3><p>knowledge.json failed to load. If you’re opening the file directly, serve the folder over http instead.</p></div>'); }
  await persistAll();
  safe(wireNav,'wireNav'); safe(wireSettings,'wireSettings');
  // Render ONLY the active (feed) page at load. Building the web canvas + the radar at load —
  // and auto-opening the immersive reader — pushed iOS Safari past its memory limit (a fatal
  // "a problem repeatedly occurred" renderer crash). Web/Me/Debate now render lazily on first
  // open (showTab already wraps those in safe()), so the load path is just the lightweight feed.
  safe(renderFeed,'feed'); safe(updateRotateGuard,'rotate'); if(typeof POD!=='undefined') POD.load();
  if(ok && !settings.onboarded){ renderOnboarding(1); $("onboardWrap").classList.add("show"); }
  hideSplash();
}
let splashGone=false;
function hideSplash(){ if(splashGone) return; splashGone=true; const s=$("splash"); if(s){ s.classList.add("gone"); setTimeout(()=>s.remove(),500); } if(window.__barMeasure) window.__barMeasure(); }
setTimeout(hideSplash, 4000);   // backstop so a thrown init never traps the splash
// register service worker — and reload once when a new worker takes control, so a stale cached
// app.js can't keep running old (possibly-crashing) code after a deploy.
if("serviceWorker" in navigator){
  let __swReloaded=false;
  navigator.serviceWorker.addEventListener("controllerchange",()=>{ if(__swReloaded) return; __swReloaded=true; try{ location.reload(); }catch(_){} });
  window.addEventListener("load",()=>{ navigator.serviceWorker.register("sw.js").then(r=>{ try{ r.update(); }catch(_){} }).catch(()=>{}); });
}
try{ console.log("Clue "+BUILD); }catch(_){}
init().finally(appLoaded);
