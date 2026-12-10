/* Civics Coach - privacy & cookie consent gate.
   Runs BEFORE the app: data.js, app.js and auth.js are only loaded after the visitor accepts.
   Only the consent record itself is written before acceptance. */
(function(){
'use strict';
var POLICY=1, KEY='civ_consent', SV='20261209n';
var CONTACT_EMAIL='';                                   // optional: put a public contact email here to show it in the notice
var UPDATED='December 9, 2026';
var booted=false;
var $=function(s){ return document.querySelector(s); };

function getConsent(){ try{ var o=JSON.parse(localStorage.getItem(KEY)||'null'); return (o&&o.accepted===true&&o.v===POLICY)?o:null; }catch(e){ return null; } }
function setConsent(){ try{ localStorage.setItem(KEY,JSON.stringify({accepted:true,v:POLICY,ts:Date.now()})); return true; }catch(e){ return false; } }

function loadApp(){
  if(booted) return; booted=true;
  document.body.classList.remove('gated');
  var list=['js/data.js','js/app.js','js/auth.js','js/planner.js','js/datepicker.js','js/celebrate.js','js/pwa.js'];
  (function next(i){
    if(i>=list.length) return;
    var s=document.createElement('script'); s.src=list[i]+'?v='+SV;
    s.onload=function(){ next(i+1); };
    s.onerror=function(){ showMsg('The app could not be loaded ('+list[i]+'). Check your connection and reload the page.'); };
    document.head.appendChild(s);
  })(0);
}
function showMsg(t){ var m=$('#consentMsg'); if(m) m.textContent=t; }

var NOTICE=`
<h3>1. Who we are</h3>
<p>Civics Coach is a study tool for the USCIS naturalization civics test, designed and built by Julian Mercado. It is an independent practice tool and is not affiliated with or endorsed by USCIS or any government agency.</p>
<p><b>Source of the questions.</b> The 128 civics questions and their answers are the official study material published by U.S. Citizenship and Immigration Services (USCIS) for the 2025 naturalization civics test (form M-1778). They were not created or designed by Julian Mercado. Civics Coach only uses them for practice, and adds its own study plan, audio features and interface. Read the original document at <a href="https://www.uscis.gov/sites/default/files/document/questions-and-answers/2025-Civics-Test-128-Questions-and-Answers.pdf" target="_blank" rel="noopener noreferrer">USCIS: 2025 Civics Test, 128 Questions and Answers (PDF)</a>. Some answers change with elections and appointments, so always check <a href="https://www.uscis.gov/citizenship/testupdates" target="_blank" rel="noopener noreferrer">uscis.gov/citizenship/testupdates</a> before your interview.</p>

<h3>2. Cookies and similar technologies</h3>
<p><b>This app does not set any cookies.</b> It uses your browser's <i>local storage</i> and <i>IndexedDB</i>, which work like &ldquo;strictly necessary&rdquo; cookies: they only keep the app working. There is <b>no advertising, no analytics, no tracking pixels and no third-party cookies or scripts</b>.</p>

<h3>3. What is stored on your device</h3>
<ul>
<li><code>civ_consent</code>: your choice on this notice.</li>
<li><code>civ_users</code>, <code>civ_current</code>, <code>civ_lock</code>: your account (name, email, internal ID, a salted password hash, never the password itself), who is signed in, and a failed-sign-in counter.</li>
<li><code>civ_progress</code>, <code>civ_settings</code>, <code>civ_session</code>, <code>civ_lastquick</code>, <code>civ_quickids</code>, <code>civ_qcount</code>, <code>civ_theme</code>: your study progress, preferences, and the session in progress so you can resume it after a refresh. The session may briefly keep the text of answers you spoke or typed.</li>
<li><code>civ_fs</code> (IndexedDB): a link to a <code>users.json</code> file, only if you choose one.</li>
<li>Offline copy (Cache Storage): after you accept, a service worker saves a copy of the app&rsquo;s own files (pages, styles, scripts, icons) so it can be installed and work without internet. It never stores your account or answers.</li>
<li>When you run the app with <code>npm start</code>, your accounts are also saved in <code>data/users.json</code> in the project folder on your own computer.</li>
</ul>

<h3>4. Microphone and speech</h3>
<p>The microphone is used only after you allow it in your browser, to hear your spoken answers; you can also type answers instead. The app does not record or store audio. Speech recognition is performed by your browser's own service (for example Google for Chrome, Microsoft for Edge), which receives the audio under its own privacy policy. Some browser voices that read questions aloud may also use an online service.</p>

<h3>5. We do not sell or share your information</h3>
<p>We do not sell or share personal information, we do not use it for targeted advertising or profiling, and we do not send it to any third party. Your browser's Global Privacy Control signal is respected: there is nothing to opt out of. Your data stays on your device.</p>

<h3>6. Your privacy rights</h3>
<p>Depending on where you live (for example California under the CCPA/CPRA, and states such as Virginia, Colorado and Connecticut), you may have the right to know, access, correct and delete your personal information, and to opt out of its sale or sharing. Because everything is stored on your device, you control it directly: <b>access</b> with Settings &rarr; Export backup, <b>correct</b> in the app, and <b>delete</b> with the &ldquo;Withdraw consent &amp; erase my data&rdquo; button below. If you saved a <code>data/users.json</code> file, delete that file too.</p>

<h3>7. Security</h3>
<p>Passwords are never stored: only a salted PBKDF2-SHA256 hash is kept. Form input is validated and sanitized, and the app sets security headers and a Content-Security-Policy. No system is perfectly secure, so please use a strong, unique password.</p>

<h3>8. Children</h3>
<p>Civics Coach is meant for adults preparing for naturalization and is not directed to children under 13. It does not knowingly collect personal information from children under 13 (COPPA). A parent or guardian should not let a child under 13 create an account.</p>

<h3>9. Changes</h3>
<p>If this notice changes in a meaningful way, you will be asked to review and accept it again.</p>
<p class="mut">Last updated: `+UPDATED+`. This notice is provided for transparency and is not legal advice.</p>
<p class="mut" id="cContact"></p>`;

var gate=null;
function build(review){
  if(gate) gate.remove();
  gate=document.createElement('div'); gate.className='cookieOverlay'; gate.id='consentModal';
  gate.setAttribute('role','dialog'); gate.setAttribute('aria-modal','true'); gate.setAttribute('aria-labelledby','cTitle');
  gate.innerHTML=`
  <div class="cookieCard glass">
    <div class="authBrand"><div class="logo"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.2 5.9 20.6l1.4-6.8L2.2 9.1l6.9-.8z"/></svg></div><b>Civics Coach</b></div>
    <h2 id="cTitle">Your privacy &amp; cookies</h2>
    <p class="mut" style="font-size:14.5px">`+(review?'Here is how this app uses your device. You can close this window, or withdraw your consent.':'Please review and accept before you continue. Nothing is loaded until you do.')+`</p>
    <ul class="cSum">
      <li><b>No cookies, no tracking.</b> No ads, no analytics, no third parties.</li>
      <li><b>Stored on your device only:</b> your account, progress and settings.</li>
      <li><b>Passwords are hashed.</b> The app never keeps your password.</li>
      <li><b>Microphone:</b> only after you allow it. Audio is not recorded or stored by the app.</li>
      <li><b>We do not sell or share</b> your information.</li>
    </ul>
    <details class="cMore"><summary>Read the full privacy &amp; cookie notice</summary><div class="cBody">`+NOTICE+`</div></details>
    <div class="err" id="consentMsg" role="alert"></div>
    <div class="cBtns" id="cBtns"></div>
  </div>`;
  document.body.appendChild(gate);
  var c=gate.querySelector('#cContact'); if(c&&CONTACT_EMAIL) c.textContent='Questions or requests: '+CONTACT_EMAIL;
  var gpc=(navigator.globalPrivacyControl===true);
  if(gpc){ var n=document.createElement('div'); n.className='mut'; n.style.cssText='font-size:12.5px;margin-top:6px'; n.textContent='Global Privacy Control signal detected and honored.'; gate.querySelector('.cSum').after(n); }
  var b=gate.querySelector('#cBtns');
  function mk(t,cls,fn){ var x=document.createElement('button'); x.type='button'; x.className=cls; x.textContent=t; x.onclick=fn; b.appendChild(x); return x; }
  if(review){
    mk('Close','btn b-gold',function(){ gate.remove(); gate=null; document.body.classList.remove('locked'); var w=$('.wrap'); if(w) w.inert=false; });
    mk('Withdraw consent & erase my data','ghost bad',withdraw);
  } else {
    var a=mk('Accept and continue','btn b-gold',accept); mk('Decline','ghost',decline);
    document.body.classList.add('locked');
    setTimeout(function(){ a.focus(); },50);
  }
}
function accept(){
  if(!setConsent()){ return showMsg('Your browser is blocking local storage, so the app cannot save your progress. Allow site data for this page and try again.'); }
  gate.remove(); gate=null; document.body.classList.remove('locked'); loadApp();
}
function decline(){
  gate.remove(); gate=null;
  var d=document.createElement('div'); d.className='cookieOverlay'; d.id='consentModal'; gate=d;
  d.innerHTML='<div class="cookieCard glass"><h2>You declined</h2><p class="mut">Civics Coach needs to keep your account, progress and settings on your device to work, so it cannot start without your acceptance. Nothing has been stored or loaded.</p><div class="cBtns"><button type="button" class="btn b-gold" id="cBack">Review the notice again</button></div></div>';
  document.body.appendChild(d); d.querySelector('#cBack').onclick=function(){ build(false); };
}
function withdraw(){
  if(!confirm('This erases your account, progress and settings from this browser, and withdraws your consent. Continue?')) return;
  try{ var del=[]; for(var i=0;i<localStorage.length;i++){ var k=localStorage.key(i); if(k&&k.indexOf('civ_')===0) del.push(k); } del.forEach(function(k){ localStorage.removeItem(k); }); }catch(e){}
  try{ indexedDB.deleteDatabase('civ_fs'); }catch(e){}
  try{ sessionStorage.clear(); }catch(e){}
  location.reload();
}

document.addEventListener('click',function(e){
  var a=e.target.closest&&e.target.closest('#privacyLink'); if(!a) return;
  e.preventDefault(); build(true); document.body.classList.add('locked');
});

if(getConsent()) loadApp(); else build(false);
})();
