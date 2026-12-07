/* Civics Coach - audio-only study app for the 2025 USCIS civics test. No dependencies. */
const $ = s => document.querySelector(s);
const Q = window.QUESTIONS, PLAN = window.PLAN;
const byId = Object.fromEntries(Q.map(q => [q.id, q]));
const DYN = {23:'senators',29:'rep',30:'speaker',38:'president',39:'vp',57:'chief',61:'governor',62:'capital'};
const DYN_LABEL = {senators:'Q23 State senators (separate with ;)',rep:'Q29 Your U.S. representative',speaker:'Q30 Speaker of the House',
  president:'Q38 President',vp:'Q39 Vice President',chief:'Q57 Chief Justice',governor:'Q61 Governor of your state',capital:'Q62 State capital'};
// Defaults: VERIFY before the interview. RI senators confirmed by web search Dec 2026; governor changes Jan 2027 (Helena Foulkes elected).
const DEFAULT_DYN = {senators:'Jack Reed; Sheldon Whitehouse',rep:'Gabe Amo; Seth Magaziner',speaker:'Mike Johnson',president:'Donald Trump',
  vp:'JD Vance',chief:'John Roberts',governor:'Dan McKee',capital:'Providence'};
const NEED = {10:2,48:2,65:3,67:2,69:2,81:5,126:3};
const INTERVAL = [0,1,3,7,14]; // days per Leitner box
const DAY = 86400000;

let S = Object.assign({voice:'',rate:0.95,start:new Date().toISOString().slice(0,10),dayOv:0,s65:false,strict:'normal',showText:false,hands:true,dyn:{}},
  JSON.parse(localStorage.getItem('civ_settings')||'{}'));
S.dyn = Object.assign({}, DEFAULT_DYN, S.dyn);
let P = JSON.parse(localStorage.getItem('civ_progress')||'{"q":{},"done":{}}');
const save = () => { if(window.onSave && window.onSave()===true) return; localStorage.setItem('civ_settings',JSON.stringify(S)); localStorage.setItem('civ_progress',JSON.stringify(P)); };

/* ---------- helpers ---------- */
const shuffle = a => { a=[...a]; for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]];} return a; };
const pool = () => Q.filter(q => !S.s65 || q.star).map(q => q.id);
const NUMW='zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand';
const NUMPAREN=new RegExp('\\b(?:(?:'+NUMW+')[\\s-]*)+\\(\\s*(\\d[\\d,]*)\\s*\\)','gi');   // "Six (6)" -> "6"
const clean = s => s.replace(/\[[^\]]*\]/g,'').replace(NUMPAREN,'$1').replace(/[()]/g,'').replace(/\s+/g,' ').trim();
// intro: say the question count once ("Quick practice: 5 questions" + "5 questions" was repeated)
const introTitle = t => String(t||'').replace(/[:,]?\s*\d+\s+(random\s+)?questions?\s*$/i,'').trim();
const countWord = n => n===1 ? '1 question' : n+' questions';
function dayIndex(){
  if (S.dayOv) return S.dayOv;
  const d = Math.floor((Date.now() - new Date(S.start+'T00:00:00').getTime())/DAY)+1;
  return Math.min(30, Math.max(1, d));
}
const prog = id => P.q[id] || (P.q[id] = {box:-1,last:0,ok:0,bad:0});
const isWeak = id => { const p=P.q[id]; return p && (p.box<=0 && p.bad>0 || p.bad>p.ok); };
const isDue = id => { const p=P.q[id]; return p && p.box>=0 && Date.now() >= p.last + INTERVAL[Math.min(p.box,4)]*DAY; };

function todaysNew(){
  const d = PLAN[dayIndex()-1], p = pool();
  let ids = [];
  if (d.new.length) ids = d.new;
  else if (d.type==='review') ids = Q.filter(q=>d.cats.includes(q.cat)).map(q=>q.id);
  else if (d.type==='weak') ids = p.filter(isWeak);
  else ids = p.filter(isWeak);
  ids = ids.filter(id=>p.includes(id));
  if (d.type==='weak' && dayIndex()===28) ids = [...new Set([...ids, ...Q.filter(q=>q.star).map(q=>q.id)])];
  if (!ids.length) ids = shuffle(p).slice(0,8);
  return ids;
}

/* ---------- answers & matching ---------- */
function answersOf(q){
  if (DYN[q.id]) return S.dyn[DYN[q.id]].split(/;|\bor\b/i).map(s=>s.trim()).filter(Boolean);
  return q.a;
}
const UNITS={zero:0,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19};
const TENS={twenty:20,thirty:30,forty:40,fifty:50,sixty:60,seventy:70,eighty:80,ninety:90};
const ORD={first:1,second:2,third:3,fourth:4,fifth:5,sixth:6,seventh:7,eighth:8,ninth:9,tenth:10,eleventh:11,twelfth:12,thirteenth:13,fourteenth:14,fifteenth:15,sixteenth:16,seventeenth:17,eighteenth:18,nineteenth:19,twentieth:20,thirtieth:30};
const STOP=new Set(['the','a','an','of','to','and','is','are','in','on','for','it','that','by','they','their','be','can','s','u','was','were','at','from','as','or','with','who','people','has','have','do','does','we','you','your','i','my','this','its','it\'s']);
const GENERIC=new Set(['freedom','right']);
const THR={lenient:0.5,normal:0.6,strict:0.8};

