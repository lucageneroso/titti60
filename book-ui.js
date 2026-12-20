/* Navigazione del volume: il motore 3D è solo presentazione.
   Gli eventi originali dell'app vengono invocati una volta per cambio pagina. */
(function () {
  'use strict';
  function init() {
    var guestView = document.getElementById('view-main');
    var view = guestView || document.getElementById('admin-view-panel');
    if (!view) return;
    var intro = document.querySelector('.book-intro-spread');
    var introRight = intro && intro.querySelector('.book-entry-page');
    var introLeft = intro && intro.querySelector('.book-title-page');
    var challengePage = guestView && guestView.querySelector('.book-challenge-page');
    var albumPage = guestView && guestView.querySelector('.book-album-page');
    var mine = document.getElementById('tab-mine');
    var gallery = document.getElementById('tab-gallery');
    var story = document.getElementById('tab-story');
    var storyPanel = document.getElementById('panel-story');
    var name = document.getElementById('active-name');
    var title = document.getElementById('hero-title');
    var runningTitle = document.querySelector('.running-title');
    var narrow = window.matchMedia && window.matchMedia('(max-width: 820px), (max-width: 1080px) and (hover: none) and (pointer: coarse)');
    var fx = window.TittiBookTurn;
    var wasOpen = null, lastName = '', internal = false, previousKey = '';
    var pending = null, gesture = null, ignoreClickUntil = 0, corners = [];

    function isNarrow() { return !!(narrow && narrow.matches); }
    function hasFX() { return !!(fx && fx.enabled()); }
    function goTop() { window.scrollTo({top:0,left:0,behavior:'auto'}); }
    function currentPage() {
      if(!guestView)return 'mine';
      if(!isNarrow())return guestView.getAttribute('data-mobile-page')==='story'&&story?'story':(gallery && gallery.classList.contains('is-active')?'gallery':'mine');
      return guestView.getAttribute('data-mobile-page')||'challenge';
    }
    function pageNode(page) {
      return isNarrow() && page==='challenge' ? challengePage : albumPage;
    }
    function pageOrder() { var pages=isNarrow()?['challenge','mine','gallery']:['mine','gallery']; if(story)pages.push('story'); return pages; }
    function adjacent(direction) {
      var order=pageOrder(),i=order.indexOf(currentPage());
      return order[i+direction]||null;
    }
    function facingNode() {
      if(isNarrow())return null;
      return view.classList.contains('hidden') ? introLeft : challengePage;
    }
    function visiblePage() {
      if(!view.classList.contains('hidden'))return guestView?pageNode(currentPage()):view;
      return introRight;
    }
    function key() {
      if(!view.classList.contains('hidden'))return 'main';
      if(!guestView)return 'login';
      var keys=['code','entry','confirm','loading'];
      for(var i=0;i<keys.length;i++){
        var el=document.getElementById('view-'+keys[i]);
        if(el&&!el.classList.contains('hidden'))return keys[i];
      }
      return '';
    }
    function markPage(page) {
      if(!guestView)return;
      guestView.setAttribute('data-mobile-page',page);
      if(story&&storyPanel){
        var isStory=page==='story';
        storyPanel.classList.toggle('hidden',!isStory);
        story.classList.toggle('is-active',isStory);
        story.setAttribute('aria-selected',String(isStory));
        if(gallery)gallery.setAttribute('aria-selected',String(page==='gallery'));
        if(mine)mine.setAttribute('aria-selected',String(page==='mine'||page==='challenge'));
        if(isStory&&window.TittiStory)window.TittiStory.show();
      }
      document.querySelectorAll('.mobile-chapter-tab').forEach(function(b){
        if(b.getAttribute('data-book-page')===page)b.setAttribute('aria-current','page');
        else b.removeAttribute('aria-current');
      });
      updateCorners();
    }
    function commitPage(page, scroll) {
      if(!guestView)return;
      if(!isNarrow()&&page==='challenge')page='mine';
      internal=true;
      try{
        if((page==='gallery'||page==='story') && gallery && !gallery.classList.contains('is-active'))gallery.click();
        else if((page==='mine'||page==='challenge') && mine && !mine.classList.contains('is-active'))mine.click();
      }finally{internal=false;}
      markPage(page);
      if(scroll&&isNarrow())goTop();
    }
    function navigate(page, animate) {
      if(!guestView||view.classList.contains('hidden'))return;
      if(!isNarrow()&&page==='challenge')page='mine';
      var order=pageOrder(), before=currentPage();
      if(order.indexOf(page)<0||before===page){markPage(page);return;}
      if(gesture&&gesture.leaf)gesture=null;
      if(fx)fx.finish();
      var direction=order.indexOf(page)>order.indexOf(before)?1:-1;
      var old=animate!==false&&hasFX()?fx.capture(pageNode(before)):null;
      commitPage(page,true);
      if(old){
        var next=fx.capture(pageNode(page));
        var facing=fx.capture(facingNode());
        if(next)fx.play({old:old,next:next,facing:facing,direction:direction});
      }
    }
    function updateCorners() {
      if(!guestView)return;
      var page=currentPage(), narrowNow=isNarrow();
      corners.forEach(function(c){
        var direction=Number(c.getAttribute('data-turn-direction'));
        var target=adjacent(direction);
        var parent=narrowNow?pageNode(page):(direction<0?challengePage:albumPage);
        var show=!!target && c.parentElement===parent && !view.classList.contains('hidden');
        c.hidden=!show;
        c.setAttribute('aria-hidden',String(!show));
        if(target){
          var label={challenge:'La sfida',mine:'Le mie foto',gallery:'Galleria',story:'La storia'}[target];
          c.setAttribute('aria-label',(direction>0?'Pagina successiva: ':'Pagina precedente: ')+label);
          c.title=(direction>0?'Sfoglia avanti: ':'Sfoglia indietro: ')+label;
        }
      });
    }
    function addCorner(parent,direction) {
      if(!parent)return;
      var b=document.createElement('button');
      b.type='button';b.className='page-turn-corner '+(direction>0?'next':'prev');
      b.setAttribute('data-turn-direction',String(direction));
      b.setAttribute('aria-label',direction>0?'Pagina successiva':'Pagina precedente');
      b.hidden=true;
      var symbol=document.createElement('span');symbol.textContent=direction>0?'›':'‹';symbol.setAttribute('aria-hidden','true');
      b.appendChild(symbol);parent.appendChild(b);corners.push(b);
      b.addEventListener('click',function(e){
        e.preventDefault();
        if(performance.now()<ignoreClickUntil)return;
        var target=adjacent(direction);
        if(target)navigate(target,true);
      });
    }
    function startDrag(g,dx) {
      if(!hasFX())return false;
      var direction=g.direction|| (dx<0?1:-1), target=adjacent(direction);
      if(!target)return false;
      var old=fx.capture(pageNode(currentPage()));
      if(!old)return false;
      var next=fx.ghost(pageNode(target),target,old);
      if(!next)return false;
      var facing=fx.capture(facingNode());
      var leaf=fx.beginDrag({old:old,next:next,facing:facing,direction:direction});
      if(!leaf)return false;
      g.direction=direction;g.target=target;g.oldWidth=old.w;g.leaf=leaf;
      try{g.element.setPointerCapture(g.id);}catch(_){}
      return true;
    }
    function onPointerDown(e) {
      if(!guestView||view.classList.contains('hidden')||e.isPrimary===false||e.button>0)return;
      if(e.target.closest('.preview-nav,.mobile-chapter-tabs,.tabs'))return;
      var corner=e.target.closest('.page-turn-corner');
      var page=e.target.closest('.book-page');
      if(!page)return;
      if(!corner&&(e.pointerType!=='touch'||e.target.closest('button,input,textarea,select,label,a,[role="button"],.photo-thumb-wrap,.gallery-tile')))return;
      if(gesture)return;
      gesture={id:e.pointerId,x:e.clientX,y:e.clientY,time:performance.now(),
        direction:corner?Number(corner.getAttribute('data-turn-direction')):0,corner:corner,element:corner||page,leaf:null,last:0,max:0};
    }
    function onPointerMove(e) {
      var g=gesture;
      if(!g||e.pointerId!==g.id)return;
      var dx=e.clientX-g.x,dy=e.clientY-g.y;
      if(!g.leaf){
        if(!g.corner&&Math.abs(dy)>18&&Math.abs(dy)>Math.abs(dx)){gesture=null;return;}
        var direction=g.direction||(dx<0?1:-1);
        if(Math.abs(dx)<9||(!g.corner&&Math.abs(dx)<Math.abs(dy)*1.3)||-dx*direction<7)return;
        if(!startDrag(g,dx)){gesture=null;return;}
      }
      if(e.cancelable)e.preventDefault();
      var dist=Math.max(0,-dx*g.direction);
      var p=Math.min(1,dist/Math.max(90,g.oldWidth*.72));
      g.last=p;g.max=Math.max(g.max,p);fx.drag(g.leaf,p);
    }
    function onPointerEnd(e,cancelled) {
      var g=gesture;
      if(!g||e.pointerId!==g.id)return;
      gesture=null;
      if(!g.leaf)return; // ordinary click still works
      if(e.cancelable)e.preventDefault();
      var dx=e.clientX-g.x, elapsed=Math.max(1,performance.now()-g.time);
      var fast=Math.max(0,-dx*g.direction)>45 && Math.max(0,-dx*g.direction)/elapsed>.55;
      var commit=!cancelled&&(g.last>=.29||fast);
      ignoreClickUntil=performance.now()+500;
      if(commit)commitPage(g.target,true);
      fx.settle(g.leaf,commit);
      try{g.element.releasePointerCapture(g.id);}catch(_){}
    }
    function record() {
      if(!guestView||!hasFX())return;
      var from=key(), old=fx.capture(visiblePage());
      if(old)pending={from:from,old:old,at:performance.now()};
    }
    function refresh() {
      var opened=!view.classList.contains('hidden'), k=key();
      if(opened!==wasOpen){
        if(fx)fx.finish();
        document.body.classList.toggle('book-open-main',opened);
        if(intro)intro.classList.toggle('hidden',opened);
        if(opened&&guestView)commitPage(isNarrow()?'challenge':(gallery&&gallery.classList.contains('is-active')?'gallery':'mine'),false);
        if(wasOpen!==null)goTop();
        wasOpen=opened;
      }
      updateCorners();
      // Form submissions may wait for the real server. We turn the saved leaf
      // only once the real application has accepted the operation.
      if(guestView&&pending&&k&&k!=='loading'&&k!==pending.from&&k!==previousKey){
        var saved=pending;pending=null;
        if(performance.now()-saved.at<45000&&hasFX()){
          var next=fx.capture(visiblePage()),facing=fx.capture(facingNode());
          var order=['code','entry','confirm','main'];
          if(next)fx.play({old:saved.old,next:next,facing:facing,direction:order.indexOf(k)>=order.indexOf(saved.from)?1:-1});
        }
      }
      previousKey=k;
    }
    function refreshName() {
      var current=name&&name.textContent;
      if(current&&current!==lastName){
        if(isNarrow()&&lastName)commitPage('challenge',true);
        lastName=current;
      }
    }
    if(guestView) {
      addCorner(challengePage,-1);addCorner(challengePage,1);
      addCorner(albumPage,-1);addCorner(albumPage,1);
      document.querySelectorAll('[data-book-page]').forEach(function(b){
        b.addEventListener('click',function(){navigate(b.getAttribute('data-book-page'),true);});
      });
      function intercept(button,page){
        if(!button)return;
        button.addEventListener('click',function(e){
          if(internal)return;
          e.preventDefault();e.stopImmediatePropagation();
          navigate(page,true);
        },true);
      }
      intercept(mine,'mine');intercept(gallery,'gallery');intercept(story,'story');
      if(title&&runningTitle){
        var refreshTitle=function(){runningTitle.textContent=title.textContent;};
        refreshTitle();
        if(window.MutationObserver)new MutationObserver(refreshTitle).observe(title,{childList:true,subtree:true,characterData:true});
      }
      // Dedicated corner handles support mouse/pen drag; blank page space supports touch swipe.
      document.addEventListener('pointerdown',onPointerDown,{passive:true});
      document.addEventListener('pointermove',onPointerMove,{passive:false});
      document.addEventListener('pointerup',function(e){onPointerEnd(e,false);});
      document.addEventListener('pointercancel',function(e){onPointerEnd(e,true);});
      document.addEventListener('submit',function(e){
        if(e.target.id==='form-code'||e.target.id==='form-entry')record();
      },true);
      document.addEventListener('click',function(e){
        var t=e.target.closest('#btn-not-me,#btn-cancel-add,#btn-add-participant,.candidate-item .btn,.saved-chips .btn-chip,.switcher-btn,[data-preview]');
        if(t && key()!=='loading')record();
      },true);
      if(narrow&&narrow.addEventListener)narrow.addEventListener('change',function(){
        if(fx)fx.finish();if(gesture)gesture=null;
        markPage(isNarrow()?(guestView.getAttribute('data-mobile-page')||'challenge'):(guestView.getAttribute('data-mobile-page')==='story'&&story?'story':(gallery&&gallery.classList.contains('is-active')?'gallery':'mine')));
      });
    }
    refresh();refreshName();
    if(window.MutationObserver){
      var observer=new MutationObserver(refresh);
      observer.observe(view,{attributes:true,attributeFilter:['class']});
      if(guestView)['code','entry','confirm','loading'].forEach(function(k){
        var el=document.getElementById('view-'+k);
        if(el)observer.observe(el,{attributes:true,attributeFilter:['class']});
      });
      if(name)new MutationObserver(refreshName).observe(name,{childList:true,subtree:true,characterData:true});
    }
    window.TittiBookUI={go:navigate,record:record};
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);
  else init();
})();
