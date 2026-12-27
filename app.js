'use strict';

(() => {
  const LANG_KEY = 'parcel-board:lang:v1';
  const $ = id => document.getElementById(id);

  let lang = 'en';
  let settings = ParcelStore.loadSettings();
  let records = [];
  let activeTab = 'intake';
  let shelfFilter = 'all';
  let selectedShelf = 'A';
  let selectedFloor = '3F';
  let selectedDoor = '2';

  // Camera & draft state (never persisted until irreversibly mosaicked + checked in)
  let stream = null;
  let scanTimer = null;
  let scanMode = 'intake'; // 'intake' | 'pickup'
  let hasDraftPhoto = false;
  let draftRedacted = false;
  let suggestedPiiRect = null;
  let dragStart = null;
  let toastTimer = null;
  let undoAction = null;

  const t = () => messages[lang] || messages.en;

  let confirmResolve = null;
  function askConfirm(message) {
    const dlg = $('confirmDialog');
    if (!dlg || typeof dlg.showModal !== 'function') return Promise.resolve(false);
    if (confirmResolve) {
      const prev = confirmResolve;
      confirmResolve = null;
      prev(false);
    }
    $('confirmMessage').textContent = String(message || '');
    return new Promise(resolve => {
      confirmResolve = resolve;
      dlg.onclose = () => {
        const done = confirmResolve;
        confirmResolve = null;
        if (done) done(dlg.returnValue === 'ok');
      };
      dlg.returnValue = 'cancel';
      dlg.showModal();
      $('confirmCancelBtn')?.focus();
    });
  }

  function showFatal() {
    const banner = $('fatalBanner');
    if (banner) banner.hidden = false;
  }
  window.addEventListener('error', showFatal);
  window.addEventListener('unhandledrejection', showFatal);

  function beep(freq = 880, dur = 0.09) {
    if (!settings.sound) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.value = 0.08;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + dur);
      setTimeout(() => { try { ctx.close(); } catch {} }, 250);
    } catch { /* audio optional */ }
  }

  function hideToast() {
    const el = $('toast');
    if (el.hidePopover) try { el.hidePopover(); } catch {}
    el.hidden = true;
    undoAction = null;
  }

  function showToast(message, undoFn = null, ms = 2200) {
    clearTimeout(toastTimer);
    $('toastText').textContent = message;
    const undoBtn = $('toastUndoBtn');
    undoAction = undoFn;
    undoBtn.hidden = !undoFn;
    const el = $('toast');
    el.hidden = false;
    if (el.showPopover) try { el.showPopover(); } catch {}
    toastTimer = setTimeout(hideToast, undoFn ? Math.max(4500, ms) : ms);
  }

  function setRichText(el, text) {
    el.textContent = '';
    const parts = String(text || '').split(/(\*\*[^*]+\*\*)/g);
    for (const part of parts) {
      if (part.startsWith('**') && part.endsWith('**')) {
        const strong = document.createElement('strong');
        strong.textContent = part.slice(2, -2);
        el.append(strong);
      } else if (part) {
        el.append(document.createTextNode(part));
      }
    }
  }

  function resolveInitialLanguage() {
    const params = new URLSearchParams(location.search);
    const paramLang = matchLanguage(params.get('lang'));
    if (paramLang) return paramLang;
    const saved = matchLanguage(ParcelStore.safeGet(LANG_KEY));
    if (saved) return saved;
    return detectLanguage(navigator.languages, navigator.language);
  }

  function buildLanguageMenu() {
    const sel = $('language');
    sel.replaceChildren();
    const autoOpt = document.createElement('option');
    autoOpt.value = 'auto';
    autoOpt.textContent = t().auto;
    sel.append(autoOpt);
    for (const [code, entry] of Object.entries(messages)) {
      const opt = document.createElement('option');
      opt.value = code;
      opt.textContent = entry.name;
      sel.append(opt);
    }
    const saved = ParcelStore.safeGet(LANG_KEY);
    sel.value = saved && Object.hasOwn(messages, saved) ? saved : 'auto';
  }

  function applyLanguage(nextLang) {
    lang = Object.hasOwn(messages, nextLang) ? nextLang : 'en';
    const words = t();
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.title = words.docTitle;
    $('version').textContent = RELEASE;

    for (const el of document.querySelectorAll('[data-text]')) {
      const key = el.dataset.text;
      if (words[key] !== undefined) el.textContent = words[key];
    }
    for (const el of document.querySelectorAll('[data-rich]')) {
      const key = el.dataset.rich;
      if (words[key] !== undefined) setRichText(el, words[key]);
    }
    const moreLink = document.querySelector('[data-text="moreApps"]');
    if (moreLink) moreLink.setAttribute('aria-label', words.moreAppsAria);

    $('inputBarcode').placeholder = words.placeholderBarcode;
    $('inputUnit').placeholder = words.placeholderUnit;
    $('inputNote').placeholder = words.placeholderNote;
    $('inputSearch').placeholder = words.searchPlaceholder;
    $('language').setAttribute('aria-label', words.language);
    $('help').setAttribute('aria-label', words.help);
    $('close').setAttribute('aria-label', words.close);
    $('btnClosePhoto').setAttribute('aria-label', words.close);
    buildLanguageMenu();
    updateRedactStatus();
    renderShelfList();
    renderBoard();
    updateStorageSummary();
  }

  function stopCamera() {
    clearTimeout(scanTimer);
    scanTimer = null;
    if (stream) {
      for (const track of stream.getTracks()) track.stop();
      stream = null;
    }
    const video = $('cameraVideo');
    video.srcObject = null;
    video.hidden = true;
    $('scanGuide').hidden = true;
    $('btnStopCam').hidden = true;
    $('btnCaptureNow').hidden = true;
    $('btnStartCam').hidden = false;
    if (!hasDraftPhoto) $('stagePlaceholder').hidden = false;
  }

  function renderSuggestedRect() {
    const el = $('suggestedRect');
    if (!el) return;
    if (!hasDraftPhoto || draftRedacted || !suggestedPiiRect) {
      el.hidden = true;
      return;
    }
    const canvas = $('redactCanvas');
    const stage = $('stageBox');
    if (canvas.hidden || !canvas.width || !canvas.height) {
      el.hidden = true;
      return;
    }
    const cr = canvas.getBoundingClientRect();
    const sr = stage.getBoundingClientRect();
    if (!cr.width || !cr.height) {
      el.hidden = true;
      return;
    }
    // Account for object-fit: contain letterboxing inside canvas element
    const canvasAspect = canvas.width / canvas.height;
    const boxAspect = cr.width / cr.height;
    let drawW = cr.width, drawH = cr.height, offX = 0, offY = 0;
    if (boxAspect > canvasAspect) {
      drawW = cr.height * canvasAspect;
      offX = (cr.width - drawW) / 2;
    } else {
      drawH = cr.width / canvasAspect;
      offY = (cr.height - drawH) / 2;
    }
    const sx = drawW / canvas.width;
    const sy = drawH / canvas.height;
    el.style.left = (cr.left - sr.left + offX + suggestedPiiRect.x * sx) + 'px';
    el.style.top = (cr.top - sr.top + offY + suggestedPiiRect.y * sy) + 'px';
    el.style.width = (suggestedPiiRect.w * sx) + 'px';
    el.style.height = (suggestedPiiRect.h * sy) + 'px';
    el.hidden = false;
  }

  function updateRedactStatus() {
    const bar = $('redactBar');
    const st = $('redactStatus');
    bar.hidden = !hasDraftPhoto;
    if (!hasDraftPhoto) {
      renderSuggestedRect();
      return;
    }
    if (draftRedacted) {
      st.textContent = '✓ ' + t().redactApplied + ' — ' + t().camCaptured;
      st.classList.add('done');
    } else {
      st.textContent = '⚠ ' + t().redactWarning;
      st.classList.remove('done');
    }
    renderSuggestedRect();
  }

  function showDraftCanvas() {
    $('stagePlaceholder').hidden = true;
    $('cameraVideo').hidden = true;
    $('scanGuide').hidden = true;
    $('redactCanvas').hidden = false;
    hasDraftPhoto = true;
    updateRedactStatus();
    requestAnimationFrame(renderSuggestedRect);
  }

  function clearDraft() {
    hasDraftPhoto = false;
    draftRedacted = false;
    suggestedPiiRect = null;
    const canvas = $('redactCanvas');
    canvas.hidden = true;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    $('redactBar').hidden = true;
    $('dragRect').hidden = true;
    $('suggestedRect').hidden = true;
    if (!stream) $('stagePlaceholder').hidden = false;
  }

  function randomDemoCode() {
    const n = String(Math.floor(10000000 + Math.random() * 89999999));
    return 'TW' + n;
  }

  function onBarcodeDetected(code) {
    const clean = String(code || '').trim();
    if (!clean) return;
    beep(1040, 0.08);
    if (navigator.vibrate) try { navigator.vibrate(40); } catch {}
    if (scanMode === 'pickup') {
      stopCamera();
      switchTab('shelf');
      $('inputSearch').value = clean.slice(-6);
      shelfFilter = 'all';
      renderShelfList();
      const match = records.find(r => r.status === 'pending' && r.barcode && r.barcode.includes(clean.slice(-6)));
      showToast(match
        ? t().scanPickupMatched.replace('{unit}', match.unit)
        : t().scanPickupNotFound.replace('{code}', clean.slice(-6)));
      scanMode = 'intake';
      return;
    }
    // Freeze current frame into the redaction canvas immediately
    captureFrameFromVideo();
    $('inputBarcode').value = clean;
    $('camStatus').textContent = t().camCaptured;
    stopCamera();
  }

  function captureFrameFromVideo() {
    const video = $('cameraVideo');
    if (!video.videoWidth || !video.videoHeight) return false;
    const canvas = $('redactCanvas');
    const maxW = 640;
    const scale = Math.min(1, maxW / video.videoWidth);
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    suggestedPiiRect = {
      x: Math.round(canvas.width * 0.12),
      y: Math.round(canvas.height * 0.22),
      w: Math.round(canvas.width * 0.76),
      h: Math.round(canvas.height * 0.36)
    };
    draftRedacted = false;
    showDraftCanvas();
    return true;
  }

  async function startCamera(mode = 'intake') {
    scanMode = mode;
    stopCamera();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      $('camStatus').textContent = t().camDenied;
      return;
    }
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 960 } },
        audio: false
      });
    } catch {
      $('camStatus').textContent = t().camDenied;
      return;
    }
    const video = $('cameraVideo');
    video.srcObject = stream;
    video.hidden = false;
    $('stagePlaceholder').hidden = true;
    $('redactCanvas').hidden = true;
    $('scanGuide').hidden = false;
    $('btnStartCam').hidden = true;
    $('btnStopCam').hidden = false;
    $('btnCaptureNow').hidden = false;
    try { await video.play(); } catch {}

    if ('BarcodeDetector' in window) {
      let detector;
      try {
        detector = new BarcodeDetector({ formats: ['code_128', 'code_39', 'ean_13', 'ean_8', 'itf', 'qr_code'] });
      } catch {
        detector = new BarcodeDetector();
      }
      $('camStatus').textContent = t().camScanning;
      const tick = async () => {
        if (!stream) return;
        try {
          const hits = await detector.detect(video);
          if (hits && hits.length && hits[0].rawValue) {
            onBarcodeDetected(hits[0].rawValue);
            return;
          }
        } catch { /* ignore transient frame error */ }
        scanTimer = setTimeout(tick, 260);
      };
      scanTimer = setTimeout(tick, 280);
    } else {
      $('camStatus').textContent = t().camNoDetector;
    }
  }

  function loadPhotoFile(file) {
    if (!file) return;
    stopCamera();
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const canvas = $('redactCanvas');
      const maxW = 640;
      const scale = Math.min(1, maxW / Math.max(img.width, img.height));
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      suggestedPiiRect = {
        x: Math.round(canvas.width * 0.10),
        y: Math.round(canvas.height * 0.20),
        w: Math.round(canvas.width * 0.80),
        h: Math.round(canvas.height * 0.36)
      };
      draftRedacted = false;
      showDraftCanvas();
      $('camStatus').textContent = t().camCaptured;
      // Optional one-shot barcode scan on still image
      if ('BarcodeDetector' in window) {
        try {
          new BarcodeDetector().detect(canvas).then(hits => {
            if (hits?.[0]?.rawValue && !$('inputBarcode').value) {
              $('inputBarcode').value = hits[0].rawValue;
              beep(1040, 0.08);
            }
          }).catch(() => {});
        } catch {}
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      $('camStatus').textContent = t().camDenied;
    };
    img.setAttribute('src', url);
  }

  function triggerDemoSnap() {
    stopCamera();
    const code = randomDemoCode();
    const names = ['王小明 (DEMO)', '陳大華 (DEMO)', '林美美 (DEMO)', '張志豪 (DEMO)'];
    const phones = ['0912-345-678', '0928-111-222', '0933-555-777', '0988-000-123'];
    const idx = Math.floor(Math.random() * names.length);
    const canvas = $('redactCanvas');
    suggestedPiiRect = ParcelImaging.renderDemoParcelPhoto(canvas, {
      barcode: code,
      shelf: selectedShelf,
      fakeName: names[idx],
      fakePhone: phones[idx]
    });
    $('inputBarcode').value = code;
    if (!$('inputUnit').value) {
      const f = Math.max(2, Math.floor(Math.random() * settings.maxFloors) + 1);
      const d = Math.floor(Math.random() * settings.doorsPerFloor) + 1;
      $('inputUnit').value = f + 'F-' + d;
    }
    draftRedacted = false;
    showDraftCanvas();
    $('camStatus').textContent = t().camCaptured;
    beep(920, 0.07);
  }

  function autoRedactDraft() {
    if (!hasDraftPhoto) return;
    const canvas = $('redactCanvas');
    const ctx = canvas.getContext('2d');
    const rect = suggestedPiiRect || {
      x: Math.round(canvas.width * 0.12),
      y: Math.round(canvas.height * 0.22),
      w: Math.round(canvas.width * 0.76),
      h: Math.round(canvas.height * 0.36)
    };
    if (ParcelImaging.applyIrreversibleMosaic(ctx, rect, 14)) {
      draftRedacted = true;
      updateRedactStatus();
      beep(720, 0.06);
    }
  }

  function bindCanvasDragRedact() {
    const canvas = $('redactCanvas');
    const stage = $('stageBox');
    const overlay = $('dragRect');

    function localPos(ev) {
      const r = canvas.getBoundingClientRect();
      return {
        vx: Math.max(0, Math.min(r.width, ev.clientX - r.left)),
        vy: Math.max(0, Math.min(r.height, ev.clientY - r.top)),
        leftOff: r.left - stage.getBoundingClientRect().left,
        topOff: r.top - stage.getBoundingClientRect().top,
        sx: canvas.width / Math.max(1, r.width),
        sy: canvas.height / Math.max(1, r.height)
      };
    }

    canvas.addEventListener('pointerdown', ev => {
      if (!hasDraftPhoto) return;
      canvas.setPointerCapture(ev.pointerId);
      dragStart = localPos(ev);
      overlay.hidden = false;
      overlay.style.left = (dragStart.leftOff + dragStart.vx) + 'px';
      overlay.style.top = (dragStart.topOff + dragStart.vy) + 'px';
      overlay.style.width = '0px';
      overlay.style.height = '0px';
    });

    canvas.addEventListener('pointermove', ev => {
      if (!dragStart) return;
      const cur = localPos(ev);
      const x = Math.min(dragStart.vx, cur.vx);
      const y = Math.min(dragStart.vy, cur.vy);
      overlay.style.left = (dragStart.leftOff + x) + 'px';
      overlay.style.top = (dragStart.topOff + y) + 'px';
      overlay.style.width = Math.abs(cur.vx - dragStart.vx) + 'px';
      overlay.style.height = Math.abs(cur.vy - dragStart.vy) + 'px';
    });

    function finish(ev) {
      if (!dragStart) return;
      const cur = localPos(ev);
      overlay.hidden = true;
      const rect = {
        x: Math.min(dragStart.vx, cur.vx) * cur.sx,
        y: Math.min(dragStart.vy, cur.vy) * cur.sy,
        w: Math.abs(cur.vx - dragStart.vx) * cur.sx,
        h: Math.abs(cur.vy - dragStart.vy) * cur.sy
      };
      dragStart = null;
      if (rect.w > 8 && rect.h > 8) {
        ParcelImaging.applyIrreversibleMosaic(canvas.getContext('2d'), rect, 14);
        draftRedacted = true;
        updateRedactStatus();
        beep(680, 0.05);
      }
    }
    canvas.addEventListener('pointerup', finish);
    canvas.addEventListener('pointercancel', finish);
  }

  function renderUnitQuickGrid() {
    const fRow = $('floorChips');
    const dRow = $('doorChips');
    fRow.replaceChildren();
    dRow.replaceChildren();
    for (let f = 1; f <= settings.maxFloors; f++) {
      const label = f + 'F';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip' + (selectedFloor === label ? ' active' : '');
      btn.textContent = label;
      btn.onclick = () => {
        selectedFloor = label;
        $('inputUnit').value = selectedFloor + '-' + selectedDoor;
        renderUnitQuickGrid();
      };
      fRow.append(btn);
    }
    for (let d = 1; d <= settings.doorsPerFloor; d++) {
      const label = String(d);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip' + (selectedDoor === label ? ' active' : '');
      btn.textContent = label;
      btn.onclick = () => {
        selectedDoor = label;
        $('inputUnit').value = selectedFloor + '-' + selectedDoor;
        renderUnitQuickGrid();
      };
      dRow.append(btn);
    }
  }

  function selectShelf(shelf) {
    selectedShelf = shelf;
    for (const btn of document.querySelectorAll('#shelfChips .chip')) {
      btn.classList.toggle('active', btn.dataset.shelf === shelf);
    }
    if (shelf === 'COLD' || shelf === 'FREEZE') {
      $('selectCategory').value = 'fresh';
    }
  }

  function looksLikePhone(text) {
    return /09\d{2}[-\s]?\d{3}[-\s]?\d{3}|\b\d{8,10}\b/.test(String(text || ''));
  }

  async function handleCheckIn(ev) {
    ev.preventDefault();
    const unit = $('inputUnit').value.trim().toUpperCase();
    if (!unit) {
      showToast(t().needUnit);
      $('inputUnit').focus();
      return;
    }
    const note = $('inputNote').value.trim();
    if (looksLikePhone(note)) {
      $('piiNoteWarn').hidden = false;
      $('inputNote').focus();
      return;
    }
    $('piiNoteWarn').hidden = true;

    if (hasDraftPhoto && !draftRedacted) {
      if (!(await askConfirm(t().confirmUnredactedCheckIn))) {
        $('btnAutoRedact').focus();
        return;
      }
    }

    let thumb = '';
    if (hasDraftPhoto) {
      thumb = ParcelImaging.exportFlatThumbnail($('redactCanvas'), 640, 0.72);
    }
    const record = ParcelStore.sanitizeParcel({
      id: 'p_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
      barcode: $('inputBarcode').value.trim(),
      unit,
      shelf: selectedShelf,
      category: $('selectCategory').value,
      note,
      thumbDataUrl: thumb,
      redacted: draftRedacted,
      createdAt: Date.now(),
      status: 'pending'
    });
    await ParcelStore.putParcel(record);
    records.push(record);
    clearDraft();
    $('inputBarcode').value = '';
    $('inputUnit').value = '';
    $('inputNote').value = '';
    $('camStatus').textContent = '';
    $('unitQuickGrid').hidden = true;
    $('btnToggleUnitGrid').setAttribute('aria-expanded', 'false');
    beep(1180, 0.09);
    updateAllViews();
    showToast(t().checkedInToast, async () => {
      await ParcelStore.deleteParcel(record.id);
      records = records.filter(r => r.id !== record.id);
      updateAllViews();
      showToast(t().undoneToast);
    });
  }

  async function loadDemoDataset() {
    const now = Date.now();
    const day = 24 * 60 * 60 * 1000;
    const samples = [
      { unit: '3F-1', shelf: 'A', category: 'normal', days: 0, barcode: 'TW2612250101', note: 'Brown box', fakeName: '陳小安 (DEMO)', fakePhone: '0911-222-333' },
      { unit: '5F-2', shelf: 'COLD', category: 'fresh', days: 0, barcode: 'TW2612250208', note: 'Foam cooler', fakeName: '林佳蓉 (DEMO)', fakePhone: '0922-333-444' },
      { unit: '5F-2', shelf: 'B', category: 'signed', days: 4, barcode: 'TW2612210345', note: 'Envelope', fakeName: '林佳蓉 (DEMO)', fakePhone: '0922-333-444' },
      { unit: '7F-3', shelf: 'C', category: 'cod', days: 8, barcode: 'TW2612170882', note: 'Large carton', fakeName: '張志明 (DEMO)', fakePhone: '0933-444-555' },
      { unit: '9F-1', shelf: 'FREEZE', category: 'fresh', days: 1, barcode: 'TW2612240559', note: 'Blue ice bag', fakeName: '李文傑 (DEMO)', fakePhone: '0955-666-777' },
      { unit: '11F-4', shelf: 'B', category: 'normal', days: 5, barcode: 'TW2612200912', note: 'White mailer', fakeName: '黃雅婷 (DEMO)', fakePhone: '0988-777-666' }
    ];
    const tmpCanvas = document.createElement('canvas');
    for (const s of samples) {
      const rect = ParcelImaging.renderDemoParcelPhoto(tmpCanvas, s);
      ParcelImaging.applyIrreversibleMosaic(tmpCanvas.getContext('2d'), rect, 14);
      const thumb = ParcelImaging.exportFlatThumbnail(tmpCanvas, 560, 0.68);
      const rec = ParcelStore.sanitizeParcel({
        id: 'demo_' + s.barcode,
        barcode: s.barcode,
        unit: s.unit,
        shelf: s.shelf,
        category: s.category,
        note: s.note,
        thumbDataUrl: thumb,
        redacted: true,
        createdAt: now - s.days * day,
        status: 'pending'
      });
      await ParcelStore.putParcel(rec);
    }
    records = await ParcelStore.getAll();
    updateAllViews();
    beep(960, 0.08);
    showToast(t().demoLoadedToast);
  }

  function updateKpis() {
    const model = ParcelImaging.projectZeroPii(records, Object.assign({}, settings, { overdueOnly: false }));
    $('kpiPendingCount').textContent = String(model.counts.total);
    $('kpiWarnCount').textContent = String(model.counts.warn);
    $('kpiUrgentCount').textContent = String(model.counts.urgent);
    $('kpiColdCount').textContent = String(model.counts.cold);
    const badge = $('shelfBadge');
    badge.textContent = String(model.counts.total);
    badge.hidden = model.counts.total === 0;
  }

  function shelfLabelOf(code) {
    const words = t();
    if (code === 'B') return words.shelfB;
    if (code === 'C') return words.shelfC;
    if (code === 'COLD') return words.shelfCold;
    if (code === 'FREEZE') return words.shelfFreeze;
    return words.shelfA;
  }

  function fmtDate(ts) {
    const d = new Date(ts);
    const p = n => String(n).padStart(2, '0');
    return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  function renderShelfList() {
    const list = $('parcelList');
    const q = $('inputSearch').value.trim().toLowerCase();
    const words = t();

    for (const btn of document.querySelectorAll('.filter-row .chip')) {
      btn.classList.toggle('active', btn.dataset.filter === shelfFilter);
    }

    const filtered = records
      .filter(r => {
        if (shelfFilter === 'picked') return r.status === 'picked';
        if (r.status !== 'pending') return false;
        const days = ParcelImaging.ageDays(r.createdAt);
        const isCold = r.shelf === 'COLD' || r.shelf === 'FREEZE' || r.category === 'fresh';
        if (shelfFilter === 'warn') return days >= settings.warnDays;
        if (shelfFilter === 'urgent') return days >= settings.urgentDays;
        if (shelfFilter === 'cold') return isCold;
        return true;
      })
      .filter(r => {
        if (!q) return true;
        return [r.unit, r.barcode, r.shelf, r.note].some(v => String(v || '').toLowerCase().includes(q));
      })
      .sort((a, b) => a.createdAt - b.createdAt);

    list.replaceChildren();
    $('emptyShelfMsg').hidden = filtered.length > 0;

    for (const r of filtered) {
      const days = ParcelImaging.ageDays(r.createdAt);
      const level = r.status === 'picked' ? 'picked' :
        days >= settings.urgentDays ? 'urgent' : days >= settings.warnDays ? 'warn' : 'ok';
      const isCold = r.shelf === 'COLD' || r.shelf === 'FREEZE' || r.category === 'fresh';

      const item = document.createElement('article');
      item.className = 'parcel-item ' + level;

      const thumbBtn = document.createElement('button');
      thumbBtn.type = 'button';
      thumbBtn.className = 'thumb-btn';
      if (r.thumbDataUrl) {
        const img = document.createElement('img');
        img.setAttribute('src', r.thumbDataUrl);
        img.alt = r.unit;
        thumbBtn.append(img);
        thumbBtn.onclick = () => {
          $('photoModalTitle').textContent = r.unit + ' · ' + shelfLabelOf(r.shelf);
          $('photoModalImg').setAttribute('src', r.thumbDataUrl);
          $('photoModal').showModal();
        };
      } else {
        thumbBtn.textContent = r.photoPurged ? words.photoPurged : words.noPhoto;
        thumbBtn.disabled = true;
      }

      const meta = document.createElement('div');
      meta.className = 'parcel-meta';

      const top = document.createElement('div');
      top.className = 'parcel-top';
      const unitEl = document.createElement('span');
      unitEl.className = 'unit-tag';
      unitEl.textContent = r.unit;
      top.append(unitEl);

      const agePill = document.createElement('span');
      agePill.className = 'pill ' + (level === 'urgent' ? 'pill-urgent' : level === 'warn' ? 'pill-warn' : 'pill-ok');
      agePill.textContent = days === 0 ? words.todayLabel : (days + words.daysSuffix);
      top.append(agePill);

      const shelfPill = document.createElement('span');
      shelfPill.className = 'pill' + (isCold ? ' pill-cold' : '');
      shelfPill.textContent = shelfLabelOf(r.shelf);
      top.append(shelfPill);

      if (r.category === 'cod') {
        const codPill = document.createElement('span');
        codPill.className = 'pill pill-cod';
        codPill.textContent = words.codTag;
        top.append(codPill);
      }

      const sub = document.createElement('div');
      sub.className = 'parcel-sub';
      const tail = r.barcode ? '#' + r.barcode.slice(-6) : '—';
      const timeInfo = r.status === 'picked'
        ? words.pickedAtPrefix + ' ' + fmtDate(r.pickedUpAt || r.createdAt)
        : words.inAtPrefix + ' ' + fmtDate(r.createdAt);
      sub.textContent = tail + ' · ' + timeInfo + (r.note ? ' · ' + r.note : '');

      const actions = document.createElement('div');
      actions.className = 'parcel-actions';
      if (r.status === 'pending') {
        const pickupBtn = document.createElement('button');
        pickupBtn.type = 'button';
        pickupBtn.className = 'btn-primary';
        pickupBtn.textContent = words.btnPickup;
        pickupBtn.onclick = () => pickUpParcel(r.id);
        actions.append(pickupBtn);
      }
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-ghost-sm';
      delBtn.textContent = words.btnDelete;
      delBtn.onclick = () => removeParcel(r.id);
      actions.append(delBtn);

      meta.append(top, sub, actions);
      item.append(thumbBtn, meta);
      list.append(item);
    }
  }

  async function pickUpParcel(id) {
    const idx = records.findIndex(r => r.id === id);
    if (idx < 0) return;
    const prev = Object.assign({}, records[idx]);
    const next = Object.assign({}, prev, {
      status: 'picked',
      pickedUpAt: Date.now(),
      thumbDataUrl: '',
      photoPurged: true
    });
    records[idx] = next;
    await ParcelStore.putParcel(next);
    beep(1320, 0.08);
    updateAllViews();
    showToast(t().pickedToast, async () => {
      await ParcelStore.putParcel(prev);
      records = await ParcelStore.getAll();
      updateAllViews();
      showToast(t().undoneToast);
    });
  }

  async function removeParcel(id) {
    if (!(await askConfirm(t().confirmDelete))) return;
    const prev = records.find(r => r.id === id);
    records = records.filter(r => r.id !== id);
    await ParcelStore.deleteParcel(id);
    updateAllViews();
    showToast(t().deletedToast, prev ? async () => {
      await ParcelStore.putParcel(prev);
      records = await ParcelStore.getAll();
      updateAllViews();
      showToast(t().undoneToast);
    } : null);
  }

  function renderBoard() {
    $('optShowShelf').checked = settings.showShelf !== false;
    $('optOverdueOnly').checked = Boolean(settings.overdueOnly);
    ParcelImaging.renderReminderBoard($('boardCanvas'), records, settings, t());
    $('boardTextPreview').textContent = ParcelImaging.buildZeroPiiText(records, settings, t());
  }

  function downloadBoardPng() {
    const canvas = $('boardCanvas');
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    const d = new Date();
    const stamp = d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
    a.setAttribute('href', url);
    a.download = 'parcel-board-' + stamp + '.png';
    document.body.append(a);
    a.click();
    a.remove();
    showToast(t().boardDownloaded);
  }

  async function shareBoardPng() {
    const canvas = $('boardCanvas');
    try {
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      const file = new File([blob], 'parcel-board.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: t().boardHeaderTitle });
        return;
      }
    } catch (err) {
      if (err?.name === 'AbortError') return;
    }
    try { await navigator.clipboard.writeText($('boardTextPreview').textContent); } catch {}
    showToast(t().boardShareFallback);
  }

  async function copyBoardText() {
    const text = $('boardTextPreview').textContent;
    try {
      await navigator.clipboard.writeText(text);
      showToast(t().boardCopied);
    } catch {
      const range = document.createRange();
      range.selectNodeContents($('boardTextPreview'));
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      showToast(t().boardCopied);
    }
  }

  function switchTab(tab) {
    activeTab = tab;
    for (const btn of document.querySelectorAll('.tab-btn')) {
      const active = btn.dataset.tab === tab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
    $('viewIntake').hidden = tab !== 'intake';
    $('viewShelf').hidden = tab !== 'shelf';
    $('viewBoard').hidden = tab !== 'board';
    if (tab !== 'intake' && stream) stopCamera();
    if (tab === 'shelf') renderShelfList();
    if (tab === 'board') renderBoard();
  }

  function syncSettingsInputs() {
    $('setCommunity').value = settings.communityName || '';
    $('setWarnDays').value = String(settings.warnDays);
    $('setUrgentDays').value = String(settings.urgentDays);
    $('setMaxFloors').value = String(settings.maxFloors);
    $('setDoorsPerFloor').value = String(settings.doorsPerFloor);
    $('setSound').checked = settings.sound !== false;
  }

  function updateStorageSummary() {
    const el = $('storageSummary');
    if (!el) return;
    const est = ParcelStore.estimateBytes(records);
    const kb = (est.bytes / 1024).toFixed(1);
    const fmt = t().storageSummaryFmt || '{records} records · {photos} photo(s) · ~{kb} KB (auto-purge > 30d)';
    el.textContent = fmt
      .replace('{records}', String(est.totalCount))
      .replace('{photos}', String(est.photoCount))
      .replace('{kb}', kb);
  }

  async function exportEncryptedHandoff() {
    const pass = $('inputHandoffPass').value;
    if (pass.length < 4) {
      $('handoffStatus').textContent = t().handoffPassShort;
      return;
    }
    try {
      const env = await ParcelStore.encryptHandoff({
        app: 'parcel-board',
        settings,
        records: records.filter(r => r.status === 'pending')
      }, pass);
      const blob = new Blob([JSON.stringify(env, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const d = new Date();
      const stamp = d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
      a.setAttribute('href', url);
      a.download = 'parcel-board-shift-' + stamp + '.json';
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      $('handoffStatus').textContent = t().handoffExported;
    } catch (err) {
      $('handoffStatus').textContent = err?.message === 'NO_CRYPTO' ? t().handoffNoCrypto : t().handoffPassShort;
    }
  }

  async function importEncryptedHandoff(file) {
    if (!file) return;
    const pass = $('inputHandoffPass').value;
    if (pass.length < 4) {
      $('handoffStatus').textContent = t().handoffPassShort;
      return;
    }
    try {
      const text = await file.text();
      const env = JSON.parse(text);
      const plain = await ParcelStore.decryptHandoff(env, pass);
      const incoming = plain.records.map(ParcelStore.sanitizeParcel);
      if ($('handoffReplace').checked) {
        await ParcelStore.replaceAll(incoming);
      } else {
        const map = new Map(records.map(r => [r.id, r]));
        for (const item of incoming) {
          const prev = map.get(item.id);
          if (!prev || (item.createdAt >= prev.createdAt)) map.set(item.id, item);
        }
        await ParcelStore.replaceAll([...map.values()]);
      }
      records = await ParcelStore.getAll();
      updateAllViews();
      $('handoffStatus').textContent = t().handoffImported.replace('{n}', String(incoming.length));
    } catch (err) {
      $('handoffStatus').textContent = err?.message === 'NO_CRYPTO' ? t().handoffNoCrypto : t().handoffBadPass;
    }
  }

  function updateAllViews() {
    updateKpis();
    renderShelfList();
    renderBoard();
    updateStorageSummary();
  }

  function bindEvents() {
    $('btnReloadApp').onclick = () => location.assign(location.pathname);
    $('language').onchange = () => {
      const val = $('language').value;
      if (val === 'auto') ParcelStore.safeRemove(LANG_KEY);
      else ParcelStore.safeSet(LANG_KEY, val);
      applyLanguage(val === 'auto' ? detectLanguage(navigator.languages, navigator.language) : val);
    };
    $('help').onclick = () => {
      syncSettingsInputs();
      updateStorageSummary();
      $('helpDialog').showModal();
    };
    $('btnShareTool').onclick = async () => {
      const url = location.href.split('#')[0];
      try {
        if (navigator.share) { await navigator.share({ title: t().appName, url }); return; }
      } catch (err) { if (err?.name === 'AbortError') return; }
      try { await navigator.clipboard.writeText(url); } catch {}
      showToast(t().linkCopied);
    };

    // Keyboard shortcuts: Esc closes modal, ? opens help
    document.addEventListener('keydown', ev => {
      if (ev.key === '?' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
        if (!$('helpDialog').open) {
          syncSettingsInputs();
          updateStorageSummary();
          $('helpDialog').showModal();
        }
      }
    });

    // KPI quick jumps
    $('kpiPendingBtn').onclick = () => { shelfFilter = 'all'; switchTab('shelf'); };
    $('kpiWarnBtn').onclick = () => { shelfFilter = 'warn'; switchTab('shelf'); };
    $('kpiUrgentBtn').onclick = () => { shelfFilter = 'urgent'; switchTab('shelf'); };
    $('kpiColdBtn').onclick = () => { shelfFilter = 'cold'; switchTab('shelf'); };

    // Tabs
    $('tabIntake').onclick = () => switchTab('intake');
    $('tabShelf').onclick = () => switchTab('shelf');
    $('tabBoard').onclick = () => switchTab('board');

    // Camera & Demo
    $('btnStartCam').onclick = () => startCamera('intake');
    $('btnStopCam').onclick = stopCamera;
    $('btnCaptureNow').onclick = () => {
      if (captureFrameFromVideo()) {
        beep(980, 0.08);
        stopCamera();
      }
    };
    $('btnTakePhoto').onclick = () => $('photoFileInput').click();
    $('photoFileInput').onchange = ev => {
      loadPhotoFile(ev.target.files?.[0]);
      ev.target.value = '';
    };
    $('btnDemoSnap').onclick = triggerDemoSnap;
    $('btnLoadDemo').onclick = async () => {
      await loadDemoDataset();
      if ($('helpDialog').open) $('helpDialog').close();
    };
    $('btnShelfLoadDemo').onclick = loadDemoDataset;
    $('btnAutoRedact').onclick = autoRedactDraft;
    $('btnRetake').onclick = () => { clearDraft(); startCamera('intake'); };
    $('btnClearDraft').onclick = clearDraft;
    bindCanvasDragRedact();
    window.addEventListener('resize', renderSuggestedRect);

    // Form
    let unitGridManualClosed = false;
    $('btnToggleUnitGrid').onclick = () => {
      const nextHidden = !$('unitQuickGrid').hidden;
      $('unitQuickGrid').hidden = nextHidden;
      $('btnToggleUnitGrid').setAttribute('aria-expanded', nextHidden ? 'false' : 'true');
      unitGridManualClosed = nextHidden;
    };
    $('inputUnit').onfocus = () => {
      if (!$('inputUnit').value.trim() && $('unitQuickGrid').hidden && !unitGridManualClosed) {
        $('unitQuickGrid').hidden = false;
        $('btnToggleUnitGrid').setAttribute('aria-expanded', 'true');
      }
    };
    $('inputUnit').oninput = () => { unitGridManualClosed = false; };
    for (const btn of document.querySelectorAll('#shelfChips .chip')) {
      btn.onclick = () => selectShelf(btn.dataset.shelf);
    }
    $('inputNote').oninput = () => { $('piiNoteWarn').hidden = !looksLikePhone($('inputNote').value); };
    $('intakeForm').onsubmit = handleCheckIn;

    // Shelf
    $('inputSearch').oninput = renderShelfList;
    $('btnClearSearch').onclick = () => { $('inputSearch').value = ''; renderShelfList(); };
    $('btnScanPickup').onclick = () => { switchTab('intake'); startCamera('pickup'); };
    for (const btn of document.querySelectorAll('.filter-row .chip')) {
      btn.onclick = () => { shelfFilter = btn.dataset.filter; renderShelfList(); };
    }

    // Board
    $('optShowShelf').onchange = () => {
      settings = ParcelStore.saveSettings(Object.assign({}, settings, { showShelf: $('optShowShelf').checked }));
      renderBoard();
    };
    $('optOverdueOnly').onchange = () => {
      settings = ParcelStore.saveSettings(Object.assign({}, settings, { overdueOnly: $('optOverdueOnly').checked }));
      renderBoard();
    };
    $('btnDownloadBoard').onclick = downloadBoardPng;
    $('btnShareBoard').onclick = shareBoardPng;
    $('btnCopyText').onclick = copyBoardText;

    // Settings & Data
    $('btnSaveSettings').onclick = () => {
      settings = ParcelStore.saveSettings({
        communityName: $('setCommunity').value.trim(),
        warnDays: Number($('setWarnDays').value) || 3,
        urgentDays: Number($('setUrgentDays').value) || 7,
        maxFloors: Number($('setMaxFloors').value) || 12,
        doorsPerFloor: Number($('setDoorsPerFloor').value) || 4,
        sound: $('setSound').checked,
        showShelf: settings.showShelf,
        overdueOnly: settings.overdueOnly
      });
      renderUnitQuickGrid();
      updateAllViews();
      showToast(t().settingsSaved);
    };
    $('btnPurgeOld').onclick = async () => {
      const res = await ParcelStore.purgeExpired();
      records = res.records;
      updateAllViews();
      showToast(t().purgeDone.replace('{n}', String(res.purgedPhotos)));
    };
    $('btnClearPicked').onclick = async () => {
      const prev = records.slice();
      await ParcelStore.clearPicked();
      records = await ParcelStore.getAll();
      updateAllViews();
      showToast(t().deletedToast, prev.length > records.length ? async () => {
        await ParcelStore.replaceAll(prev);
        records = await ParcelStore.getAll();
        updateAllViews();
        showToast(t().undoneToast);
      } : null);
    };
    $('btnResetAll').onclick = async () => {
      if (!(await askConfirm(t().confirmResetAll))) return;
      const prev = records.slice();
      await ParcelStore.replaceAll([]);
      records = [];
      updateAllViews();
      showToast(t().deletedToast, prev.length ? async () => {
        await ParcelStore.replaceAll(prev);
        records = await ParcelStore.getAll();
        updateAllViews();
        showToast(t().undoneToast);
      } : null);
    };

    // Encrypted shift handoff
    $('btnExportHandoff').onclick = exportEncryptedHandoff;
    $('btnImportHandoff').onclick = () => $('handoffFileInput').click();
    $('handoffFileInput').onchange = ev => {
      importEncryptedHandoff(ev.target.files?.[0]);
      ev.target.value = '';
    };

    // Toast undo
    $('toastUndoBtn').onclick = () => {
      const fn = undoAction;
      hideToast();
      if (fn) fn();
    };
    $('confirmCancelBtn').onclick = () => $('confirmDialog').close('cancel');
    $('confirmOkBtn').onclick = () => $('confirmDialog').close('ok');
    $('confirmCloseBtn').onclick = () => $('confirmDialog').close('cancel');
    $('confirmDialog').addEventListener('click', ev => {
      if (ev.target === $('confirmDialog')) $('confirmDialog').close('cancel');
    });
  }

  // Expose safe hook for site.js update guard
  window.ParcelBoardApp = {
    hasUnsavedDraft: () => hasDraftPhoto
  };

  async function init() {
    applyLanguage(resolveInitialLanguage());
    renderUnitQuickGrid();
    bindEvents();
    const res = await ParcelStore.purgeExpired();
    records = res.records.map(ParcelStore.sanitizeParcel);
    updateAllViews();

    // Respect optional deep link tab parameter cleanly without persisting private data
    const hash = new URLSearchParams(location.hash.replace(/^#/, ''));
    const tabParam = hash.get('tab');
    if (['intake', 'shelf', 'board'].includes(tabParam)) switchTab(tabParam);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