function rawTokens(s){
  return s.toLowerCase().replace(/u\.s\./g,'us').replace(/[^a-z0-9\s-]/g,' ').replace(/-/g,' ').split(/\s+/).filter(Boolean);
}
// "twenty seven" -> 27, "one hundred" -> 100, "four hundred thirty five" -> 435, "seventeen seventy six" -> 1776
function numberize(ws){
  const isW=x=>(x in UNITS)||(x in TENS)||(x in ORD)||x==='hundred';
  const out=[]; let i=0;
  while(i<ws.length){
    const w=ws[i];
    if(/^\d+(st|nd|rd|th)?$/.test(w)){ out.push(w.replace(/\D+$/,'')); i++; continue; }
    if(!isW(w)){ out.push(w); i++; continue; }
    let cur=0;
    while(i<ws.length){
      const x=ws[i];
      if((x in UNITS)||(x in TENS)||(x in ORD)){
        const v=(x in UNITS)?UNITS[x]:(x in TENS)?TENS[x]:ORD[x];
        if(cur>=11 && cur<=19 && v>=20) cur=cur*100+v;      // year style
        else cur+=v;
        i++;
      } else if(x==='hundred'){ cur=(cur||1)*100; i++; }
      else if(x==='and' && cur>0 && i+1<ws.length && isW(ws[i+1])){ i++; }
      else break;
    }
    out.push(String(cur));
  }
  return out;
}
function norm(s){
  return numberize(rawTokens(s)).map(t=>/^\d+$/.test(t)?t:(t.length>3&&t.endsWith('s')&&!t.endsWith('ss')?t.slice(0,-1):t));
}
function lev(a,b){
  const m=[...Array(a.length+1)].map((_,i)=>[i]); for(let j=1;j<=b.length;j++) m[0][j]=j;
  for(let i=1;i<=a.length;i++) for(let j=1;j<=b.length;j++) m[i][j]=Math.min(m[i-1][j]+1,m[i][j-1]+1,m[i-1][j-1]+(a[i-1]===b[j-1]?0:1));
  return m[a.length][b.length];
}
// light phonetic key so words that sound alike match (Jefferson/Jeffersen, Whitehouse/Whitehouse, Reed/Read)
function phon(w){
  let s=w.replace(/^kn/,'n').replace(/^wr/,'r').replace(/^wh/,'w').replace(/ph/g,'f').replace(/gh/g,'').replace(/ck/g,'k')
    .replace(/sh|ch|tch/g,'#').replace(/th/g,'t').replace(/c(?=[eiy])/g,'s').replace(/c/g,'k').replace(/q/g,'k').replace(/x/g,'ks').replace(/z/g,'s').replace(/v/g,'f');
  s=s.charAt(0)+s.slice(1).replace(/[aeiouyh]/g,'');
  return s.replace(/(.)\1+/g,'$1');
}
function tokHit(c,T,joined){
  if(T.includes(c)) return true;
  if(/\d/.test(c)) return false;
  if(c.length>=5 && joined.includes(c)) return true;           // "white house" vs "whitehouse"
  if(c.length<4) return false;
  const tol=c.length>=8?2:1, pc=phon(c);
  return T.some(x=>{ if(/\d/.test(x)||x.length<4) return false;
    return lev(x,c)<=tol || (pc.length>=3 && phon(x)===pc); });
}
function variants(a, dyn){
  const base = a.replace(/\[[^\]]*\]/g,'');
  const v = new Set([base.replace(/\([^)]*\)/g,' '), base.replace(/[()]/g,' ')]);
  const m = base.match(/^(.*?)\s*\((\d+)\)(.*)$/); if (m) v.add(m[2]+' '+m[3]);
  if (dyn){ const t=a.trim().split(/\s+/); v.add(t[t.length-1]); }   // last name is enough
  return [...v].map(x=>x.trim()).filter(Boolean);
}
function matches(T,joined,variant,thr){
  const vt=norm(variant); let c=vt.filter(t=>!STOP.has(t)); if(!c.length) c=vt;
  const nog=c.filter(t=>!GENERIC.has(t)); if(nog.length) c=nog;
  if(!c.length) return false;
  const hit=c.filter(t=>tokHit(t,T,joined)).length;
  if(c.length===1) return hit===1;
  if(c.length===2) return hit===2 || (thr<=0.5 && hit===1);
  return hit/c.length>=thr;
}
function grade(q, transcript){
  if(!transcript) return false;
  const thr=THR[S.strict]||0.6, ans=answersOf(q), dyn=!!DYN[q.id], need=NEED[q.id]||1;
  const alts=transcript.split('|').map(x=>x.trim()).filter(Boolean);
  for(const t of [...alts, alts.join(' ')]){                       // each recognition guess, then all together
    const T=norm(t), joined=T.join(''); let n=0;
    for(const a of ans) if(variants(a,dyn).some(v=>matches(T,joined,v,thr))) n++;
    if(n>=need) return true;
  }
  return false;
}
function spoken(q){
  const ans = answersOf(q).map(clean);
  if (DYN[q.id]) return 'Your answer is: ' + ans.join(', or ');
  if (NEED[q.id]) return `Any ${NEED[q.id]} of these: ` + ans.slice(0,6).join('; ') + '.';
  if (ans.length>5) return 'For example: ' + ans.slice(0,3).join('; ') + '.';
  return ans.join('; or ') + '.';
}

/* ---------- audio ---------- */
const synth = window.speechSynthesis;
let ctl = {id:0, skip:null, abort:null};
let micError='', micOk=false;

let paused=false, resumers=[], pausedPrev=null;
const gate=()=>paused?new Promise(r=>resumers.push(r)):Promise.resolve();
function speak(text){
  const id0=ctl.id;
  return gate().then(()=>{
    if(id0!==ctl.id) return Promise.reject('stop');
    return new Promise((res,rej)=>{
      const id=ctl.id; synth.cancel();
      const u=new SpeechSynthesisUtterance(text);
      const v=synth.getVoices().find(v=>v.name===S.voice);
      if(v){u.voice=v;u.lang=v.lang;} else u.lang='en-US';
      u.rate=S.rate;
      const end=()=>{ if(id!==ctl.id) return rej('stop'); gate().then(()=> id===ctl.id ? res() : rej('stop')); };
      u.onend=end; u.onerror=end; synth.speak(u);
    });
  });
}
function wait(ms){
  return new Promise((res,rej)=>{
    const id=ctl.id; let left=ms;
    const iv=setInterval(()=>{ if(id!==ctl.id){clearInterval(iv);return rej('stop');} if(!paused) left-=100; if(left<=0){clearInterval(iv);ctl.skip=null;res();} },100);
    ctl.skip=()=>{ clearInterval(iv); ctl.skip=null; id===ctl.id?res():rej('stop'); };
  });
}
function waitNext(){ return new Promise((res,rej)=>{ const id=ctl.id; ctl.skip=()=>{ctl.skip=null; id===ctl.id?res():rej('stop');}; }); }
function stopAll(){ ctl.id++; sessClear(); paused=false; try{synth.resume()}catch(e){} try{synth.cancel()}catch(e){} resumers.splice(0).forEach(f=>f()); setListenUI(false); try{ctl.abort&&ctl.abort()}catch(e){} ctl.abort=null; ctl.skip=null; }

function micHelp(code){
  if(code==='unsupported') return 'This browser has no speech recognition. Open the app in Chrome or Edge.';
  if(['not-allowed','NotAllowedError','service-not-allowed','PermissionDeniedError'].includes(code)) return 'Microphone is blocked. Click the lock icon in the address bar, allow Microphone, reload the page, then tap the mic.';
  if(code==='network') return 'Speech recognition needs an internet connection (the browser sends audio to its speech service). Check your connection, then tap the mic.';
  if(['audio-capture','NotFoundError'].includes(code)) return 'No microphone found. Plug one in or choose it in Windows sound settings, then tap the mic.';
  return 'Microphone problem ('+code+'). Tap the mic to try again.';
}
async function ensureMic(){
  if(!(window.SpeechRecognition||window.webkitSpeechRecognition)){ micError='unsupported'; return micOk=false; }
  try{ const st=await navigator.mediaDevices.getUserMedia({audio:true}); st.getTracks().forEach(t=>t.stop()); micError=''; return micOk=true; }
  catch(e){ micError=e.name||'denied'; return micOk=false; }
}

