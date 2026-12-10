/* Civics Coach - date picker.
   Replaces the browser's plain calendar popup with one that matches the app (light and dark),
   works with mouse, touch and keyboard, and turns into a bottom sheet on phones.
   The original <input type="date"> stays in the page as a hidden field that still holds the value as
   YYYY-MM-DD, so the rest of the app keeps reading and setting input.value and listening for input / change. */
(function(){
'use strict';
var MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];
var MON_S=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
var DOW=['Su','Mo','Tu','We','Th','Fr','Sa'];
var ISO_RX=/^(\d{4})-(\d{2})-(\d{2})$/;
/* which fields get the picker, and how they behave */
var CFG={
  pbInterview:{clear:true},
  pbStart:{clear:true,partner:'pbEnd'},
  pbEnd:{clear:true,partner:'pbStart',minFrom:'pbStart'},
  start:{clear:false}
};

/* ---------- pure date helpers (local calendar days, no time-zone surprises) ---------- */
function pad(n){ return (n<10?'0':'')+n; }
function iso(d){ return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()); }
function parse(s){
  var m=ISO_RX.exec(s||''); if(!m) return null;
  var y=+m[1], mo=+m[2]-1, d=+m[3], dt=new Date(y,mo,d);
  return (dt.getFullYear()===y&&dt.getMonth()===mo&&dt.getDate()===d)?dt:null;
}
function today(){ var n=new Date(); return new Date(n.getFullYear(),n.getMonth(),n.getDate()); }
function addDays(d,k){ return new Date(d.getFullYear(),d.getMonth(),d.getDate()+k); }
function addMonths(d,k){
  var y=d.getFullYear(), m=d.getMonth()+k, last=new Date(y,m+1,0).getDate();
  return new Date(y,m,Math.min(d.getDate(),last));
}
function clampIso(v,min,max){ if(min&&v<min) return min; if(max&&v>max) return max; return v; }
function effMin(min,other){ min=parse(min)?min:''; return (parse(other)&&(!min||other>min))?other:min; }
/* 6 weeks x 7 days, weeks start on Sunday */
function buildGrid(y,m){
  var first=new Date(y,m,1), start=addDays(first,-first.getDay()), cells=[], i, d;
  for(i=0;i<42;i++){ d=addDays(start,i); cells.push({d:d,iso:iso(d),inMonth:d.getMonth()===first.getMonth()}); }
  return cells;
}
/* true when every day of that month falls outside [min,max] */
function monthOut(y,m,min,max){
  var a=iso(new Date(y,m,1)), b=iso(new Date(y,m+1,0));
  return !!((max&&a>max)||(min&&b<min));
}
function classify(s,st){
  var c=[];
  if(s===st.today) c.push('today');
  if(s===st.sel) c.push('sel');
  if((st.min&&s<st.min)||(st.max&&s>st.max)) c.push('dis');
  if(st.partner){
    if(s===st.partner&&s!==st.sel) c.push('edge');
    else if(st.sel){
      var lo=st.partner<st.sel?st.partner:st.sel, hi=st.partner<st.sel?st.sel:st.partner;
      if(s>lo&&s<hi) c.push('inr');
    }
  }
  return c;
}
function moveFocus(d,key,shift){
  switch(key){
    case 'ArrowLeft': return addDays(d,-1);
    case 'ArrowRight': return addDays(d,1);
    case 'ArrowUp': return addDays(d,-7);
    case 'ArrowDown': return addDays(d,7);
    case 'Home': return addDays(d,-d.getDay());
    case 'End': return addDays(d,6-d.getDay());
    case 'PageUp': return addMonths(d,shift?-12:-1);
    case 'PageDown': return addMonths(d,shift?12:1);
  }
  return null;
}
function moveMonth(m,key){
  var map={ArrowLeft:m-1,ArrowRight:m+1,ArrowUp:m-3,ArrowDown:m+3,Home:0,End:11};
  if(!Object.prototype.hasOwnProperty.call(map,key)) return -1;
  return Math.max(0,Math.min(11,map[key]));
}
function longText(d){ return d.toLocaleDateString('en-US',{weekday:'long',year:'numeric',month:'long',day:'numeric'}); }
function shortText(d){ return d.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',year:'numeric'}); }

window.CivicsDate={iso:iso,parse:parse,addDays:addDays,addMonths:addMonths,clampIso:clampIso,effMin:effMin,buildGrid:buildGrid,
  monthOut:monthOut,classify:classify,moveFocus:moveFocus,moveMonth:moveMonth,longText:longText,shortText:shortText};

/* ---------- icons ---------- */
var I_CAL='<svg class="dpIcon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 3v3M17 3v3M4 9h16M6 5h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
var I_DN='<svg class="dpChev" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
var I_L='<svg class="dpArrow" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M15 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
var I_R='<svg class="dpArrow" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/* ---------- popover (one shared instance) ---------- */
var pop=null, back=null, cur=null;
function mobile(){ return !!(window.matchMedia&&window.matchMedia('(max-width:520px)').matches); }
function mk(cls){ var e=document.createElement('div'); e.className=cls; return e; }
function fire(el,type){ el.dispatchEvent(new Event(type,{bubbles:true})); }

function ensurePop(){
  if(pop) return;
  back=mk('dpBack hide'); pop=mk('dpPop hide');
  pop.setAttribute('role','dialog'); pop.setAttribute('aria-label','Choose a date');
  document.body.appendChild(back); document.body.appendChild(pop);
  back.addEventListener('click',function(){ close(true); });
  pop.addEventListener('click',onPopClick);
  pop.addEventListener('keydown',onKey);
  document.addEventListener('pointerdown',function(e){
    if(cur&&!pop.contains(e.target)&&!cur.btn.contains(e.target)) close(false);
  },true);
  window.addEventListener('resize',function(){ if(cur) place(); });
}
function limits(c){
  var min=c.input.getAttribute('min')||'', max=c.input.getAttribute('max')||'';
  min=parse(min)?min:''; max=parse(max)?max:'';
  if(c.cfg.minFrom){ var o=document.getElementById(c.cfg.minFrom); min=effMin(min,o?o.value:''); }
  return {min:min,max:max};
}
function partnerValue(c){
  if(!c.cfg.partner) return '';
  var o=document.getElementById(c.cfg.partner), v=o?o.value:'';
  return parse(v)?v:'';
}
function clampDate(d,lim){ return parse(clampIso(iso(d),lim.min,lim.max))||d; }
function setView(y,m){
  var c=cur, b=new Date(y,m,1), last=new Date(b.getFullYear(),b.getMonth()+1,0).getDate();
  c.y=b.getFullYear(); c.m=b.getMonth(); c.fd=new Date(c.y,c.m,Math.min(c.fd.getDate(),last));
}
function navBtn(act,label,icon,dis){
  return '<button type="button" class="dpNav" data-act="'+act+'" aria-label="'+label+'"'+(dis?' disabled':'')+'>'+icon+'</button>';
}
function render(focus){
  var c=cur; if(!c) return;
  var lim=limits(c), sel=parse(c.input.value)?c.input.value:'', t=iso(today()), h='', i;
  if(c.mode==='days'){
    var title=MONTHS[c.m]+' '+c.y, st={sel:sel,today:t,min:lim.min,max:lim.max,partner:partnerValue(c)}, fdIso=iso(c.fd);
    h+='<div class="dpHead">'+navBtn('prev','Previous month',I_L,monthOut(c.y,c.m-1,lim.min,lim.max))
      +'<button type="button" class="dpTitle" data-act="title" aria-label="'+title+'. Choose month and year">'+title+I_DN+'</button>'
      +navBtn('next','Next month',I_R,monthOut(c.y,c.m+1,lim.min,lim.max))+'</div>';
    h+='<div class="dpDow" aria-hidden="true">'+DOW.map(function(x){ return '<span>'+x+'</span>'; }).join('')+'</div><div class="dpGrid">';
    buildGrid(c.y,c.m).forEach(function(cell){
      var cls=classify(cell.iso,st); if(!cell.inMonth) cls.push('out');
      var dis=cls.indexOf('dis')>=0, isSel=cls.indexOf('sel')>=0;
      h+='<button type="button" class="dpDay'+(cls.length?' '+cls.join(' '):'')+'" data-act="day" data-iso="'+cell.iso+'" tabindex="'+(cell.iso===fdIso?0:-1)+'"'
        +' aria-label="'+longText(cell.d)+'" aria-pressed="'+(isSel?'true':'false')+'"'+(dis?' aria-disabled="true"':'')+(cls.indexOf('today')>=0?' aria-current="date"':'')+'>'+cell.d.getDate()+'</button>';
    });
    h+='</div>';
  } else {
    var tn=today();
    h+='<div class="dpHead">'+navBtn('prev','Previous year',I_L,false)
      +'<button type="button" class="dpTitle" data-act="title" aria-label="'+c.y+'. Back to the days">'+c.y+'</button>'
      +navBtn('next','Next year',I_R,false)+'</div><div class="dpMons">';
    for(i=0;i<12;i++){
      var out=monthOut(c.y,i,lim.min,lim.max), isCur=(c.y===tn.getFullYear()&&i===tn.getMonth()), isSelM=!!sel&&sel.slice(0,7)===(c.y+'-'+pad(i+1));
      h+='<button type="button" class="dpMon'+(isSelM?' sel':'')+(isCur?' cur':'')+(out?' dis':'')+'" data-act="month" data-m="'+i+'" tabindex="'+(i===c.m?0:-1)+'"'
        +(out?' aria-disabled="true"':'')+' aria-label="'+MONTHS[i]+' '+c.y+'">'+MON_S[i]+'</button>';
    }
    h+='</div>';
  }
  var todayDis=(lim.min&&t<lim.min)||(lim.max&&t>lim.max);
  h+='<div class="dpFoot">'+((c.cfg.clear&&sel)?'<button type="button" class="dpLink" data-act="clear">Clear</button>':'<span></span>')
    +'<button type="button" class="dpLink" data-act="today"'+(todayDis?' disabled':'')+'>Today</button></div>';
  pop.innerHTML=h;
  place();
  if(focus) focusIn(focus);
}
function focusIn(which){
  var s=which==='day'?'.dpDay[tabindex="0"]':which==='mon'?'.dpMon[tabindex="0"]':'[data-act="'+which+'"]';
  var el=pop.querySelector(s);
  if(el&&el.disabled) el=pop.querySelector('[data-act="title"]');
  if(el){ try{ el.focus({preventScroll:true}); }catch(x){ el.focus(); } }
}
function place(){
  if(!cur||!pop) return;
  if(mobile()){ pop.style.left=''; pop.style.top=''; return; }              // the phone layout is a fixed bottom sheet (CSS)
  var r=cur.btn.getBoundingClientRect(), pw=pop.offsetWidth, ph=pop.offsetHeight, vw=document.documentElement.clientWidth, vh=window.innerHeight;
  var sx=window.pageXOffset||0, sy=window.pageYOffset||0;
  var left=Math.max(8,Math.min(r.left,vw-pw-8)), below=vh-r.bottom-8, above=r.top-8;
  var top=(below>=ph||below>=above)?r.bottom+8:r.top-ph-8;
  pop.style.left=(left+sx)+'px'; pop.style.top=(Math.max(8,top)+sy)+'px';
}
function open(c){
  ensurePop(); if(cur) close(false);
  var lim=limits(c), base=parse(c.input.value)||clampDate(today(),lim);
  cur=c; c.mode='days'; c.fd=base; c.y=base.getFullYear(); c.m=base.getMonth();
  pop.classList.remove('hide'); back.classList.remove('hide'); c.btn.setAttribute('aria-expanded','true');
  render('day');
}
function close(returnFocus){
  if(!pop||!cur) return;
  var c=cur; cur=null;
  pop.classList.add('hide'); back.classList.add('hide'); c.btn.setAttribute('aria-expanded','false');
  if(returnFocus) c.btn.focus();
}
function pick(v){
  var c=cur; if(!c) return;
  c.input.value=v; fire(c.input,'input'); fire(c.input,'change');           // the app listens for these
  close(true);
}
function onPopClick(e){
  if(!cur) return;
  var t=e.target.closest?e.target.closest('[data-act]'):null;
  if(!t||t.disabled||!pop.contains(t)) return;
  var a=t.getAttribute('data-act'), c=cur, k;
  if(a==='day'){ if(t.getAttribute('aria-disabled')==='true') return; pick(t.getAttribute('data-iso')); }
  else if(a==='today'){ pick(iso(today())); }
  else if(a==='clear'){ pick(''); }
  else if(a==='prev'||a==='next'){
    k=a==='prev'?-1:1;
    if(c.mode==='days') setView(c.y,c.m+k); else setView(c.y+k,c.m);
    render(a);
  }
  else if(a==='title'){ c.mode=c.mode==='days'?'months':'days'; render('title'); }
  else if(a==='month'){
    if(t.getAttribute('aria-disabled')==='true') return;
    setView(c.y,+t.getAttribute('data-m')); c.mode='days'; render('day');
  }
}
function onKey(e){
  if(!cur) return;
  if(e.key==='Escape'){ e.preventDefault(); e.stopPropagation(); close(true); return; }
  if(e.key==='Tab'){                                                        // keep Tab inside the calendar while it is open
    var f=[].filter.call(pop.querySelectorAll('button'),function(b){ return !b.disabled&&b.tabIndex>=0; });
    if(!f.length) return;
    var first=f[0], last=f[f.length-1];
    if(e.shiftKey&&document.activeElement===first){ e.preventDefault(); last.focus(); }
    else if(!e.shiftKey&&document.activeElement===last){ e.preventDefault(); first.focus(); }
    return;
  }
  var t=e.target, cl=t&&t.classList;
  if(cur.mode==='days'&&cl&&cl.contains('dpDay')){
    var n=moveFocus(cur.fd,e.key,e.shiftKey);
    if(n){ e.preventDefault(); cur.fd=n; cur.y=n.getFullYear(); cur.m=n.getMonth(); render('day'); }
  } else if(cur.mode==='months'&&cl&&cl.contains('dpMon')){
    var nm=moveMonth(cur.m,e.key);
    if(nm>=0){ e.preventDefault(); setView(cur.y,nm); render('mon'); }
  }
}

/* ---------- turn an <input type="date"> into the styled field ---------- */
function enhance(id){
  var input=document.getElementById(id);
  if(!input||input.getAttribute('data-dp')) return null;
  var cfg=CFG[id]||{clear:true}, proto=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value');
  var wrap=mk('dp'), btn=document.createElement('button'), txt=document.createElement('span');
  btn.type='button'; btn.className='dpField'; btn.setAttribute('aria-haspopup','dialog'); btn.setAttribute('aria-expanded','false');
  txt.className='dpText'; txt.id=id+'Text';
  btn.innerHTML=I_CAL; btn.appendChild(txt); btn.insertAdjacentHTML('beforeend',I_DN);
  var c={input:input,btn:btn,txt:txt,cfg:cfg};
  function refresh(){ var d=parse(proto.get.call(input)); txt.textContent=d?shortText(d):'Select a date'; btn.classList.toggle('empty',!d); }
  input.parentNode.insertBefore(wrap,input); wrap.appendChild(btn); wrap.appendChild(input);
  input.type='hidden'; input.setAttribute('data-dp','1');
  Object.defineProperty(input,'value',{configurable:true,
    get:function(){ return proto.get.call(input); },
    set:function(v){ proto.set.call(input,v); refresh(); }});                // code that sets .value keeps the display in step
  var lab=document.querySelector('label[for="'+id+'"]')||(wrap.parentNode&&wrap.parentNode.querySelector('label'));
  if(lab){
    if(!lab.id) lab.id=id+'Label';
    btn.setAttribute('aria-labelledby',lab.id+' '+txt.id);
    lab.addEventListener('click',function(e){ e.preventDefault(); btn.focus(); });
  } else btn.setAttribute('aria-label','Choose a date');
  btn.addEventListener('click',function(){ if(cur&&cur.input===input) close(true); else open(c); });
  btn.addEventListener('keydown',function(e){ if(e.key==='ArrowDown'&&!(cur&&cur.input===input)){ e.preventDefault(); open(c); } });
  refresh();
  return c;
}
function init(){
  if(typeof document==='undefined'||!document.getElementById) return;
  Object.keys(CFG).forEach(function(id){
    try{ enhance(id); }catch(e){ console.error('Date picker not applied to #'+id,e); }
  });
}
init();
})();
