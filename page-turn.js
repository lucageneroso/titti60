/*
 * Titti — sfogliare un foglio vero.
 * Una superficie articolata in strisce 3D con fronte, retro e ombre.
 * Nessuna dipendenza esterna: le istantanee sono cloni DOM temporanei, inerti
 * e privi di ID/nome. Nessuna fotografia o informazione lascia il browser.
 */
(function (global) {
  'use strict';
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function geometry(p, width, count) {
    p = clamp(p, 0, 1);
    var step = width / count, x = 0, z = 0, out = [];
    // The fold develops at the free edge and moves towards the spine.
    var curl = Math.sin(Math.PI * p) * 1.95;
    for (var i = 0; i < count; i++) {
      var t = (i + 0.5) / count;
      var angle = -Math.PI * p - curl * (t - 0.5);
      out.push({x:x, z:z, angle:angle, width:step});
      x += step * Math.cos(angle);
      z -= step * Math.sin(angle);
    }
    return out;
  }
  function ease(t) { return t < 0.5 ? 4*t*t*t : 1 - Math.pow(-2*t + 2, 3)/2; }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {geometry:geometry, ease:ease}; return;
  }
  var doc = global.document;
  var motion = global.matchMedia ? global.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var current = null;
  var props = ('display position top right bottom left box-sizing width height min-width min-height max-width max-height ' +
    'margin-top margin-right margin-bottom margin-left padding-top padding-right padding-bottom padding-left ' +
    'font-family font-size font-weight font-style line-height letter-spacing text-align text-transform text-decoration text-indent white-space overflow-wrap word-break ' +
    'color background-color background-image background-size background-position background-repeat background-attachment background-blend-mode ' +
    'border-top border-right border-bottom border-left border-radius box-shadow opacity visibility overflow-x overflow-y ' +
    'flex-direction flex-grow flex-shrink flex-basis flex-wrap justify-content align-items align-content align-self ' +
    'grid-template-columns grid-template-rows grid-auto-flow grid-column grid-row column-gap row-gap ' +
    'object-fit object-position aspect-ratio mix-blend-mode clip-path mask-image -webkit-mask-image').split(' ');
  function enabled() {
    return !(motion && motion.matches) &&
      !!(global.requestAnimationFrame && global.CSS && CSS.supports('transform-style','preserve-3d'));
  }
  function sanitize(el) {
    if (!el || el.nodeType !== 1) return;
    if (el.hasAttribute('id')) {
      el.setAttribute('data-turn-original-id',el.getAttribute('id'));
      el.removeAttribute('id');
    }
    ['name','for','form','aria-controls','aria-labelledby','aria-describedby','autofocus','tabindex','contenteditable'].forEach(function (a) {el.removeAttribute(a);});
    Array.prototype.slice.call(el.attributes || []).forEach(function (a) {
      if (/^on/i.test(a.name)) el.removeAttribute(a.name);
    });
  }
  function capture(node, options) {
    if (!node || !node.getBoundingClientRect) return null;
    options = options || {};
    var r = node.getBoundingClientRect();
    if (r.width < 40 || r.height < 30) return null;
    var clip = options.clipTop != null ? options.clipTop : Math.max(0, -r.top);
    var top = options.top != null ? options.top : Math.max(r.top, 0);
    var h = Math.min(r.height - clip, options.height || Math.max(40, global.innerHeight - top + 64));
    if (h < 35) return null;
    var limitBottom = r.top + clip + h + 18, limitTop = r.top + clip - 18;
    var budget = 245;
    function freeze(n, root) {
      if (n.nodeType === 3) return doc.createTextNode(n.nodeValue);
      if (n.nodeType !== 1 || /^(SCRIPT|STYLE|IFRAME|VIDEO|AUDIO|CANVAS)$/.test(n.tagName)) return null;
      if (n.classList && (n.classList.contains('page-turn-corner') || n.classList.contains('page-turn-layer'))) return null;
      if (--budget < 0) return null;
      var c = n.cloneNode(false);
      sanitize(c);
      if (n.namespaceURI === 'http://www.w3.org/2000/svg') {
        c = n.cloneNode(true); sanitize(c);
        Array.prototype.forEach.call(c.querySelectorAll('*'),sanitize);
        return c;
      }
      var cs = global.getComputedStyle(n), nr = n.getBoundingClientRect();
      props.forEach(function (prop) {
        var value = cs.getPropertyValue(prop);
        if (value) c.style.setProperty(prop,value);
      });
      c.style.setProperty('animation','none','important');
      c.style.setProperty('transition','none','important');
      c.style.setProperty('transform','none','important');
      c.style.setProperty('pointer-events','none','important');
      if (cs.position === 'sticky' || cs.position === 'fixed') {
        c.style.position = 'relative'; c.style.top='auto';c.style.bottom='auto';
      }
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(n.tagName)) {
        if (n.type !== 'file') { try { c.value=n.value; } catch (_) {} }
        if ('checked' in n) c.checked=n.checked;
      }
      if (n.tagName === 'IMG') {
        if (n.currentSrc) c.src=n.currentSrc;
        c.loading='eager';
      }
      // Hidden/below-fold nodes have no visible ink: preserve their box only.
      var empty = !root && (cs.display==='none' || nr.top > limitBottom || nr.bottom < limitTop);
      if (!empty) Array.prototype.forEach.call(n.childNodes,function (child) {
        var copy=freeze(child,false); if(copy)c.appendChild(copy);
      });
      return c;
    }
    var clone = freeze(node,true);
    if (!clone) return null;
    clone.classList.add('turn-frozen-page');
    clone.setAttribute('aria-hidden','true');
    clone.inert=true;
    clone.style.setProperty('position','absolute','important');
    clone.style.setProperty('width',r.width+'px','important');
    clone.style.setProperty('height',r.height+'px','important');
    clone.style.setProperty('margin','0','important');
    clone.style.setProperty('min-height','0','important');
    clone.style.setProperty('max-height','none','important');
    clone.style.setProperty('max-width','none','important');
    clone.style.setProperty('overflow','hidden','important');
    clone.style.setProperty('left','0','important');
    clone.style.setProperty('top',(-clip)+'px','important');
    return {node:clone,x:options.x != null?options.x:r.left,y:top,w:r.width,h:h,clip:clip,fullHeight:r.height};
  }
  function copyIn(snapshot, parent, x) {
    if (!snapshot) return;
    var copy = snapshot.node.cloneNode(true);
    copy.style.setProperty('left',(-x)+'px','important');
    parent.appendChild(copy);
  }
  function element(className,parent) {
    var e=doc.createElement('div');e.className=className;
    if(parent)parent.appendChild(e);return e;
  }
  function makePlane(snapshot, layer, ref) {
    if(!snapshot)return null;
    var plane=element('turn-underlay',layer);
    plane.style.left=ref.x+'px';plane.style.top=ref.y+'px';
    plane.style.width=ref.w+'px';plane.style.height=ref.h+'px';
    copyIn(snapshot,plane,0);return plane;
  }
  function open(config) {
    finish();
    var ref=config.ref, front=config.front, back=config.back;
    if (!enabled() || !ref || !front) return null;
    var count = global.innerWidth <= 820 ? 9 : 13;
    var layer=element('page-turn-layer',doc.body);
    layer.setAttribute('aria-hidden','true');layer.inert=true;
    layer.style.perspectiveOrigin=(ref.x+'px '+(ref.y+Math.min(ref.h,global.innerHeight)*0.43)+'px');
    var under=makePlane(config.underlay,layer,ref);
    var shadow=element('turn-shadow',layer);
    shadow.style.left=ref.x+'px';shadow.style.top=ref.y+'px';shadow.style.width=ref.w+'px';shadow.style.height=ref.h+'px';
    var shadowLeft=element('turn-shadow turn-shadow-left',layer);
    shadowLeft.style.left=(ref.x-ref.w)+'px';shadowLeft.style.top=ref.y+'px';
    shadowLeft.style.width=ref.w+'px';shadowLeft.style.height=ref.h+'px';
    var sheet=element('turn-sheet',layer);
    sheet.style.left=ref.x+'px';sheet.style.top=ref.y+'px';sheet.style.height=ref.h+'px';sheet.style.width=ref.w+'px';
    var strips=[], dw=ref.w/count;
    for(var i=0;i<count;i++){
      var strip=element('turn-strip',sheet);
      strip.style.width=(dw+(i===count-1?0:0.65))+'px';strip.style.height=ref.h+'px';
      var face=element('turn-face turn-front',strip);
      var reverse=element('turn-face turn-back',strip);
      copyIn(front,face,i*dw);
      copyIn(back,reverse,ref.w-(i+1)*dw);
      var fs=element('turn-ink-shadow',face),bs=element('turn-ink-shadow',reverse);
      if(i===count-1){element('turn-paper-edge',face);}
      strips.push({el:strip,frontShade:fs,backShade:bs});
    }
    var state={layer:layer,under:under,shadow:shadow,shadowLeft:shadowLeft,sheet:sheet,strips:strips,ref:ref,count:count,
      frame:0,p:config.start||0,direction:config.direction||1,done:null};
    current=state;
    paint(state,state.p);return state;
  }
  function paint(state,p) {
    if(!state || current!==state)return;
    state.p=clamp(p,0,1);
    var g=geometry(state.p,state.ref.w,state.count);
    var mid=Math.sin(Math.PI*state.p);
    g.forEach(function(s,i){
      var strip=state.strips[i];
      strip.el.style.transform='translate3d('+s.x.toFixed(3)+'px,0,'+s.z.toFixed(3)+'px) rotateY('+s.angle.toFixed(5)+'rad)';
      var shade=clamp(mid*(0.06 + 0.25*Math.pow(Math.sin(s.angle),2) + (1-i/state.count)*0.10),0,0.42);
      strip.frontShade.style.opacity=shade.toFixed(3);
      strip.backShade.style.opacity=(shade*0.76).toFixed(3);
    });
    state.shadow.style.opacity=(mid*0.58*(1-state.p)).toFixed(3);
    state.shadowLeft.style.opacity=(mid*0.53*state.p).toFixed(3);
    state.shadow.style.background='linear-gradient(90deg, rgba(48,27,15,.45), rgba(59,35,17,.19) '+Math.round(30+30*state.p)+'%, transparent 100%)';
    state.shadow.style.transform='scaleX('+Math.max(.05,Math.abs(Math.cos(Math.PI*state.p))).toFixed(3)+')';
    state.shadowLeft.style.background='linear-gradient(270deg,rgba(48,27,15,.44),rgba(59,35,17,.15) 48%,transparent 100%)';
    state.shadowLeft.style.transformOrigin='right center';
    state.shadowLeft.style.transform='scaleX('+Math.max(.05,Math.abs(Math.cos(Math.PI*state.p))).toFixed(3)+')';
  }
  function finish() {
    var state=current;
    if(!state)return;
    current=null;
    if(state.frame) global.cancelAnimationFrame(state.frame);
    state.layer.remove();
    if(state.done){var f=state.done;state.done=null;f();}
  }
  function animate(state,target,time,done) {
    if(!state || current!==state){if(done)done();return;}
    if(state.frame)global.cancelAnimationFrame(state.frame);
    state.done=done||null;
    var start=state.p, begin=performance.now(), duration=Math.max(100,time||740);
    function tick(now){
      if(current!==state)return;
      var t=clamp((now-begin)/duration,0,1);
      paint(state,start+(target-start)*ease(t));
      if(t<1)state.frame=global.requestAnimationFrame(tick);
      else finish();
    }
    state.frame=global.requestAnimationFrame(tick);
  }
  function play(config) {
    if(!enabled())return false;
    var backward=config.direction<0;
    var state=open({ref:config.old,front:backward?config.next:config.old,
      back:config.facing||(backward?config.old:config.next),
      underlay:backward?config.old:null,direction:config.direction,start:backward?1:0});
    if(!state)return false;
    if(global.TITTI60_FX&&global.TITTI60_FX.pageRustle)global.TITTI60_FX.pageRustle();
    animate(state,backward?0:1,config.duration||850);return true;
  }
  function beginDrag(config) {
    if(!enabled())return null;
    var backward=config.direction<0;
    return open({ref:config.old,front:backward?(config.next||config.old):config.old,
      back:config.facing||(config.next||config.old),
      underlay:backward?config.old:config.next,direction:config.direction,start:backward?1:0});
  }
  function drag(state,amount) { if(state)paint(state,state.direction<0?1-clamp(amount,0,1):clamp(amount,0,1)); }
  function settle(state,committed) {
    if(!state || current!==state)return;
    if(committed && state.direction>0 && state.under){state.under.remove();state.under=null;}
    var endpoint=state.direction<0?(committed?0:1):(committed?1:0);
    if(committed&&global.TITTI60_FX&&global.TITTI60_FX.pageRustle)global.TITTI60_FX.pageRustle();
    animate(state,endpoint,Math.max(180,580*Math.abs(endpoint-state.p)));
  }
  // Make a visual, detached preview of a page that is not active yet (drag).
  function ghost(node, page, ref) {
    if(!node || !ref)return null;
    var clone=node.cloneNode(true);
    var mine=clone.querySelector('#panel-mine'), gallery=clone.querySelector('#panel-gallery'), story=clone.querySelector('#panel-story');
    if(mine && gallery){
      mine.classList.toggle('hidden',page!=='mine');
      gallery.classList.toggle('hidden',page!=='gallery');
      if(story)story.classList.toggle('hidden',page!=='story');
      var mt=clone.querySelector('#tab-mine'), gt=clone.querySelector('#tab-gallery');
      if(mt)mt.classList.toggle('is-active',page!=='gallery');
      if(gt)gt.classList.toggle('is-active',page==='gallery');
      var st=clone.querySelector('#tab-story');if(st)st.classList.toggle('is-active',page==='story');
    }
    if(global.innerWidth<=820){
      var tabs=clone.querySelector('.tabs');if(tabs)tabs.style.display='none';
    }
    var staging=element('turn-ghost-staging',doc.body);
    staging.setAttribute('aria-hidden','true');staging.inert=true;
    sanitize(clone);Array.prototype.forEach.call(clone.querySelectorAll('*'),sanitize);
    Array.prototype.forEach.call(clone.querySelectorAll('.page-turn-corner'),function(e){e.remove();});
    clone.classList.remove('hidden');
    clone.style.cssText+=';display:block!important;width:'+ref.w+'px!important;min-height:'+ref.h+'px!important;';
    staging.appendChild(clone);
    var result=capture(clone,{x:ref.x,top:ref.y,clipTop:0,height:ref.h});
    staging.remove();return result;
  }
  if(motion && motion.addEventListener)motion.addEventListener('change',function(e){if(e.matches)finish();});
  global.addEventListener('resize',finish);
  global.TittiBookTurn={enabled:enabled,capture:capture,ghost:ghost,play:play,beginDrag:beginDrag,drag:drag,settle:settle,finish:finish,isActive:function(){return !!current;}};
})(typeof window !== 'undefined' ? window : globalThis);