/* Answer phase: mic button + typed fallback + Repeat + "I don't know". Resolves {text} or {repeat:true}. */
function getAnswer(){
  return new Promise((res,rej)=>{
    const id=ctl.id; let rec=null, finished=false;
    const box=$('#answerBox'), micBtn=$('#bMic'), msg=$('#micMsg');
    const stopRec=()=>{ const r=rec; rec=null; try{r&&r.abort()}catch(e){} micBtn.textContent='🎤 Tap to speak'; };
    const done=v=>{ if(finished) return; finished=true; stopRec(); box.classList.add('hide'); ctl.abort=null; id===ctl.id?res(v):rej('stop'); };
    ctl.abort=()=>{ finished=true; stopRec(); box.classList.add('hide'); };
    const start=()=>{
      const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
      if(!SR){ msg.textContent=micHelp('unsupported'); return; }
      stopRec();
      const r=new SR(); rec=r; r.lang='en-US'; r.interimResults=true; r.maxAlternatives=5; r.continuous=false;
      let gotResult=false;
      r.onstart=()=>{ if(r!==rec) return; micBtn.textContent='🔴 Listening… (tap to stop)'; msg.textContent='Mic opening…'; };
      r.onaudiostart=()=>{ if(r===rec) msg.textContent='Mic is open. Speak your answer now.'; };
      r.onsoundstart=()=>{ if(r===rec) msg.textContent='Sound detected…'; };
      r.onspeechstart=()=>{ if(r===rec) msg.textContent='Hearing you…'; };
      r.onresult=e=>{ if(r!==rec) return; gotResult=true; const last=e.results[e.results.length-1];
        $('#heard').textContent='“'+[...e.results].map(x=>x[0].transcript).join(' ')+'”';
        if(last.isFinal) done({text:[...last].map(a=>a.transcript).join(' | ')}); };
      r.onerror=e=>{ if(r!==rec) return;
        if(e.error==='no-speech') msg.textContent="I didn't hear anything. Tap the mic and try again.";
        else if(e.error!=='aborted'){ micError=e.error; msg.textContent=micHelp(e.error); } };
      r.onend=()=>{ if(r===rec && !finished){ rec=null; micBtn.textContent='🎤 Tap to speak';
        if(!gotResult && !/Microphone|network|blocked|didn't/i.test(msg.textContent)) msg.textContent='The mic closed without hearing speech. Tap 🎤 and try again, or check that Windows is using the right microphone (Settings > Sound > Input).'; } };
      try{ r.start(); }catch(err){ msg.textContent='Could not start the microphone: '+err.message; }
    };
    box.classList.remove('hide'); msg.textContent=''; $('#heard').textContent='';
    micBtn.onclick=async()=>{ if(rec) return stopRec(); if(!micOk) await ensureMic(); if(micOk) start(); else msg.textContent=micHelp(micError||'unsupported'); };
    $('#bSkip').onclick=()=>done({text:''});
    $('#bRepeat').onclick=()=>done({repeat:true});
    if(micOk) start(); else msg.textContent=micHelp(micError||'unsupported');
  });
}

/* ---------- UI ---------- */
function ui(icon,status,txt='',heard='',count=''){ $('#session').dataset.mode=icon; $('#icon').textContent=icon; $('#status').textContent=status;
  $('#qtext').textContent = S.showText ? txt : ''; $('#heard').textContent = heard; $('#count').textContent = count; }
function show(which){ ['home','session','results'].forEach(x=>$('#'+x).classList.toggle('hide',x!==which)); }
function commit(id, ok){ const p=prog(id); p.last=Date.now(); if(ok){p.ok++; p.box=Math.min(4,p.box+1);} else {p.bad++; p.box=0;} save(); }

/* ---------- session persistence (survives a browser refresh) ---------- */
const SESS_KEY='civ_session';
function sessSave(o){ try{ o.ts=Date.now(); localStorage.setItem(SESS_KEY,JSON.stringify(o)); }catch(e){} }
function sessClear(){ try{ localStorage.removeItem(SESS_KEY); }catch(e){} }
function sessLoad(){ try{ const o=JSON.parse(localStorage.getItem(SESS_KEY)||'null'); if(!o||Date.now()-o.ts>12*3600e3) return null; return o; }catch(e){ return null; } }
function takeResume(kind){ const r=window.__resume; window.__resume=null; return r&&r.kind===kind?r:null; }
const slim=rs=>rs.map(r=>({id:r.q.id,ok:r.ok,heard:r.heard}));
const unslim=rs=>rs.map(r=>({q:byId[r.id],ok:r.ok,heard:r.heard}));

/* ---------- sessions ---------- */
function onRepeat(fn){ $('#bRepeat').onclick=()=>{ if(paused) togglePause(); fn(); synth.cancel(); ctl.skip&&ctl.skip(); }; }

async function askQuestion(q,cnt,prefix){ window.curQ=q;
  for(;;){
    let rep=false; $('#answerBox').classList.add('hide'); $('#bFlip').classList.add('hide');
    onRepeat(()=>{rep=true;});
    ui('🔊','Listen to the question',q.q,'',cnt);
    await speak(prefix+q.q);                 // question is spoken ONCE; use Repeat to hear it again
    if(rep) continue;
    ui('🎤','Your turn: answer out loud',q.q,'',cnt);
    const a=await getAnswer();               // mic or typed
    if(a.repeat) continue;
    return a;
  }
}
/* Listen mode: always show the question, and list every accepted answer while it is read */
function showQA(q,withAnswers){
  $('#qtext').textContent=`${q.id}. ${q.q}`;
  const res=$('#res');
  if(!withAnswers){ res.className='result'; res.innerHTML=''; return; }
  const list=answersOf(q).map(clean).filter(Boolean);
  const need=NEED[q.id]?`<div class="mut" style="margin-bottom:8px">Give any ${NEED[q.id]} of these:</div>`:'';
  res.className='result on';
  res.innerHTML=`<b>💡 ${list.length>1?'Accepted answers':'Answer'}</b>${need}<div class="chips">${list.map(x=>`<span>${x}</span>`).join('')}</div>`;
}
async function runListen(ids,title){
  window.stepRes=[]; const R=takeResume('listen');
  show('session'); ++ctl.id; $('#answerBox').classList.add('hide'); $('#bFlip').classList.add('hide'); setListenUI(true);
  try{
    if(!R) await speak(`${introTitle(title)}. ${countWord(ids.length)}. I will read each question once, then the answer.`);
    for(let i=R?R.i:0;i<ids.length;i++){
      sessSave({kind:'listen',ids,i,title,quick:!!window.quickSet});
      const q=byId[ids[i]]; const cnt=`${i+1} / ${ids.length}  (#${q.id})`; let rep;
      do{ rep=false; onRepeat(()=>{rep=true;});
        ui('🔊','Question',q.q,'',cnt); showQA(q,false); await speak(`Question ${q.id}. ${q.q}`); if(rep) continue;
        await wait(1500); if(rep) continue;
        ui('💡','Answer',q.q,'',cnt); showQA(q,true); await speak('Answer: '+spoken(q)); if(rep) continue;
        if(S.hands) await wait(1200); else { ui('⏸','Tap Next to continue',q.q,'',cnt); showQA(q,true); await waitNext(); }
      }while(rep);
    }
    sessClear(); await speak('Listening session complete. Now drill by speaking your answers.');
    setListenUI(false); ui('✅','Listening complete'); finish();
  }catch(e){ if(e!=='stop') console.error(e); }
}
async function runDrill(ids,title,markDay){
  const R=takeResume('drill'); show('session'); ++ctl.id; const results=R?unslim(R.results):[]; window.stepRes=results.map(r=>r.ok);
  try{
    await ensureMic();
    if(!micOk){ ui('⚠️','Microphone not available',''); await speak('I cannot use the microphone. Please check the microphone settings, then tap the mic button.'); }
    if(!R) await speak(`${introTitle(title)}. ${countWord(ids.length)}. After each question, answer out loud.`);
    for(let i=results.length;i<ids.length;i++){
      sessSave({kind:'drill',ids,i,title,markDay,results:slim(results),quick:!!window.quickSet});
      const q=byId[ids[i]]; const cnt=`${i+1} / ${ids.length}  (#${q.id})`;
      const a=await askQuestion(q,cnt,`Question ${q.id}. `);
      const heard=a.text?a.text.split('|')[0].trim():''; const cur={ok:grade(q,a.text)};
      const showFb=()=>ui(cur.ok?'✅':'❌',cur.ok?'Correct!':'Not quite',q.q,heard?`You said: “${heard}”`:'(no answer)',cnt);
      showFb(); $('#bFlip').classList.remove('hide'); $('#bFlip').onclick=()=>{cur.ok=!cur.ok; showFb();};
      onRepeat(()=>{});
      await speak(cur.ok?'Correct.':'The answer is. '+spoken(q));
      if(S.hands) await wait(cur.ok?2500:3500); else { $('#status').textContent='Tap Next to continue'; await waitNext(); }
      $('#bFlip').classList.add('hide');
      commit(q.id,cur.ok); results.push({q,ok:cur.ok,heard:heard||'(no answer)'});
    }
    sessClear(); if(markDay){ P.done[dayIndex()]=true; save(); }
    const n=results.filter(r=>r.ok).length;
    await speak(`Session complete. You answered ${n} of ${results.length} correctly.`);
    showResults(results,false); finish();
  }catch(e){ if(e!=='stop') console.error(e); }
}
async function runMock(){
  const R=takeResume('mock');
  const need=S.s65?6:12, total=S.s65?10:20, maxWrong=total-need+1;
  const ids=R?R.ids:shuffle(pool()).slice(0,total); show('session'); ++ctl.id; const results=R?unslim(R.results):[]; window.stepRes=results.map(r=>r.ok); let ok=results.filter(r=>r.ok).length,bad=results.length-ok;
  try{
    await ensureMic();
    if(!micOk){ ui('⚠️','Microphone not available',''); await speak('I cannot use the microphone. Please check the microphone settings, then tap the mic button.'); }
    if(!R) await speak(`Good morning. This is your civics test. I will ask you up to ${total} questions. You need ${need} correct answers to pass. Please answer each question out loud. Let's begin.`);
    for(let i=results.length;i<ids.length;i++){
      sessSave({kind:'mock',ids,i,results:slim(results)});
      const q=byId[ids[i]]; const a=await askQuestion(q,`Question ${i+1}`,`Question ${i+1}. `);
      const good=grade(q,a.text); good?ok++:bad++; window.stepRes[i]=good;
      results.push({q,ok:good,heard:a.text?a.text.split('|')[0].trim():'(no answer)'});
      ui('…','Thank you.','','',`Question ${i+1}`); await speak('Thank you.'); await wait(500);
      if(ok>=need||bad>=maxWrong) break;
    }
    sessClear(); const pass=ok>=need;
    await speak(pass?`Congratulations. You answered ${ok} questions correctly. You passed the civics test.`:`You answered ${ok} correctly. Unfortunately you did not reach ${need}. Let's review.`);
    results.forEach(r=>commit(r.q.id,r.ok)); if(dayIndex()>=27){ P.done[dayIndex()]=true; save(); }
    showResults(results,true,need); finish();
  }catch(e){ if(e!=='stop') console.error(e); }
}
function showResults(results, mock, need){
  const el=$('#results'); show('results');
  const render=()=>{ sessSave({kind:'results',results:slim(results),mock:!!mock,need:need||0,quick:!!window.quickSet}); const n=results.filter(r=>r.ok).length;
    el.innerHTML = `<h3>${mock? (n>=need?'PASS ✅':'Not yet ❌')+` - ${n} correct (need ${need})` : `Result: ${n} / ${results.length} correct`}</h3>
    <table><tr><th>#</th><th>Question</th><th>You said</th><th>Answer</th><th></th></tr>`+
    results.map((r,i)=>`<tr><td>${r.q.id}</td><td>${r.q.q}</td><td>${r.heard||'-'}</td><td>${clean(answersOf(r.q).slice(0,3).join(' / '))}</td>
    <td><button data-i="${i}">${r.ok?'✓':'✗'}</button></td></tr>`).join('')+`</table>
    <p class="mut">Tap ✓/✗ if the app graded you wrongly (it fixes your progress too).</p><button class="pri" id="bHome">Back</button>`;
    el.querySelectorAll('button[data-i]').forEach(b=>b.onclick=()=>{ const r=results[b.dataset.i]; const p=prog(r.q.id);
      if(r.ok){p.ok--;p.bad++;p.box=0;} else {p.bad--;p.ok++;p.box=Math.max(p.box,1);} r.ok=!r.ok; save(); render(); });
    $('#bHome').onclick=()=>{sessClear();show('home');refresh();};
  }; render();
}
function finish(){ setTimeout(()=>{ if($('#session').classList.contains('hide')===false) { /* stay on last screen */ } },0); $('#bStop').textContent='⌂ Home'; }

/* ---------- queue builders & wiring ---------- */
function startNum(){ const n=parseInt(prompt('Question number (1-128)?'),10); if(byId[n]) runDrill([n],`Question ${n}`,false); }
const dueList = () => pool().filter(isDue);
$('#bListen').onclick=()=>{ stopAll(); runListen(todaysNew(),`Day ${dayIndex()}: ${PLAN[dayIndex()-1].title}`); };
$('#bDrill').onclick=()=>{ stopAll(); const nw=todaysNew(); const due=dueList().filter(i=>!nw.includes(i)).slice(0,12);
  runDrill([...shuffle(nw),...shuffle(due)],`Day ${dayIndex()} drill`,true); };
$('#bDue').onclick=()=>{ stopAll();
  const tried=pool().filter(id=>P.q[id]&&P.q[id].box>=0);            // every question you have answered at least once
  if(!tried.length){ alert('Nothing to review yet. Do a drill first.'); return; }
  const due=tried.filter(isDue), rest=tried.filter(id=>!isDue(id)); // due ones first, mastered ones are never removed
  runDrill([...shuffle(due),...shuffle(rest)].slice(0,20),'Review',false); };
$('#bWeak').onclick=()=>{ stopAll(); const w=pool().filter(isWeak); w.length? runDrill(shuffle(w).slice(0,20),'Weak spots',false) : alert('No weak spots yet. Do a drill first.'); };
$('#bMock').onclick=()=>{ stopAll(); runMock(); };
$('#bStar').onclick=()=>{ stopAll(); runDrill(shuffle(Q.filter(q=>q.star).map(q=>q.id)),'The 20 starred questions',false); };
$('#bAll').onclick=()=>{ stopAll(); runDrill(shuffle(pool()).slice(0,20),'Random practice',false); };
$('#bNum').onclick=()=>{ stopAll(); startNum(); };
$('#bStop').onclick=()=>{ stopAll(); $('#bStop').textContent='← Exit'; show('home'); refresh(); };
$('#bNext').onclick=()=>{ ctl.skip&&ctl.skip(); };

function refresh(){
  const d=dayIndex(), p=PLAN[d-1];
  $('#dayLabel').textContent=`Day ${d} of 30`;
  $('#todayInfo').innerHTML=`<b>Day ${d} of 30:</b> ${p.title}. ${p.new.length?`New questions: ${p.new.map(n=>'#'+n).join(', ')}.`:''} Due for review: <b>${dueList().length}</b>. ${S.s65?'<span class="pill-65">65/20 mode</span>':''}`;
  const ids=pool(), mast=ids.filter(i=>P.q[i]&&P.q[i].box>=3).length;
  $('#masteryBar').style.width=(100*mast/ids.length)+'%'; $('#masteryTxt').textContent=`Mastered ${mast} / ${ids.length} questions (answered correctly 3+ times in a row)`;
  $('#planTbl').innerHTML=PLAN.map(x=>{const ic={learn:'📘',review:'🔁',weak:'⚠️',mock:'🎤',final:'🏁'}[x.type]||'📘';
    const t=x.new.length?'#'+x.new[0]+'–#'+x.new[x.new.length-1]:x.type==='review'?'Category review':x.type==='weak'?'Missed questions':x.type==='mock'?'Mock interview':'Final polish';
    return `<div class="day ${x.day===d?'today':''} ${P.done[x.day]?'done':''}" title="${x.title}"><b>DAY ${x.day}</b><i>${ic}</i><small>${t}</small></div>`;}).join('');
}
function initSettings(){
  const fill=()=>{ const sel=$('#voice'); sel.innerHTML=''; synth.getVoices().filter(v=>v.lang.startsWith('en')).forEach(v=>{ const o=new Option(`${v.name} (${v.lang})`,v.name); sel.add(o); }); sel.value=S.voice||sel.options[0]?.value||''; if(!S.voice&&sel.value){S.voice=sel.value;} };
  fill(); synth.onvoiceschanged=fill;
  $('#voice').onchange=e=>{S.voice=e.target.value;save();}; $('#rate').value=S.rate; $('#rate').oninput=e=>{S.rate=+e.target.value;save();};
  $('#strict').value=S.strict||'normal'; $('#strict').onchange=e=>{S.strict=e.target.value;save();};
  $('#start').value=S.start; $('#start').onchange=e=>{S.start=e.target.value;save();refresh();};
  const ov=$('#dayOv'); ov.add(new Option('Auto (by date)',0)); for(let i=1;i<=30;i++) ov.add(new Option('Day '+i,i)); ov.value=S.dayOv; ov.onchange=e=>{S.dayOv=+e.target.value;save();refresh();};
  [['s65','s65'],['showText','showText'],['hands','hands']].forEach(([id,k])=>{ const el=$('#'+id); el.checked=S[k]; el.onchange=()=>{S[k]=el.checked;save();refresh();}; });
  $('#dynFields').innerHTML=Object.entries(DYN_LABEL).map(([k,l])=>`<div><label>${l}</label><input data-k="${k}" value="${S.dyn[k]}"></div>`).join('');
  document.querySelectorAll('#dynFields input').forEach(i=>i.onchange=()=>{S.dyn[i.dataset.k]=i.value;save();});
  $('#reset').onclick=()=>{ if(confirm('Erase all progress?')){P={q:{},done:{}};save();refresh();} };
}
initSettings(); refresh(); save();

/* ---------- microphone test ---------- */
async function micTest(){
  const out=$('#diag'); const log=t=>{ out.innerHTML+=t+'<br>'; }; out.innerHTML='';
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  log('Browser: '+navigator.userAgent.replace(/\).*/,')').slice(0,90));
  log('Page: '+location.origin+(location.protocol==='http:'&&location.hostname!=='localhost'?' ⚠️ must be localhost or https':' ✅'));
  log('Online: '+(navigator.onLine?'yes ✅':'NO ❌ (speech recognition needs internet)'));
  log('Speech recognition: '+(SR?'supported ✅':'NOT supported ❌ open in Chrome or Edge'));
  try{ const st=await navigator.permissions.query({name:'microphone'}); log('Mic permission: '+st.state+(st.state==='denied'?' ❌ click the lock icon in the address bar, allow Microphone, reload':' ✅')); }catch(e){ log('Mic permission: unknown'); }
  try{ const devs=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='audioinput'); log('Microphones found: '+devs.length+(devs.length?' ('+(devs[0].label||'name hidden until allowed')+')':' ❌'));
       const st=await navigator.mediaDevices.getUserMedia({audio:true});
       const ac=new (window.AudioContext||window.webkitAudioContext)(); const src=ac.createMediaStreamSource(st); const an=ac.createAnalyser(); src.connect(an);
       const buf=new Uint8Array(an.fftSize); let peak=0; log('Say something for 3 seconds…');
       await new Promise(r=>{ const t0=Date.now(); const iv=setInterval(()=>{ an.getByteTimeDomainData(buf); buf.forEach(v=>peak=Math.max(peak,Math.abs(v-128))); if(Date.now()-t0>3000){clearInterval(iv);r();} },50); });
       st.getTracks().forEach(t=>t.stop()); ac.close();
       log('Mic volume peak: '+peak+(peak<4?' ❌ almost silent: wrong input device or muted in Windows':' ✅ the mic picks up sound'));
  }catch(e){ log('Mic access: ❌ '+(e.name||e)); return; }
  if(!SR) return;
  const r=new SR(); r.lang='en-US'; r.interimResults=true;
  r.onaudiostart=()=>log('Recognition: mic open'); r.onspeechstart=()=>log('Recognition: speech detected');
  r.onresult=e=>log('Heard: “'+[...e.results].map(x=>x[0].transcript).join(' ')+'” ✅');
  r.onerror=e=>log('Recognition error: ❌ '+e.error+(e.error==='network'?' (the browser cannot reach its speech service: check internet/VPN/firewall; Brave and some Chromium builds do not support it)':''));
  r.onend=()=>log('Recognition ended.'); log('Now say: "the Constitution"'); try{r.start();}catch(e){log('Start failed: '+e.message);}
}
$('#bTestMic').onclick=micTest;


/* ---------- phone helpers ---------- */
(function(){
  const _show=show;
  show=function(w){ _show(w); window.scrollTo({top:0,behavior:'smooth'}); };
  // keep the answer box visible above the on-screen keyboard
  const t=$('#typed'); if(t) t.addEventListener('focus',()=>setTimeout(()=>t.scrollIntoView({block:'center',behavior:'smooth'}),300));
  if(window.visualViewport) visualViewport.addEventListener('resize',()=>{ if(document.activeElement===t) t.scrollIntoView({block:'center'}); });
  // keep the screen awake during a session (where supported)
  let lock=null;
  async function wake(){ try{ if('wakeLock' in navigator && !lock){ lock=await navigator.wakeLock.request('screen'); lock.addEventListener('release',()=>lock=null); } }catch(e){} }
  ['bListen','bDrill','bMock','bDue','bWeak','bStar','bAll','bNum'].forEach(id=>{ const b=$('#'+id); b&&b.addEventListener('click',wake); });
  document.addEventListener('visibilitychange',()=>{ if(document.visibilityState==='visible' && !$('#session').classList.contains('hide')) wake(); });
})();

/* dynamic copyright year */
(function(){ const y=document.getElementById('copyYear'); if(y) y.textContent=new Date().getFullYear(); })();


/* ---------- dashboard stats (ring + KPI cards) ---------- */
(function(){
  const _refresh=refresh;
  refresh=function(){
    _refresh();
    try{
      const ids=pool(), mast=ids.filter(i=>P.q[i]&&P.q[i].box>=3).length, pct=Math.round(100*mast/ids.length);
      let ok=0,bad=0; Object.values(P.q).forEach(p=>{ok+=p.ok||0;bad+=p.bad||0;});
      const arc=$('#ringArc'); if(arc) arc.style.strokeDashoffset=402*(1-pct/100); $('#ringPct').textContent=pct+'%';
      $('#stDay').textContent=dayIndex(); $('#stMastered').textContent=mast; $('#stDue').textContent=dueList().length;
      $('#stAcc').textContent=(ok+bad)?Math.round(100*ok/(ok+bad))+'%':'\u2013';
    }catch(e){ console.error(e); }
  };
  refresh();
})();


/* ================= concept UI wiring ================= */
(function(){
  const dkey=()=>new Date().toLocaleDateString('en-CA');
  // streak: count consecutive study days
  const _commit=commit;
  commit=function(id,ok){ _commit(id,ok); P.act=P.act||{}; P.act[dkey()]=1; save(); };
  function streak(){ const a=P.act||{}; let n=0; const d=new Date(); if(!a[d.toLocaleDateString('en-CA')]) d.setDate(d.getDate()-1);
    while(a[d.toLocaleDateString('en-CA')]){ n++; d.setDate(d.getDate()-1); } return n; }
  // refresh: rebuild plan squares + streak
  const _refresh=refresh;
  refresh=function(){
    _refresh();
    try{
      const d=dayIndex();
      $('#planTbl').innerHTML=PLAN.map(x=>`<div class="d ${x.day===d?'now':''} ${x.type==='mock'?'mock':''} ${x.type==='final'?'fin':''} ${P.done[x.day]?'done':''}" title="Day ${x.day}: ${x.title}">${x.type==='final'?'🏁':x.day}</div>`).join('');
      const n=streak(); $('#streak').textContent=n?`🔥 ${n}-day streak`:'🔥 Start a streak';
    }catch(e){ console.error(e); }
  };
  refresh();

  // session: progress steps + result card
  const _ui=ui;
  ui=function(icon,status,txt,heard,count){
    _ui.apply(this,arguments);
    try{
      let m=/(\d+)\s*\/\s*(\d+)/.exec(count||''), cur=0, tot=0;
      if(m){cur=+m[1];tot=+m[2];} else if((m=/Question (\d+)/.exec(count||''))){cur=+m[1];tot=S.s65?10:20;}
      if((icon==='✅'||icon==='❌')&&/^(Correct|Not quite|Marked)/.test(status||'')&&cur) (window.stepRes=window.stepRes||[])[cur-1]=(icon==='✅');
      const answered=(icon==='✅'||icon==='❌'||icon==='💡'||/Tap Next|^Thank you/.test(status||''));   // this question is finished
      if(tot && tot<=40){ $('#steps').innerHTML=Array.from({length:tot},(_,i)=>`<i class="${(i<cur-1||(i===cur-1&&answered))?((window.stepRes||[])[i]===false?'x':'f'):i===cur-1?'c':''}"></i>`).join(''); }
      else if(/complete/i.test(status||'')){ $('#steps').querySelectorAll('i').forEach(x=>x.className='f'); }   // whole session done: every segment green
      const res=$('#res');
      if((icon==='✅'||icon==='❌') && /^(Correct|Not quite|Marked)/.test(status||'') && window.curQ){
        const q=window.curQ, ok=icon==='✅';
        const said=(heard||'').replace(/^You said: [“"]?/,'').replace(/[”"]$/,'');
        const T=norm(said), joined=T.join(''), thr=THR[S.strict]||0.6, dyn=!!DYN[q.id];
        const list=answersOf(q).slice(0,8).map(a=>({t:clean(a),hit:said&&variants(a,dyn).some(v=>matches(T,joined,v,thr))}));
        res.className='result on'+(ok?'':' no');
        res.innerHTML=`<b>${ok?'✓ Correct':'✗ Not quite'}</b><div class="chips">${list.map(x=>`<span class="${x.hit?'hit':''}">${x.t}</span>`).join('')}</div>`;
      } else res.className='result';
    }catch(e){ console.error(e); }
  };

  // mic button + waves react to listening state; bubble highlights when text arrives
  const bm=$('#bMic'), sess=$('#session'), heard=$('#heard');
  new MutationObserver(()=>{ const live=/Listening/.test(bm.textContent); bm.classList.toggle('live',live); sess.classList.toggle('live-on',live); })
    .observe(bm,{childList:true,characterData:true,subtree:true});
  new MutationObserver(()=>heard.classList.toggle('on',heard.textContent.trim().length>0))
    .observe(heard,{childList:true,characterData:true,subtree:true});

  // theme toggle: auto -> light -> dark
  const tb=$('#themeBtn'); let t=localStorage.getItem('civ_theme')||'';
  const apply=()=>{ if(t) document.documentElement.dataset.theme=t; else delete document.documentElement.dataset.theme; tb.textContent=t==='dark'?'🌙':t==='light'?'☀️':'🌓'; };
  tb.onclick=()=>{ t=t===''?'light':t==='light'?'dark':''; localStorage.setItem('civ_theme',t); apply(); };
  apply();
})();


/* ---------- quick practice: N random questions, listen or drill ---------- */
(function(){
  const KEY='civ_quickids';
  const pick=()=>{ const n=+$('#qCount').value||5, p=pool();
    let ids=[]; try{ ids=JSON.parse(localStorage.getItem(KEY)||'[]'); }catch(e){}
    if(!(ids.length===n && ids.every(i=>p.includes(i)))){ ids=shuffle(p).slice(0,n); localStorage.setItem(KEY,JSON.stringify(ids)); }
    return ids; };
  const newSet=()=>{ localStorage.removeItem(KEY); const n=pick().length; const m=$('#qSetInfo'); if(m) m.textContent=`New set ready: ${n} questions`; };
  $('#qCount').value=localStorage.getItem('civ_qcount')||'5';
  $('#qCount').onchange=e=>localStorage.setItem('civ_qcount',e.target.value);
  const launch=set=>{ stopAll(); window.quickSet=set; localStorage.setItem('civ_lastquick',JSON.stringify(set)); syncRestart();
    const title='Quick practice';
    set.mode==='listen' ? runListen(set.ids,title) : runDrill(set.ids,title,false); };
  window.launchQuick=launch;
  window.restartQuick=()=>{ const set=window.quickSet||JSON.parse(localStorage.getItem('civ_lastquick')||'null'); if(set&&set.ids&&set.ids.length) launch({ids:[...set.ids],mode:set.mode}); };
  $('#bQuickListen').onclick=()=>launch({ids:pick(),mode:'listen'});
  $('#bQuickDrill').onclick=()=>launch({ids:pick(),mode:'drill'});
  $('#bQuickNew').onclick=newSet;
  $('#qCount').addEventListener('change',()=>{ const m=$('#qSetInfo'); if(m) m.textContent=''; });
  ['bQuickListen','bQuickDrill'].forEach(id=>{ const b=$('#'+id); b.addEventListener('click',()=>{ try{ if('wakeLock' in navigator) navigator.wakeLock.request('screen').catch(()=>{}); }catch(e){} }); });
})();


/* ---------- Quick practice: start over with the same questions ---------- */
function syncRestart(){
  const has=!!(window.quickSet||localStorage.getItem('civ_lastquick'));
  const b=$('#bQuickAgain'); if(b){ b.classList.toggle('hide',!has);
    const set=window.quickSet||JSON.parse(localStorage.getItem('civ_lastquick')||'null'); if(set) b.textContent=`↻ Same ${set.ids.length} again (${set.mode==='listen'?'listen':'drill'})`; }
}
(function(){
  $('#bQuickAgain').onclick=()=>window.restartQuick();
  $('#bRestart').onclick=()=>window.restartQuick();
  // any other way of starting a session ends the "quick set" so Start over only shows for Quick practice
  ['bListen','bDrill','bDue','bWeak','bMock','bStar','bAll','bNum'].forEach(id=>{ const el=$('#'+id); el&&el.addEventListener('click',()=>{ window.quickSet=null; $('#bRestart').classList.add('hide'); },true); });
  // show Start over on the listen-complete screen
  const _finish=finish;
  finish=function(){ _finish(); if(window.quickSet) $('#bRestart').classList.remove('hide'); };
  // show Start over on the drill results card (re-added if the card is re-rendered)
  const res=$('#results');
  new MutationObserver(()=>{ if(window.quickSet && !res.classList.contains('hide') && !res.querySelector('.restart')){
      const b=document.createElement('button'); b.className='btn b-gold restart'; b.textContent='↻ Start over (same questions)'; b.onclick=()=>window.restartQuick();
      const home=res.querySelector('#bHome'); home ? home.parentNode.insertBefore(b,home) : res.appendChild(b); } })
    .observe(res,{childList:true,subtree:true});
  // restart button hidden whenever a new session starts
  const _show=show; show=function(w){ _show(w); if(w==='session') $('#bRestart').classList.add('hide'); if(w==='home') syncRestart(); };
  syncRestart();
})();


/* ---------- Listen mode: Pause / Play instead of Next ---------- */
function setListenUI(on){
  const p=$('#bPause'), n=$('#bNext'); if(!p||!n) return;
  p.classList.toggle('hide',!on); p.textContent='⏸ Pause';
  n.classList.toggle('hide', on && S.hands);   // Next only needed when hands-free is off
}
function togglePause(){
  const b=$('#bPause'), st=$('#status'), ses=$('#session');
  paused=!paused;
  if(paused){
    try{synth.pause()}catch(e){}
    pausedPrev={mode:ses.dataset.mode,status:st.textContent};
    b.textContent='▶ Play'; ses.dataset.mode='⏸'; st.textContent='Paused. Tap Play to continue';
  } else {
    try{synth.resume()}catch(e){}
    b.textContent='⏸ Pause';
    if(pausedPrev){ ses.dataset.mode=pausedPrev.mode; st.textContent=pausedPrev.status; }
    resumers.splice(0).forEach(f=>f());
  }
}
$('#bPause').onclick=togglePause;
document.addEventListener('keydown',e=>{ if(e.code==='Space' && !$('#bPause').classList.contains('hide') && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)){ e.preventDefault(); togglePause(); } });


