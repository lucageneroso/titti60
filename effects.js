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
    const lightPhone=isNarrow&&((navigator.deviceMemory&&navigator.deviceMemory<=3)||(navigator.hardwareConcurrency&&navigator.hardwareConcurrency<=4));
    const count = isNarrow ? (lightPhone?17:22) : 42;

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
  let context=null,sound=true,ambientMaster=null,ambientSources=[];
  let resumeWork=null;
  // Quiet, original synthesized wind and fireplace. No autoplay, no network,
  // and stop all looping sources when the user turns ambience off.
  function stopAmbience(){
    ambientSources.forEach(n=>{try{n.stop();n.disconnect();}catch(e){}});ambientSources=[];
    if(ambientMaster){try{ambientMaster.disconnect();}catch(e){}ambientMaster=null;}
  }
  // Prepare the synthesized sound in small batches, rather than blocking the
  // first touch to open the cover. Reuse the buffers when returning to the site.
  let ambienceBuffers=null,ambienceWork=null,rustleBuffer=null;
  function prepareAmbience(){
    if(ambienceBuffers)return Promise.resolve(ambienceBuffers);
    if(ambienceWork)return ambienceWork;
    const rate=context.sampleRate;
    ambienceWork=new Promise((resolve,reject)=>{
      try{
        const wind=context.createBuffer(1,rate*6,rate), fire=context.createBuffer(1,rate*8,rate);
        const w=wind.getChannelData(0),f=fire.getChannelData(0);
        let wi=0,fi=0,last=0,envelope=0,rumble=0;
        function chunk(){
          try{
            const wEnd=Math.min(w.length,wi+24576);
            for(;wi<wEnd;wi++){last=.985*last+.015*(Math.random()*2-1);w[wi]=last*(.66+.23*Math.sin(2*Math.PI*wi/w.length));}
            if(wi===w.length){
              const fEnd=Math.min(f.length,fi+24576);
              for(;fi<fEnd;fi++){
                if(Math.random()<.00042)envelope=.13+Math.random()*.42;
                envelope*=.991;const n=Math.random()*2-1;rumble=rumble*.996+n*.004;
                f[fi]=n*envelope*.34+rumble*.45;
              }
            }
            if(fi===f.length){ambienceBuffers={wind,fire};resolve(ambienceBuffers)}
            else setTimeout(chunk,0);
          }catch(e){reject(e)}
        }
        setTimeout(chunk,0);
      }catch(e){reject(e)}
    }).then(buffers=>{ambienceWork=null;return buffers},err=>{ambienceWork=null;throw err});
    return ambienceWork;
  }
  function startAmbience(){
    if(!context||context.state!=='running'||ambientMaster||!sound||document.hidden)return;
    if(!ambienceBuffers){prepareAmbience().then(startAmbience).catch(()=>{});return}
    try{
      const t=context.currentTime;
      ambientMaster=context.createGain();ambientMaster.gain.setValueAtTime(0,t);
      ambientMaster.gain.linearRampToValueAtTime(.12,t+1.3);ambientMaster.connect(context.destination);
      const ws=context.createBufferSource(),wf=context.createBiquadFilter();ws.buffer=ambienceBuffers.wind;ws.loop=true;wf.type='lowpass';wf.frequency.value=480;
      ws.connect(wf).connect(ambientMaster);ws.start();ambientSources.push(ws);
      const fs=context.createBufferSource(),ff=context.createBiquadFilter();fs.buffer=ambienceBuffers.fire;fs.loop=true;ff.type='lowpass';ff.frequency.value=2300;
      fs.connect(ff).connect(ambientMaster);fs.start();ambientSources.push(fs);
    }catch(e){stopAmbience();}
  }
  // Audio is enabled by default. Unlock it on the first permitted user gesture;
  // mobile browsers can refuse autoplay before a tap. The mute button stays usable.
  function unlockAudio(){
    if(!sound)return Promise.resolve(false);
    const AC=window.AudioContext||window.webkitAudioContext;
    if(!AC)return Promise.resolve(false);
    try{
      // Construction and resume happen immediately inside the actual gesture.
      context=context||new AC();
      if(context.state==='running'){startAmbience();return Promise.resolve(true);}
      if(resumeWork){try{context.resume().catch(()=>{});}catch(_){}return resumeWork;}
      resumeWork=context.resume().then(()=>{resumeWork=null;startAmbience();return context.state==='running';}).catch(()=>{resumeWork=null;return false;});
      return resumeWork;
    }catch(e){return Promise.resolve(false);}
  }
  function rustleNow(){
    if(!sound||!context||context.state!=='running')return;
    try{
      const t=context.currentTime,len=Math.floor(context.sampleRate*.48);
      if(!rustleBuffer){
        rustleBuffer=context.createBuffer(1,len,context.sampleRate);const data=rustleBuffer.getChannelData(0);
        for(let i=0;i<len;i++){const p=i/len;data[i]=(Math.random()*2-1)*Math.pow(Math.sin(Math.PI*p),1.6)*(.62+.38*Math.sin(p*32));}
      }
      const source=context.createBufferSource(),filter=context.createBiquadFilter(),gain=context.createGain();
      source.buffer=rustleBuffer;source.playbackRate.value=.96+Math.random()*.08;filter.type='bandpass';filter.frequency.setValueAtTime(1900,t);filter.frequency.exponentialRampToValueAtTime(650,t+.46);filter.Q.value=.7;
      gain.gain.value=.085;source.connect(filter).connect(gain).connect(context.destination);
      source.onended=()=>{try{source.disconnect();filter.disconnect();gain.disconnect()}catch(_){}};source.start();
    }catch(e){}
  }
  function pageRustle(){
    if(!sound)return;
    if(context&&context.state==='running'){rustleNow();return;}
    unlockAudio().then(ok=>{if(ok&&sound)rustleNow();});
  }
  function initSound(){
    const toggle=document.getElementById('book-sound');if(!toggle)return;
    const AC=window.AudioContext||window.webkitAudioContext;
    if(!AC){toggle.hidden=true;return;}
    function label(){
      toggle.setAttribute('aria-pressed',String(sound));
      toggle.setAttribute('aria-label',sound?'Disattiva i suoni ambientali':'Attiva i suoni ambientali e il fruscio delle pagine');
      toggle.querySelector('.sound-state').textContent=sound?'on':'off';
      toggle.title=sound?'Atmosfera attiva: il browser può richiedere il primo tocco.':'Atmosfera disattivata';
    }
    function onGesture(e){
      if(e.target&&e.target.closest&&e.target.closest('#book-sound'))return;
      if(sound&&(!context||context.state!=='running'))unlockAudio();
    }
    // A click is important on Safari, where pointerdown alone may be insufficient.
    document.addEventListener('pointerdown',onGesture,{capture:true,passive:true});
    document.addEventListener('click',onGesture,true);
    document.addEventListener('keydown',onGesture,true);
    toggle.addEventListener('click',async function(){
      sound=!sound;label();
      if(!sound){stopAmbience();return;}
      if(await unlockAudio())rustleNow();
    });
    label();
    // Try autoplay only where allowed. A first gesture retries the unlock.
    unlockAudio();
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden)stopAmbience();
      else if(sound&&context)unlockAudio();
    });
  }
  window.TITTI60_FX = {burstVote:burstVote,pageRustle:pageRustle};

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function(){initSnow();initSound();});
  } else {
    initSnow();initSound();
  }
})();
