/* Civics Coach - installable app: service worker + "Install app" button. */
(function(){
'use strict';
var btn=document.getElementById('installBtn'), deferred=null;
var standalone=(window.matchMedia&&matchMedia('(display-mode: standalone)').matches)||window.navigator.standalone===true;
function hide(){ if(btn) btn.classList.add('hide'); }
if('serviceWorker' in navigator && (location.protocol==='https:'||location.hostname==='localhost'||location.hostname==='127.0.0.1')){
  navigator.serviceWorker.register('sw.js').catch(function(e){ console.warn('Service worker not registered:',e); });
}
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