/* ---------- restore after a browser refresh ---------- */
(function(){
  const RS=sessLoad(); if(!RS) return;
  if(RS.kind==='results'){
    if(RS.quick) window.quickSet=JSON.parse(localStorage.getItem('civ_lastquick')||'null');
    showResults(unslim(RS.results),RS.mock,RS.need); return;
  }
  if(!['listen','drill','mock'].includes(RS.kind)||!RS.ids) return;
  const total=RS.ids.length, label={listen:'Listening',drill:'Drill',mock:'Mock interview'}[RS.kind];
  show('session'); $('#session').classList.add('restored');
  ui('⏸','Session restored','','',`${RS.i+1} / ${total}`);
  $('#qtext').textContent=`${label}: question ${RS.i+1} of ${total}. Your progress was saved.`;
  $('#bResume').classList.remove('hide'); $('#answerBox').classList.add('hide');
  $('#bResume').onclick=()=>{
    $('#session').classList.remove('restored'); $('#bResume').classList.add('hide');
    window.__resume=RS; if(RS.quick) window.quickSet=JSON.parse(localStorage.getItem('civ_lastquick')||'null');
    if(RS.kind==='listen') runListen(RS.ids,RS.title); else if(RS.kind==='drill') runDrill(RS.ids,RS.title,RS.markDay); else runMock();
  };
})();


