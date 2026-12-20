/**
 * Piccoli dettagli poetici: neve lieve d'inverno e scintille al voto.
 * Leggerissimo, solo CSS animations, rispetta "prefers-reduced-motion".
 */
(function () {
  'use strict';

  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function initSnow() {
    if (reduced || !document.body) return;
    if (document.querySelector('.snow-layer')) return;
    const hero = document.body;

    const layer = document.createElement('div');
    layer.className = 'snow-layer no-print';
    layer.setAttribute('aria-hidden', 'true');

    const isNarrow = window.innerWidth < 560;
    const count = isNarrow ? 22 : 42;

    for (let i = 0; i < count; i++) {
      const flake = document.createElement('span');
      const isSpark = i % 8 === 0;
      const isCrystal = !isSpark && i % 5 === 0;
      const near = i % 4 === 1;
      flake.className = 'snowflake' + (isSpark ? ' is-gold' : '') + (isCrystal ? ' is-crystal' : '') + (near ? ' is-near' : '');
      const size = isCrystal ? (9 + Math.random() * 8) : isSpark ? (2 + Math.random() * 2.7) : near ? (4 + Math.random()*4) : (1.8 + Math.random() * 2.5);
      if (isCrystal) { flake.textContent='❄';flake.style.fontSize=size.toFixed(1)+'px'; }
      const left = Math.random() * 100;
      const duration = (near?10:17) + Math.random() * 12;
      const delay = -Math.random() * duration;
      const drift = (Math.random() - 0.5) * 60;
      const opacity = isSpark ? (.45 + Math.random()*.35) : isCrystal ? (.52+Math.random()*.3) : (.45+Math.random()*.35);

      flake.style.width = size.toFixed(1) + 'px';
      flake.style.height = size.toFixed(1) + 'px';
      flake.style.left = left.toFixed(2) + '%';
      flake.style.opacity = opacity.toFixed(2);
      flake.style.setProperty('--flake-opacity',opacity.toFixed(2));
      flake.style.animationDuration = duration.toFixed(2) + 's';
      flake.style.animationDelay = delay.toFixed(2) + 's';
      flake.style.setProperty('--drift', drift.toFixed(1) + 'px');

      layer.appendChild(flake);
    }

    hero.appendChild(layer);
  }

  function burstVote(anchorEl) {
    if (reduced || !anchorEl || !anchorEl.getBoundingClientRect) return;
    const rect = anchorEl.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const symbols = ['♥', '✦', '♥', '✿', '✦', '♥'];

    for (let i = 0; i < symbols.length; i++) {
      const p = document.createElement('span');
      p.className = 'vote-spark';
      p.textContent = symbols[i];
      p.setAttribute('aria-hidden', 'true');

      const angle = (Math.PI * 2 * i) / symbols.length - Math.PI / 2;
      const dist = 28 + Math.random() * 24;
      p.style.left = cx + 'px';
      p.style.top = cy + 'px';
      p.style.setProperty('--tx', (Math.cos(angle) * dist).toFixed(1) + 'px');
      p.style.setProperty('--ty', (Math.sin(angle) * dist - 14).toFixed(1) + 'px');
      p.style.color = i % 2 === 0 ? '#E8C56E' : '#C62845';

      document.body.appendChild(p);
      setTimeout(function () {
        if (p.parentNode) p.parentNode.removeChild(p);
      }, 900);
    }
  }

  // Optional synthesized rustle, no remote sound assets or autoplay.
  let context=null,sound=false;
  function pageRustle(){
    if(!sound||!context||context.state!=='running')return;
    try{
      const t=context.currentTime,len=Math.floor(context.sampleRate*.34);
      const buffer=context.createBuffer(1,len,context.sampleRate),data=buffer.getChannelData(0);
      for(let i=0;i<len;i++){const p=i/len;data[i]=(Math.random()*2-1)*Math.pow(Math.sin(Math.PI*p),1.6)*(.62+.38*Math.sin(p*32));}
      const source=context.createBufferSource(),filter=context.createBiquadFilter(),gain=context.createGain();
      source.buffer=buffer;filter.type='bandpass';filter.frequency.setValueAtTime(1900,t);filter.frequency.exponentialRampToValueAtTime(650,t+.34);filter.Q.value=.7;
      gain.gain.value=.09;source.connect(filter).connect(gain).connect(context.destination);source.start();
    }catch(e){}
  }
  function initSound(){
    const toggle=document.getElementById('book-sound');if(!toggle)return;
    const AC=window.AudioContext||window.webkitAudioContext;
    if(!AC){toggle.hidden=true;return;}
    toggle.addEventListener('click',async function(){
      if(sound){sound=false;}else{
        try{context=context||new AC();await context.resume();sound=context.state==='running';}catch(e){sound=false;}
      }
      toggle.setAttribute('aria-pressed',String(sound));toggle.setAttribute('aria-label',sound?'Disattiva il suono delle pagine':'Attiva il suono delle pagine');
      toggle.querySelector('.sound-state').textContent=sound?'on':'off';
      if(sound)pageRustle();
    });
  }
  window.TITTI60_FX = {burstVote:burstVote,pageRustle:pageRustle};

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function(){initSnow();initSound();});
  } else {
    initSnow();initSound();
  }
})();
