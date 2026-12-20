/* A camera approach followed by a physically hinged cover. The application session stays intact. */
(function(){
  'use strict';
  function init(){
    var cover=document.getElementById('closed-book'), open=document.getElementById('open-cover'),
      approach=document.getElementById('approach-book'),stage=document.querySelector('.book-stage'),
      reopen=document.getElementById('reopen-cover'),volume=document.querySelector('.book-volume');
    if(!cover||!open||!stage)return;
    var motion=window.matchMedia('(prefers-reduced-motion: reduce)'), busy=false,phase='hidden';
    var key='titti60_cover_seen_cinema_20261220', timeout, approachTimer, nearTimer;
    function visited(){try{return sessionStorage.getItem(key)==='yes'}catch(e){return false}}
    function seen(){try{sessionStorage.setItem(key,'yes')}catch(e){}}
    function duration(name,fallback){
      try{var value=window.getComputedStyle(cover).getPropertyValue(name).trim();return value.endsWith('ms')?parseFloat(value):value.endsWith('s')?parseFloat(value)*1000:fallback;}catch(_){return fallback;}
    }
    function cancelTimers(){clearTimeout(timeout);clearTimeout(approachTimer);clearTimeout(nearTimer);}
    function near(){
      cancelTimers();phase='near';
      cover.classList.remove('is-distant','is-approaching');cover.classList.add('is-near');
      open.disabled=false;open.tabIndex=0;
      if(approach){approach.tabIndex=-1;approach.disabled=true;}
      open.focus({preventScroll:true});
    }
    function moveCloser(){
      if(phase!=='distant')return;
      clearTimeout(approachTimer);phase='approaching';
      cover.classList.remove('is-distant');cover.classList.add('is-approaching');
      if(approach)approach.disabled=true;
      if(motion.matches){near();return;}
      nearTimer=setTimeout(near,duration("--cinema-approach-time",2800)+16);
    }
    function show(){
      if(busy)return;
      cancelTimers();phase='distant';
      if(window.TittiBookTurn)window.TittiBookTurn.finish();
      cover.classList.remove('hidden','is-opening','is-approaching','is-near');cover.classList.add('is-distant');
      document.body.classList.add('cover-visible');document.body.classList.remove('cover-opening');
      stage.inert=true;stage.setAttribute('aria-hidden','true');
      window.scrollTo(0,0);
      open.disabled=true;open.tabIndex=-1;
      if(approach){approach.disabled=false;approach.tabIndex=0;approach.focus({preventScroll:true});}
      // A quiet establishing shot first; no artificial loading time.
      // Motion-sensitive guests can approach immediately using the same button.
      if(motion.matches){return;}
      approachTimer=setTimeout(moveCloser,duration("--cinema-wait-time",1900));
    }
    function finish(){
      cancelTimers();phase='hidden';
      cover.classList.add('hidden');cover.classList.remove('is-opening','is-near','is-distant','is-approaching');
      document.body.classList.remove('cover-visible','cover-opening');
      stage.inert=false;stage.removeAttribute('aria-hidden');
      busy=false;seen();
      var target=document.querySelector('#view-main:not(.hidden) .mobile-chapter-tab[aria-current="page"]')||
        document.querySelector('#view-code:not(.hidden) input,#view-entry:not(.hidden) input,#view-confirm:not(.hidden) button');
      if(target&&target.offsetParent&&target.tagName!=='INPUT')target.focus({preventScroll:true});
      else {volume.setAttribute('tabindex','-1');volume.focus({preventScroll:true});}
    }
    function reveal(){
      if(busy||phase==='hidden')return;
      if(phase==='distant'){moveCloser();return;}
      if(phase==='approaching'){near();return;}
      busy=true;phase='opening';document.body.classList.add('cover-opening');cover.classList.add('is-opening');
      open.disabled=true;
      if(window.TITTI60_FX&&window.TITTI60_FX.pageRustle)window.TITTI60_FX.pageRustle();
      if(motion.matches)finish();else timeout=setTimeout(finish,duration("--cinema-open-time",1650)+20);
    }
    open.addEventListener('click',reveal);
    if(approach)approach.addEventListener('click',moveCloser);
    if(reopen)reopen.addEventListener('click',show);
    cover.addEventListener('keydown',function(e){
      if(e.key==='Tab'&&!busy){e.preventDefault();if(phase==='distant'&&approach)approach.focus();else if(phase==='near')open.focus();}
      if(e.key==='Escape')reveal();
    });
    if(motion.addEventListener)motion.addEventListener('change',function(e){
      if(e.matches&&phase==='approaching')near();else if(e.matches&&phase==='opening')finish();
    });
    var title=document.getElementById('hero-title'),closedTitle=document.getElementById('closed-title'),arrival=cover.querySelector('.cinema-title');
    if(title&&closedTitle&&window.MutationObserver){
      new MutationObserver(function(){closedTitle.textContent=title.textContent;if(arrival)arrival.textContent=title.textContent;}).observe(title,{childList:true,subtree:true,characterData:true});
    }
    if(!visited())show();
    document.documentElement.classList.remove("cinema-boot");
    if(volume&&window.ResizeObserver){
      var ro=new ResizeObserver(function(){
        var h=volume.offsetHeight,w=volume.offsetWidth,long=volume.classList.contains('long-volume');
        var limit=window.innerWidth>820?Math.max(1450,w*1.22):Math.max(1250,w*3.1);
        if(h>limit+100&&!long)volume.classList.add('long-volume');
        else if(h<limit-140&&long)volume.classList.remove('long-volume');
      });
      ro.observe(volume);
    }
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