/* ---------- breadcrumb: Home > <mode> [> Results] ---------- */
(function(){
  const crumbs=$('#crumbs'), mid=$('#crumbMid'), end=$('#crumbEnd'), sep2=$('#crumbSep2'), label=$('#crumbLabel');
  const LABELS={bListen:"Today's Listen",bDrill:"Today's Drill",bDue:'Review Due',bWeak:'Weak Spots',bMock:'Mock Interview',bStar:'The 20 Starred',
    bAll:'Random 20',bNum:'Question Practice',bQuickListen:'Quick Practice',bQuickDrill:'Quick Practice',bQuickAgain:'Quick Practice',bRestart:'Quick Practice'};
  Object.keys(LABELS).forEach(id=>{ const el=$('#'+id); el&&el.addEventListener('click',()=>{ label.textContent=LABELS[id]; },true); });
  function sync(w){
    const on=(w==='session'||w==='results'), res=(w==='results');
    crumbs.classList.toggle('hide',!on);
    mid.classList.toggle('cur',!res); mid.classList.toggle('past',res);
    if(res) mid.removeAttribute('aria-current'); else mid.setAttribute('aria-current','page');
    end.classList.toggle('hide',!res); sep2.classList.toggle('hide',!res);
    if(res) end.setAttribute('aria-current','page'); else end.removeAttribute('aria-current');
  }
  const _show=show; show=function(w){ _show(w); sync(w); };
  $('#crumbHome').onclick=e=>{ e.preventDefault(); $('#bStop').click(); };   // same as Exit: stop audio, forget the session, go home
  // restored after a refresh: pick the right label
  const RS=sessLoad();
  if(RS){ label.textContent = RS.quick?'Quick Practice' : RS.kind==='mock'||(RS.kind==='results'&&RS.mock)?'Mock Interview' : RS.kind==='listen'?'Listen' : RS.kind==='drill'?'Drill' : 'Practice'; }
  sync(!$('#results').classList.contains('hide')?'results':!$('#session').classList.contains('hide')?'session':'home');

  // when any session finishes, no segment may stay yellow
  const _finish=finish; finish=function(){ _finish(); $('#steps').querySelectorAll('i.c').forEach(x=>x.className=(window.stepRes&&window.stepRes[[...x.parentNode.children].indexOf(x)]===false)?'x':'f'); };
})();


