/* Civics Coach - study plan builder.
   The user gives an interview date, a start and end date, or a number of days, and the app spreads the
   questions over those days: the 20 starred first, then the rest by topic, then review, weak spots,
   mock interviews and a light final day. The plan is stored in the user's settings (S.plan). */
(function(){
'use strict';
var Qs=window.QUESTIONS||[];
var MIN_DAYS=5, MAX_DAYS=120, DATE_RX=/^\d{4}-\d{2}-\d{2}$/;
function $(s){ return document.querySelector(s); }

/* ---------- dates: local calendar days, no time-zone surprises ---------- */
function pad(n){ return String(n).padStart(2,'0'); }
function ymd(d){ return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()); }
function parse(s){ var a=s.split('-').map(Number); return new Date(a[0],a[1]-1,a[2]); }
function utc(s){ var a=s.split('-').map(Number); return Date.UTC(a[0],a[1]-1,a[2]); }
function addDays(s,k){ var d=parse(s); d.setDate(d.getDate()+k); return ymd(d); }
function diffDays(a,b){ return Math.round((utc(b)-utc(a))/864e5); }
function today(){ return ymd(new Date()); }
function fmt(s){ var d=parse(s), o={month:'short',day:'numeric'}; if(d.getFullYear()!==new Date().getFullYear()) o.year='numeric'; return d.toLocaleDateString('en-US',o); }

/* ---------- plan builder ---------- */
function chunks(list,k){
  var out=[], base=Math.floor(list.length/k), ex=list.length%k, i=0;
  for(var d=0;d<k;d++){ var s=base+(d<ex?1:0); out.push(list.slice(i,i+s)); i+=s; }
  return out;
}
var MANUAL=[['Principles of American Government','Rights and Responsibilities'],['System of Government'],['Colonial Period and Independence','1800s'],['Recent American History','Symbols','Holidays']];
function catGroups(poolQ,k){
  var cats=[], cnt={};
  poolQ.forEach(function(q){ if(!(q.cat in cnt)){ cnt[q.cat]=0; cats.push(q.cat); } cnt[q.cat]++; });
  if(k<=1) return [cats];
  var flat=[].concat.apply([],MANUAL);
  if(k===4 && cats.length===flat.length && flat.every(function(c){ return cats.indexOf(c)>=0; })) return MANUAL.map(function(g){ return g.slice(); });
  var total=poolQ.length, groups=[[]], cum=0;
  cats.forEach(function(c){
    groups[groups.length-1].push(c); cum+=cnt[c];
    if(groups.length<k && cum>=total*groups.length/k) groups.push([]);
  });
  return groups.filter(function(g){ return g.length; });
}
/* n days, ids still to learn. Returns {days:[...], stats:{...}} */
function buildPlan(n,learnIds,s65){
  var poolQ=Qs.filter(function(q){ return !s65||q.star; });
  var want=new Set(learnIds);
  var learn=poolQ.filter(function(q){ return want.has(q.id); });
  var stars=learn.filter(function(q){ return q.star; }).map(function(q){ return q.id; });
  var rest=learn.filter(function(q){ return !q.star; }).map(function(q){ return q.id; });
  var total=stars.length+rest.length;
  var F=1, M=n>=21?3:n>=12?2:1, W=n>=24?2:n>=14?1:0, Rb=n>=21?4:n>=14?2:0;
  var L=Math.max(0,n-F-M-W-Rb);                                   // days available for learning new questions
  var Lu=total?Math.min(L,Math.max(1,Math.ceil(total/4))):0;       // aim for 4+ new a day, never use more days than needed
  var days=[], sd=0, rd=0;
  if(Lu===1 && stars.length && rest.length){
    days.push({t:'learn',n:stars.concat(rest)});
  } else if(Lu>0){
    if(stars.length && rest.length){ sd=Math.max(1,Math.min(Lu-1,Math.round(Lu*stars.length/total))); rd=Lu-sd; }
    else if(stars.length) sd=Lu; else rd=Lu;
    sd=Math.min(sd,stars.length); rd=Math.min(rd,rest.length); Lu=sd+rd;
    if(sd>0) chunks(stars,sd).forEach(function(c){ days.push({t:'learn',n:c,s:1}); });
    if(rd>0) chunks(rest,rd).forEach(function(c){ days.push({t:'learn',n:c}); });
  }
  var learnDays=days.length;
  var R=Rb+(L-learnDays), j;                                       // spare days become review days
  if(R>0){ var g=catGroups(poolQ,R>=4?4:R); for(j=0;j<R;j++) days.push({t:'review',c:g[j%g.length]}); }
  for(j=0;j<W;j++) days.push({t:'weak',st:j===W-1?1:0});
  for(j=0;j<M;j++) days.push({t:'mock'});
  days.push({t:'final'});
  return {days:days,stats:{n:n,total:total,Lu:learnDays,perDay:learnDays?Math.ceil(total/learnDays):0,R:R,W:W,M:M}};
}
/* compact plan -> the day objects the app uses (same shape as the default PLAN) */
window.expandPlan=function(c){
  var mockN=0;
  return c.days.map(function(d,i){
    var o={day:i+1,type:d.t,new:[]};
    if(d.t==='learn'){ o.new=d.n.slice(); o.title=d.s?'Priority: the 20 starred questions':'New material'; }
    else if(d.t==='review'){ o.cats=d.c.slice(); o.title='Category review: '+d.c.join(' + '); }
    else if(d.t==='weak'){ o.starred=!!d.st; o.title=d.st?'Weak-spot day + 20 starred questions':'Weak-spot day: only your missed questions'; }
    else if(d.t==='mock'){ mockN++; o.title='Mock interview #'+mockN; }
    else o.title='Final polish: verify officials, light review, interview-day tips';
    return o;
  });
};
window.buildStudyPlan=buildPlan;

/* ---------- form ---------- */
function learnIds(){ return pool().filter(function(id){ var p=P.q[id]; return !(p&&p.box>=3); }); }
function readForm(){
  var mode=$('#pbMode').value, t=today(), start=t, end=t, iv='', err='';
  if(mode==='interview'){
    iv=$('#pbInterview').value;
    if(!DATE_RX.test(iv)) err='Pick your interview date.';
    else if(diffDays(t,iv)<1) err='The interview date must be after today.';
    else end=addDays(iv,-1);                                       // last study day = the day before the interview
  } else if(mode==='range'){
    start=$('#pbStart').value; end=$('#pbEnd').value;
    if(!DATE_RX.test(start)||!DATE_RX.test(end)) err='Pick a start date and an end date.';
    else if(diffDays(t,start)<0) err='The start date cannot be in the past.';
    else if(diffDays(start,end)<0) err='The end date must be on or after the start date.';
  } else {
    var nd=Math.trunc(Number($('#pbDays').value));
    if(!isFinite(nd)||nd<MIN_DAYS||nd>MAX_DAYS) err='Enter a number of days from '+MIN_DAYS+' to '+MAX_DAYS+'.';
    else end=addDays(t,nd-1);
  }
  var n=err?0:diffDays(start,end)+1;
  if(!err&&n<MIN_DAYS) err='A plan needs at least '+MIN_DAYS+' study days. You have '+n+'.';
  if(!err&&n>MAX_DAYS) err='A plan can have at most '+MAX_DAYS+' days. You chose '+n+'.';
  return {mode:mode,start:start,end:end,iv:iv,n:n,err:err};
}
function showFields(){
  var m=$('#pbMode').value;
  ['interview','range','days'].forEach(function(k){ $('#pbF_'+k).classList.toggle('hide',k!==m); });
  preview();
}
function preview(){
  var f=readForm(), pv=$('#pbPreview'), wn=$('#pbWarn'), msg=$('#pbMsg');
  msg.textContent=''; wn.className='pbWarn'; wn.textContent=''; pv.innerHTML='';
  if(f.err){ wn.textContent=f.err; wn.classList.add('bad'); $('#pbCreate').disabled=true; return; }
  $('#pbCreate').disabled=false;
  var ids=learnIds(), res=buildPlan(f.n,ids,!!S.s65), st=res.stats, mastered=pool().length-ids.length, L=[];
  L.push('<b>'+f.n+' study days</b> &middot; '+fmt(f.start)+' &rarr; '+fmt(f.end));
  if(f.mode==='interview') L.push('Interview: '+fmt(f.iv)+' (the plan ends the day before)');
  if(st.total) L.push('About <b>'+st.perDay+'</b> new question'+(st.perDay===1?'':'s')+' a day over '+st.Lu+' day'+(st.Lu===1?'':'s'));
  L.push(st.R+' review day'+(st.R===1?'':'s')+' &middot; '+st.W+' weak-spot day'+(st.W===1?'':'s')+' &middot; '+st.M+' mock interview'+(st.M===1?'':'s')+' &middot; 1 final day');
  L.push(st.total+' question'+(st.total===1?'':'s')+' to learn'+(mastered?' ('+mastered+' already mastered)':'')+(S.s65?' &middot; 65/20 mode':''));
  pv.innerHTML=L.map(function(l){ return '<div>'+l+'</div>'; }).join('');
  if(st.perDay>25){ wn.textContent='That is about '+st.perDay+' new questions a day, which is very heavy. Pick more days or an earlier start if you can.'; wn.classList.add('bad'); }
  else if(st.perDay>12){ wn.textContent='Heads up: about '+st.perDay+' new questions a day. It is doable, but plan for longer sessions.'; wn.classList.add('warn'); }
}
function create(rebuild){
  var f, t=today();
  if(rebuild){
    var pl=S.plan; if(!pl) return;
    f={mode:pl.mode,start:t,end:pl.end,iv:pl.iv||'',n:diffDays(t,pl.end)+1,err:''};
    if(f.n<MIN_DAYS){ alert('Fewer than '+MIN_DAYS+' days are left in your plan (it ends '+fmt(pl.end)+'). Build a new plan with new dates instead.'); return; }
  } else {
    f=readForm();
    if(f.err){ var w=$('#pbWarn'); w.textContent=f.err; w.className='pbWarn bad'; return; }
  }
  if((S.plan||Object.keys(P.done||{}).length) && !confirm('Replace your current plan with this one?\n\nYour question progress is kept. The day check marks start over.')) return;
  var res=buildPlan(f.n,learnIds(),!!S.s65);
  S.plan={mode:f.mode,start:f.start,end:f.end,iv:f.iv||'',days:res.days};
  S.start=f.start; S.dayOv=0; P.done={};
  save(); fillDayOv(); refresh(); preview();
  $('#pbMsg').textContent='Your '+f.n+'-day plan is ready ('+fmt(f.start)+' \u2192 '+fmt(f.end)+').';
  var g=$('#planTbl'); if(g&&g.scrollIntoView) g.scrollIntoView({behavior:'smooth',block:'center'});
}
function useDefault(){
  if(!confirm('Go back to the default 30-day plan?\n\nYour question progress is kept. The day check marks start over.')) return;
  delete S.plan; S.start=today(); S.dayOv=0; P.done={};
  save(); fillDayOv(); refresh(); preview();
  $('#pbMsg').textContent='Back to the default 30-day plan, starting today.';
}

/* ---------- keep the page in step with the plan ---------- */
var formRef=null;
function fillForm(p){
  var t=today();
  $('#pbMode').value=p.mode;
  if(p.iv&&diffDays(t,p.iv)>=1) $('#pbInterview').value=p.iv;
  $('#pbDays').value=p.days.length;
  if(p.mode==='range'){ $('#pbStart').value=diffDays(t,p.start)>=0?p.start:t; if(diffDays(t,p.end)>=0) $('#pbEnd').value=p.end; }
  showFields();
}
function decorate(){
  var total=PLAN.length, st=S.start, en=addDays(st,total-1), p=S.plan||null, r=fmt(st)+' \u2192 '+fmt(en);
  if(p&&p.iv){ var left=diffDays(today(),p.iv); r+=' \u00b7 interview '+fmt(p.iv)+(left>0?' ('+left+' day'+(left===1?'':'s')+' left)':''); }
  $('#planTitle').textContent=total+'-day plan'; $('#planRange').textContent=r; $('#stDayOf').textContent='Plan day of '+total;
  document.querySelectorAll('#planTbl .d').forEach(function(b){ var dn=+b.dataset.day; if(dn>=1) b.title=(b.title||'')+' \u00b7 '+fmt(addDays(st,dn-1)); });
  $('#pbState').textContent=p?('Your plan: '+total+' days, '+fmt(p.start)+' \u2192 '+fmt(p.end)):'Using the default 30-day plan';
  $('#pbRebuild').classList.toggle('hide',!p); $('#pbDefault').classList.toggle('hide',!p);
  if(p!==formRef){ formRef=p; if(p) fillForm(p); }
}
var _r=refresh;
refresh=function(){ _r(); try{ decorate(); }catch(e){ console.error(e); } };

function init(){
  var t=today();
  $('#pbInterview').setAttribute('min',addDays(t,1)); $('#pbStart').setAttribute('min',t); $('#pbEnd').setAttribute('min',t);
  if(!$('#pbStart').value) $('#pbStart').value=t;
  if(!$('#pbEnd').value) $('#pbEnd').value=addDays(t,29);
  ['pbMode','pbInterview','pbStart','pbEnd','pbDays'].forEach(function(id){
    $('#'+id).addEventListener('input',preview); $('#'+id).addEventListener('change',preview);
  });
  $('#pbMode').addEventListener('change',showFields);
  $('#pbCreate').onclick=function(){ create(false); };
  $('#pbRebuild').onclick=function(){ create(true); };
  $('#pbDefault').onclick=useDefault;
  showFields();
}
init(); refresh();
})();
