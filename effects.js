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
    const count = isNarrow ? 12 : 22;

    for (let i = 0; i < count; i++) {
      const flake = document.createElement('span');
      const isSpark = i % 7 === 0;
      flake.className = 'snowflake' + (isSpark ? ' is-gold' : '');

      const size = isSpark ? (3 + Math.random() * 3) : (2 + Math.random() * 3.5);
      const left = Math.random() * 100;
      const duration = 13 + Math.random() * 14;
      const delay = -Math.random() * duration;
      const drift = (Math.random() - 0.5) * 60;
      const opacity = isSpark ? (0.35 + Math.random() * 0.35) : (0.25 + Math.random() * 0.43);

      flake.style.width = size.toFixed(1) + 'px';
      flake.style.height = size.toFixed(1) + 'px';
      flake.style.left = left.toFixed(2) + '%';
      flake.style.opacity = opacity.toFixed(2);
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

  window.TITTI60_FX = {
    burstVote: burstVote,
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSnow);
  } else {
    initSnow();
  }
})();
