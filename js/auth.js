/* Civics Coach - local accounts (no server).
   Users live in one JSON database: the browser's storage, optionally mirrored to a real users.json file
   (File System Access API, Chrome/Edge). Passwords are never stored: only a salted PBKDF2-SHA256 hash. */
(function(){
'use strict';
const $=s=>document.querySelector(s);
const DB_KEY='civ_users', CUR_KEY='civ_current', LOCK_KEY='civ_lock', MAX_ID=999999, ITER=210000;
const NAME_RX=/^[\p{L}][\p{L}\p{M}' .\-]{1,49}$/u;
const EMAIL_RX=/^[A-Za-z0-9._%+\-]{1,64}@[A-Za-z0-9\-]{1,63}(\.[A-Za-z0-9\-]{1,63})*\.[A-Za-z]{2,24}$/;
const DATE_RX=/^\d{4}-\d{2}-\d{2}$/;
const STRICTS=['lenient','normal','strict'];
const enc=new TextEncoder();

/* ---------- sanitizing / validation (used for form input AND for imported or stored JSON) ---------- */
const stripCtl=v=>String(v==null?'':v).replace(/[\u0000-\u001F\u007F<>]/g,'');
function cleanName(v){ return stripCtl(String(v==null?'':v).normalize('NFKC')).replace(/\s+/g,' ').trim(); }
function cleanEmail(v){ v=stripCtl(String(v==null?'':v).normalize('NFKC')).trim().toLowerCase(); return (v.length<=254&&EMAIL_RX.test(v))?v:''; }
function pwProblem(pw){
  if(typeof pw!=='string'||pw.length<8) return 'Password must have at least 8 characters.';
  if(pw.length>128) return 'Password is too long (128 characters max).';
  if(/[\u0000-\u001F\u007F]/.test(pw)) return 'Password contains invalid characters.';
  if(!/\p{Ll}/u.test(pw)) return 'Add at least one lowercase letter.';
  if(!/\p{Lu}/u.test(pw)) return 'Add at least one capital letter.';
  if(!/[^\p{L}\p{N}\s]/u.test(pw)) return 'Add at least one special character (for example ! @ # $ %).';
  return '';
}
function defaultSettings(){ return {voice:'',rate:0.95,start:new Date().toISOString().slice(0,10),dayOv:0,s65:false,strict:'normal',showText:false,hands:true,dyn:{}}; }
function sanitizePlan(p){
  if(!p||typeof p!=='object'||!DATE_RX.test(String(p.start))||!DATE_RX.test(String(p.end))||!Array.isArray(p.days)) return null;
  if(p.days.length<5||p.days.length>120) return null;
  const T=['learn','review','weak','mock','final'], cats=new Set((window.QUESTIONS||[]).map(q=>q.cat)), days=[];
  for(const d of p.days){
    if(!d||typeof d!=='object'||!T.includes(d.t)) return null;
    const o={t:d.t};
    if(d.t==='learn'){ o.n=(Array.isArray(d.n)?d.n:[]).map(Number).filter(n=>Number.isInteger(n)&&n>=1&&n<=128).slice(0,128); if(d.s) o.s=1; }
    if(d.t==='review'){ o.c=(Array.isArray(d.c)?d.c:[]).map(x=>String(x)).filter(x=>cats.has(x)).slice(0,8); }
    if(d.t==='weak'&&d.st) o.st=1;
    days.push(o);
  }
  const mode=['interview','range','days'].includes(p.mode)?p.mode:'days';
  return {mode,start:p.start,end:p.end,iv:DATE_RX.test(String(p.iv||''))?p.iv:'',days};
}
function sanitizeSettings(s){
  const o=defaultSettings(); if(!s||typeof s!=='object') return o;
  o.voice=stripCtl(s.voice).slice(0,200);
  const r=Number(s.rate); if(r>=0.5&&r<=1.5) o.rate=r;
  if(typeof s.start==='string'&&DATE_RX.test(s.start)) o.start=s.start;
  const dv=Number(s.dayOv); if(Number.isInteger(dv)&&dv>=0&&dv<=120) o.dayOv=dv;
  o.s65=s.s65===true; o.showText=s.showText===true; o.hands=s.hands!==false;
  if(STRICTS.includes(s.strict)) o.strict=s.strict;
  const dyn={}; if(s.dyn&&typeof s.dyn==='object') for(const k of Object.keys(DYN_LABEL)) if(typeof s.dyn[k]==='string') dyn[k]=stripCtl(s.dyn[k]).slice(0,200);
  o.dyn=dyn; const pl=sanitizePlan(s.plan); if(pl) o.plan=pl; return o;
}
function sanitizeProgress(p){
  const out={q:{},done:{},act:{}}; if(!p||typeof p!=='object') return out;
  const q=(p.q&&typeof p.q==='object')?p.q:{};
  for(const k of Object.keys(q)){
    if(!/^\d{1,3}$/.test(k)) continue; const n=+k; if(n<1||n>128) continue;
    const e=q[k]; if(!e||typeof e!=='object') continue;
    out.q[n]={box:Math.max(-1,Math.min(4,Math.trunc(+e.box)||0)),last:Math.max(0,+e.last||0),ok:Math.max(0,Math.trunc(+e.ok)||0),bad:Math.max(0,Math.trunc(+e.bad)||0)};
  }
  const d=(p.done&&typeof p.done==='object')?p.done:{};
  for(const k of Object.keys(d)){ if(/^\d{1,3}$/.test(k)&&+k>=1&&+k<=120&&d[k]) out.done[+k]=true; }
  const a=(p.act&&typeof p.act==='object')?p.act:{};
  for(const k of Object.keys(a)){ if(DATE_RX.test(k)&&a[k]) out.act[k]=1; }
  if(typeof p.cel==='string'&&/^[0-9]{1,3}\|\d{4}-\d{2}-\d{2}$/.test(p.cel)) out.cel=p.cel;
  return out;
}
function sanitizeUser(u){
  if(!u||typeof u!=='object') return null;
  const id=Number.isInteger(u.id)?u.id:NaN; if(!(id>=1&&id<=MAX_ID)) return null;
  const name=cleanName(u.name); if(!NAME_RX.test(name)) return null;
  const email=cleanEmail(u.email); if(!email) return null;
  const p=u.pass||{};
  if(typeof p.salt!=='string'||typeof p.hash!=='string') return null;
  if(!/^[A-Za-z0-9+\/=]{16,200}$/.test(p.salt)||!/^[A-Za-z0-9+\/=]{40,200}$/.test(p.hash)) return null;
  if(!(Number.isInteger(p.iter)&&p.iter>=100000&&p.iter<=2000000)) return null;
  const rc=u.rec, rec=(rc&&typeof rc==='object'&&typeof rc.salt==='string'&&typeof rc.hash==='string'&&/^[A-Za-z0-9+\/=]{16,200}$/.test(rc.salt)&&/^[A-Za-z0-9+\/=]{40,200}$/.test(rc.hash)&&Number.isInteger(rc.iter)&&rc.iter>=100000&&rc.iter<=2000000)?{iter:rc.iter,salt:rc.salt,hash:rc.hash,created:Number(rc.created)||0}:null;
  const out={id,name,email,pass:{alg:'PBKDF2-SHA256',iter:p.iter,salt:p.salt,hash:p.hash},
    createdAt:Number(u.createdAt)||Date.now(),updatedAt:Number(u.updatedAt)||0,progress:sanitizeProgress(u.progress),settings:sanitizeSettings(u.settings)};
  if(rec) out.rec=rec;
  return out;
}
function sanitizeDB(o){
  const out={version:1,updatedAt:0,users:[]}; if(!o||typeof o!=='object'||!Array.isArray(o.users)) return out;
  const ids=new Set(), mails=new Set();
  for(const u of o.users.slice(0,5000)){ const c=sanitizeUser(u); if(!c||ids.has(c.id)||mails.has(c.email)) continue; ids.add(c.id); mails.add(c.email); out.users.push(c); }
  out.updatedAt=Number(o.updatedAt)||0; return out;
}

/* ---------- crypto ---------- */
const b64=u8=>btoa(String.fromCharCode.apply(null,u8));
const unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function derive(pw,salt,iter){
  const key=await crypto.subtle.importKey('raw',enc.encode(pw),'PBKDF2',false,['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt,iterations:iter},key,256));
}
function safeEq(a,b){ if(a.length!==b.length) return false; let d=0; for(let i=0;i<a.length;i++) d|=a[i]^b[i]; return d===0; }
const cryptoOk=()=>!!(window.crypto&&crypto.subtle&&crypto.getRandomValues);

/* ---------- database ---------- */
let DB; try{ DB=sanitizeDB(JSON.parse(localStorage.getItem(DB_KEY)||'null')); }catch(e){ DB={version:1,updatedAt:0,users:[]}; }
let me=null, fh=null, wt=null, openedAt=Date.now(), srv=false, sw=null;
function persist(){ DB.updatedAt=Date.now(); try{ localStorage.setItem(DB_KEY,JSON.stringify(DB)); }catch(e){ console.error(e); } queueFileWrite(); queueSrvWrite(); }
function nextId(){
  const used=new Set(DB.users.map(u=>u.id)); let id=DB.users.reduce((m,u)=>Math.max(m,u.id),0)+1;   // 1, 2, 3 ... up to 999999
  if(id>MAX_ID){ id=1; while(used.has(id)&&id<=MAX_ID) id++; }
  if(id>MAX_ID) throw new Error('User limit reached');
  return id;
}
function merge(inc){
  let added=0,updated=0;
  for(const u of inc.users){
    const ex=DB.users.find(x=>x.email===u.email);
    if(!ex){ if(DB.users.some(x=>x.id===u.id)) u.id=nextId(); DB.users.push(u); added++; }
    else if(ex!==me&&(u.updatedAt||0)>(ex.updatedAt||0)){ ex.name=u.name; ex.pass=u.pass; if(u.rec) ex.rec=u.rec; else delete ex.rec; ex.progress=u.progress; ex.settings=u.settings; ex.updatedAt=u.updatedAt; updated++; }
  }
  persist(); return {added,updated};
}

/* ---------- hook: app.js calls this on every save so progress belongs to the signed-in user ---------- */
window.onSave=function(){
  if(!me) return false;
  me.progress=P; me.settings=S; me.updatedAt=Date.now(); persist(); return true;
};

/* ---------- sign-in state ---------- */
function setUser(u,fresh){
  me=u; window.civName=u.name; localStorage.setItem(CUR_KEY,String(u.id));
  P=u.progress; if(!P.q) P.q={}; if(!P.done) P.done={}; if(!P.act) P.act={};
  S=Object.assign(defaultSettings(),u.settings); S.dyn=Object.assign({},DEFAULT_DYN,S.dyn||{});
  if(fresh){ try{ stopAll(); sessClear(); }catch(e){} ['civ_lastquick','civ_quickids'].forEach(k=>localStorage.removeItem(k)); window.quickSet=null; show('home'); }
  closeModal();
  $('#heroTitle').textContent='Hi '+u.name;             // textContent only: user text is never parsed as HTML
  $('#signOutBtn').classList.remove('hide'); $('#signOutBtn').title='Signed in as '+u.name;
  $('#dayOv').innerHTML=''; initSettings(); refresh(); recStatus();
}
function signOut(){
  try{ stopAll(); sessClear(); }catch(e){}
  ['civ_lastquick','civ_quickids'].forEach(k=>localStorage.removeItem(k)); window.quickSet=null;
  localStorage.removeItem(CUR_KEY); me=null; window.civName=''; show('home');
  $('#heroTitle').textContent='Ready for your interview'; $('#signOutBtn').classList.add('hide');
  openModal(DB.users.length?'in':'up');
}

/* ---------- login throttle (client side: deters guessing, cannot stop a determined local attacker) ---------- */
function lockState(){ try{ const o=JSON.parse(localStorage.getItem(LOCK_KEY)||'{}'); return {n:+o.n||0,until:+o.until||0}; }catch(e){ return {n:0,until:0}; } }
function addFail(){ const s=lockState(); s.n++; if(s.n>=5) s.until=Date.now()+Math.min(15*60e3,30e3*Math.pow(2,s.n-5)); localStorage.setItem(LOCK_KEY,JSON.stringify(s)); }
const clearFails=()=>localStorage.removeItem(LOCK_KEY);

/* ---------- modal ---------- */
const setErr=(id,m)=>{ $(id).textContent=m||''; };
function tab(which){
  const up=which==='up', rs=which==='reset', inn=!up&&!rs;
  $('#formUp').classList.toggle('hide',!up); $('#formIn').classList.toggle('hide',!inn); $('#formReset').classList.toggle('hide',!rs); $('#recPanel').classList.add('hide');
  $('.authTabs').classList.toggle('hide',rs);
  $('#tabUp').setAttribute('aria-selected',String(up)); $('#tabIn').setAttribute('aria-selected',String(inn));
  $('#authTitle').textContent=up?'Create your account':rs?'Reset your password':'Welcome back';
  $('#authSub').textContent=up?'Your progress is saved under your account on this device.':rs?'Enter your email and your recovery code. Your progress is kept.':'Sign in to continue your study plan.';
  setErr('#suErr',''); setErr('#siErr',''); setErr('#rsErr',''); openedAt=Date.now(); updateRules(); updateReset();
  setTimeout(()=>{ const f=$(up?'#suName':rs?'#rsEmail':'#siEmail'); f&&f.focus(); },50);
}
function openModal(which){ $('#authModal').classList.remove('hide'); document.body.classList.add('locked'); $('.wrap').inert=true; tab(which||(DB.users.length?'in':'up')); }
function closeModal(){ $('#authModal').classList.add('hide'); document.body.classList.remove('locked'); $('.wrap').inert=false; ['#suPass','#suPass2','#siPass','#rsPass','#rsPass2'].forEach(i=>{ $(i).value=''; $(i).type='password'; }); $('#rsCode').value=''; }
function meter(pw,sel){
  let s=0; if(pw.length>=8) s++; if(pw.length>=12) s++; if(/\p{Ll}/u.test(pw)&&/\p{Lu}/u.test(pw)) s++; if(/\p{N}/u.test(pw)) s++; if(/[^\p{L}\p{N}\s]/u.test(pw)) s++;
  const m=$(sel||'#pwMeter i'); m.style.width=(pw?Math.max(12,s*20):0)+'%'; m.style.background=s<=2?'var(--red)':s===3?'var(--gold)':'var(--ok)';
}
function updateRules(){
  const pw=$('#suPass').value, pw2=$('#suPass2').value;
  const r={len:pw.length>=8&&pw.length<=128,low:/\p{Ll}/u.test(pw),up:/\p{Lu}/u.test(pw),sp:/[^\p{L}\p{N}\s]/u.test(pw),match:pw.length>0&&pw===pw2};
  document.querySelectorAll('#pwRules li').forEach(li=>{ const ok=!!r[li.dataset.r]; li.classList.toggle('ok',ok); li.classList.toggle('bad',li.dataset.r==='match'&&pw2.length>0&&!ok); });
  meter(pw);
  const err=$('#suErr');
  if(pw2.length>0&&pw!==pw2) setErr('#suErr','Passwords do not match.'); else if(err.textContent==='Passwords do not match.') setErr('#suErr','');
  $('#formUp button[type=submit]').disabled=!Object.values(r).every(Boolean);   // cannot continue until every rule is met and both passwords match
}
$('#tabUp').onclick=()=>tab('up'); $('#tabIn').onclick=()=>tab('in');
$('#suPass').addEventListener('input',updateRules); $('#suPass2').addEventListener('input',updateRules);
document.querySelectorAll('[data-eye]').forEach(b=>b.onclick=()=>{ const i=$('#'+b.dataset.eye); i.type=i.type==='password'?'text':'password'; });

$('#formUp').addEventListener('submit',async e=>{
  e.preventDefault(); setErr('#suErr','');
  if($('#suWebsite').value) return;                                            // honeypot: bots fill hidden fields
  if(Date.now()-openedAt<2500) return setErr('#suErr','Please take a moment to fill in the form.');
  if(!cryptoOk()) return setErr('#suErr','Secure features are unavailable. Open the app at http://localhost:3000 or an https:// address.');
  const name=cleanName($('#suName').value), email=cleanEmail($('#suEmail').value), pw=$('#suPass').value;
  if(!NAME_RX.test(name)) return setErr('#suErr','Name: 2-50 letters (spaces, apostrophes, hyphens and dots allowed).');
  if(!email) return setErr('#suErr','Enter a valid email address.');
  if(pw!==$('#suPass2').value) return setErr('#suErr','Passwords do not match.');
  const pp=pwProblem(pw); if(pp) return setErr('#suErr',pp);
  if(DB.users.some(u=>u.email===email)) return setErr('#suErr','An account with this email already exists on this device. Use Sign in.');
  const btn=$('#formUp button[type=submit]'); btn.disabled=true;
  try{
    const salt=crypto.getRandomValues(new Uint8Array(16)), hash=await derive(pw,salt,ITER), first=DB.users.length===0;
    const user={id:nextId(),name,email,pass:{alg:'PBKDF2-SHA256',iter:ITER,salt:b64(salt),hash:b64(hash)},createdAt:Date.now(),updatedAt:Date.now(),
      progress:first?sanitizeProgress(P):sanitizeProgress(null),            // the first account keeps the progress already made on this browser
      settings:first?sanitizeSettings(S):defaultSettings()};
    if(first){ localStorage.removeItem('civ_progress'); localStorage.removeItem('civ_settings'); }
    const code=genCode(); user.rec=await makeRec(code);                      // recovery code: only its hash is stored
    DB.users.push(user); persist(); clearFails(); ['#suPass','#suPass2'].forEach(i=>{ $(i).value=''; }); showRec(user,code,'new');
  }catch(err){ console.error(err); setErr('#suErr','Could not create the account. Please try again.'); }
  finally{ btn.disabled=false; updateRules(); }
});
$('#formIn').addEventListener('submit',async e=>{
  e.preventDefault(); setErr('#siErr','');
  if(!cryptoOk()) return setErr('#siErr','Secure features are unavailable. Open the app at http://localhost:3000 or an https:// address.');
  const ls=lockState(); if(ls.until>Date.now()) return setErr('#siErr','Too many attempts. Try again in '+Math.ceil((ls.until-Date.now())/1000)+' seconds.');
  const email=cleanEmail($('#siEmail').value), pw=$('#siPass').value, u=DB.users.find(x=>x.email===email);
  const btn=$('#formIn button[type=submit]'); btn.disabled=true;
  try{
    const salt=u?unb64(u.pass.salt):crypto.getRandomValues(new Uint8Array(16)), iter=u?u.pass.iter:ITER;
    const h=await derive(typeof pw==='string'?pw.slice(0,128):'',salt,iter);       // same work whether or not the email exists
    if(u&&safeEq(h,unb64(u.pass.hash))){ clearFails(); $('#siPass').value=''; setUser(u,true); }
    else{ addFail(); setErr('#siErr','Email or password is incorrect.'); }
  }catch(err){ console.error(err); setErr('#siErr','Could not sign in. Please try again.'); }
  finally{ btn.disabled=false; }
});
$('#signOutBtn').onclick=signOut;

/* ---------- recovery code + password reset (progress is never touched) ---------- */
const REC_ALPHA='ABCDEFGHJKLMNPQRSTUVWXYZ23456789', REC_RX=/^[A-HJ-NP-Z2-9]{16}$/;       // 32 symbols, no I O 0 1: 80 bits of randomness
function genCode(){ const b=crypto.getRandomValues(new Uint8Array(16)); let s=''; for(let i=0;i<16;i++) s+=REC_ALPHA[b[i]&31]; return s.replace(/(.{4})(?=.)/g,'$1-'); }
const normCode=v=>String(v==null?'':v).toUpperCase().replace(/[^A-Z0-9]/g,'');
async function makeRec(code){ const salt=crypto.getRandomValues(new Uint8Array(16)), h=await derive(normCode(code),salt,ITER); return {iter:ITER,salt:b64(salt),hash:b64(h),created:Date.now()}; }
let recCtx=null;
function showRec(user,code,mode){
  recCtx={user,code,mode};
  ['#formUp','#formIn','#formReset'].forEach(i=>$(i).classList.add('hide')); $('.authTabs').classList.add('hide'); $('#recPanel').classList.remove('hide');
  $('#authTitle').textContent=mode==='reset'?'Password changed':mode==='settings'?'Your new recovery code':'Save your recovery code';
  $('#authSub').textContent=mode==='reset'?'Your progress is untouched. The old recovery code no longer works, so save this new one.':'This code is the only way to reset your password if you forget it. It is shown just once.';
  $('#recCode').textContent=code; $('#recSaved').checked=false; $('#recGo').disabled=true; $('#recGo').textContent=mode==='settings'?'Done':'Continue'; $('#recNote').textContent='';
  setTimeout(()=>{ const f=$('#bRecCopy'); f&&f.focus(); },50);
}
function endRec(){
  const c=recCtx; recCtx=null; $('#recCode').textContent=''; if(!c) return;
  if(c.mode==='settings'){ closeModal(); recStatus(); } else setUser(c.user,true);
}
$('#recSaved').addEventListener('change',()=>{ $('#recGo').disabled=!$('#recSaved').checked; });
$('#recGo').onclick=endRec;
$('#bRecCopy').onclick=async()=>{
  if(!recCtx) return;
  try{ await navigator.clipboard.writeText(recCtx.code); $('#recNote').textContent='Copied to the clipboard.'; }
  catch(e){ $('#recNote').textContent='Could not copy. Select the code and copy it by hand.'; }
};
$('#bRecSave').onclick=()=>{
  if(!recCtx) return;
  const txt=['Civics Coach recovery code','','Account: '+recCtx.user.email,'Code: '+recCtx.code,'Created: '+new Date().toLocaleString(),'','Keep this file private. Anyone with this code and your email can reset your password.',''].join('\r\n');
  const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([txt],{type:'text/plain'})); a.download='civics-coach-recovery-code.txt';
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(a.href),2000);
  $('#recNote').textContent='Saved. Keep the file somewhere private.';
};

function updateReset(){
  const pw=$('#rsPass').value, pw2=$('#rsPass2').value;
  const r={len:pw.length>=8&&pw.length<=128,low:/\p{Ll}/u.test(pw),up:/\p{Lu}/u.test(pw),sp:/[^\p{L}\p{N}\s]/u.test(pw),match:pw.length>0&&pw===pw2};
  document.querySelectorAll('#rsRules li').forEach(li=>{ const ok=!!r[li.dataset.r]; li.classList.toggle('ok',ok); li.classList.toggle('bad',li.dataset.r==='match'&&pw2.length>0&&!ok); });
  meter(pw,'#rsMeter i');
  const err=$('#rsErr');
  if(pw2.length>0&&pw!==pw2) setErr('#rsErr','Passwords do not match.'); else if(err.textContent==='Passwords do not match.') setErr('#rsErr','');
  $('#formReset button[type=submit]').disabled=!Object.values(r).every(Boolean);
}
['#rsPass','#rsPass2'].forEach(i=>$(i).addEventListener('input',updateReset));
$('#rsCode').addEventListener('input',e=>{ const v=normCode(e.target.value).slice(0,16); e.target.value=v.replace(/(.{4})(?=.)/g,'$1-'); });
$('#bForgot').onclick=()=>tab('reset');
$('#bBackIn').onclick=()=>tab('in');
$('#formReset').addEventListener('submit',async e=>{
  e.preventDefault(); setErr('#rsErr','');
  if(!cryptoOk()) return setErr('#rsErr','Secure features are unavailable. Open the app at http://localhost:3000 or an https:// address.');
  const ls=lockState(); if(ls.until>Date.now()) return setErr('#rsErr','Too many attempts. Try again in '+Math.ceil((ls.until-Date.now())/1000)+' seconds.');
  const email=cleanEmail($('#rsEmail').value), code=normCode($('#rsCode').value), pw=$('#rsPass').value;
  if(!email) return setErr('#rsErr','Enter the email of your account.');
  if(!REC_RX.test(code)) return setErr('#rsErr','Enter your 16-character recovery code.');
  if(pw!==$('#rsPass2').value) return setErr('#rsErr','Passwords do not match.');
  const pp=pwProblem(pw); if(pp) return setErr('#rsErr',pp);
  const u=DB.users.find(x=>x.email===email), hasRec=!!(u&&u.rec), btn=$('#formReset button[type=submit]'); btn.disabled=true;
  try{
    const salt=hasRec?unb64(u.rec.salt):crypto.getRandomValues(new Uint8Array(16)), iter=hasRec?u.rec.iter:ITER;
    const h=await derive(code,salt,iter);                                        // same work whether or not the account exists
    if(hasRec&&safeEq(h,unb64(u.rec.hash))){
      const ns=crypto.getRandomValues(new Uint8Array(16)), nh=await derive(pw,ns,ITER), nc=genCode();
      u.pass={alg:'PBKDF2-SHA256',iter:ITER,salt:b64(ns),hash:b64(nh)};          // only the password and the recovery code change
      u.rec=await makeRec(nc); u.updatedAt=Date.now();                           // progress and settings are not touched
      persist(); clearFails(); ['#rsPass','#rsPass2'].forEach(i=>{ $(i).value=''; }); $('#rsCode').value=''; showRec(u,nc,'reset');
    } else { addFail(); setErr('#rsErr','Email or recovery code is incorrect.'); }
  }catch(err){ console.error(err); setErr('#rsErr','Could not reset the password. Please try again.'); }
  finally{ btn.disabled=false; updateReset(); }
});

/* Settings > Password & recovery: make a new recovery code (needs the current password) */
function recStatus(){
  const el=$('#recState'); if(!el) return;
  el.textContent=(me&&me.rec)?('A recovery code was created on '+new Date(me.rec.created||me.createdAt).toLocaleDateString()+'. Only its hash is stored.'):'No recovery code yet. Create one so you can reset your password if you forget it.';
}
$('#bNewRec').onclick=async()=>{
  const msg=$('#recSetMsg'); msg.textContent=''; msg.style.color='';
  if(!me) return;
  if(!cryptoOk()){ msg.textContent='Secure features are unavailable here.'; return; }
  const ls=lockState(); if(ls.until>Date.now()){ msg.textContent='Too many attempts. Try again in '+Math.ceil((ls.until-Date.now())/1000)+' seconds.'; return; }
  const pw=$('#recCurPass').value; if(!pw){ msg.textContent='Enter your current password first.'; return; }
  const btn=$('#bNewRec'); btn.disabled=true;
  try{
    const h=await derive(pw.slice(0,128),unb64(me.pass.salt),me.pass.iter);
    if(!safeEq(h,unb64(me.pass.hash))){ addFail(); msg.textContent='That password is not correct.'; return; }
    const nc=genCode(); me.rec=await makeRec(nc); me.updatedAt=Date.now(); persist(); clearFails();
    $('#recCurPass').value=''; openModal('in'); showRec(me,nc,'settings');
  }catch(err){ console.error(err); msg.textContent='Could not create the code. Please try again.'; }
  finally{ btn.disabled=false; }
};

/* ---------- users.json file link (Chrome / Edge) + export / import ---------- */
const JSON_TYPES=[{description:'JSON file',accept:{'application/json':['.json']}}];
function idb(){ return new Promise((res,rej)=>{ const r=indexedDB.open('civ_fs',1); r.onupgradeneeded=()=>r.result.createObjectStore('h'); r.onsuccess=()=>res(r.result); r.onerror=()=>rej(r.error); }); }
async function idbSet(k,v){ const d=await idb(); return new Promise((res,rej)=>{ const t=d.transaction('h','readwrite'); t.objectStore('h').put(v,k); t.oncomplete=res; t.onerror=()=>rej(t.error); }); }
async function idbGet(k){ const d=await idb(); return new Promise((res,rej)=>{ const r=d.transaction('h').objectStore('h').get(k); r.onsuccess=()=>res(r.result); r.onerror=()=>rej(r.error); }); }
function fileStatus(msg,warn){ const el=$('#fileStatus'); el.textContent=msg; el.style.color=warn?'var(--red)':''; $('#bFileReconnect').classList.toggle('hide',!(warn&&fh)); }
function queueFileWrite(){ if(!fh) return; clearTimeout(wt); wt=setTimeout(writeFile,400); }
async function writeFile(){
  if(!fh) return;
  try{
    if(await fh.queryPermission({mode:'readwrite'})!=='granted') return fileStatus('Linked file "'+fh.name+'" needs permission. Click Reconnect.',true);
    const w=await fh.createWritable(); await w.write(JSON.stringify(DB,null,2)); await w.close();
    fileStatus('Saved to "'+fh.name+'" at '+new Date().toLocaleTimeString()+'.');
  }catch(err){ console.error(err); fileStatus('Could not write the file: '+err.message,true); }
}
async function attach(h,read){
  if(await h.queryPermission({mode:'readwrite'})!=='granted' && await h.requestPermission({mode:'readwrite'})!=='granted') return fileStatus('Permission to write the file was denied.',true);
  fh=h; await idbSet('fh',h);
  if(read){ const f=await h.getFile(); if(f.size>5e6) throw new Error('File is too large'); const t=await f.text();
    if(t.trim()){ const r=merge(sanitizeDB(JSON.parse(t))); fileStatus('Loaded "'+h.name+'": '+r.added+' new, '+r.updated+' updated accounts.'); } }
  await writeFile();
}
const noFS=()=>fileStatus('This browser cannot link a file. Use Chrome or Edge, or use Export / Import below.',true);
$('#bFileOpen').onclick=async()=>{ if(!window.showOpenFilePicker) return noFS();
  try{ const [h]=await showOpenFilePicker({types:JSON_TYPES,multiple:false,mode:'readwrite'}); await attach(h,true); }catch(e){ if(e.name!=='AbortError') fileStatus('Could not open the file: '+e.message,true); } };
$('#bFileNew').onclick=async()=>{ if(!window.showSaveFilePicker) return noFS();
  try{ const h=await showSaveFilePicker({suggestedName:'users.json',types:JSON_TYPES}); await attach(h,false); }catch(e){ if(e.name!=='AbortError') fileStatus('Could not create the file: '+e.message,true); } };
$('#bFileReconnect').onclick=async()=>{ try{ if(fh&&await fh.requestPermission({mode:'readwrite'})==='granted'){ const f=await fh.getFile(); const t=await f.text(); if(t.trim()) merge(sanitizeDB(JSON.parse(t))); await writeFile(); } }catch(e){ fileStatus('Could not reconnect: '+e.message,true); } };
$('#bExport').onclick=()=>{ const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([JSON.stringify(DB,null,2)],{type:'application/json'})); a.download='users.json'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(a.href),2000); };
$('#bImport').onclick=()=>$('#importFile').click();
$('#importFile').onchange=async e=>{ const f=e.target.files[0]; e.target.value=''; if(!f) return;
  try{ if(f.size>5e6) throw new Error('File is too large'); const r=merge(sanitizeDB(JSON.parse(await f.text()))); fileStatus('Imported: '+r.added+' new, '+r.updated+' updated accounts.'); }
  catch(err){ fileStatus('That file is not a valid users.json ('+err.message+').',true); } };
(async()=>{ try{ const h=await idbGet('fh'); if(!h) return; fh=h;
  if(await h.queryPermission({mode:'readwrite'})==='granted'){ try{ const t=await (await h.getFile()).text(); if(t.trim()) merge(sanitizeDB(JSON.parse(t))); }catch(e){} await writeFile(); }
  else fileStatus('Linked file "'+h.name+'" needs permission. Click Reconnect.',true); }catch(e){} })();


/* ---------- project-folder file: data/users.json, written by server.js (npm start) ---------- */
const HDR={'X-Requested-With':'civics'};
function srvStatus(msg,warn){ const el=$('#fileStatus'); if(el){ el.textContent=msg; el.style.color=warn?'var(--red)':''; } }
async function srvLoad(){
  try{
    const ac=new AbortController(), t=setTimeout(()=>ac.abort(),2500);
    const r=await fetch('api/users',{headers:HDR,cache:'no-store',signal:ac.signal}); clearTimeout(t);
    if(!r.ok||!/json/i.test(r.headers.get('content-type')||'')) return false;
    const data=sanitizeDB(await r.json()); srv=true;
    ['#bFileOpen','#bFileNew','#bFileReconnect'].forEach(id=>$(id).classList.add('hide'));
    srvStatus('Accounts are saved automatically to data/users.json in the project folder.');
    merge(data); return true;                       // merge() also writes the combined result back to the file
  }catch(e){ return false; }                        // no server (for example GitHub Pages): browser storage only
}
function queueSrvWrite(){ if(!srv) return; clearTimeout(sw); sw=setTimeout(()=>srvWrite(false),300); }
async function srvWrite(keep){
  try{
    const r=await fetch('api/users',{method:'POST',headers:Object.assign({'Content-Type':'application/json'},HDR),body:JSON.stringify(DB),keepalive:!!keep});
    if(!r.ok) throw new Error('HTTP '+r.status);
    srvStatus('Saved to data/users.json in the project folder at '+new Date().toLocaleTimeString()+'.');
  }catch(e){ console.error(e); srvStatus('Could not save to data/users.json ('+e.message+'). Your data is still in this browser.',true); }
}
window.addEventListener('pagehide',()=>{ if(srv&&sw){ clearTimeout(sw); sw=null; srvWrite(true); } });

/* ---------- start ---------- */
document.body.classList.add('locked'); $('.wrap').inert=true;                 // locked until the account check finishes
(async()=>{
  await srvLoad();
  const cur=+localStorage.getItem(CUR_KEY), known=DB.users.find(u=>u.id===cur);
  if(known) setUser(known,false); else { try{ show('home'); }catch(e){} openModal(DB.users.length?'in':'up'); }
})();
})();