/* ---------- Quick practice: switch between Listen and Drill on the SAME questions ---------- */
(function(){
  const b=$('#bSwitch');
  const other=()=>{ const q=window.quickSet; return q&&q.mode==='listen'?'drill':'listen'; };
  const label=()=> other()==='drill' ? '🎤 Drill these same questions' : '🎧 Listen to these same questions';
  const go=()=>{ const q=window.quickSet; if(q) window.launchQuick({ids:[...q.ids],mode:other()}); };
  b.onclick=go;
  const _finish=finish;
  finish=function(){ _finish(); if(window.quickSet){ b.textContent=label(); b.classList.remove('hide'); } };
  const _show=show; show=function(w){ _show(w); if(w==='session') b.classList.add('hide'); };
  const res=$('#results');
  new MutationObserver(()=>{ if(window.quickSet && !res.classList.contains('hide') && !res.querySelector('.switch')){
      const x=document.createElement('button'); x.className='btn b-red switch'; x.textContent=label(); x.onclick=go;
      const home=res.querySelector('#bHome'); home ? home.parentNode.insertBefore(x,home) : res.appendChild(x); } })
    .observe(res,{childList:true,subtree:true});
  ['bListen','bDrill','bDue','bWeak','bMock','bStar','bAll','bNum'].forEach(id=>{ const el=$('#'+id); el&&el.addEventListener('click',()=>b.classList.add('hide'),true); });
})();


