/* Mobile-first reading: two real-looking facing leaves are the overview.
   Zooming opens the existing app view, never a copied form or photo input. */
(function(){
  'use strict';
  function init(){
    var overview=document.getElementById('mobile-spread-overview'), book=document.getElementById('spread-physical-book'),
      intro=document.querySelector('.book-intro-spread'), main=document.getElementById('view-main'),
      unzoom=document.getElementById('mobile-unzoom'), caption=document.getElementById('mobile-focus-caption');
    if(!overview||!book||!intro||!main||!unzoom)return;
    var media=window.matchMedia('(max-width: 820px), (max-width: 1080px) and (hover: none) and (pointer: coarse)');
    var motion=window.matchMedia('(prefers-reduced-motion: reduce)');
    var body=document.body, fx=window.TittiBookTurn, mode='overview', pair=0, focusKey='entry',
      isMain=!main.classList.contains('hidden'), gesture=null, ignoreClick=0, transitionTimer=0, updateFrame=0,
      warmed=null,warmTimer=0,warmIdle=0;
    var left=document.getElementById('spread-left'), right=document.getElementById('spread-right'),
      prev=document.getElementById('spread-prev'), next=document.getElementById('spread-next'),
      nav=document.getElementById('spread-navigation'), navPrev=document.getElementById('spread-nav-prev'),
      navNext=document.getElementById('spread-nav-next'), navLabel=document.getElementById('spread-nav-label');
    var pages=['challenge','mine','gallery','story'];
    var labels={title:'Frontespizio',entry:'Ingresso',challenge:'La sfida',mine:'Le mie foto',gallery:'Galleria',story:'La storia'};
    var frontImage=document.querySelector('.title-illustration img'), challengeImage=document.querySelector('.challenge-illustration img');
    var leftFallback=document.getElementById('spread-left-image').src,rightFallback=document.getElementById('spread-right-image').src;
    function text(id,fallback){var el=document.getElementById(id);return (el&&el.textContent||'').trim()||fallback||''}
    function src(img,fallback){return img&&(img.currentSrc||img.src)||fallback}
    function actualPhoto(selector){var i=document.querySelector(selector);return i&&i.getAttribute('src')&&i.complete&&i.naturalWidth?src(i,''):''}
    function activeMain(){return !main.classList.contains('hidden')}
    function activePage(){return main.getAttribute('data-mobile-page')||'challenge'}
    function focusCaption(){
      caption.textContent=labels[activeMain()?activePage():focusKey]||'Il libro';
    }
    function leafData(key){
      var front=src(frontImage,leftFallback), picture=src(challengeImage,rightFallback), photo='';
      if(key==='title')return {title:text('hero-title','Titti, 60 anni in versi e scatti'),kicker:'28 dicembre 2026',copy:'sta volta, le foto, le fanno tutti!',image:front,action:'Leggi la dedica'};
      if(key==='entry'){
        var entry=document.getElementById('view-entry'),confirm=document.getElementById('view-confirm');
        var title=confirm&&!confirm.classList.contains('hidden')?'Bentornato alla festa':entry&&!entry.classList.contains('hidden')?'Benvenuto alla festa':'Apri il libro della festa';
        return {title:title,kicker:'La festa',copy:'aiuta a scrivere la storia della festa',image:picture,action:'Entra nella festa'};
      }
      if(key==='challenge')return {title:text('challenge-owner','La mia sfida'),kicker:'La tua sfida fotografica',copy:text('challenge-text','Un ricordo da catturare'),image:picture,action:'Leggi la sfida'};
      if(key==='mine'){
        photo=actualPhoto('#my-photos-grid .photo-thumb-wrap img');
        return {title:'I tuoi ricordi',kicker:'Le mie foto',copy:'aiuta a scrivere la storia della festa',image:photo||front,photo:!!photo,action:'Scatta o scegli'};
      }
      if(key==='gallery'){
        photo=actualPhoto('#gallery-grid .gallery-tile img');
        return {title:'La galleria della festa',kicker:'I ricordi di tutti',copy:'Guarda le foto e scegli le tue preferite',image:photo||picture,photo:!!photo,action:'Esplora la galleria'};
      }
      photo=actualPhoto('#story-grid .story-print img');
      return {title:'La storia che abbiamo scritto insieme',kicker:'L’ultimo capitolo',copy:'Un sorriso, un momento, una fotografia alla volta.',image:photo||front,photo:!!photo,action:'Apri la storia'};
    }
    function setLeaf(el,side,key){
      var d=leafData(key),img=document.getElementById('spread-'+side+'-image');
      ['title','kicker','copy','action'].forEach(function(prop){var item=document.getElementById('spread-'+side+'-'+prop);if(item.textContent!==d[prop])item.textContent=d[prop]});
      if(img.src!==d.image)img.src=d.image;
      el.setAttribute('data-leaf',key);el.setAttribute('aria-label',d.action);
      el.classList.toggle('has-memory',!!d.photo);
    }
    function renderAt(p){
      var opened=activeMain(), keys=opened?(p===0?['challenge','mine']:['gallery','story']):['title','entry'];
      setLeaf(left,'left',keys[0]);setLeaf(right,'right',keys[1]);
      nav.hidden=!opened;prev.hidden=!opened||p===0;next.hidden=!opened||p===1;
      overview.querySelector('.spread-instruction').textContent=opened?'Tocca una pagina · trascina un angolo':'Tocca una pagina per avvicinarti';
      navPrev.disabled=p===0;navNext.disabled=p===1;
      navLabel.textContent=p===0?'La sfida · I tuoi ricordi':'La galleria · La storia';
    }
    function render(){renderAt(pair);scheduleWarm()}
    // Prepare the two lightweight facing-page snapshots only in idle time.
    // The first drag does not need to lay out the entire album under a moving finger.
    function clearWarm(){
      warmed=null;
      if(warmTimer)window.clearTimeout(warmTimer);warmTimer=0;
      if(warmIdle&&window.cancelIdleCallback)window.cancelIdleCallback(warmIdle);warmIdle=0;
    }
    function warmAllowed(){
      return media.matches&&mode==='overview'&&activeMain()&&fx&&fx.enabled()&&
        !gesture&&!document.hidden&&!body.classList.contains('cover-visible')&&
        !body.classList.contains('mobile-retreating')&&!(fx.isActive&&fx.isActive());
    }
    function scheduleWarm(){
      clearWarm();
      if(!media.matches||mode!=='overview'||!activeMain()||!fx||!fx.enabled())return;
      warmTimer=window.setTimeout(function(){
        warmTimer=0;
        if(!warmAllowed()){
          if(!gesture&&!document.hidden&&mode==='overview'&&!body.classList.contains('cover-visible'))scheduleWarm();
          return;
        }
        var run=function(){
          warmIdle=0;
          if(!warmAllowed())return;
          var from=pair, old=shot();
          if(!old||!old.right)return;
          renderAt(1-from);var dest=shot();renderAt(from);
          if(dest&&dest.right)warmed={pair:from,old:old,dest:dest};
        };
        if(window.requestIdleCallback)warmIdle=window.requestIdleCallback(run,{timeout:850});else run();
      },620);
    }
    function cachedShots(){
      if(!warmed||warmed.pair!==pair)return null;
      var shot=warmed.old.right, r=right.getBoundingClientRect&&right.getBoundingClientRect();
      // The room may have scrolled or changed orientation since preparation.
      if(!r||Math.abs(r.left-shot.x)>2||Math.abs(Math.max(0,r.top)-shot.y)>2||
         Math.abs(r.width-shot.w)>2||Math.abs(r.height-shot.fullHeight)>2){clearWarm();return null;}
      return warmed;
    }
    function scheduleRender(){
      clearWarm();
      if(updateFrame)return;
      updateFrame=window.requestAnimationFrame(function(){
        updateFrame=0;if(!gesture&&mode==='overview'&&media.matches)render();
      });
    }
    function animateClass(name){
      window.clearTimeout(transitionTimer);
      body.classList.remove('mobile-approaching','mobile-retreating');
      if(!motion.matches){body.classList.add(name);transitionTimer=window.setTimeout(function(){body.classList.remove(name);if(mode==='overview')scheduleWarm()},490)}
    }
    function modeClasses(){
      var enabled=media.matches;
      body.classList.toggle('mobile-overview-active',enabled&&mode==='overview');
      body.classList.toggle('mobile-focus-active',enabled&&mode==='focus');
      if(!enabled)body.classList.remove('mobile-approaching','mobile-retreating');
    }
    function top(){window.scrollTo({top:0,left:0,behavior:'auto'})}
    function turnOff(){if(fx)fx.finish();gesture=null}
    function focus(key){
      if(!media.matches)return;
      turnOff();clearWarm();focusKey=key;mode='focus';
      intro.setAttribute('data-mobile-intro',key==='title'?'title':'entry');
      modeClasses();
      if(activeMain()&&pages.indexOf(key)!==-1&&window.TittiBookUI){window.TittiBookUI.go(key,false)}
      focusCaption();top();animateClass('mobile-approaching');
      // Don't open a telephone keyboard automatically. A visible form is ready to use.
      unzoom.focus({preventScroll:true});
    }
    function returnToBook(){
      if(!media.matches)return;
      turnOff();
      if(activeMain()){var p=pages.indexOf(activePage());pair=p>=2?1:0}
      mode='overview';modeClasses();render();top();animateClass('mobile-retreating');
      (activeMain()&&activePage()===right.getAttribute('data-leaf')?right:left).focus({preventScroll:true});
    }
    function canTurn(direction){return activeMain()&&pair+direction>=0&&pair+direction<=1}
    function shot(){
      return fx?{left:fx.capture(left),right:fx.capture(right)}:null;
    }
    function turn(direction){
      if(!media.matches||mode!=='overview'||!canTurn(direction))return;
      turnOff();var ready=cachedShots(),old=fx&&fx.enabled()?(ready?ready.old:shot()):null;
      pair+=direction;render();
      if(old&&old.right){
        var updated=ready?ready.dest:shot();
        if(updated&&updated.right)fx.play({old:old.right,next:updated.right,
          facing:direction>0?updated.left:old.left,direction:direction,duration:700});
      }
    }
    function startDrag(g,direction){
      if(!fx||!fx.enabled()||!canTurn(direction))return false;
      var ready=cachedShots(),old=ready?ready.old:shot();if(!old||!old.right)return false;
      var dest=ready&&ready.dest;
      if(!dest){renderAt(pair+direction);dest=shot();renderAt(pair)}
      if(!dest||!dest.right)return false;
      clearWarm();
      var leaf=fx.beginDrag({old:old.right,next:dest.right,facing:direction>0?dest.left:old.left,direction:direction});
      if(!leaf)return false;
      g.leaf=leaf;g.direction=direction;g.target=pair+direction;g.width=old.right.w;
      try{book.setPointerCapture(g.id)}catch(_){}
      return true;
    }
    book.addEventListener('pointerdown',function(e){
      if(mode!=='overview'||!media.matches||!activeMain()||e.button>0||e.isPrimary===false||gesture)return;
      var corner=e.target.closest('.spread-corner');
      gesture={id:e.pointerId,x:e.clientX,y:e.clientY,time:performance.now(),
        direction:corner?(corner===next?1:-1):0,leaf:null,last:0};
    },{passive:true});
    book.addEventListener('pointermove',function(e){
      var g=gesture;if(!g||g.id!==e.pointerId)return;
      var dx=e.clientX-g.x,dy=e.clientY-g.y;
      if(!g.leaf){
        if(Math.abs(dy)>18&&Math.abs(dy)>Math.abs(dx)){gesture=null;return}
        var direction=g.direction||(dx<0?1:-1);
        if(Math.abs(dx)<9||Math.abs(dx)<Math.abs(dy)*1.3||-dx*direction<7)return;
        if(!startDrag(g,direction)){gesture=null;return}
      }
      if(e.cancelable)e.preventDefault();
      g.last=Math.min(1,Math.max(0,-dx*g.direction)/Math.max(60,g.width*.73));
      fx.drag(g.leaf,g.last);
    },{passive:false});
    function end(e,cancel){
      var g=gesture;if(!g||g.id!==e.pointerId)return;gesture=null;
      if(!g.leaf)return;
      var distance=Math.max(0,-(e.clientX-g.x)*g.direction),elapsed=Math.max(1,performance.now()-g.time);
      var commit=!cancel&&(g.last>=.29||(distance>36&&distance/elapsed>.5));
      if(e.cancelable)e.preventDefault();
      ignoreClick=performance.now()+500;
      if(commit){pair=g.target;render()}
      fx.settle(g.leaf,commit);
      if(!commit)scheduleWarm();
      try{book.releasePointerCapture(g.id)}catch(_){}
    }
    book.addEventListener('pointerup',function(e){end(e,false)});
    book.addEventListener('pointercancel',function(e){end(e,true)});
    [left,right].forEach(function(el){el.addEventListener('click',function(){
      if(performance.now()<ignoreClick)return;focus(el.getAttribute('data-leaf'));
    })});
    [[prev,-1],[next,1],[navPrev,-1],[navNext,1]].forEach(function(item){
      item[0].addEventListener('click',function(){if(performance.now()>=ignoreClick)turn(item[1])});
    });
    unzoom.addEventListener('click',returnToBook);
    document.getElementById('mobile-dedication-next').addEventListener('click',function(){focus('entry')});
    function sync(){
      var now=activeMain();
      if(now!==isMain){
        var before=isMain;isMain=now;
        if(media.matches){
          if(now){pair=0;mode='overview';modeClasses();render();top()}
          else if(before){focus('entry')}
        }
      }
      if(mode==='overview')scheduleRender();
      focusCaption();
    }
    if(window.MutationObserver){
      new MutationObserver(sync).observe(main,{attributes:true,attributeFilter:['class','data-mobile-page']});
      ['hero-title','challenge-owner','challenge-text','my-photos-grid','gallery-grid','story-grid','view-entry','view-confirm'].forEach(function(id){
        var el=document.getElementById(id);if(el)new MutationObserver(scheduleRender).observe(el,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['src','class']});
      });
      // Reopening the cover always starts with the entire open book on the next reveal.
      var cover=document.getElementById('closed-book');
      if(cover)new MutationObserver(function(){
        if(body.classList.contains('cover-visible')&&cover.classList.contains('is-distant')&&media.matches){
          mode='overview';modeClasses();render();
        }else if(cover.classList.contains('hidden'))scheduleWarm();
      }).observe(cover,{attributes:true,attributeFilter:['class']});
    }
    function resized(){
      turnOff();clearWarm();
      if(media.matches){mode='overview';pair=activeMain()&&pages.indexOf(activePage())>=2?1:0;render()}
      modeClasses();
    }
    if(media.addEventListener)media.addEventListener('change',resized);else if(media.addListener)media.addListener(resized);
    modeClasses();render();focusCaption();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
