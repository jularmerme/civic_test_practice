/* Civics Coach - finish celebration.
   When every day of the study plan is done and every question has been answered at least once, a
   congratulations pop-up opens once (and can be opened again from the home screen).
   All text goes in with textContent, never as HTML. */
(function(){
'use strict';
function $(s){ return document.querySelector(s); }
var COLORS=['#ff4d5e','#22d39a','#4f8cff','#ffc933','#ffd77a'];

/* ---------- pure logic (tested in Node) ---------- */
function planComplete(days,done){
  if(!days||!days.length) return false;
  for(var i=1;i<=days.length;i++){ if(!done||!done[i]) return false; }
  return true;
}
function allAttempted(ids,q){
  if(!ids||!ids.length) return false;
  for(var i=0;i<ids.length;i++){ var p=q&&q[ids[i]]; if(!p||!(p.box>=0)) return false; }
  return true;
}
function stats(ids,q){
  var m=0, ok=0, bad=0;
  (ids||[]).forEach(function(id){ var p=q&&q[id]; if(!p) return; if(p.box>=3) m++; ok+=p.ok||0; bad+=p.bad||0; });
  return {mastered:m,total:(ids||[]).length,acc:(ok+bad)?Math.round(100*ok/(ok+bad)):0};
}
function signature(len,start){ return len+'|'+start; }
function isFinished(days,done,ids,q){ return planComplete(days,done)&&allAttempted(ids,q); }
function cleanName(v){ return String(v==null?'':v).replace(/[\u0000-\u001F\u007F<>]/g,'').replace(/\s+/g,' ').trim().slice(0,50); }
window.CivicsCelebrate={planComplete:planComplete,allAttempted:allAttempted,stats:stats,signature:signature,isFinished:isFinished,cleanName:cleanName};

/* ---------- pop-up ---------- */
var overlay=null, prevFocus=null;
function el(tag,cls,text){ var e=document.createElement(tag); if(cls) e.className=cls; if(text!=null) e.textContent=text; return e; }
var STAR='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.2 5.9 20.6l1.4-6.8L2.2 9.1l6.9-.8z"/></svg>';

function confetti(box){
  if(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for(var i=0;i<48;i++){
    var s=el('span','celConf'), w=6+Math.random()*7;
    s.style.left=(Math.random()*100)+'%';
    s.style.width=w+'px'; s.style.height=(w*(Math.random()<.5?1:2.2))+'px';
    s.style.background=COLORS[i%COLORS.length];
    s.style.animationDuration=(3.6+Math.random()*3.2)+'s';
    s.style.animationDelay=(Math.random()*2.6)+'s';
    s.style.setProperty('--sway',((Math.random()*160)-80)+'px');
    s.style.setProperty('--spin',(360+Math.random()*540)+'deg');
    if(Math.random()<.35) s.style.borderRadius='50%';
    box.appendChild(s);
  }
}
function close(){
  if(!overlay) return;
  document.removeEventListener('keydown',onKey,true);
  overlay.remove(); overlay=null;
  document.body.classList.remove('locked');
  var w=$('.wrap'); if(w) w.inert=false;
  if(prevFocus&&prevFocus.focus){ try{ prevFocus.focus(); }catch(e){} }
}
function onKey(e){
  if(!overlay) return;
  if(e.key==='Escape'){ e.preventDefault(); e.stopPropagation(); close(); return; }
  if(e.key==='Tab'){
    var f=[].slice.call(overlay.querySelectorAll('button,a[href]'));
    if(!f.length) return;
    var first=f[0], last=f[f.length-1];
    if(e.shiftKey&&document.activeElement===first){ e.preventDefault(); last.focus(); }
    else if(!e.shiftKey&&document.activeElement===last){ e.preventDefault(); first.focus(); }
  }
}
function show(){
  if(overlay) return;
  var name=cleanName(window.civName);
  var ids=(typeof pool==='function')?pool():[];
  var st=stats(ids,(typeof P!=='undefined'&&P&&P.q)||{});
  var days=(typeof PLAN!=='undefined'&&PLAN)?PLAN.length:0;
  prevFocus=document.activeElement;

  overlay=el('div','celOverlay'); overlay.setAttribute('role','dialog'); overlay.setAttribute('aria-modal','true'); overlay.setAttribute('aria-labelledby','celTitle');
  var conf=el('div','celConfetti'); conf.setAttribute('aria-hidden','true'); confetti(conf); overlay.appendChild(conf);

  var card=el('div','celCard');
  var badge=el('div','celBadge'); badge.innerHTML=STAR; badge.setAttribute('aria-hidden','true'); card.appendChild(badge);
  var h=el('h2','celTitle',name?('Congratulations, '+name+'!'):'Congratulations!'); h.id='celTitle'; card.appendChild(h);
  card.appendChild(el('p','celLead','You finished your whole study plan.'));

  var msg=el('div','celMsg');
  msg.appendChild(el('p',null,'Every question, every day, every answer you said out loud: you showed up and you kept going. That takes real dedication, and you can be truly proud of yourself.'));
  msg.appendChild(el('p',null,'On the day of your interview, take a slow, calm breath before each answer. It is perfectly fine to politely ask the officer to repeat or rephrase a question. You know more than you think.'));
  msg.appendChild(el('p','celWish','Wishing you calm, confidence and the very best at your interview. We are rooting for you.'));
  card.appendChild(msg);

  var row=el('div','celStats');
  [[days?String(days):'\u2013','study days completed'],[st.mastered+' / '+st.total,'questions mastered'],[st.acc+'%','answers correct']].forEach(function(x){
    var c=el('div','celStat'); c.appendChild(el('b',null,x[0])); c.appendChild(el('span',null,x[1])); row.appendChild(c);
  });
  card.appendChild(row);

  var note=el('p','celNote','One last tip: a few days before the interview, check '); 
  var a=el('a',null,'uscis.gov/citizenship/testupdates'); a.href='https://www.uscis.gov/citizenship/testupdates'; a.target='_blank'; a.rel='noopener noreferrer';
  note.appendChild(a); note.appendChild(document.createTextNode(' in case the name of an official has changed.')); card.appendChild(note);

  var btns=el('div','celBtns');
  var thanks=el('button','btn b-gold','Thank you!'); thanks.type='button'; thanks.id='celThanks'; thanks.onclick=close;
  var again=el('button','ghost','Keep practicing'); again.type='button'; again.id='celClose'; again.onclick=close;
  btns.appendChild(thanks); btns.appendChild(again); card.appendChild(btns);

  overlay.appendChild(card); document.body.appendChild(overlay);
  document.body.classList.add('locked'); var w=$('.wrap'); if(w) w.inert=true;
  document.addEventListener('keydown',onKey,true);
  setTimeout(function(){ try{ thanks.focus({preventScroll:true}); }catch(e){ thanks.focus(); } },80);
}
window.showCongrats=show;

/* ---------- when to show it ---------- */
var timer=null;
function check(){
  try{
    if(typeof P==='undefined'||typeof PLAN==='undefined'||typeof S==='undefined'||typeof pool!=='function') return;
    var fin=isFinished(PLAN,P.done,pool(),P.q), btn=$('#celebrateBtn');
    if(btn) btn.classList.toggle('hide',!fin);
    if(!fin||overlay) return;
    var home=$('#home'); if(!home||home.classList.contains('hide')) return;
    var am=$('#authModal'); if(am&&!am.classList.contains('hide')) return;
    if(document.getElementById('consentModal')) return;
    var sig=signature(PLAN.length,S.start);
    if(P.cel===sig) return;                         // already shown for this plan
    P.cel=sig; save();
    clearTimeout(timer); timer=setTimeout(show,600);
  }catch(e){ console.error(e); }
}
function init(){
  if(typeof refresh==='function'){ var _r=refresh; refresh=function(){ _r(); check(); }; }
  var b=$('#celebrateBtn'); if(b) b.onclick=show;
  var p=$('#bPreviewCel'); if(p) p.onclick=show;
  check();
}
if(typeof document!=='undefined'&&document.querySelector) init();
})();
