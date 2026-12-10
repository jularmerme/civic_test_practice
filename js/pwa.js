/* Civics Coach - installable app: service worker, "Install app" button and "New version available" banner. */
(function(){
'use strict';
var btn=document.getElementById('installBtn'), deferred=null;
var bar=document.getElementById('updateBar');
var standalone=(window.matchMedia&&matchMedia('(display-mode: standalone)').matches)||window.navigator.standalone===true;
function hide(){ if(btn) btn.classList.add('hide'); }
var secure=(location.protocol==='https:'||location.hostname==='localhost'||location.hostname==='127.0.0.1');

/* ---------- service worker + update detection ---------- */
if('serviceWorker' in navigator && secure){
  // A new version is "ready" when a different worker takes control of a page that already had one.
  // On the very first visit there is no previous controller, so no banner is shown.
  var hadController=!!navigator.serviceWorker.controller, notified=false;
  navigator.serviceWorker.addEventListener('controllerchange',function(){
    if(hadController&&!notified){ notified=true; showUpdate(); }
  });
  navigator.serviceWorker.register('sw.js').then(function(reg){
    function check(){ try{ reg.update().catch(function(){}); }catch(e){} }
    document.addEventListener('visibilitychange',function(){ if(document.visibilityState==='visible') check(); });   // coming back to the app
    window.addEventListener('online',check);
    setInterval(check,30*60*1000);                                                                                 // and every 30 minutes while it stays open
  }).catch(function(e){ console.warn('Service worker not registered:',e); });
}
function showUpdate(){ if(bar) bar.classList.remove('hide'); }
if(bar){
  var go=document.getElementById('updateReload'), later=document.getElementById('updateLater');
  if(go) go.addEventListener('click',function(){ location.reload(); });          // a session in progress resumes after the reload
  if(later) later.addEventListener('click',function(){ bar.classList.add('hide'); });
}

/* ---------- install button ---------- */
if(standalone) hide();
window.addEventListener('beforeinstallprompt',function(e){
  e.preventDefault(); deferred=e; if(btn&&!standalone) btn.classList.remove('hide');
});
if(btn) btn.addEventListener('click',function(){
  if(!deferred) return;
  var d=deferred; deferred=null; hide();
  d.prompt(); if(d.userChoice) d.userChoice.then(function(){}).catch(function(){});
});
window.addEventListener('appinstalled',function(){ deferred=null; hide(); });
})();
