(function(){
  'use strict';
  const $=id=>document.getElementById(id);
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  let items=[],thumbs={},openPhoto=null,limit=12,signature='';
  function mountPhoto(container){
    if(!container||container.querySelector('.photo-mounts'))return;
    const mount=document.createElement('span');mount.className='photo-mounts';mount.setAttribute('aria-hidden','true');
    for(let i=0;i<4;i++)mount.append(document.createElement('i'));
    container.append(mount);
  }
  function dateLabel(iso){
    if(!iso)return '';
    const d=new Date(iso);return Number.isNaN(d.getTime())?'':d.toLocaleDateString('it-IT',{day:'numeric',month:'long'});
  }
  function renderStory(force){
    const panel=$('panel-story'),grid=$('story-grid'),count=$('story-count'),empty=$('story-empty'),more=$('story-more');
    if(!panel||!grid||panel.classList.contains('hidden'))return;
    const visible=items.slice(0,limit);
    const sig=JSON.stringify([items.length,limit,visible.map(x=>[x.id,!!thumbs[x.id],x.autore,x.creata_il])]);
    if(sig===signature&&!force)return;
    signature=sig;
    count.textContent=items.length===1?'1 ricordo della festa':items.length+' ricordi della festa';
    empty.classList.toggle('hidden',items.length>0);
    more.classList.toggle('hidden',items.length<=limit);
    const frag=document.createDocumentFragment();
    visible.forEach(item=>{
      const print=document.createElement('button');print.type='button';print.className='story-print';
      const author=item.autore_nome||item.autore||'Invitato';
      print.setAttribute('aria-label','Apri la foto di '+author);
      const frame=document.createElement('span');frame.className='story-frame';
      if(thumbs[item.id]){
        const img=document.createElement('img');img.className='story-photo';img.loading='lazy';img.decoding='async';img.alt='Foto di '+author;
        img.src='data:image/jpeg;base64,'+thumbs[item.id];frame.append(img);
      }else{
        const ph=document.createElement('span');ph.className='story-photo-placeholder';ph.textContent='❦';ph.setAttribute('aria-hidden','true');frame.append(ph);
      }
      mountPhoto(frame);print.append(frame);
      const caption=document.createElement('span');caption.className='story-caption';caption.textContent=author;print.append(caption);
      const when=document.createElement('span');when.className='story-date';when.textContent=dateLabel(item.creata_il);if(when.textContent)print.append(when);
      print.addEventListener('click',()=>{if(openPhoto)openPhoto(item.id);});frag.append(print);
    });
    grid.replaceChildren(frag);
  }
  window.TittiStory={
    update:function(all,miniatures,open){
      items=Array.isArray(all)?all.slice().sort((a,b)=>String(a.creata_il||'').localeCompare(String(b.creata_il||''))):[];
      thumbs=miniatures||{};openPhoto=open;renderStory(false);
    },
    show:function(){renderStory(false);},
    mountPhoto:mountPhoto
  };
  function init(){
    const more=$('story-more');if(more)more.addEventListener('click',()=>{limit+=12;renderStory(true);});
    const story=$('story-grid');if(story)story.style.containerType='inline-size';
    // Subtle pointer parallax affects only the distant scene, never the interactive page layout.
    if(!reduced.matches&&matchMedia('(hover:hover) and (pointer:fine)').matches){
      let raf=0,x=0,y=0;
      document.addEventListener('pointermove',ev=>{
        if(ev.pointerType==='touch')return;
        x=(ev.clientX/Math.max(1,innerWidth)-.5);y=(ev.clientY/Math.max(1,innerHeight)-.5);
        if(!raf)raf=requestAnimationFrame(()=>{
          raf=0;const style=document.body.style;
          style.setProperty('--view-x',(-x*20).toFixed(2)+'px');style.setProperty('--view-y',(-y*12).toFixed(2)+'px');
          style.setProperty('--candle-x',(x*9).toFixed(2)+'px');style.setProperty('--candle-y',(y*5).toFixed(2)+'px');
        });
      },{passive:true});
    }
    // Ink appears one word at a time, without changing the actual accessible text.
    const challenge=$('challenge-text'),owner=$('challenge-owner'), main=$('view-main');
    const inkState=new WeakMap();
    function ink(node){
      if(!node||reduced.matches||!main||main.classList.contains('hidden')||(document.body.classList.contains('cover-visible')||document.body.classList.contains('mobile-overview-active')))return;
      if(main.getAttribute('data-mobile-page')!=='challenge'&&innerWidth<=820)return;
      const text=node.textContent;if(!text.trim())return;
      if(inkState.get(node)===text&&node.classList.contains('ink-writing')&&node.querySelector('.ink-word'))return;
      if(inkState.get(node)===text)return;
      inkState.set(node,text);
      const frag=document.createDocumentFragment();let i=0;
      for(const token of text.split(/(\s+)/)){
        if(!token)continue;
        if(/^\s+$/.test(token)){frag.append(document.createTextNode(token));continue;}
        const span=document.createElement('span');span.className='ink-word';span.textContent=token;
        span.style.setProperty('--ink-delay',Math.min(1150,i++*81+(node===challenge?180:0))+'ms');frag.append(span);
      }
      node.classList.add('ink-writing');node.replaceChildren(frag);
    }
    let inkFrame=0;
    function write(){if(inkFrame)return;inkFrame=requestAnimationFrame(()=>{inkFrame=0;ink(owner);ink(challenge);});}
    if(window.MutationObserver){
      [owner,challenge].filter(Boolean).forEach(n=>new MutationObserver(write).observe(n,{childList:true,subtree:true,characterData:true}));
      if(main)new MutationObserver(write).observe(main,{attributes:true,attributeFilter:['class','data-mobile-page']});
      new MutationObserver(write).observe(document.body,{attributes:true,attributeFilter:['class']});
    }
    write();
    // A real photo print travels toward its slot, lands, and is secured
    // by four archival corners. It runs only after a genuine sent status.
    const myGrid=$('my-photos-grid'),seen=new Map(),animated=new Set(),flightQueue=[];
    let flightBusy=false;
    const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
    function tileById(id){
      if(!myGrid)return null;
      for(const tile of myGrid.querySelectorAll('[data-memory-id]'))if(tile.dataset.memoryId===id)return tile;
      return null;
    }
    function visibleAlbum(){
      return !document.body.classList.contains('cover-visible')&&!document.body.classList.contains('mobile-overview-active')&&
        main&&!main.classList.contains('hidden')&&myGrid&&!myGrid.classList.contains('hidden')&&
        $('panel-mine')&&!$('panel-mine').classList.contains('hidden')&&
        (innerWidth>820||main.getAttribute('data-mobile-page')==='mine');
    }
    function dust(x,y){
      const s=document.createElement('span');s.className='memory-trail';s.setAttribute('aria-hidden','true');
      s.style.left=(x+(Math.random()-.5)*24)+'px';s.style.top=(y+(Math.random()-.5)*16)+'px';
      document.body.append(s);setTimeout(()=>s.remove(),800);
    }
    function landingSpark(r){
      const cx=r.x+r.width*.5,cy=r.y+r.height*.5;
      const ring=document.createElement('span');ring.className='memory-contact';ring.setAttribute('aria-hidden','true');
      Object.assign(ring.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});
      document.body.append(ring);setTimeout(()=>ring.remove(),880);
      const n=innerWidth<560?8:21;
      for(let i=0;i<n;i++){
        const s=document.createElement('span');s.className='memory-spark';s.setAttribute('aria-hidden','true');
        s.style.left=cx+'px';s.style.top=cy+'px';let a=i/n*Math.PI*2;
        const d=42+Math.random()*65;s.style.setProperty('--sx',(Math.cos(a)*d)+'px');s.style.setProperty('--sy',(Math.sin(a)*d-23)+'px');
        s.style.animationDelay=Math.random()*100+'ms';document.body.append(s);setTimeout(()=>s.remove(),1400);
      }
    }
    async function animatePrint(id){
      if(reduced.matches||!visibleAlbum())return;
      let tile=tileById(id),img=tile&&tile.querySelector('.photo-thumb-wrap img');
      if(!tile||!img||!tile.offsetParent)return;
      // On a phone bring the actual landing slot into view, without navigating elsewhere.
      let r=img.getBoundingClientRect();
      if(r.top<30||r.bottom>innerHeight-35){
        tile.scrollIntoView({block:'center',behavior:'smooth'});
        await wait(340);
      }
      if(!visibleAlbum())return;
      tile=tileById(id);img=tile&&tile.querySelector('.photo-thumb-wrap img');if(!img)return;
      r=img.getBoundingClientRect();
      if(r.width<20||r.height<20||r.bottom<0||r.top>innerHeight)return;
      tile.classList.add('memory-slot');
      const print=document.createElement('div');print.className='memory-flight';print.setAttribute('aria-hidden','true');
      const copy=document.createElement('img');copy.src=img.currentSrc||img.src;copy.alt='';print.append(copy);
      const left=r.left-7,top=r.top-7,width=r.width+14,height=r.height+14;
      Object.assign(print.style,{left:left+'px',top:top+'px',width:width+'px',height:height+'px'});
      document.body.append(print);
      const origin=$('demo-upload')||document.querySelector('.upload-actions');
      const from=origin&&origin.getBoundingClientRect();
      const cx=r.x+r.width/2,cy=r.y+r.height/2;
      const sx=(from&&from.top>=0&&from.bottom<innerHeight?from.x+from.width/2:innerWidth*.53)-cx;
      const sy=(from&&from.top>=0&&from.bottom<innerHeight?from.y+from.height/2:Math.max(45,innerHeight*.16))-cy;
      const startY=Math.min(-75,sy-45);
      let animation=null,dustTimer=null;
      try{
        if(typeof print.animate==='function'){
          animation=print.animate([
            {transform:'translate3d('+sx+'px,'+startY+'px,0) rotate(-13deg) scale(1.02)',opacity:0,offset:0},
            {transform:'translate3d('+(sx*.70)+'px,'+(startY*.75-24)+'px,0) rotate(-8deg) scale(1.20)',opacity:1,offset:.27},
            {transform:'translate3d('+(-sx*.10)+'px,'+(startY*.18)+'px,0) rotate(3deg) scale(1.045)',opacity:1,offset:.72},
            {transform:'translate3d(0,2px,0) rotate(0deg) scale(.99)',opacity:1,offset:.91},
            {transform:'none',opacity:1,offset:1}
          ],{duration:1380,easing:'cubic-bezier(.27,.58,.23,1)',fill:'forwards'});
          let tick=0;const mobile=innerWidth<=820,step=mobile?150:80,flightStart=performance.now();
          dustTimer=setInterval(()=>{
            if(!visibleAlbum()||++tick>(mobile?7:15)){clearInterval(dustTimer);dustTimer=null;return;}
            if(mobile){
              // Approximate the print's trail without reading layout during a
              // composited transform. The paper and the gold corners stay exact.
              const p=Math.min(1,(performance.now()-flightStart)/1380),ease=1-Math.pow(1-p,2);
              dust(left+width*.22+sx*(1-ease),top+height*.78+startY*(1-ease));
            }else{
              const rr=print.getBoundingClientRect();dust(rr.x+rr.width*.15,rr.y+rr.height*.79);dust(rr.x+rr.width*.8,rr.y+rr.height*.2);
            }
          },step);
          await Promise.race([animation.finished.catch(()=>{}),wait(1500)]);
        }else await wait(180);
      }finally{
        if(dustTimer)clearInterval(dustTimer);
        if(animation)animation.cancel();print.remove();
        // Renders from upload status can replace all tile nodes during flight.
        // Look up the current one again and always clear the visual placeholder.
        tile.classList.remove('memory-slot');
        const live=tileById(id);
        if(live){live.classList.remove('memory-slot');
          if(visibleAlbum()){live.classList.add('memory-secured');landingSpark(live.querySelector('.photo-thumb-wrap').getBoundingClientRect());setTimeout(()=>live.classList.remove('memory-secured'),1000);}
        }
      }
    }
    async function drainFlights(){
      if(flightBusy)return;flightBusy=true;
      try{
        while(flightQueue.length){const id=flightQueue.shift();try{await animatePrint(id);}catch(e){const tile=tileById(id);if(tile)tile.classList.remove('memory-slot');}}
      }finally{flightBusy=false;}
    }
    function watchPrints(){
      if(!myGrid)return;
      for(const tile of myGrid.querySelectorAll('[data-memory-id]')){
        const wrap=tile.querySelector('.photo-thumb-wrap');mountPhoto(wrap);
        const id=tile.dataset.memoryId,status=tile.dataset.memoryStatus,previous=seen.get(id);
        seen.set(id,status);
        if(previous&&previous!=='sent'&&status==='sent'&&!animated.has(id)){
          animated.add(id);
          if(!reduced.matches&&visibleAlbum()){flightQueue.push(id);drainFlights();}
        }
      }
    }
    if(myGrid&&window.MutationObserver){new MutationObserver(watchPrints).observe(myGrid,{childList:true});watchPrints();}
    const galleryGrid=$('gallery-grid');
    function mountGallery(){if(galleryGrid)galleryGrid.querySelectorAll('.gallery-tile').forEach(mountPhoto);}
    if(galleryGrid&&window.MutationObserver){new MutationObserver(mountGallery).observe(galleryGrid,{childList:true});mountGallery();}
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
