(function () {
  'use strict';

  const CONFIG = window.TITTI60_CONFIG || {};
  const API_URL = String(CONFIG.API_URL || '').trim();
  const SESSION_PWD_KEY = 'titti60_admin_pwd';
  const THUMB_BATCH_SIZE = 12;

  const state = {
    password: '',
    dashboard: null,
    activeTab: 'control',
    photoFilter: 'all',
    thumbs: {},       // { [fotoId]: base64 }
    fullCache: {},    // { [fotoId]: dataUrl }
    fetchingThumbs: false,

    awards: [],
    ceremonyIndex: 0,
    ceremonyRevealed: false,

    slidePhotos: [],
    slideIndex: 0,
    slidePlaying: true,
    slideTimer: null,
    slideRefreshTimer: null,
    slideSeq: 0,
  };

  const el = {
    heroTitle: document.getElementById('admin-hero-title'),
    viewLogin: document.getElementById('admin-view-login'),
    formLogin: document.getElementById('form-login'),
    inputPassword: document.getElementById('input-admin-password'),
    loginAlert: document.getElementById('login-alert'),
    btnLogin: document.getElementById('btn-login'),

    viewPanel: document.getElementById('admin-view-panel'),
    adminAlert: document.getElementById('admin-alert'),
    btnRefresh: document.getElementById('btn-admin-refresh'),
    btnLogout: document.getElementById('btn-admin-logout'),
    tabBtns: document.querySelectorAll('.admin-tab-btn'),

    panelControl: document.getElementById('tab-panel-control'),
    panelPhotos: document.getElementById('tab-panel-photos'),
    panelPeople: document.getElementById('tab-panel-people'),
    panelQr: document.getElementById('tab-panel-qr'),

    statPartecipanti: document.getElementById('stat-partecipanti'),
    statSfide: document.getElementById('stat-sfide'),
    statFoto: document.getElementById('stat-foto'),
    statVoti: document.getElementById('stat-voti'),

    votingBox: document.getElementById('voting-control-box'),
    votingTitle: document.getElementById('voting-control-title'),
    votingDesc: document.getElementById('voting-control-desc'),
    btnToggleVoting: document.getElementById('btn-toggle-voting'),
    btnOpenCeremony: document.getElementById('btn-open-ceremony'),
    btnOpenSlideshow: document.getElementById('btn-open-slideshow'),
    btnGoQr: document.getElementById('btn-go-qr'),

    photoFilterBtns: document.querySelectorAll('[data-photo-filter]'),
    photosCount: document.getElementById('admin-photos-count'),
    photosEmpty: document.getElementById('admin-photos-empty'),
    photosGrid: document.getElementById('admin-photos-grid'),

    inputSearchPeople: document.getElementById('input-search-people'),
    freeChallengesInfo: document.getElementById('free-challenges-info'),
    peopleList: document.getElementById('admin-people-list'),

    inputQrBaseUrl: document.getElementById('input-qr-base-url'),
    btnGenerateQr: document.getElementById('btn-generate-qr'),
    btnPrintQr: document.getElementById('btn-print-qr'),
    btnCopyQrUrl: document.getElementById('btn-copy-qr-url'),
    qrAlert: document.getElementById('qr-alert'),
    qrPosterTitle: document.getElementById('qr-poster-title'),
    qrSvgWrap: document.getElementById('qr-svg-wrap'),
    qrUrlPreview: document.getElementById('qr-url-preview'),

    overlayCeremony: document.getElementById('overlay-ceremony'),
    ceremonyProgress: document.getElementById('ceremony-progress'),
    btnCeremonyClose: document.getElementById('btn-ceremony-close'),
    ceremonyCatTitle: document.getElementById('ceremony-cat-title'),
    ceremonyCatSub: document.getElementById('ceremony-cat-sub'),
    btnCeremonyReveal: document.getElementById('btn-ceremony-reveal'),
    ceremonyWinners: document.getElementById('ceremony-winners'),
    ceremonyEmpty: document.getElementById('ceremony-empty'),
    btnCeremonyPrev: document.getElementById('btn-ceremony-prev'),
    btnCeremonyNext: document.getElementById('btn-ceremony-next'),

    overlaySlideshow: document.getElementById('overlay-slideshow'),
    slideshowImg: document.getElementById('slideshow-img'),
    slideshowLoading: document.getElementById('slideshow-loading'),
    slideshowAuthor: document.getElementById('slideshow-author'),
    slideshowSub: document.getElementById('slideshow-sub'),
    slideshowCounter: document.getElementById('slideshow-counter'),
    btnSlidePrev: document.getElementById('btn-slide-prev'),
    btnSlideToggle: document.getElementById('btn-slide-toggle'),
    btnSlideNext: document.getElementById('btn-slide-next'),
    selectSlideSpeed: document.getElementById('select-slide-speed'),
    btnSlideFullscreen: document.getElementById('btn-slide-fullscreen'),
    btnSlideClose: document.getElementById('btn-slide-close'),
  };

  function init() {
    bindEvents();
    prefillQrBaseUrl();

    try {
      const saved = sessionStorage.getItem(SESSION_PWD_KEY);
      if (saved) {
        state.password = saved;
        loadDashboard(true);
      }
    } catch (e) {}
  }

  function bindEvents() {
    el.formLogin.addEventListener('submit', onLoginSubmit);
    el.btnRefresh.addEventListener('click', function () { loadDashboard(false); });
    el.btnLogout.addEventListener('click', onLogout);

    el.tabBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        switchTab(btn.getAttribute('data-tab'));
      });
    });

    el.btnToggleVoting.addEventListener('click', onToggleVoting);
    el.btnOpenCeremony.addEventListener('click', openCeremony);
    el.btnOpenSlideshow.addEventListener('click', openSlideshow);
    el.btnGoQr.addEventListener('click', function () { switchTab('qr'); });

    el.photoFilterBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.photoFilter = btn.getAttribute('data-photo-filter');
        el.photoFilterBtns.forEach(function (b) { b.classList.toggle('is-active', b === btn); });
        renderPhotos();
      });
    });

    el.inputSearchPeople.addEventListener('input', renderPeople);

    el.btnGenerateQr.addEventListener('click', renderQrPoster);
    el.btnPrintQr.addEventListener('click', function () { window.print(); });
    el.btnCopyQrUrl.addEventListener('click', copyQrUrl);

    el.btnCeremonyClose.addEventListener('click', closeCeremony);
    el.btnCeremonyReveal.addEventListener('click', revealCeremonyWinner);
    el.btnCeremonyPrev.addEventListener('click', function () { stepCeremony(-1); });
    el.btnCeremonyNext.addEventListener('click', function () { stepCeremony(1); });

    el.btnSlideClose.addEventListener('click', closeSlideshow);
    el.btnSlidePrev.addEventListener('click', function () { stepSlideshow(-1); });
    el.btnSlideNext.addEventListener('click', function () { stepSlideshow(1); });
    el.btnSlideToggle.addEventListener('click', toggleSlideshowPlay);
    el.selectSlideSpeed.addEventListener('change', restartSlideshowTimer);
    el.btnSlideFullscreen.addEventListener('click', toggleFullscreen);

    document.addEventListener('keydown', onKeyDown);
  }

  async function apiPost(payload) {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error('HTTP ' + res.status);
    }
    return res.json();
  }

  /* ===========================
   * Login / Logout
   * =========================== */

  async function onLoginSubmit(ev) {
    ev.preventDefault();
    hideAlert(el.loginAlert);

    const pwd = String(el.inputPassword.value || '').trim();
    if (!pwd) {
      showAlert(el.loginAlert, 'Inserisci la password.', 'alert-error');
      return;
    }

    el.btnLogin.disabled = true;
    el.btnLogin.textContent = 'Verifica…';
    state.password = pwd;

    try {
      const ok = await loadDashboard(true);
      if (ok) {
        try { sessionStorage.setItem(SESSION_PWD_KEY, pwd); } catch (e) {}
        el.inputPassword.value = '';
      }
    } finally {
      el.btnLogin.disabled = false;
      el.btnLogin.textContent = 'Accedi';
    }
  }

  function onLogout() {
    state.password = '';
    state.dashboard = null;
    try { sessionStorage.removeItem(SESSION_PWD_KEY); } catch (e) {}
    el.viewPanel.classList.add('hidden');
    el.viewLogin.classList.remove('hidden');
    hideAlert(el.loginAlert);
  }

  async function loadDashboard(isLogin) {
    hideAlert(el.adminAlert);
    if (!API_URL) {
      showAlert(el.loginAlert, 'URL API mancante in config.js.', 'alert-error');
      return false;
    }

    el.btnRefresh.disabled = true;
    try {
      const data = await apiPost({
        action: 'adminDashboard',
        password: state.password,
      });

      if (!data.ok) {
        if (isLogin || data.errore === 'PASSWORD_ERRATA') {
          state.password = '';
          try { sessionStorage.removeItem(SESSION_PWD_KEY); } catch (e) {}
          el.viewPanel.classList.add('hidden');
          el.viewLogin.classList.remove('hidden');
          showAlert(el.loginAlert, data.messaggio || 'Password non valida.', 'alert-error');
        } else {
          showAlert(el.adminAlert, data.messaggio || 'Errore di caricamento.', 'alert-error');
        }
        return false;
      }

      state.dashboard = data;
      el.viewLogin.classList.add('hidden');
      el.viewPanel.classList.remove('hidden');

      if (data.titolo) {
        el.heroTitle.textContent = String(data.titolo);
        el.qrPosterTitle.textContent = String(data.titolo);
      }

      renderControl();
      renderPeople();
      renderPhotos();
      if (state.activeTab === 'photos') {
        fetchMissingAdminThumbs();
      }
      if (state.activeTab === 'qr') {
        renderQrPoster();
      }
      return true;
    } catch (err) {
      const target = el.viewPanel.classList.contains('hidden') ? el.loginAlert : el.adminAlert;
      showAlert(target, 'Errore di connessione. Riprova tra qualche secondo.', 'alert-error');
      return false;
    } finally {
      el.btnRefresh.disabled = false;
    }
  }

  function switchTab(tabName) {
    state.activeTab = tabName;
    el.tabBtns.forEach(function (btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-tab') === tabName);
    });
    el.panelControl.classList.toggle('hidden', tabName !== 'control');
    el.panelPhotos.classList.toggle('hidden', tabName !== 'photos');
    el.panelPeople.classList.toggle('hidden', tabName !== 'people');
    el.panelQr.classList.toggle('hidden', tabName !== 'qr');

    if (tabName === 'photos') {
      renderPhotos();
      fetchMissingAdminThumbs();
    } else if (tabName === 'qr') {
      renderQrPoster();
    }
  }

  /* ===========================
   * Tab Controllo
   * =========================== */

  function renderControl() {
    if (!state.dashboard) return;
    const s = state.dashboard.statistiche || {};
    el.statPartecipanti.textContent = String(s.partecipanti || 0);
    el.statSfide.textContent = String(s.sfideAssegnate || 0) + '/' + String(s.sfideTotali || 0);
    el.statFoto.textContent = String(s.fotoVisibili || 0) + (s.fotoNascoste ? ' (+' + s.fotoNascoste + ' nasc.)' : '');
    el.statVoti.textContent = String(s.votiTotali || 0);

    const open = Boolean(state.dashboard.votazioniAperte);
    el.votingBox.classList.toggle('is-open', open);
    if (open) {
      el.votingTitle.textContent = 'Votazioni APERTE';
      el.votingDesc.textContent = 'Gli invitati possono votare e modificare i propri voti dalla galleria.';
      el.btnToggleVoting.textContent = 'Chiudi votazioni';
      el.btnToggleVoting.className = 'btn btn-primary';
    } else {
      el.votingTitle.textContent = 'Votazioni chiuse';
      el.votingDesc.textContent = 'Gli invitati possono scattare e sfogliare la galleria, ma non votare.';
      el.btnToggleVoting.textContent = 'Apri votazioni';
      el.btnToggleVoting.className = 'btn btn-forest';
    }
  }

  async function onToggleVoting() {
    if (!state.dashboard) return;
    const targetOpen = !state.dashboard.votazioniAperte;
    el.btnToggleVoting.disabled = true;
    hideAlert(el.adminAlert);

    try {
      const data = await apiPost({
        action: 'adminSetVoting',
        password: state.password,
        aperte: targetOpen,
      });
      if (!data.ok) {
        showAlert(el.adminAlert, data.messaggio || 'Impossibile aggiornare le votazioni.', 'alert-error');
        return;
      }
      state.dashboard.votazioniAperte = Boolean(data.votazioniAperte);
      renderControl();
    } catch (err) {
      showAlert(el.adminAlert, 'Errore di connessione.', 'alert-error');
    } finally {
      el.btnToggleVoting.disabled = false;
    }
  }

  /* ===========================
   * Tab Foto (nascondi / ripristina)
   * =========================== */

  function renderPhotos() {
    if (!state.dashboard) return;
    const all = Array.isArray(state.dashboard.foto) ? state.dashboard.foto : [];
    const filtered = all.filter(function (f) {
      if (state.photoFilter === 'visible') return !f.nascosta;
      if (state.photoFilter === 'hidden') return f.nascosta;
      return true;
    });

    el.photosCount.textContent = filtered.length === 1 ? '1 foto' : filtered.length + ' foto';
    clearChildren(el.photosGrid);

    if (!filtered.length) {
      el.photosEmpty.classList.remove('hidden');
      return;
    }
    el.photosEmpty.classList.add('hidden');

    filtered.forEach(function (f) {
      const card = document.createElement('article');
      card.className = 'admin-photo-card' + (f.nascosta ? ' is-hidden' : '');

      const wrap = document.createElement('div');
      wrap.className = 'photo-thumb-wrap';
      if (state.thumbs[f.id]) {
        const img = document.createElement('img');
        img.src = 'data:image/jpeg;base64,' + state.thumbs[f.id];
        img.alt = 'Foto di ' + (f.autore || 'Invitato');
        img.loading = 'lazy';
        wrap.appendChild(img);
      } else {
        const ph = document.createElement('div');
        ph.className = 'gallery-tile-placeholder';
        wrap.appendChild(ph);
      }

      if (f.nascosta) {
        const hb = document.createElement('span');
        hb.className = 'admin-hidden-badge';
        hb.textContent = 'Nascosta';
        wrap.appendChild(hb);
      }
      if (f.e_sfida) {
        const sb = document.createElement('span');
        sb.className = 'photo-challenge-ribbon';
        sb.textContent = 'Sfida';
        wrap.appendChild(sb);
      }
      card.appendChild(wrap);

      const meta = document.createElement('div');
      meta.className = 'admin-photo-meta';
      const strong = document.createElement('strong');
      strong.textContent = f.autore || 'Invitato';
      const date = document.createElement('span');
      date.textContent = formatShortDate(f.creata_il);
      meta.appendChild(strong);
      meta.appendChild(date);
      card.appendChild(meta);

      const actions = document.createElement('div');
      actions.className = 'photo-tile-actions';
      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = 'btn-mini ' + (f.nascosta ? 'is-active' : 'btn-mini-danger');
      toggleBtn.textContent = f.nascosta ? 'Ripristina' : 'Nascondi';
      toggleBtn.addEventListener('click', function () {
        toggleHidePhoto(f, toggleBtn);
      });
      actions.appendChild(toggleBtn);
      card.appendChild(actions);

      el.photosGrid.appendChild(card);
    });
  }

  async function fetchMissingAdminThumbs() {
    if (!state.dashboard || state.fetchingThumbs) return;
    const all = Array.isArray(state.dashboard.foto) ? state.dashboard.foto : [];
    const missing = all.map(function (f) { return f.id; }).filter(function (id) { return !state.thumbs[id]; });
    if (!missing.length) return;

    state.fetchingThumbs = true;
    try {
      for (let i = 0; i < missing.length; i += THUMB_BATCH_SIZE) {
        const batch = missing.slice(i, i + THUMB_BATCH_SIZE);
        const data = await apiPost({
          action: 'adminGetThumbnails',
          password: state.password,
          ids: batch,
        });
        if (data.ok && data.miniature) {
          Object.keys(data.miniature).forEach(function (id) {
            state.thumbs[id] = data.miniature[id];
          });
          if (state.activeTab === 'photos') {
            renderPhotos();
          }
        }
      }
    } catch (err) {
      // Silenzioso: ritentabile con Aggiorna
    } finally {
      state.fetchingThumbs = false;
    }
  }

  async function toggleHidePhoto(foto, btnEl) {
    btnEl.disabled = true;
    hideAlert(el.adminAlert);
    try {
      const data = await apiPost({
        action: 'adminToggleHidePhoto',
        password: state.password,
        fotoId: foto.id,
        nascosta: !foto.nascosta,
      });
      if (!data.ok) {
        showAlert(el.adminAlert, data.messaggio || 'Errore aggiornamento foto.', 'alert-error');
        btnEl.disabled = false;
        return;
      }
      foto.nascosta = Boolean(data.nascosta);
      const vis = state.dashboard.foto.filter(function (f) { return !f.nascosta; }).length;
      const hid = state.dashboard.foto.filter(function (f) { return f.nascosta; }).length;
      state.dashboard.statistiche.fotoVisibili = vis;
      state.dashboard.statistiche.fotoNascoste = hid;
      renderControl();
      renderPhotos();
    } catch (err) {
      showAlert(el.adminAlert, 'Errore di connessione.', 'alert-error');
      btnEl.disabled = false;
    }
  }

  /* ===========================
   * Tab Partecipanti e sfide
   * =========================== */

  function renderPeople() {
    if (!state.dashboard) return;
    const query = String(el.inputSearchPeople.value || '').trim().toLowerCase();
    const list = (state.dashboard.partecipanti || []).filter(function (p) {
      if (!query) return true;
      const hay = (p.nome + ' ' + p.cognome + ' ' + p.sfida_id + ' ' + p.sfida_testo).toLowerCase();
      return hay.indexOf(query) >= 0;
    });

    const free = Array.isArray(state.dashboard.sfideLibere) ? state.dashboard.sfideLibere : [];
    const freeAdulti = free.filter(function (s) { return s.gruppo === 'adulti'; }).length;
    const freeBambini = free.filter(function (s) { return s.gruppo === 'bambini'; }).length;
    el.freeChallengesInfo.textContent =
      'Sfide libere: ' + free.length + ' totali (' + freeAdulti + ' adulti, ' + freeBambini + ' bambini).';

    clearChildren(el.peopleList);
    if (!list.length) {
      const empty = document.createElement('div');
      empty.className = 'placeholder-box';
      empty.textContent = 'Nessun partecipante trovato.';
      el.peopleList.appendChild(empty);
      return;
    }

    list.forEach(function (p) {
      const card = document.createElement('article');
      card.className = 'part-card';

      const head = document.createElement('div');
      head.className = 'part-head';
      const name = document.createElement('h3');
      name.className = 'part-name';
      name.textContent = p.nome + ' ' + p.cognome;
      const badge = document.createElement('span');
      badge.className = 'badge ' + (p.gruppo === 'bambini' ? 'badge-bambini' : 'badge-adulti');
      badge.textContent = p.gruppo === 'bambini' ? 'Bambino' : 'Adulto';
      head.appendChild(name);
      head.appendChild(badge);
      card.appendChild(head);

      const ch = document.createElement('p');
      ch.className = 'part-challenge' + (p.sfida_id ? '' : ' is-empty');
      ch.textContent = p.sfida_id
        ? (p.sfida_id + ' — ' + p.sfida_testo)
        : 'Nessuna sfida assegnata (ne riceverà una nuova appena riapre l\'app).';
      card.appendChild(ch);

      const controls = document.createElement('div');
      controls.className = 'part-controls';

      const randBtn = document.createElement('button');
      randBtn.type = 'button';
      randBtn.className = 'btn-chip';
      randBtn.textContent = 'Cambia casuale';
      randBtn.addEventListener('click', function () {
        manageChallenge(p, 'casuale', '');
      });
      controls.appendChild(randBtn);

      if (p.sfida_id) {
        const freeBtn = document.createElement('button');
        freeBtn.type = 'button';
        freeBtn.className = 'btn-chip';
        freeBtn.style.borderColor = 'var(--crimson)';
        freeBtn.style.color = 'var(--crimson-dark)';
        freeBtn.textContent = 'Libera sfida';
        freeBtn.addEventListener('click', function () {
          if (window.confirm('Liberare la sfida di ' + p.nome + ' ' + p.cognome + '?')) {
            manageChallenge(p, 'libera', '');
          }
        });
        controls.appendChild(freeBtn);
      }

      if (free.length > 0) {
        const select = document.createElement('select');
        select.className = 'part-select';
        const opt0 = document.createElement('option');
        opt0.value = '';
        opt0.textContent = 'Scegli una sfida libera…';
        select.appendChild(opt0);

        free.forEach(function (sf) {
          const opt = document.createElement('option');
          opt.value = sf.id;
          const prefix = sf.id + ' (' + (sf.gruppo === 'bambini' ? 'B' : 'A') + '): ';
          opt.textContent = prefix + (sf.testo.length > 52 ? sf.testo.slice(0, 52) + '…' : sf.testo);
          select.appendChild(opt);
        });

        const assignBtn = document.createElement('button');
        assignBtn.type = 'button';
        assignBtn.className = 'btn-chip';
        assignBtn.textContent = 'Assegna';
        assignBtn.addEventListener('click', function () {
          if (!select.value) return;
          manageChallenge(p, 'assegna', select.value);
        });

        controls.appendChild(select);
        controls.appendChild(assignBtn);
      }

      card.appendChild(controls);
      el.peopleList.appendChild(card);
    });
  }

  async function manageChallenge(participant, modo, nuovaSfidaId) {
    hideAlert(el.adminAlert);
    try {
      const data = await apiPost({
        action: 'adminManageChallenge',
        password: state.password,
        partecipanteId: participant.id,
        modo: modo,
        nuovaSfidaId: nuovaSfidaId,
      });
      if (!data.ok) {
        showAlert(el.adminAlert, data.messaggio || 'Impossibile aggiornare la sfida.', 'alert-error');
        await loadDashboard(false);
        return;
      }
      await loadDashboard(false);
    } catch (err) {
      showAlert(el.adminAlert, 'Errore di connessione.', 'alert-error');
    }
  }

  /* ===========================
   * Premiazione (un vincitore alla volta, parimerito tutti)
   * =========================== */

  async function openCeremony() {
    hideAlert(el.adminAlert);
    el.btnOpenCeremony.disabled = true;
    try {
      const data = await apiPost({
        action: 'adminGetAwards',
        password: state.password,
      });
      if (!data.ok) {
        showAlert(el.adminAlert, data.messaggio || 'Impossibile calcolare la premiazione.', 'alert-error');
        return;
      }
      state.awards = Array.isArray(data.risultati) ? data.risultati : [];
      state.ceremonyIndex = 0;
      state.ceremonyRevealed = false;

      if (!state.awards.length) {
        showAlert(el.adminAlert, 'Nessuna categoria attiva trovata.', 'alert-warn');
        return;
      }

      el.overlayCeremony.classList.remove('hidden');
      document.body.style.overflow = 'hidden';
      renderCeremonySlide();
    } catch (err) {
      showAlert(el.adminAlert, 'Errore di connessione.', 'alert-error');
    } finally {
      el.btnOpenCeremony.disabled = false;
    }
  }

  function closeCeremony() {
    el.overlayCeremony.classList.add('hidden');
    document.body.style.overflow = '';
  }

  function stepCeremony(delta) {
    if (!state.awards.length) return;
    state.ceremonyIndex = (state.ceremonyIndex + delta + state.awards.length) % state.awards.length;
    state.ceremonyRevealed = false;
    renderCeremonySlide();
  }

  function renderCeremonySlide() {
    const item = state.awards[state.ceremonyIndex];
    if (!item) return;

    el.ceremonyProgress.textContent =
      'Premio ' + (state.ceremonyIndex + 1) + ' di ' + state.awards.length;
    el.ceremonyCatTitle.textContent = item.categoria.nome;

    const vincitori = Array.isArray(item.vincitori) ? item.vincitori : [];
    clearChildren(el.ceremonyWinners);

    if (!state.ceremonyRevealed) {
      el.ceremonyCatSub.textContent = item.totaleVoti === 1
        ? '1 voto espresso in questa categoria'
        : item.totaleVoti + ' voti espressi in questa categoria';
      el.btnCeremonyReveal.classList.remove('hidden');
      el.ceremonyWinners.classList.add('hidden');
      el.ceremonyEmpty.classList.add('hidden');
      return;
    }

    el.btnCeremonyReveal.classList.add('hidden');

    if (!vincitori.length) {
      el.ceremonyCatSub.textContent = '';
      el.ceremonyWinners.classList.add('hidden');
      el.ceremonyEmpty.classList.remove('hidden');
      return;
    }

    el.ceremonyEmpty.classList.add('hidden');
    el.ceremonyWinners.classList.remove('hidden');
    el.ceremonyCatSub.textContent = vincitori.length > 1
      ? 'Parimerito! (' + vincitori.length + ' vincitori a ' + item.votiMax + (item.votiMax === 1 ? ' voto' : ' voti') + ')'
      : 'Ecco il vincitore!';

    vincitori.forEach(function (w) {
      const card = document.createElement('div');
      card.className = 'winner-card';

      const img = document.createElement('img');
      img.alt = 'Foto vincitrice di ' + w.autore;
      if (state.fullCache[w.fotoId]) {
        img.src = state.fullCache[w.fotoId];
      } else if (state.thumbs[w.fotoId]) {
        img.src = 'data:image/jpeg;base64,' + state.thumbs[w.fotoId];
      }
      card.appendChild(img);

      const author = document.createElement('p');
      author.className = 'winner-author';
      author.textContent = w.autore;
      card.appendChild(author);

      const votes = document.createElement('p');
      votes.className = 'winner-votes';
      votes.textContent = w.voti + (w.voti === 1 ? ' voto' : ' voti');
      card.appendChild(votes);

      if (w.e_sfida && w.sfida_testo) {
        const ch = document.createElement('p');
        ch.className = 'winner-challenge';
        ch.textContent = 'Sfida: ' + w.sfida_testo;
        card.appendChild(ch);
      }

      el.ceremonyWinners.appendChild(card);

      if (!state.fullCache[w.fotoId]) {
        fetchAdminFullPhoto(w.fotoId).then(function (dataUrl) {
          if (dataUrl) img.src = dataUrl;
        });
      }
    });
  }

  function revealCeremonyWinner() {
    state.ceremonyRevealed = true;
    renderCeremonySlide();
  }

  /* ===========================
   * Proiezione (Slideshow a tutto schermo)
   * =========================== */

  async function openSlideshow() {
    await loadDashboard(false);
    const visible = ((state.dashboard && state.dashboard.foto) || []).filter(function (f) { return !f.nascosta; });
    if (!visible.length) {
      showAlert(el.adminAlert, 'Non ci sono ancora foto visibili da proiettare.', 'alert-warn');
      return;
    }

    state.slidePhotos = visible;
    state.slideIndex = 0;
    state.slidePlaying = true;
    el.btnSlideToggle.textContent = 'Pausa';

    el.overlaySlideshow.classList.remove('hidden');
    document.body.style.overflow = 'hidden';

    showSlideshowItem();
    restartSlideshowTimer();

    if (state.slideRefreshTimer) clearInterval(state.slideRefreshTimer);
    state.slideRefreshTimer = setInterval(refreshSlideshowList, 30000);
  }

  function closeSlideshow() {
    el.overlaySlideshow.classList.add('hidden');
    document.body.style.overflow = '';
    if (state.slideTimer) {
      clearInterval(state.slideTimer);
      state.slideTimer = null;
    }
    if (state.slideRefreshTimer) {
      clearInterval(state.slideRefreshTimer);
      state.slideRefreshTimer = null;
    }
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(function () {});
    }
  }

  async function refreshSlideshowList() {
    try {
      const data = await apiPost({
        action: 'adminDashboard',
        password: state.password,
      });
      if (!data.ok) return;
      state.dashboard = data;
      const visible = (data.foto || []).filter(function (f) { return !f.nascosta; });
      if (visible.length) {
        const currentId = state.slidePhotos[state.slideIndex] ? state.slidePhotos[state.slideIndex].id : '';
        state.slidePhotos = visible;
        const foundIdx = visible.findIndex(function (f) { return f.id === currentId; });
        state.slideIndex = foundIdx >= 0 ? foundIdx : 0;
      }
    } catch (e) {}
  }

  function restartSlideshowTimer() {
    if (state.slideTimer) {
      clearInterval(state.slideTimer);
      state.slideTimer = null;
    }
    if (!state.slidePlaying) return;
    const ms = Number(el.selectSlideSpeed.value || 8000);
    state.slideTimer = setInterval(function () {
      stepSlideshow(1);
    }, ms);
  }

  function toggleSlideshowPlay() {
    state.slidePlaying = !state.slidePlaying;
    el.btnSlideToggle.textContent = state.slidePlaying ? 'Pausa' : 'Riprendi';
    restartSlideshowTimer();
  }

  function stepSlideshow(delta) {
    if (!state.slidePhotos.length) return;
    state.slideIndex = (state.slideIndex + delta + state.slidePhotos.length) % state.slidePhotos.length;
    showSlideshowItem();
  }

  async function showSlideshowItem() {
    const f = state.slidePhotos[state.slideIndex];
    if (!f) return;

    const seq = ++state.slideSeq;
    el.slideshowCounter.textContent = (state.slideIndex + 1) + ' / ' + state.slidePhotos.length;
    el.slideshowAuthor.textContent = f.autore || 'Invitato';
    el.slideshowSub.textContent = f.e_sfida && f.sfida_testo
      ? 'Sfida: ' + f.sfida_testo
      : 'Titti, 60 anni in versi e scatti';

    if (state.fullCache[f.id]) {
      el.slideshowImg.src = state.fullCache[f.id];
      el.slideshowLoading.classList.add('hidden');
      return;
    }

    if (state.thumbs[f.id]) {
      el.slideshowImg.src = 'data:image/jpeg;base64,' + state.thumbs[f.id];
    } else {
      el.slideshowImg.removeAttribute('src');
    }

    el.slideshowLoading.classList.remove('hidden');
    const url = await fetchAdminFullPhoto(f.id);
    if (seq !== state.slideSeq) return;
    if (url) el.slideshowImg.src = url;
    el.slideshowLoading.classList.add('hidden');
  }

  async function fetchAdminFullPhoto(fotoId) {
    if (state.fullCache[fotoId]) return state.fullCache[fotoId];
    try {
      const data = await apiPost({
        action: 'adminGetPhotoFull',
        password: state.password,
        fotoId: fotoId,
      });
      if (!data.ok || !data.base64) return '';
      const dataUrl = 'data:' + (data.mimeType || 'image/jpeg') + ';base64,' + data.base64;
      state.fullCache[fotoId] = dataUrl;
      return dataUrl;
    } catch (e) {
      return '';
    }
  }

  function toggleFullscreen() {
    if (!document.fullscreenElement && el.overlaySlideshow.requestFullscreen) {
      el.overlaySlideshow.requestFullscreen().catch(function () {});
    } else if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(function () {});
    }
  }

  /* ===========================
   * QR Code stampabile (generato 100% in locale)
   * =========================== */

  function prefillQrBaseUrl() {
    const loc = window.location;
    if (loc.protocol === 'http:' || loc.protocol === 'https:') {
      const cleanPath = loc.pathname.replace(/admin\.html$/i, '');
      el.inputQrBaseUrl.value = loc.origin + cleanPath;
    } else {
      el.inputQrBaseUrl.value = 'https://<tuo-utente>.github.io/<tuo-repo>/';
    }
  }

  function buildFullPartyUrl() {
    const base = String(el.inputQrBaseUrl.value || '').trim();
    const code = state.dashboard ? String(state.dashboard.codiceFesta || '').trim() : '';
    if (!base || !code) return '';
    const sep = base.indexOf('?') >= 0 ? '&' : '?';
    return base + sep + 'k=' + encodeURIComponent(code);
  }

  function renderQrPoster() {
    hideAlert(el.qrAlert);
    clearChildren(el.qrSvgWrap);

    const url = buildFullPartyUrl();
    if (!url) {
      showAlert(el.qrAlert, 'Imposta un indirizzo base valido e assicurati che CODICE_FESTA sia configurato.', 'alert-warn');
      return;
    }

    el.qrUrlPreview.textContent = url;

    if (typeof window.qrcode !== 'function') {
      showAlert(el.qrAlert, 'Libreria QR non disponibile (controlla la connessione internet per caricarla). Puoi comunque usare il link qui sotto.', 'alert-warn');
      return;
    }

    const qr = window.qrcode(0, 'M');
    qr.addData(url);
    qr.make();

    const count = qr.getModuleCount();
    const margin = 4;
    const size = count + margin * 2;
    const ns = 'http://www.w3.org/2000/svg';

    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + size + ' ' + size);
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'QR code per entrare alla festa');

    const bg = document.createElementNS(ns, 'rect');
    bg.setAttribute('width', String(size));
    bg.setAttribute('height', String(size));
    bg.setAttribute('fill', '#FFFFFF');
    svg.appendChild(bg);

    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (qr.isDark(r, c)) {
          const rect = document.createElementNS(ns, 'rect');
          rect.setAttribute('x', String(c + margin));
          rect.setAttribute('y', String(r + margin));
          rect.setAttribute('width', '1');
          rect.setAttribute('height', '1');
          rect.setAttribute('fill', '#1F4D3A');
          svg.appendChild(rect);
        }
      }
    }

    el.qrSvgWrap.appendChild(svg);
  }

  async function copyQrUrl() {
    const url = buildFullPartyUrl();
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      showAlert(el.qrAlert, 'Link copiato negli appunti!', 'alert-info');
    } catch (e) {
      showAlert(el.qrAlert, 'Seleziona e copia il link mostrato sotto il QR code.', 'alert-warn');
    }
  }

  /* ===========================
   * Utility
   * =========================== */

  function onKeyDown(ev) {
    if (!el.overlayCeremony.classList.contains('hidden')) {
      if (ev.key === 'Escape') closeCeremony();
      else if (ev.key === 'ArrowLeft') stepCeremony(-1);
      else if (ev.key === 'ArrowRight') stepCeremony(1);
      else if (ev.key === ' ' && !state.ceremonyRevealed) {
        ev.preventDefault();
        revealCeremonyWinner();
      }
    } else if (!el.overlaySlideshow.classList.contains('hidden')) {
      if (ev.key === 'Escape') closeSlideshow();
      else if (ev.key === 'ArrowLeft') stepSlideshow(-1);
      else if (ev.key === 'ArrowRight') stepSlideshow(1);
      else if (ev.key === ' ') {
        ev.preventDefault();
        toggleSlideshowPlay();
      }
    }
  }

  function showAlert(target, message, cls) {
    target.textContent = message;
    target.className = 'alert ' + cls;
    target.classList.remove('hidden');
  }

  function hideAlert(target) {
    target.textContent = '';
    target.classList.add('hidden');
  }

  function clearChildren(node) {
    while (node.firstChild) {
      node.removeChild(node.firstChild);
    }
  }

  function formatShortDate(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    try {
      return d.toLocaleDateString('it-IT', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch (e) {
      return '';
    }
  }

  init();
})();
