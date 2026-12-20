(function () {
  'use strict';

  const CONFIG = window.TITTI60_CONFIG || {};
  const API_URL = String(CONFIG.API_URL || '').trim();

  const STORAGE_KEYS = {
    CODE: 'titti60_code',
    PARTICIPANTS: 'titti60_participants',
    ACTIVE_ID: 'titti60_active_id',
  };

  const MAX_CONCURRENT_UPLOADS = 2;
  const BACKOFF_STEPS_MS = [3000, 6000, 12000, 24000, 45000, 60000];
  const GALLERY_REFRESH_MS = 30000;
  const THUMB_BATCH_SIZE = 12;

  const DB = window.TITTI60_DB;
  const PHOTO = window.TITTI60_PHOTO;

  const state = {
    partyCode: '',
    participants: [],
    activeId: '',
    lastEntryInput: null,
    queueItems: [],
    activeUploads: 0,
    retryTimer: null,

    activeTab: 'mine',
    galleryFilter: 'all',
    galleryItems: [],
    galleryThumbs: {}, // { [fotoId]: base64 }
    galleryTimer: null,
    galleryLoading: false,
    thumbFetching: false,
    fullImageCache: {}, // { [fotoId]: dataUrl }
    lightboxList: [],
    lightboxIndex: -1,
    lightboxRequestSeq: 0,

    votingLoaded: false,
    votingForId: '',
    votingOpen: false,
    categories: [], // [{ id, nome, ordine }]
    myVotes: {},    // { [categoriaId]: fotoId }
    votingBusy: false,
  };

  const el = {
    heroTitle: document.getElementById('hero-title'),
    viewLoading: document.getElementById('view-loading'),
    loadingText: document.getElementById('loading-text'),
    viewCode: document.getElementById('view-code'),
    formCode: document.getElementById('form-code'),
    inputPartyCode: document.getElementById('input-party-code'),
    codeAlert: document.getElementById('code-alert'),
    btnVerifyCode: document.getElementById('btn-verify-code'),

    viewEntry: document.getElementById('view-entry'),
    entryTitle: document.getElementById('entry-title'),
    entrySubtitle: document.getElementById('entry-subtitle'),
    entryAlert: document.getElementById('entry-alert'),
    formEntry: document.getElementById('form-entry'),
    inputNome: document.getElementById('input-nome'),
    inputCognome: document.getElementById('input-cognome'),
    cognomeHint: document.getElementById('cognome-hint'),
    btnEnter: document.getElementById('btn-enter'),
    btnCancelAdd: document.getElementById('btn-cancel-add'),
    entrySavedBox: document.getElementById('entry-saved-box'),
    entrySavedChips: document.getElementById('entry-saved-chips'),

    viewConfirm: document.getElementById('view-confirm'),
    confirmAlert: document.getElementById('confirm-alert'),
    candidatesList: document.getElementById('candidates-list'),
    btnNotMe: document.getElementById('btn-not-me'),

    viewMain: document.getElementById('view-main'),
    activeName: document.getElementById('active-name'),
    activeGroupLabel: document.getElementById('active-group-label'),
    challengeOwner: document.getElementById('challenge-owner'),
    challengeBadge: document.getElementById('challenge-badge'),
    challengeText: document.getElementById('challenge-text'),
    challengeCode: document.getElementById('challenge-code'),
    mainAlert: document.getElementById('main-alert'),
    btnOpenSwitcher: document.getElementById('btn-open-switcher'),

    modalSwitcher: document.getElementById('modal-switcher'),
    switcherList: document.getElementById('switcher-list'),
    btnAddParticipant: document.getElementById('btn-add-participant'),
    btnCloseSwitcher: document.getElementById('btn-close-switcher'),

    checkboxIsChallenge: document.getElementById('checkbox-is-challenge'),
    challengeToggleLabel: document.getElementById('challenge-toggle-label'),
    inputCamera: document.getElementById('input-camera'),
    inputGallery: document.getElementById('input-gallery'),
    compressStatus: document.getElementById('compress-status'),
    queueSummary: document.getElementById('queue-summary'),
    queueSummaryText: document.getElementById('queue-summary-text'),
    btnRetryAll: document.getElementById('btn-retry-all'),
    myPhotosCount: document.getElementById('my-photos-count'),
    myPhotosEmpty: document.getElementById('my-photos-empty'),
    myPhotosGrid: document.getElementById('my-photos-grid'),

    tabMine: document.getElementById('tab-mine'),
    tabGallery: document.getElementById('tab-gallery'),
    panelMine: document.getElementById('panel-mine'),
    panelGallery: document.getElementById('panel-gallery'),
    filterAll: document.getElementById('filter-all'),
    filterChallenges: document.getElementById('filter-challenges'),
    btnRefreshGallery: document.getElementById('btn-refresh-gallery'),
    galleryStatusText: document.getElementById('gallery-status-text'),
    galleryCountText: document.getElementById('gallery-count-text'),
    galleryAlert: document.getElementById('gallery-alert'),
    galleryEmpty: document.getElementById('gallery-empty'),
    galleryGrid: document.getElementById('gallery-grid'),
    votingBanner: document.getElementById('voting-banner'),

    modalLightbox: document.getElementById('modal-lightbox'),
    lightboxCounter: document.getElementById('lightbox-counter'),
    btnLightboxClose: document.getElementById('btn-lightbox-close'),
    btnLightboxPrev: document.getElementById('btn-lightbox-prev'),
    btnLightboxNext: document.getElementById('btn-lightbox-next'),
    lightboxImg: document.getElementById('lightbox-img'),
    lightboxLoading: document.getElementById('lightbox-loading'),
    lightboxAuthor: document.getElementById('lightbox-author'),
    lightboxDate: document.getElementById('lightbox-date'),
    lightboxChallenge: document.getElementById('lightbox-challenge'),
    lightboxError: document.getElementById('lightbox-error'),
    lightboxVoting: document.getElementById('lightbox-voting'),
    lightboxVotingTitle: document.getElementById('lightbox-voting-title'),
    lightboxVotingNote: document.getElementById('lightbox-voting-note'),
    lightboxVoteGrid: document.getElementById('lightbox-vote-grid'),
    lightboxVoteReadonly: document.getElementById('lightbox-vote-readonly'),
    lightboxVoteFeedback: document.getElementById('lightbox-vote-feedback'),
    btnLightboxDelete: document.getElementById('btn-lightbox-delete'),
  };

  /* ===========================
   * Inizializzazione
   * =========================== */

  function init() {
    bindEvents();
    loadState();
    initUploadQueue();

    if (!API_URL) {
      showCodeView('URL del server non configurato in config.js.');
      return;
    }

    const urlParams = new URLSearchParams(window.location.search);
    const codeFromUrl = String(urlParams.get('k') || '').trim();

    if (codeFromUrl) {
      state.partyCode = codeFromUrl;
      verifyAndBoot(codeFromUrl, true);
      return;
    }

    if (state.partyCode) {
      const active = getActiveParticipant();
      if (active && active.sfida) {
        // Mostra subito la sfida salvata (ottimo su dati mobili) e poi verifica in background
        renderMainView(active);
        refreshActiveParticipantInBackground(active.id);
      } else {
        verifyAndBoot(state.partyCode, false);
      }
      return;
    }

    showCodeView('');
  }

  function bindEvents() {
    el.formCode.addEventListener('submit', onSubmitCode);
    el.formEntry.addEventListener('submit', onSubmitEntry);
    el.btnCancelAdd.addEventListener('click', onCancelAddParticipant);
    el.btnNotMe.addEventListener('click', onNotMe);
    el.btnOpenSwitcher.addEventListener('click', openSwitcher);
    el.btnCloseSwitcher.addEventListener('click', closeSwitcher);
    el.btnAddParticipant.addEventListener('click', onAddParticipant);
    el.modalSwitcher.addEventListener('click', function (ev) {
      if (ev.target === el.modalSwitcher) {
        closeSwitcher();
      }
    });

    el.checkboxIsChallenge.addEventListener('change', function () {
      el.challengeToggleLabel.classList.toggle('is-checked', el.checkboxIsChallenge.checked);
    });
    el.inputCamera.addEventListener('change', onFilesSelected);
    el.inputGallery.addEventListener('change', onFilesSelected);
    el.btnRetryAll.addEventListener('click', retryAllNow);
    window.addEventListener('online', onNetworkOnline);
    window.addEventListener('offline', updateQueueSummary);

    el.tabMine.addEventListener('click', function () { switchTab('mine'); });
    el.tabGallery.addEventListener('click', function () { switchTab('gallery'); });
    el.filterAll.addEventListener('click', function () { setGalleryFilter('all'); });
    el.filterChallenges.addEventListener('click', function () { setGalleryFilter('challenges'); });
    el.btnRefreshGallery.addEventListener('click', function () { refreshGallery(true); });
    document.addEventListener('visibilitychange', onVisibilityChange);

    el.btnLightboxClose.addEventListener('click', closeLightbox);
    el.btnLightboxPrev.addEventListener('click', function () { stepLightbox(-1); });
    el.btnLightboxNext.addEventListener('click', function () { stepLightbox(1); });
    el.btnLightboxDelete.addEventListener('click', onDeleteFromLightbox);
    el.modalLightbox.addEventListener('click', function (ev) {
      if (ev.target === el.modalLightbox) {
        closeLightbox();
      }
    });
    document.addEventListener('keydown', onKeyDown);
  }

  /* ===========================
   * Stato locale (localStorage)
   * =========================== */

  function loadState() {
    try {
      state.partyCode = String(localStorage.getItem(STORAGE_KEYS.CODE) || '').trim();
      const rawList = localStorage.getItem(STORAGE_KEYS.PARTICIPANTS);
      const parsed = rawList ? JSON.parse(rawList) : [];
      state.participants = Array.isArray(parsed) ? parsed.filter(isValidStoredParticipant) : [];
      state.activeId = String(localStorage.getItem(STORAGE_KEYS.ACTIVE_ID) || '').trim();
    } catch (e) {
      state.participants = [];
      state.activeId = '';
    }
  }

  function saveState() {
    try {
      if (state.partyCode) {
        localStorage.setItem(STORAGE_KEYS.CODE, state.partyCode);
      }
      localStorage.setItem(STORAGE_KEYS.PARTICIPANTS, JSON.stringify(state.participants));
      if (state.activeId) {
        localStorage.setItem(STORAGE_KEYS.ACTIVE_ID, state.activeId);
      } else {
        localStorage.removeItem(STORAGE_KEYS.ACTIVE_ID);
      }
    } catch (e) {
      // Ignora errori di quota storage in modalità privata restrittiva
    }
  }

  function isValidStoredParticipant(item) {
    return item && typeof item.id === 'string' && typeof item.nome === 'string';
  }

  function getActiveParticipant() {
    if (!state.participants.length) return null;
    const found = state.participants.find(function (p) { return p.id === state.activeId; });
    return found || state.participants[0];
  }

  function upsertParticipant(partecipante, sfida) {
    const entry = {
      id: String(partecipante.id),
      nome: String(partecipante.nome),
      cognome: String(partecipante.cognome),
      gruppo: partecipante.gruppo === 'bambini' ? 'bambini' : 'adulti',
      sfida: sfida
        ? {
            id: String(sfida.id),
            testo: String(sfida.testo),
            gruppo: sfida.gruppo === 'bambini' ? 'bambini' : 'adulti',
          }
        : null,
    };

    const idx = state.participants.findIndex(function (p) { return p.id === entry.id; });
    if (idx >= 0) {
      state.participants[idx] = entry;
    } else {
      state.participants.push(entry);
    }
    state.activeId = entry.id;
    saveState();
    return entry;
  }

  function removeParticipantLocal(id) {
    state.participants = state.participants.filter(function (p) { return p.id !== id; });
    if (state.activeId === id) {
      state.activeId = state.participants.length ? state.participants[0].id : '';
    }
    saveState();
  }

  /* ===========================
   * Chiamate API (senza preflight CORS)
   * =========================== */

  async function apiGet(params) {
    const query = new URLSearchParams(params).toString();
    const res = await fetch(API_URL + '?' + query, {
      method: 'GET',
      cache: 'no-store',
    });
    if (!res.ok) {
      throw new Error('HTTP ' + res.status);
    }
    return res.json();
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
   * Flussi principali
   * =========================== */

  async function verifyAndBoot(code, fromUrl) {
    showView('loading');
    el.loadingText.textContent = 'Sto controllando il codice della festa…';

    try {
      const data = await apiGet({ action: 'ping', k: code });
      if (!data.ok) {
        if (fromUrl) {
          showCodeView('Il codice nel link non è valido. Controlla il QR code della festa.');
        } else {
          state.partyCode = '';
          localStorage.removeItem(STORAGE_KEYS.CODE);
          showCodeView('Il codice salvato non è più valido. Scansiona di nuovo il QR code.');
        }
        return;
      }

      state.partyCode = code;
      if (data.titolo) {
        el.heroTitle.textContent = String(data.titolo);
        document.title = String(data.titolo);
      }
      saveState();

      const active = getActiveParticipant();
      if (active) {
        renderMainView(active);
        refreshActiveParticipantInBackground(active.id);
      } else {
        showEntryView(false);
      }
    } catch (err) {
      const active = getActiveParticipant();
      if (active && active.sfida) {
        renderMainView(active);
        showAlert(el.mainAlert, 'Connessione assente: ti mostro la sfida salvata sul telefono.', 'alert-warn');
      } else {
        showCodeView('Non riesco a collegarmi alla festa in questo momento. Controlla la connessione e riprova.');
      }
    }
  }

  async function onSubmitCode(ev) {
    ev.preventDefault();
    hideAlert(el.codeAlert);

    const code = String(el.inputPartyCode.value || '').trim();
    if (!code) {
      showAlert(el.codeAlert, 'Scrivi il codice della festa per continuare.', 'alert-error');
      el.inputPartyCode.focus();
      return;
    }

    el.btnVerifyCode.disabled = true;
    el.btnVerifyCode.textContent = 'Verifica in corso…';

    try {
      const data = await apiGet({ action: 'ping', k: code });
      if (!data.ok) {
        showAlert(el.codeAlert, data.messaggio || 'Codice festa non valido.', 'alert-error');
        return;
      }
      state.partyCode = code;
      if (data.titolo) {
        el.heroTitle.textContent = String(data.titolo);
        document.title = String(data.titolo);
      }
      saveState();
      el.inputPartyCode.value = '';

      const active = getActiveParticipant();
      if (active) {
        renderMainView(active);
        refreshActiveParticipantInBackground(active.id);
      } else {
        showEntryView(false);
      }
    } catch (err) {
      showAlert(el.codeAlert, 'Errore di connessione. Riprova tra qualche secondo.', 'alert-error');
    } finally {
      el.btnVerifyCode.disabled = false;
      el.btnVerifyCode.textContent = 'Entra';
    }
  }

  async function onSubmitEntry(ev) {
    ev.preventDefault();
    hideAlert(el.entryAlert);

    const nome = String(el.inputNome.value || '').trim();
    const cognome = String(el.inputCognome.value || '').trim();
    const gruppoEl = el.formEntry.querySelector('input[name="gruppo"]:checked');
    const gruppo = gruppoEl && gruppoEl.value === 'bambini' ? 'bambini' : 'adulti';

    if (!nome) {
      showAlert(el.entryAlert, 'Scrivi il tuo nome per iniziare.', 'alert-error');
      el.inputNome.focus();
      return;
    }
    if (!cognome) {
      showAlert(el.entryAlert, 'Scrivi il tuo cognome (o un\'iniziale / soprannome).', 'alert-error');
      el.inputCognome.focus();
      return;
    }

    state.lastEntryInput = { nome: nome, cognome: cognome, gruppo: gruppo };
    el.btnEnter.disabled = true;
    el.btnEnter.textContent = 'Sto pescando la tua sfida…';

    try {
      const data = await apiPost({
        action: 'enter',
        k: state.partyCode,
        nome: nome,
        cognome: cognome,
        gruppo: gruppo,
      });

      if (!data.ok) {
        if (data.errore === 'CODICE_NON_VALIDO') {
          showCodeView('Codice festa non valido. Scansiona di nuovo il QR code.');
          return;
        }
        showAlert(el.entryAlert, data.messaggio || 'Non riesco a registrarti ora. Riprova.', 'alert-error');
        return;
      }

      if (data.stato === 'omonimo_trovato' && Array.isArray(data.candidati)) {
        showConfirmView(data.candidati);
        return;
      }

      if (data.stato === 'assegnato') {
        const saved = upsertParticipant(data.partecipante, data.sfida);
        el.formEntry.reset();
        renderMainView(saved);
        showAlert(el.mainAlert, 'Perfetto, ' + saved.nome + '! Ecco la tua sfida unica.', 'alert-info');
      }
    } catch (err) {
      showAlert(el.entryAlert, 'Connessione lenta o assente. Controlla internet e riprova.', 'alert-error');
    } finally {
      el.btnEnter.disabled = false;
      el.btnEnter.textContent = 'Scopri la mia sfida';
    }
  }

  async function recoverParticipant(candidateId, buttonEl) {
    hideAlert(el.confirmAlert);
    const prevText = buttonEl.textContent;
    buttonEl.disabled = true;
    buttonEl.textContent = 'Recupero sfida…';

    try {
      const data = await apiPost({
        action: 'enter',
        k: state.partyCode,
        recuperaId: candidateId,
      });

      if (!data.ok) {
        showAlert(el.confirmAlert, data.messaggio || 'Impossibile recuperare il profilo.', 'alert-error');
        buttonEl.disabled = false;
        buttonEl.textContent = prevText;
        return;
      }

      const saved = upsertParticipant(data.partecipante, data.sfida);
      el.formEntry.reset();
      renderMainView(saved);
      showAlert(el.mainAlert, 'Bentornato, ' + saved.nome + '! La tua sfida è stata recuperata.', 'alert-info');
    } catch (err) {
      showAlert(el.confirmAlert, 'Connessione assente. Riprova tra qualche secondo.', 'alert-error');
      buttonEl.disabled = false;
      buttonEl.textContent = prevText;
    }
  }

  function onNotMe() {
    showEntryView(state.participants.length > 0);
    if (state.lastEntryInput) {
      el.inputNome.value = state.lastEntryInput.nome;
      el.inputCognome.value = state.lastEntryInput.cognome;
      const radio = el.formEntry.querySelector('input[name="gruppo"][value="' + state.lastEntryInput.gruppo + '"]');
      if (radio) radio.checked = true;
    }
    showAlert(
      el.entryAlert,
      'Aggiungi un\'iniziale o un soprannome nel campo Cognome (es. "' +
        (state.lastEntryInput ? state.lastEntryInput.cognome + ' R.' : 'Rossi M.') +
        '") così ti distinguiamo!',
      'alert-warn'
    );
    el.inputCognome.focus();
  }

  async function refreshActiveParticipantInBackground(participantId) {
    try {
      const data = await apiGet({
        action: 'getParticipant',
        k: state.partyCode,
        id: participantId,
      });

      if (!data.ok) {
        if (data.errore === 'PARTECIPANTE_NON_TROVATO') {
          removeParticipantLocal(participantId);
          const next = getActiveParticipant();
          if (next) {
            renderMainView(next);
          } else {
            showEntryView(false);
          }
          return;
        }
        if (data.errore === 'CODICE_NON_VALIDO') {
          showCodeView('Codice festa non valido. Scansiona di nuovo il QR code.');
          return;
        }
        return;
      }

      // Se l'organizzatore ha liberato la sfida, ne assegniamo subito una nuova libera
      if (!data.sfida) {
        const reassigned = await apiPost({
          action: 'enter',
          k: state.partyCode,
          recuperaId: participantId,
        });
        if (reassigned.ok && reassigned.stato === 'assegnato') {
          const updated = upsertParticipant(reassigned.partecipante, reassigned.sfida);
          if (state.activeId === updated.id) {
            renderMainView(updated);
            showAlert(el.mainAlert, 'La tua sfida è stata aggiornata!', 'alert-info');
          }
        }
        return;
      }

      const updated = upsertParticipant(data.partecipante, data.sfida);
      if (state.activeId === updated.id) {
        renderMainView(updated);
      }
    } catch (err) {
      // Se offline, manteniamo silenziosamente i dati locali già visibili
    }
  }

  /* ===========================
   * Rendering sicuro (solo textContent)
   * =========================== */

  function showView(name) {
    el.viewLoading.classList.toggle('hidden', name !== 'loading');
    el.viewCode.classList.toggle('hidden', name !== 'code');
    el.viewEntry.classList.toggle('hidden', name !== 'entry');
    el.viewConfirm.classList.toggle('hidden', name !== 'confirm');
    el.viewMain.classList.toggle('hidden', name !== 'main');
    if (name !== 'main') {
      stopGalleryTimer();
    }
  }

  function showCodeView(errorMessage) {
    showView('code');
    if (errorMessage) {
      showAlert(el.codeAlert, errorMessage, 'alert-error');
    } else {
      hideAlert(el.codeAlert);
    }
  }

  function showEntryView(isAddingAnother) {
    showView('entry');
    hideAlert(el.entryAlert);
    el.entryTitle.textContent = isAddingAnother ? 'Aggiungi un partecipante' : 'Benvenuto alla festa';
    el.entrySubtitle.textContent = isAddingAnother
      ? 'Ogni persona riceve la propria sfida unica su questo telefono.'
      : 'Scrivi nome e cognome per ricevere la tua sfida fotografica segreta.';
    el.btnCancelAdd.classList.toggle('hidden', !isAddingAnother);

    if (state.participants.length > 0) {
      el.entrySavedBox.classList.remove('hidden');
      clearChildren(el.entrySavedChips);
      state.participants.forEach(function (p) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'btn-chip';
        chip.textContent = p.nome + ' ' + p.cognome;
        chip.addEventListener('click', function () {
          state.activeId = p.id;
          saveState();
          renderMainView(p);
          refreshActiveParticipantInBackground(p.id);
        });
        el.entrySavedChips.appendChild(chip);
      });
    } else {
      el.entrySavedBox.classList.add('hidden');
    }
  }

  function showConfirmView(candidati) {
    showView('confirm');
    hideAlert(el.confirmAlert);
    clearChildren(el.candidatesList);

    candidati.forEach(function (c) {
      const box = document.createElement('div');
      box.className = 'candidate-item';

      const nameEl = document.createElement('p');
      nameEl.className = 'candidate-name';
      nameEl.textContent = String(c.nome) + ' ' + String(c.cognome);

      const metaEl = document.createElement('div');
      metaEl.className = 'candidate-meta';

      const badge = document.createElement('span');
      badge.className = 'badge ' + (c.gruppo === 'bambini' ? 'badge-bambini' : 'badge-adulti');
      badge.textContent = c.gruppo === 'bambini' ? 'Bambino' : 'Adulto';

      const info = document.createElement('span');
      info.textContent = formatShortDate(c.creato_il);

      metaEl.appendChild(badge);
      metaEl.appendChild(info);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-primary';
      btn.textContent = 'Sì, sono io!';
      btn.addEventListener('click', function () {
        recoverParticipant(String(c.id), btn);
      });

      box.appendChild(nameEl);
      box.appendChild(metaEl);
      box.appendChild(btn);
      el.candidatesList.appendChild(box);
    });
  }

  function renderMainView(participant) {
    showView('main');
    hideAlert(el.mainAlert);

    const fullName = participant.nome + ' ' + participant.cognome;
    el.activeName.textContent = fullName;
    el.activeGroupLabel.textContent = participant.gruppo === 'bambini' ? 'Partecipante bambino' : 'Partecipante adulto';

    el.challengeOwner.textContent = 'La sfida di ' + participant.nome;
    el.challengeBadge.className = 'badge ' + (participant.gruppo === 'bambini' ? 'badge-bambini' : 'badge-adulti');
    el.challengeBadge.textContent = participant.gruppo === 'bambini' ? 'Bambino' : 'Adulto';

    if (participant.sfida) {
      el.challengeText.textContent = participant.sfida.testo;
      el.challengeCode.textContent = 'Sfida ' + participant.sfida.id;
    } else {
      el.challengeText.textContent = 'Sto preparando una nuova sfida per te…';
      el.challengeCode.textContent = '';
    }

    renderMyPhotos();
    updateQueueSummary();
    processUploadQueue();
    if (state.votingForId !== participant.id) {
      state.votingForId = participant.id;
      state.myVotes = {};
      renderVotingBanner();
    }
    refreshVotingState();

    if (state.activeTab === 'gallery') {
      startGalleryTimer();
      refreshGallery(false);
    } else {
      stopGalleryTimer();
    }
  }

  /* ===========================
   * Coda di invio foto (IndexedDB)
   * =========================== */

  async function initUploadQueue() {
    if (!DB) return;
    try {
      const items = await DB.getAllQueueItems();
      const restored = [];
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        // Se la pagina era stata chiusa durante un invio, rimette la foto in attesa
        if (item.status === 'uploading') {
          item.status = 'pending';
          item.nextAttemptAt = 0;
          await DB.putQueueItem(item);
        }
        restored.push(item);
      }
      state.queueItems = restored;
      renderMyPhotos();
      updateQueueSummary();
      processUploadQueue();
    } catch (e) {
      state.queueItems = [];
    }
  }

  async function onFilesSelected(ev) {
    const input = ev.target;
    const files = input && input.files ? Array.prototype.slice.call(input.files) : [];
    // Reset immediato per consentire di riselezionare la stessa foto
    if (input) input.value = '';

    if (!files.length) return;
    const active = getActiveParticipant();
    if (!active) return;

    const markAsChallenge = Boolean(el.checkboxIsChallenge.checked);
    el.checkboxIsChallenge.checked = false;
    el.challengeToggleLabel.classList.remove('is-checked');

    let addedCount = 0;
    let failedCount = 0;

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      showAlert(
        el.compressStatus,
        files.length > 1
          ? 'Preparazione foto ' + (i + 1) + ' di ' + files.length + '…'
          : 'Preparazione foto in corso…',
        'alert-info'
      );

      try {
        const compressed = await PHOTO.compressPhoto(file);
        const item = {
          id: generatePhotoId(),
          partecipanteId: active.id,
          sfidaId: active.sfida ? active.sfida.id : '',
          eSfida: markAsChallenge && i === 0,
          status: 'pending',
          attempts: 0,
          nextAttemptAt: 0,
          lastError: '',
          width: compressed.width,
          height: compressed.height,
          originalBase64: compressed.originalBase64,
          thumbBase64: compressed.thumbBase64,
          createdAt: new Date().toISOString(),
          sentAt: '',
        };

        if (DB) {
          await DB.putQueueItem(item);
        }
        state.queueItems.push(item);
        addedCount++;
      } catch (err) {
        failedCount++;
      }
    }

    if (failedCount > 0 && addedCount === 0) {
      showAlert(el.compressStatus, 'Non sono riuscito a leggere questa foto. Prova con un\'altra immagine.', 'alert-error');
    } else if (failedCount > 0) {
      showAlert(
        el.compressStatus,
        addedCount + ' foto pronte per l\'invio (' + failedCount + ' non leggibile).',
        'alert-warn'
      );
    } else {
      hideAlert(el.compressStatus);
    }

    renderMyPhotos();
    updateQueueSummary();
    processUploadQueue();
  }

  function processUploadQueue() {
    if (!state.partyCode || !API_URL) return;
    if (state.retryTimer) {
      clearTimeout(state.retryTimer);
      state.retryTimer = null;
    }

    const now = Date.now();
    let nextWakeMs = Infinity;

    while (state.activeUploads < MAX_CONCURRENT_UPLOADS) {
      const candidate = findNextUploadCandidate(now);
      if (!candidate) break;
      startSingleUpload(candidate);
    }

    // Programma il prossimo tentativo automatico se ci sono foto in attesa con backoff
    for (let i = 0; i < state.queueItems.length; i++) {
      const item = state.queueItems[i];
      if ((item.status === 'pending' || item.status === 'error') && item.nextAttemptAt > now) {
        nextWakeMs = Math.min(nextWakeMs, item.nextAttemptAt - now);
      }
    }

    if (nextWakeMs < Infinity && state.activeUploads < MAX_CONCURRENT_UPLOADS) {
      state.retryTimer = setTimeout(function () {
        state.retryTimer = null;
        processUploadQueue();
      }, Math.max(500, nextWakeMs));
    }
  }

  function findNextUploadCandidate(now) {
    // Dà precedenza alle foto non ancora provate o con nextAttemptAt scaduto
    const ready = state.queueItems.filter(function (item) {
      if (item.status !== 'pending' && item.status !== 'error') return false;
      if (!item.originalBase64) return false;
      return (item.nextAttemptAt || 0) <= now;
    });
    if (!ready.length) return null;
    ready.sort(function (a, b) {
      return String(a.createdAt).localeCompare(String(b.createdAt));
    });
    return ready[0];
  }

  async function startSingleUpload(item) {
    state.activeUploads++;
    item.status = 'uploading';
    item.lastError = '';
    if (DB) {
      try { await DB.putQueueItem(item); } catch (e) {}
    }
    renderMyPhotos();
    updateQueueSummary();

    try {
      const data = await apiPost({
        action: 'uploadPhoto',
        k: state.partyCode,
        fotoId: item.id,
        partecipanteId: item.partecipanteId,
        eSfida: Boolean(item.eSfida),
        larghezza: item.width,
        altezza: item.height,
        originalBase64: item.originalBase64,
        thumbBase64: item.thumbBase64,
      });

      if (!data.ok) {
        throw new Error(data.messaggio || 'Errore dal server durante l\'invio.');
      }

      // Se la foto nel frattempo è stata rimossa localmente, ignora il risultato
      const stillExists = state.queueItems.some(function (q) { return q.id === item.id; });
      if (!stillExists) return;

      item.status = 'sent';
      item.sentAt = new Date().toISOString();
      item.lastError = '';
      item.nextAttemptAt = 0;
      // Libera lo spazio dell'originale dal telefono (teniamo la miniatura leggera!)
      item.originalBase64 = '';
      if (data.foto && typeof data.foto.e_sfida === 'boolean') {
        item.eSfida = data.foto.e_sfida;
      }

      // Salva la miniatura anche nella cache galleria per non riscaricarla
      if (item.thumbBase64) {
        state.galleryThumbs[item.id] = item.thumbBase64;
        if (DB) {
          try {
            await DB.putThumbnail({ id: item.id, base64: item.thumbBase64, savedAt: Date.now() });
          } catch (e) {}
        }
      }

      if (DB) {
        try { await DB.putQueueItem(item); } catch (e) {}
      }
    } catch (err) {
      const stillExists = state.queueItems.some(function (q) { return q.id === item.id; });
      if (!stillExists) return;

      item.attempts = (item.attempts || 0) + 1;
      const stepIdx = Math.min(item.attempts - 1, BACKOFF_STEPS_MS.length - 1);
      const jitter = Math.floor(Math.random() * 1200);
      item.nextAttemptAt = Date.now() + BACKOFF_STEPS_MS[stepIdx] + jitter;
      item.status = 'error';
      item.lastError = navigator.onLine === false
        ? 'Offline: riproverò appena torna la connessione.'
        : 'Invio non riuscito: riprovo automaticamente.';

      if (DB) {
        try { await DB.putQueueItem(item); } catch (e) {}
      }
    } finally {
      state.activeUploads--;
      renderMyPhotos();
      updateQueueSummary();
      processUploadQueue();
    }
  }

  function onNetworkOnline() {
    retryAllNow();
  }

  async function retryAllNow() {
    let changed = false;
    for (let i = 0; i < state.queueItems.length; i++) {
      const item = state.queueItems[i];
      if ((item.status === 'error' || item.status === 'pending') && item.originalBase64) {
        item.status = 'pending';
        item.nextAttemptAt = 0;
        item.lastError = '';
        if (DB) {
          try { await DB.putQueueItem(item); } catch (e) {}
        }
        changed = true;
      }
    }
    if (changed) {
      renderMyPhotos();
      updateQueueSummary();
    }
    processUploadQueue();
  }

  async function toggleChallengeForPhoto(item, btnEl) {
    const newVal = !item.eSfida;
    if (item.status !== 'sent') {
      item.eSfida = newVal;
      if (DB) {
        try { await DB.putQueueItem(item); } catch (e) {}
      }
      renderMyPhotos();
      return;
    }

    btnEl.disabled = true;
    try {
      const data = await apiPost({
        action: 'toggleChallengePhoto',
        k: state.partyCode,
        partecipanteId: item.partecipanteId,
        fotoId: item.id,
        eSfida: newVal,
      });
      if (!data.ok) {
        showAlert(el.mainAlert, data.messaggio || 'Impossibile aggiornare la foto.', 'alert-error');
        return;
      }
      item.eSfida = Boolean(data.foto && data.foto.e_sfida);
      if (DB) {
        try { await DB.putQueueItem(item); } catch (e) {}
      }
      renderMyPhotos();
    } catch (err) {
      showAlert(el.mainAlert, 'Connessione assente: riprova tra poco.', 'alert-warn');
    } finally {
      btnEl.disabled = false;
    }
  }

  async function deleteOwnPhoto(item, btnEl) {
    const confirmed = window.confirm('Vuoi eliminare questa foto?');
    if (!confirmed) return;

    btnEl.disabled = true;

    if (item.status === 'sent') {
      try {
        const data = await apiPost({
          action: 'deletePhoto',
          k: state.partyCode,
          partecipanteId: item.partecipanteId,
          fotoId: item.id,
        });
        if (!data.ok && data.errore !== 'FOTO_NON_TROVATA') {
          showAlert(el.mainAlert, data.messaggio || 'Non riesco a eliminare la foto ora.', 'alert-error');
          btnEl.disabled = false;
          return;
        }
      } catch (err) {
        showAlert(el.mainAlert, 'Connessione assente: impossibile eliminare la foto inviata ora.', 'alert-warn');
        btnEl.disabled = false;
        return;
      }
    }

    state.queueItems = state.queueItems.filter(function (q) { return q.id !== item.id; });
    state.galleryItems = state.galleryItems.filter(function (g) { return g.id !== item.id; });
    delete state.galleryThumbs[item.id];
    delete state.fullImageCache[item.id];
    if (DB) {
      try { await DB.deleteQueueItem(item.id); } catch (e) {}
      try { await DB.deleteThumbnail(item.id); } catch (e) {}
    }
    renderMyPhotos();
    renderGalleryGrid();
    updateQueueSummary();
  }

  function updateQueueSummary() {
    const active = getActiveParticipant();
    if (!active) {
      el.queueSummary.classList.add('hidden');
      return;
    }

    const mine = state.queueItems.filter(function (q) { return q.partecipanteId === active.id; });
    const pending = mine.filter(function (q) { return q.status === 'pending' || q.status === 'uploading'; }).length;
    const errors = mine.filter(function (q) { return q.status === 'error'; }).length;
    const sent = mine.filter(function (q) { return q.status === 'sent'; }).length;

    if (pending === 0 && errors === 0 && sent === 0) {
      el.queueSummary.classList.add('hidden');
      return;
    }

    el.queueSummary.classList.remove('hidden', 'is-waiting', 'is-error');
    el.btnRetryAll.classList.add('hidden');

    if (errors > 0) {
      el.queueSummary.classList.add('is-error');
      const offlineNote = navigator.onLine === false ? ' (sei offline)' : '';
      el.queueSummaryText.textContent =
        errors + (errors === 1 ? ' foto in attesa di nuovo invio' : ' foto in attesa di nuovo invio') + offlineNote;
      el.btnRetryAll.classList.remove('hidden');
    } else if (pending > 0) {
      el.queueSummary.classList.add('is-waiting');
      el.queueSummaryText.textContent =
        'Invio in corso: ' + pending + (pending === 1 ? ' foto in attesa…' : ' foto in attesa…');
    } else {
      el.queueSummaryText.textContent =
        'Tutte le foto inviate (' + sent + ')!';
    }
  }

  function renderMyPhotos() {
    const active = getActiveParticipant();
    if (!active) {
      el.myPhotosGrid.classList.add('hidden');
      el.myPhotosEmpty.classList.remove('hidden');
      el.myPhotosCount.textContent = '0 foto';
      return;
    }

    const mine = state.queueItems
      .filter(function (q) { return q.partecipanteId === active.id; })
      .sort(function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); });

    el.myPhotosCount.textContent = mine.length === 1 ? '1 foto' : mine.length + ' foto';

    if (!mine.length) {
      clearChildren(el.myPhotosGrid);
      el.myPhotosGrid.classList.add('hidden');
      el.myPhotosEmpty.classList.remove('hidden');
      return;
    }

    el.myPhotosEmpty.classList.add('hidden');
    el.myPhotosGrid.classList.remove('hidden');
    clearChildren(el.myPhotosGrid);

    mine.forEach(function (item) {
      const tile = document.createElement('article');
      tile.className = 'photo-tile';
      tile.dataset.memoryId = item.id;
      tile.dataset.memoryStatus = item.status;

      const wrap = document.createElement('div');
      wrap.className = 'photo-thumb-wrap' + (item.status === 'sent' ? ' is-clickable' : '');

      if (item.thumbBase64) {
        const img = document.createElement('img');
        img.src = 'data:image/jpeg;base64,' + item.thumbBase64;
        img.alt = item.eSfida ? 'Foto della tua sfida' : 'Foto caricata';
        img.loading = 'lazy';
        wrap.appendChild(img);
      }

      if (item.status === 'sent') {
        wrap.addEventListener('click', function () {
          const activeP = getActiveParticipant();
          const sentMine = mine
            .filter(function (q) { return q.status === 'sent'; })
            .map(function (q) {
              return {
                id: q.id,
                partecipante_id: q.partecipanteId,
                autore: activeP ? (activeP.nome + ' ' + activeP.cognome) : 'Tu',
                e_sfida: Boolean(q.eSfida),
                sfida_id: q.sfidaId || '',
                sfida_testo: activeP && activeP.sfida && q.eSfida ? activeP.sfida.testo : '',
                creata_il: q.createdAt,
              };
            });
          const openIdx = sentMine.findIndex(function (x) { return x.id === item.id; });
          if (openIdx >= 0) {
            openLightbox(sentMine, openIdx);
          }
        });
      }

      if (item.eSfida) {
        const ribbon = document.createElement('span');
        ribbon.className = 'photo-challenge-ribbon';
        ribbon.textContent = 'Sfida';
        wrap.appendChild(ribbon);
      }

      const pill = document.createElement('span');
      if (item.status === 'sent') {
        pill.className = 'photo-status-pill status-sent';
        pill.textContent = 'Inviata';
      } else if (item.status === 'uploading') {
        pill.className = 'photo-status-pill status-uploading';
        pill.textContent = 'Invio…';
      } else if (item.status === 'error') {
        pill.className = 'photo-status-pill status-error';
        pill.textContent = 'In attesa';
      } else {
        pill.className = 'photo-status-pill status-pending';
        pill.textContent = 'In attesa';
      }
      wrap.appendChild(pill);
      tile.appendChild(wrap);

      const actions = document.createElement('div');
      actions.className = 'photo-tile-actions';

      const challengeBtn = document.createElement('button');
      challengeBtn.type = 'button';
      challengeBtn.className = 'btn-mini' + (item.eSfida ? ' is-active' : '');
      challengeBtn.textContent = item.eSfida ? 'Sfida ✓' : 'È la mia sfida';
      challengeBtn.addEventListener('click', function () {
        toggleChallengeForPhoto(item, challengeBtn);
      });
      actions.appendChild(challengeBtn);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-mini btn-mini-danger';
      delBtn.textContent = 'Elimina';
      delBtn.addEventListener('click', function () {
        deleteOwnPhoto(item, delBtn);
      });
      actions.appendChild(delBtn);

      tile.appendChild(actions);

      if (item.status === 'error' && item.lastError) {
        const errNote = document.createElement('p');
        errNote.className = 'photo-error-note';
        errNote.textContent = item.lastError;
        tile.appendChild(errNote);
      }

      el.myPhotosGrid.appendChild(tile);
    });
  }

  function generatePhotoId() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return 'F-' + window.crypto.randomUUID().replace(/-/g, '').slice(0, 16);
    }
    return 'F-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  /* ===========================
   * Schede, Galleria e Lightbox
   * =========================== */

  function switchTab(tabName) {
    state.activeTab = tabName === 'gallery' ? 'gallery' : 'mine';
    const isGallery = state.activeTab === 'gallery';

    el.tabMine.classList.toggle('is-active', !isGallery);
    el.tabMine.setAttribute('aria-selected', String(!isGallery));
    el.tabGallery.classList.toggle('is-active', isGallery);
    el.tabGallery.setAttribute('aria-selected', String(isGallery));

    el.panelMine.classList.toggle('hidden', isGallery);
    el.panelGallery.classList.toggle('hidden', !isGallery);

    if (isGallery) {
      loadCachedThumbsFromDb().then(function () {
        renderGalleryGrid();
        refreshGallery(false);
      });
      startGalleryTimer();
    } else {
      stopGalleryTimer();
    }
  }

  function startGalleryTimer() {
    stopGalleryTimer();
    state.galleryTimer = setInterval(function () {
      if (state.activeTab === 'gallery' && document.visibilityState === 'visible') {
        refreshGallery(false);
      }
    }, GALLERY_REFRESH_MS);
  }

  function stopGalleryTimer() {
    if (state.galleryTimer) {
      clearInterval(state.galleryTimer);
      state.galleryTimer = null;
    }
  }

  function onVisibilityChange() {
    if (document.visibilityState === 'visible' && state.activeTab === 'gallery' && !el.viewMain.classList.contains('hidden')) {
      refreshGallery(false);
      startGalleryTimer();
    } else if (document.visibilityState !== 'visible') {
      stopGalleryTimer();
    }
  }

  function setGalleryFilter(mode) {
    state.galleryFilter = mode === 'challenges' ? 'challenges' : 'all';
    el.filterAll.classList.toggle('is-active', state.galleryFilter === 'all');
    el.filterChallenges.classList.toggle('is-active', state.galleryFilter === 'challenges');
    renderGalleryGrid();
  }

  async function loadCachedThumbsFromDb() {
    if (!DB) return;
    try {
      const records = await DB.getAllThumbnails();
      for (let i = 0; i < records.length; i++) {
        const rec = records[i];
        if (rec && rec.id && rec.base64) {
          state.galleryThumbs[rec.id] = rec.base64;
        }
      }
    } catch (e) {
      // Ignora errori cache
    }
    // Riutilizza anche le miniature delle foto appena inviate dallo stesso telefono
    for (let j = 0; j < state.queueItems.length; j++) {
      const q = state.queueItems[j];
      if (q && q.status === 'sent' && q.thumbBase64 && !state.galleryThumbs[q.id]) {
        state.galleryThumbs[q.id] = q.thumbBase64;
      }
    }
  }

  async function refreshGallery(manual) {
    if (!state.partyCode || !API_URL || state.galleryLoading) return;
    state.galleryLoading = true;
    hideAlert(el.galleryAlert);
    if (manual) {
      el.btnRefreshGallery.disabled = true;
      el.btnRefreshGallery.textContent = 'Aggiorno…';
    }
    el.galleryStatusText.textContent = 'Controllo nuove foto…';

    try {
      const data = await apiGet({ action: 'listGallery', k: state.partyCode });
      if (!data.ok) {
        if (data.errore === 'CODICE_NON_VALIDO') {
          showCodeView('Codice festa non valido. Scansiona di nuovo il QR code.');
          return;
        }
        showAlert(el.galleryAlert, data.messaggio || 'Impossibile aggiornare la galleria.', 'alert-error');
        return;
      }

      const items = Array.isArray(data.foto) ? data.foto : [];
      state.galleryItems = items;

      // Rimuove dalla cache locale le miniature di foto eliminate o nascoste
      const validIds = {};
      items.forEach(function (item) { validIds[item.id] = true; });
      Object.keys(state.galleryThumbs).forEach(function (cachedId) {
        if (!validIds[cachedId]) {
          delete state.galleryThumbs[cachedId];
          delete state.fullImageCache[cachedId];
          if (DB) {
            DB.deleteThumbnail(cachedId).catch(function () {});
          }
        }
      });

      renderGalleryGrid();
      await Promise.all([
        fetchMissingThumbnails(),
        refreshVotingState(),
      ]);

      const timeStr = new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
      el.galleryStatusText.textContent = 'Aggiornata alle ' + timeStr + ' · ogni 30s';
    } catch (err) {
      el.galleryStatusText.textContent = 'Connessione assente: mostro le foto salvate.';
    } finally {
      state.galleryLoading = false;
      if (manual) {
        el.btnRefreshGallery.disabled = false;
        el.btnRefreshGallery.textContent = 'Aggiorna';
      }
    }
  }

  async function fetchMissingThumbnails() {
    if (state.thumbFetching) return;
    const missingIds = state.galleryItems
      .map(function (item) { return item.id; })
      .filter(function (id) { return !state.galleryThumbs[id]; });

    if (!missingIds.length) return;
    state.thumbFetching = true;

    try {
      for (let i = 0; i < missingIds.length; i += THUMB_BATCH_SIZE) {
        const batch = missingIds.slice(i, i + THUMB_BATCH_SIZE);
        const data = await apiPost({
          action: 'getThumbnails',
          k: state.partyCode,
          ids: batch,
        });
        if (!data.ok || !data.miniature) continue;

        const keys = Object.keys(data.miniature);
        for (let k = 0; k < keys.length; k++) {
          const id = keys[k];
          const b64 = data.miniature[id];
          if (!b64) continue;
          state.galleryThumbs[id] = b64;
          if (DB) {
            try {
              await DB.putThumbnail({ id: id, base64: b64, savedAt: Date.now() });
            } catch (e) {}
          }
        }
        renderGalleryGrid();
      }
    } catch (err) {
      // Se la connessione cade durante un gruppo di 12, il prossimo giro riprende da dove era rimasto
    } finally {
      state.thumbFetching = false;
    }
  }

  function getFilteredGalleryItems() {
    if (state.galleryFilter === 'challenges') {
      return state.galleryItems.filter(function (item) { return item.e_sfida; });
    }
    return state.galleryItems;
  }

  function renderGalleryGrid() {
    // The final chapter is a visual view of the same visible gallery; no new API or voting logic.
    if (window.TittiStory) {
      try {
        window.TittiStory.update(state.galleryItems, state.galleryThumbs, function (id) {
          const index = state.galleryItems.findIndex(function (item) {return item.id === id;});
          if (index >= 0) openLightbox(state.galleryItems, index);
        });
      } catch (_) { /* A visual effect must never block the gallery. */ }
    }
    const items = getFilteredGalleryItems();
    el.galleryCountText.textContent = items.length === 1 ? '1 foto' : items.length + ' foto';
    el.tabGallery.textContent = state.galleryItems.length > 0
      ? 'Galleria (' + state.galleryItems.length + ')'
      : 'Galleria';

    if (!items.length) {
      clearChildren(el.galleryGrid);
      el.galleryGrid.classList.add('hidden');
      el.galleryEmpty.classList.remove('hidden');
      el.galleryEmpty.textContent = state.galleryFilter === 'challenges'
        ? 'Nessuna foto marcata come "è la mia sfida" al momento.'
        : 'Ancora nessuna foto qui. Scatta la prima foto della festa!';
      return;
    }

    el.galleryEmpty.classList.add('hidden');
    el.galleryGrid.classList.remove('hidden');
    clearChildren(el.galleryGrid);

    items.forEach(function (item, idx) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'gallery-tile';
      btn.setAttribute('aria-label', 'Foto di ' + (item.autore || 'Invitato'));

      const thumb = state.galleryThumbs[item.id];
      if (thumb) {
        const img = document.createElement('img');
        img.src = 'data:image/jpeg;base64,' + thumb;
        img.alt = 'Foto di ' + (item.autore || 'Invitato');
        img.loading = 'lazy';
        btn.appendChild(img);
      } else {
        const ph = document.createElement('div');
        ph.className = 'gallery-tile-placeholder';
        btn.appendChild(ph);
      }

      const votedCats = getMyVotedCategoriesForPhoto(item.id);
      if (votedCats.length > 0) {
        const votePill = document.createElement('span');
        votePill.className = 'gallery-tile-vote';
        votePill.textContent = votedCats.length > 1 ? '♥ ' + votedCats.length : '♥';
        votePill.title = 'Foto che hai votato';
        btn.appendChild(votePill);
      }

      if (item.e_sfida) {
        const badge = document.createElement('span');
        badge.className = 'gallery-tile-badge';
        badge.textContent = 'Sfida';
        btn.appendChild(badge);
      }

      const author = document.createElement('span');
      author.className = 'gallery-tile-author';
      author.textContent = item.autore_nome || item.autore || 'Invitato';
      btn.appendChild(author);

      btn.addEventListener('click', function () {
        openLightbox(items, idx);
      });

      el.galleryGrid.appendChild(btn);
    });
  }

  function openLightbox(list, index) {
    if (!list || !list.length) return;
    state.lightboxList = list.slice();
    state.lightboxIndex = Math.max(0, Math.min(list.length - 1, index));
    el.modalLightbox.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    showLightboxItem();
  }

  function closeLightbox() {
    el.modalLightbox.classList.add('hidden');
    document.body.style.overflow = '';
    state.lightboxRequestSeq++;
  }

  function stepLightbox(delta) {
    if (state.lightboxList.length <= 1) return;
    state.lightboxIndex = (state.lightboxIndex + delta + state.lightboxList.length) % state.lightboxList.length;
    showLightboxItem();
  }

  async function showLightboxItem() {
    const item = state.lightboxList[state.lightboxIndex];
    if (!item) return;

    const seq = ++state.lightboxRequestSeq;
    hideAlert(el.lightboxError);

    el.lightboxCounter.textContent = (state.lightboxIndex + 1) + ' / ' + state.lightboxList.length;
    el.btnLightboxPrev.classList.toggle('hidden', state.lightboxList.length <= 1);
    el.btnLightboxNext.classList.toggle('hidden', state.lightboxList.length <= 1);

    el.lightboxAuthor.textContent = item.autore || 'Invitato';
    el.lightboxDate.textContent = formatShortDate(item.creata_il);

    if (item.e_sfida && item.sfida_testo) {
      el.lightboxChallenge.textContent = 'Sfida: ' + item.sfida_testo;
      el.lightboxChallenge.classList.remove('hidden');
    } else if (item.e_sfida) {
      el.lightboxChallenge.textContent = 'Foto segnata come "è la mia sfida"';
      el.lightboxChallenge.classList.remove('hidden');
    } else {
      el.lightboxChallenge.classList.add('hidden');
      el.lightboxChallenge.textContent = '';
    }

    const active = getActiveParticipant();
    const isMine = active && String(item.partecipante_id) === String(active.id);
    el.btnLightboxDelete.classList.toggle('hidden', !isMine);
    el.btnLightboxDelete.disabled = false;

    renderLightboxVoting(item, isMine);

    // Mostra subito la versione full se già scaricata in questa sessione, altrimenti la miniatura
    if (state.fullImageCache[item.id]) {
      el.lightboxImg.src = state.fullImageCache[item.id];
      el.lightboxLoading.classList.add('hidden');
      return;
    }

    const thumb = state.galleryThumbs[item.id];
    if (thumb) {
      el.lightboxImg.src = 'data:image/jpeg;base64,' + thumb;
    } else {
      el.lightboxImg.removeAttribute('src');
    }

    el.lightboxLoading.classList.remove('hidden');
    try {
      const data = await apiGet({
        action: 'getPhotoFull',
        k: state.partyCode,
        fotoId: item.id,
      });
      if (seq !== state.lightboxRequestSeq) return;
      if (!data.ok || !data.base64) {
        showAlert(el.lightboxError, data.messaggio || 'Impossibile caricare la foto grande.', 'alert-error');
        return;
      }
      const dataUrl = 'data:' + (data.mimeType || 'image/jpeg') + ';base64,' + data.base64;
      state.fullImageCache[item.id] = dataUrl;
      el.lightboxImg.src = dataUrl;
    } catch (err) {
      if (seq !== state.lightboxRequestSeq) return;
      showAlert(el.lightboxError, 'Connessione lenta o assente: vedi l\'anteprima.', 'alert-warn');
    } finally {
      if (seq === state.lightboxRequestSeq) {
        el.lightboxLoading.classList.add('hidden');
      }
    }
  }

  async function onDeleteFromLightbox() {
    const item = state.lightboxList[state.lightboxIndex];
    const active = getActiveParticipant();
    if (!item || !active) return;

    const confirmed = window.confirm('Vuoi eliminare questa tua foto?');
    if (!confirmed) return;

    el.btnLightboxDelete.disabled = true;
    try {
      const data = await apiPost({
        action: 'deletePhoto',
        k: state.partyCode,
        partecipanteId: active.id,
        fotoId: item.id,
      });
      if (!data.ok && data.errore !== 'FOTO_NON_TROVATA') {
        showAlert(el.lightboxError, data.messaggio || 'Impossibile eliminare la foto.', 'alert-error');
        el.btnLightboxDelete.disabled = false;
        return;
      }

      state.queueItems = state.queueItems.filter(function (q) { return q.id !== item.id; });
      state.galleryItems = state.galleryItems.filter(function (g) { return g.id !== item.id; });
      state.lightboxList = state.lightboxList.filter(function (l) { return l.id !== item.id; });
      delete state.galleryThumbs[item.id];
      delete state.fullImageCache[item.id];
      if (DB) {
        DB.deleteQueueItem(item.id).catch(function () {});
        DB.deleteThumbnail(item.id).catch(function () {});
      }

      renderMyPhotos();
      renderGalleryGrid();
      updateQueueSummary();

      if (!state.lightboxList.length) {
        closeLightbox();
      } else {
        state.lightboxIndex = Math.min(state.lightboxIndex, state.lightboxList.length - 1);
        showLightboxItem();
      }
    } catch (err) {
      showAlert(el.lightboxError, 'Connessione assente: riprova tra poco.', 'alert-warn');
      el.btnLightboxDelete.disabled = false;
    }
  }

  function onKeyDown(ev) {
    if (el.modalLightbox.classList.contains('hidden')) return;
    if (ev.key === 'Escape') {
      closeLightbox();
    } else if (ev.key === 'ArrowLeft') {
      stepLightbox(-1);
    } else if (ev.key === 'ArrowRight') {
      stepLightbox(1);
    }
  }

  /* ===========================
   * Votazioni (regole verificate dal backend)
   * =========================== */

  async function refreshVotingState() {
    const active = getActiveParticipant();
    if (!state.partyCode || !API_URL || !active) return;

    const requestedFor = active.id;
    try {
      const data = await apiGet({
        action: 'getVotingState',
        k: state.partyCode,
        partecipanteId: requestedFor,
      });
      if (!data.ok) return;

      // Evita sovrascritture se l'utente ha appena cambiato profilo sul telefono
      const current = getActiveParticipant();
      if (!current || current.id !== requestedFor) return;

      state.votingLoaded = true;
      state.votingOpen = Boolean(data.votazioniAperte);
      state.categories = Array.isArray(data.categorie) ? data.categorie : [];
      state.myVotes = data.mieiVoti && typeof data.mieiVoti === 'object' ? data.mieiVoti : {};

      renderVotingBanner();
      if (state.activeTab === 'gallery') {
        renderGalleryGrid();
      }
      if (!el.modalLightbox.classList.contains('hidden')) {
        const currentItem = state.lightboxList[state.lightboxIndex];
        if (currentItem) {
          const isMine = String(currentItem.partecipante_id) === String(current.id);
          renderLightboxVoting(currentItem, isMine);
        }
      }
    } catch (err) {
      // Silenzioso se offline
    }
  }

  function getMyVotedCategoriesForPhoto(fotoId) {
    const out = [];
    for (let i = 0; i < state.categories.length; i++) {
      const cat = state.categories[i];
      if (String(state.myVotes[cat.id] || '') === String(fotoId)) {
        out.push(cat);
      }
    }
    return out;
  }

  function renderVotingBanner() {
    if (!state.votingLoaded) {
      el.votingBanner.classList.add('hidden');
      return;
    }

    const totalCats = state.categories.length;
    const castCount = state.categories.filter(function (c) {
      return Boolean(state.myVotes[c.id]);
    }).length;

    el.votingBanner.classList.remove('hidden', 'is-open', 'is-closed');
    if (state.votingOpen) {
      el.votingBanner.classList.add('is-open');
      el.votingBanner.textContent =
        'Votazioni aperte! Hai dato ' + castCount + ' su ' + totalCats + ' voti. Tocca una foto per votare.';
    } else {
      el.votingBanner.classList.add('is-closed');
      el.votingBanner.textContent = castCount > 0
        ? 'Votazioni chiuse (hai espresso ' + castCount + ' su ' + totalCats + ' voti).'
        : 'Votazioni chiuse al momento. Puoi comunque sfogliare tutte le foto.';
    }
  }

  function renderLightboxVoting(item, isMine) {
    clearChildren(el.lightboxVoteGrid);
    clearChildren(el.lightboxVoteReadonly);
    el.lightboxVoteFeedback.classList.add('hidden');
    el.lightboxVoteFeedback.textContent = '';

    if (!state.votingLoaded) {
      el.lightboxVoting.classList.add('hidden');
      return;
    }

    el.lightboxVoting.classList.remove('hidden');

    if (isMine) {
      el.lightboxVotingTitle.textContent = 'Votazione';
      el.lightboxVotingNote.textContent = 'È una tua foto: puoi votare solo le foto degli altri invitati.';
      el.lightboxVotingNote.classList.remove('hidden');
      el.lightboxVoteGrid.classList.add('hidden');
      el.lightboxVoteReadonly.classList.add('hidden');
      return;
    }

    if (!state.votingOpen) {
      const votedHere = getMyVotedCategoriesForPhoto(item.id);
      el.lightboxVotingTitle.textContent = 'Votazioni chiuse';
      el.lightboxVotingNote.textContent = votedHere.length > 0
        ? 'Hai votato questa foto per:'
        : 'Le votazioni non sono aperte in questo momento.';
      el.lightboxVotingNote.classList.remove('hidden');
      el.lightboxVoteGrid.classList.add('hidden');

      if (votedHere.length > 0) {
        el.lightboxVoteReadonly.classList.remove('hidden');
        votedHere.forEach(function (cat) {
          const pill = document.createElement('span');
          pill.className = 'badge badge-bambini';
          pill.textContent = '♥ ' + cat.nome;
          el.lightboxVoteReadonly.appendChild(pill);
        });
      } else {
        el.lightboxVoteReadonly.classList.add('hidden');
      }
      return;
    }

    // Votazioni aperte e foto di un altro invitato
    el.lightboxVotingTitle.textContent = 'Vota questa foto';
    el.lightboxVotingNote.classList.add('hidden');
    el.lightboxVoteReadonly.classList.add('hidden');
    el.lightboxVoteGrid.classList.remove('hidden');

    state.categories.forEach(function (cat) {
      const currentFotoForCat = String(state.myVotes[cat.id] || '');
      const isThisPhoto = currentFotoForCat === String(item.id);
      const isOtherPhoto = Boolean(currentFotoForCat) && !isThisPhoto;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'vote-btn' + (isThisPhoto ? ' is-selected' : (isOtherPhoto ? ' is-moved-from' : ''));
      btn.disabled = state.votingBusy;

      const label = document.createElement('span');
      label.textContent = (isThisPhoto ? '✓ ' : '') + cat.nome;

      const hint = document.createElement('small');
      if (isThisPhoto) {
        hint.textContent = 'Il tuo voto (tocca per togliere)';
      } else if (isOtherPhoto) {
        hint.textContent = 'Sposta qui il tuo voto';
      } else {
        hint.textContent = 'Tocca per votare';
      }

      btn.appendChild(label);
      btn.appendChild(hint);

      btn.addEventListener('click', function () {
        castVoteForPhoto(item, cat, isThisPhoto ? '' : item.id);
      });

      el.lightboxVoteGrid.appendChild(btn);
    });
  }

  async function castVoteForPhoto(item, cat, targetFotoId) {
    const active = getActiveParticipant();
    if (!active || state.votingBusy) return;

    state.votingBusy = true;
    setVoteButtonsDisabled(true);
    el.lightboxVoteFeedback.className = 'vote-feedback';
    el.lightboxVoteFeedback.textContent = 'Salvataggio voto…';
    el.lightboxVoteFeedback.classList.remove('hidden');

    try {
      const data = await apiPost({
        action: 'castVote',
        k: state.partyCode,
        partecipanteId: active.id,
        categoriaId: cat.id,
        fotoId: targetFotoId,
      });

      if (!data.ok) {
        if (data.errore === 'VOTAZIONI_CHIUSE') {
          state.votingOpen = false;
          renderVotingBanner();
          renderLightboxVoting(item, false);
        }
        el.lightboxVoteFeedback.className = 'vote-feedback is-error';
        el.lightboxVoteFeedback.textContent = data.messaggio || 'Impossibile salvare il voto.';
        el.lightboxVoteFeedback.classList.remove('hidden');
        return;
      }

      if (data.mieiVoti && typeof data.mieiVoti === 'object') {
        state.myVotes = data.mieiVoti;
      }

      renderVotingBanner();
      renderGalleryGrid();
      renderLightboxVoting(item, false);

      let msg = 'Voto salvato per "' + cat.nome + '"!';
      if (data.azione === 'spostato') {
        msg = 'Voto spostato su questa foto per "' + cat.nome + '"!';
      } else if (data.azione === 'rimosso') {
        msg = 'Voto tolto per "' + cat.nome + '".';
      }
      el.lightboxVoteFeedback.className = 'vote-feedback';
      el.lightboxVoteFeedback.textContent = msg;
      el.lightboxVoteFeedback.classList.remove('hidden');
    } catch (err) {
      el.lightboxVoteFeedback.className = 'vote-feedback is-error';
      el.lightboxVoteFeedback.textContent = 'Connessione assente: riprova tra qualche secondo.';
      el.lightboxVoteFeedback.classList.remove('hidden');
    } finally {
      state.votingBusy = false;
      setVoteButtonsDisabled(false);
    }
  }

  function setVoteButtonsDisabled(disabled) {
    const buttons = el.lightboxVoteGrid.querySelectorAll('button');
    for (let i = 0; i < buttons.length; i++) {
      buttons[i].disabled = disabled;
    }
  }

  function openSwitcher() {
    clearChildren(el.switcherList);

    state.participants.forEach(function (p) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'switcher-btn' + (p.id === state.activeId ? ' active' : '');

      const left = document.createElement('span');
      left.className = 'switcher-name';
      left.textContent = p.nome + ' ' + p.cognome;

      const right = document.createElement('span');
      right.className = 'badge ' + (p.gruppo === 'bambini' ? 'badge-bambini' : 'badge-adulti');
      right.textContent = p.id === state.activeId
        ? 'Attivo'
        : (p.gruppo === 'bambini' ? 'Bambino' : 'Adulto');

      btn.appendChild(left);
      btn.appendChild(right);

      btn.addEventListener('click', function () {
        state.activeId = p.id;
        saveState();
        closeSwitcher();
        renderMainView(p);
        refreshActiveParticipantInBackground(p.id);
      });

      el.switcherList.appendChild(btn);
    });

    el.modalSwitcher.classList.remove('hidden');
  }

  function closeSwitcher() {
    el.modalSwitcher.classList.add('hidden');
  }

  function onAddParticipant() {
    closeSwitcher();
    el.formEntry.reset();
    showEntryView(true);
    el.inputNome.focus();
  }

  function onCancelAddParticipant() {
    const active = getActiveParticipant();
    if (active) {
      renderMainView(active);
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
    if (!iso) return 'Registrato';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return 'Registrato';
    try {
      return 'Registrato il ' + d.toLocaleDateString('it-IT', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch (e) {
      return 'Registrato';
    }
  }

  init();
})();