/* ---------- clean slate when a new session starts (no leftover question from the previous mode) ---------- */
function resetSessionView(){
  window.curQ=null; window.stepRes=[];
  ['#qtext','#heard','#micMsg','#count'].forEach(id=>{ const el=$(id); if(el) el.textContent=''; });
  const res=$('#res'); if(res){ res.className='result'; res.innerHTML=''; }
  const hd=$('#heard'); if(hd) hd.classList.remove('on');
  $('#steps').innerHTML='';
  $('#answerBox').classList.add('hide');
  ['bFlip','bResume','bSwitch','bRestart'].forEach(id=>{ const b=$('#'+id); b&&b.classList.add('hide'); });
  $('#bNext').classList.remove('hide'); $('#bRepeat').classList.remove('hide');
  $('#session').classList.remove('restored','live-on');
  ui('🔊','Getting ready…','','','');
}
(function(){
  const _show=show;
  show=function(w){
    const wasSession=!$('#session').classList.contains('hide');
    if(w==='session' && !wasSession) resetSessionView();      // coming from home or results
    _show(w);
  };
  // switching mode while a session screen is already open (e.g. Listen -> Drill via the switch button)
  ['bSwitch','bRestart','bQuickAgain','bResume'].forEach(id=>{ const b=$('#'+id); b&&b.addEventListener('click',()=>resetSessionView(),true); });
  const _stop=stopAll; stopAll=function(){ _stop(); if(!$('#session').classList.contains('hide')) resetSessionView(); };
})();
