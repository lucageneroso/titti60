/* Entrance to the volume: only presentation, never touches the application's session. */
(function(){
  'use strict';
  function init(){
    var cover=document.getElementById('closed-book'), open=document.getElementById('open-cover'),
      stage=document.querySelector('.book-stage'), reopen=document.getElementById('reopen-cover'),
      volume=document.querySelector('.book-volume');
    if(!cover||!open||!stage)return;
    var motion=window.matchMedia('(prefers-reduced-motion: reduce)'), busy=false;
    var key='titti60_cover_seen_20261220', timeout;
    function visited(){try{return sessionStorage.getItem(key)==='yes'}catch(e){return false}}
    function seen(){try{sessionStorage.setItem(key,'yes')}catch(e){}}
    function show(){
      if(busy)return;
      cover.classList.remove('hidden','is-opening');
      document.body.classList.add('cover-visible');
      document.body.classList.remove('cover-opening');
      stage.inert=true;stage.setAttribute('aria-hidden','true');
      window.scrollTo(0,0);
      open.focus({preventScroll:true});
    }
    function finish(){
      clearTimeout(timeout);
      cover.classList.add('hidden');cover.classList.remove('is-opening');
      document.body.classList.remove('cover-visible','cover-opening');
      stage.inert=false;stage.removeAttribute('aria-hidden');
      busy=false;seen();
      var target=document.querySelector('#view-main:not(.hidden) .mobile-chapter-tab[aria-current="page"]')||
        document.querySelector('#view-code:not(.hidden) input,#view-entry:not(.hidden) input,#view-confirm:not(.hidden) button');
      // Keep phone keyboards closed after opening; focus the book navigation instead.
      if(target && target.offsetParent && target.tagName!=='INPUT')target.focus({preventScroll:true});
      else {volume.setAttribute('tabindex','-1');volume.focus({preventScroll:true});}
    }
    function reveal(){
      if(busy||cover.classList.contains('hidden'))return;
      busy=true;document.body.classList.add('cover-opening');cover.classList.add('is-opening');
      if(window.TITTI60_FX&&window.TITTI60_FX.pageRustle)window.TITTI60_FX.pageRustle();
      if(motion.matches)finish();else timeout=setTimeout(finish,1190);
    }
    open.addEventListener('click',reveal);
    if(reopen)reopen.addEventListener('click',show);
    cover.addEventListener('keydown',function(e){
      if(e.key==='Tab'&&!busy){e.preventDefault();open.focus()}
      if(e.key==='Escape')reveal();
    });
    var title=document.getElementById('hero-title'),closedTitle=document.getElementById('closed-title');
    if(title&&closedTitle&&window.MutationObserver){
      new MutationObserver(function(){closedTitle.textContent=title.textContent}).observe(title,{childList:true,subtree:true,characterData:true});
    }
    if(!visited())show();
    // Ensure a huge photography album retains a normal textured paper frame.
    if(volume&&window.ResizeObserver){
      var ro=new ResizeObserver(function(){
        var h=volume.offsetHeight,w=volume.offsetWidth;
        // Hysteresis prevents resize loops near the threshold.
        var long=volume.classList.contains('long-volume');
        var limit=window.innerWidth>820?Math.max(1450,w*1.22):Math.max(1250,w*3.1);
        if(h>limit+100&&!long)volume.classList.add('long-volume');
        else if(h<limit-140&&long)volume.classList.remove('long-volume');
      });
      ro.observe(volume);
    }
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
