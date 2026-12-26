'use strict';

// Irreversible pixel mosaic engine, synthetic demo parcel renderer, and
// strictly Zero-PII LINE reminder board PNG generator.
(function (global) {
  function applyIrreversibleMosaic(ctx, rect, blockSize) {
    const cw = ctx.canvas.width;
    const ch = ctx.canvas.height;
    const x0 = Math.max(0, Math.floor(Math.min(rect.x, rect.x + rect.w)));
    const y0 = Math.max(0, Math.floor(Math.min(rect.y, rect.y + rect.h)));
    const x1 = Math.min(cw, Math.ceil(Math.max(rect.x, rect.x + rect.w)));
    const y1 = Math.min(ch, Math.ceil(Math.max(rect.y, rect.y + rect.h)));
    const w = x1 - x0;
    const h = y1 - y0;
    if (w < 4 || h < 4) return false;

    const bs = Math.max(10, Math.min(28, Math.round(blockSize || Math.max(cw, ch) / 38)));
    const img = ctx.getImageData(x0, y0, w, h);
    const data = img.data;

    // Overwrite every source pixel inside each cell with the cell mean plus slight
    // deterministic scrambling so original characters cannot be recovered.
    for (let by = 0; by < h; by += bs) {
      const bh = Math.min(bs, h - by);
      for (let bx = 0; bx < w; bx += bs) {
        const bw = Math.min(bs, w - bx);
        let sr = 0, sg = 0, sb = 0, n = 0;
        for (let py = by; py < by + bh; py++) {
          for (let px = bx; px < bx + bw; px++) {
            const i = (py * w + px) * 4;
            sr += data[i];
            sg += data[i + 1];
            sb += data[i + 2];
            n++;
          }
        }
        const seed = ((bx * 37 + by * 17 + x0 + y0) % 15) - 7;
        const r = Math.max(0, Math.min(255, Math.round(sr / n) + seed));
        const g = Math.max(0, Math.min(255, Math.round(sg / n) + seed));
        const b = Math.max(0, Math.min(255, Math.round(sb / n) + seed));
        for (let py = by; py < by + bh; py++) {
          for (let px = bx; px < bx + bw; px++) {
            const i = (py * w + px) * 4;
            data[i] = r;
            data[i + 1] = g;
            data[i + 2] = b;
            data[i + 3] = 255;
          }
        }
      }
    }
    ctx.putImageData(img, x0, y0);
    return true;
  }

  function exportFlatThumbnail(sourceCanvas, maxSide = 640, quality = 0.72) {
    const sw = sourceCanvas.width;
    const sh = sourceCanvas.height;
    if (!sw || !sh) return '';
    const scale = Math.min(1, maxSide / Math.max(sw, sh));
    const dw = Math.max(1, Math.round(sw * scale));
    const dh = Math.max(1, Math.round(sh * scale));
    const out = document.createElement('canvas');
    out.width = dw;
    out.height = dh;
    const ctx = out.getContext('2d');
    ctx.fillStyle = '#e7e1d4';
    ctx.fillRect(0, 0, dw, dh);
    ctx.drawImage(sourceCanvas, 0, 0, dw, dh);
    return out.toDataURL('image/jpeg', quality);
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  // Generate a realistic synthetic parcel box + shipping label with fake PII so
  // users can test scanning & irreversible mosaic redaction without a camera.
  function renderDemoParcelPhoto(canvas, sample) {
    const W = 640;
    const H = 480;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    const code = sample?.barcode || 'TW2612258841';
    const isCold = sample?.shelf === 'COLD' || sample?.shelf === 'FREEZE';
    const recipient = sample?.fakeName || '王小明 (DEMO)';
    const phone = sample?.fakePhone || '0912-345-678';
    const boxColor = isCold ? '#d8e6f0' : '#c89b6e';
    const boxDark = isCold ? '#a9c3d6' : '#a17347';

    // Desk surface
    ctx.fillStyle = '#ddd7ca';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#cfc7b7';
    ctx.fillRect(0, 360, W, 120);

    // Box shadow
    ctx.fillStyle = 'rgba(40, 36, 28, 0.16)';
    roundRectPath(ctx, 84, 72, 488, 356, 18);
    ctx.fill();

    // Box body
    ctx.fillStyle = boxColor;
    roundRectPath(ctx, 72, 56, 488, 356, 16);
    ctx.fill();
    ctx.strokeStyle = boxDark;
    ctx.lineWidth = 4;
    ctx.stroke();

    // Tape strip
    ctx.fillStyle = isCold ? 'rgba(72, 130, 178, 0.45)' : 'rgba(232, 212, 168, 0.78)';
    ctx.fillRect(280, 56, 72, 356);

    // Cold/fragile sticker
    ctx.fillStyle = isCold ? '#2f6b9a' : '#c04037';
    roundRectPath(ctx, 438, 86, 94, 42, 8);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(isCold ? 'LOW TEMP' : 'FRAGILE', 485, 107);

    // White shipping label
    const lx = 114, ly = 132, lw = 356, lh = 226;
    ctx.fillStyle = '#fffdf8';
    roundRectPath(ctx, lx, ly, lw, lh, 10);
    ctx.fill();
    ctx.strokeStyle = '#6f6a60';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Header band on label
    ctx.fillStyle = '#255347';
    ctx.fillRect(lx, ly, lw, 38);
    ctx.fillStyle = '#f4f1ea';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('DEMO EXPRESS · 模擬託運單', lx + 14, ly + 20);

    // Sensitive PII zone (intended to be mosaic-redacted)
    ctx.fillStyle = '#f7efe3';
    ctx.fillRect(lx + 12, ly + 48, lw - 24, 92);
    ctx.strokeStyle = '#d8b48a';
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(lx + 12, ly + 48, lw - 24, 92);
    ctx.setLineDash([]);

    ctx.fillStyle = '#26231d';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText('收件：' + recipient, lx + 24, ly + 79);
    ctx.font = 'bold 21px ui-monospace, monospace';
    ctx.fillText('電話：' + phone, lx + 24, ly + 114);

    // Synthetic barcode bars
    const bx0 = lx + 24, by0 = ly + 154, bw = lw - 48, bh = 44;
    ctx.fillStyle = '#1b1d1b';
    let cursor = bx0;
    for (let i = 0; cursor < bx0 + bw - 4; i++) {
      const ch = code.charCodeAt(i % code.length);
      const barW = ((ch + i * 3) % 4) + 1.5;
      const gapW = ((ch + i) % 3) + 1.5;
      if (cursor + barW <= bx0 + bw) ctx.fillRect(cursor, by0, barW, bh);
      cursor += barW + gapW;
    }
    ctx.font = 'bold 15px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(code, lx + lw / 2, ly + 212);

    // Return the exact PII box for one-tap auto-redaction
    return { x: lx + 10, y: ly + 46, w: lw - 20, h: 96 };
  }

  function ageDays(createdAt, nowMs = Date.now()) {
    return Math.max(0, Math.floor((nowMs - (Number(createdAt) || nowMs)) / (24 * 60 * 60 * 1000)));
  }

  function floorKeyOf(unit) {
    const m = String(unit || '').toUpperCase().match(/(\d+)\s*F/);
    if (m) return Number(m[1]);
    const digits = String(unit || '').match(/(\d+)/);
    return digits ? Math.floor(Number(digits[1]) / 100) : 999;
  }

  // Strictly strip all personal fields before building board graphics or text.
  function projectZeroPii(records, settings, nowMs = Date.now(), t = null) {
    const warn = Number(settings.warnDays) || 3;
    const urgent = Number(settings.urgentDays) || 7;
    const overdueOnly = Boolean(settings.overdueOnly);
    const pending = records.filter(r => r && r.status === 'pending');
    const coldLabel = (t && t.shelfColdShort) || 'Fridge';
    const freezeLabel = (t && t.shelfFreezeShort) || 'Freezer';

    const grouped = new Map();
    const counts = { total: 0, urgent: 0, warn: 0, normal: 0, cold: 0 };

    for (const r of pending) {
      const days = ageDays(r.createdAt, nowMs);
      const isCold = r.shelf === 'COLD' || r.shelf === 'FREEZE' || r.category === 'fresh';
      const level = days >= urgent ? 'urgent' : days >= warn ? 'warn' : 'normal';
      counts.total++;
      counts[level]++;
      if (isCold) counts.cold++;

      if (overdueOnly && level === 'normal' && !isCold) continue;

      const unit = String(r.unit || '—').trim().toUpperCase().replace(/[^A-Z0-9\-\s\u4e00-\u9fff]/g, '').slice(0, 14) || '—';
      if (!grouped.has(unit)) {
        grouped.set(unit, {
          unit,
          floor: floorKeyOf(unit),
          count: 0,
          maxDays: 0,
          level: 'normal',
          cold: false,
          shelves: new Set()
        });
      }
      const g = grouped.get(unit);
      g.count++;
      g.maxDays = Math.max(g.maxDays, days);
      if (level === 'urgent' || (level === 'warn' && g.level === 'normal')) g.level = level;
      if (isCold) g.cold = true;
      g.shelves.add(r.shelf === 'COLD' ? coldLabel : r.shelf === 'FREEZE' ? freezeLabel : r.shelf);
    }

    const units = [...grouped.values()]
      .sort((a, b) => a.floor - b.floor || a.unit.localeCompare(b.unit, 'en', { numeric: true }))
      .map(u => ({
        unit: u.unit,
        floor: u.floor,
        count: u.count,
        maxDays: u.maxDays,
        level: u.level,
        cold: u.cold,
        shelfLabel: [...u.shelves].join('/')
      }));

    return { units, counts, displayedCount: units.reduce((acc, u) => acc + u.count, 0) };
  }

  function renderReminderBoard(canvas, records, settings, t, nowMs = Date.now()) {
    const model = projectZeroPii(records, settings, nowMs, t);
    const showShelf = settings.showShelf !== false;
    const cols = 3;
    const cellH = showShelf ? 112 : 96;
    const gap = 16;
    const rows = Math.max(1, Math.ceil(model.units.length / cols));
    const W = 1080;
    const headerH = 290;
    const gridH = model.units.length ? (rows * cellH + (rows - 1) * gap + 48) : 280;
    const footerH = 110;
    const H = Math.max(760, headerH + gridH + footerH);

    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    // Warm paper background
    ctx.fillStyle = '#f4f1ea';
    ctx.fillRect(0, 0, W, H);

    // Top forest-green banner
    ctx.fillStyle = '#255347';
    ctx.fillRect(0, 0, W, 174);

    // Title
    const prefix = settings.communityName ? '【' + settings.communityName + '】 ' : '';
    ctx.fillStyle = '#fffef9';
    ctx.font = 'bold 44px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(prefix + t.boardHeaderTitle, 52, 74, W - 104);

    // Timestamp + privacy pill
    const now = new Date(nowMs);
    const pad2 = n => String(n).padStart(2, '0');
    const stamp = now.getFullYear() + '/' + pad2(now.getMonth() + 1) + '/' + pad2(now.getDate()) +
      ' ' + pad2(now.getHours()) + ':' + pad2(now.getMinutes());
    ctx.fillStyle = '#d3e4dd';
    ctx.font = '500 24px ui-monospace, monospace';
    ctx.fillText(stamp + (settings.overdueOnly ? '  ·  ' + t.optOverdueOnly : ''), 52, 130);

    // KPI pill row
    const pills = [
      { label: t.boardTotal, val: model.counts.total, bg: '#2c382f', fg: '#ffffff' },
      { label: t.boardUrgent, val: model.counts.urgent, bg: '#c04037', fg: '#ffffff' },
      { label: t.boardWarn, val: model.counts.warn, bg: '#c9881c', fg: '#ffffff' },
      { label: t.boardNormal, val: model.counts.normal, bg: '#2f7d57', fg: '#ffffff' },
      { label: t.boardCold, val: model.counts.cold, bg: '#2f6b9a', fg: '#ffffff' }
    ];
    const pillW = (W - 104 - 4 * 14) / 5;
    for (let i = 0; i < pills.length; i++) {
      const px = 52 + i * (pillW + 14);
      const py = 196;
      ctx.fillStyle = pills[i].bg;
      roundRectPath(ctx, px, py, pillW, 74, 14);
      ctx.fill();
      ctx.fillStyle = pills[i].fg;
      ctx.textAlign = 'center';
      ctx.font = 'bold 30px system-ui, sans-serif';
      ctx.fillText(String(pills[i].val), px + pillW / 2, py + 28);
      ctx.font = '500 18px system-ui, sans-serif';
      ctx.fillText(pills[i].label, px + pillW / 2, py + 56, pillW - 12);
    }

    // Main unit grid
    if (model.units.length === 0) {
      ctx.fillStyle = '#fffef9';
      roundRectPath(ctx, 52, headerH + 20, W - 104, 210, 22);
      ctx.fill();
      ctx.strokeStyle = '#d9d4c7';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#255347';
      ctx.textAlign = 'center';
      ctx.font = 'bold 42px system-ui, sans-serif';
      ctx.fillText(t.boardEmptyTitle, W / 2, headerH + 106);
      ctx.fillStyle = '#5a635d';
      ctx.font = '500 24px system-ui, sans-serif';
      ctx.fillText(t.boardEmptySub, W / 2, headerH + 158);
    } else {
      const cardW = (W - 104 - (cols - 1) * gap) / cols;
      for (let i = 0; i < model.units.length; i++) {
        const u = model.units[i];
        const col = i % cols;
        const row = Math.floor(i / cols);
        const cx = 52 + col * (cardW + gap);
        const cy = headerH + 16 + row * (cellH + gap);

        const accent = u.level === 'urgent' ? '#c04037' : u.level === 'warn' ? '#c9881c' : '#2f7d57';
        const tint = u.level === 'urgent' ? '#fdf1f0' : u.level === 'warn' ? '#fdf7ec' : '#fffef9';

        ctx.fillStyle = tint;
        roundRectPath(ctx, cx, cy, cardW, cellH, 16);
        ctx.fill();
        ctx.strokeStyle = '#dcd7ca';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Left status bar
        ctx.fillStyle = accent;
        roundRectPath(ctx, cx, cy, 12, cellH, 6);
        ctx.fill();

        // Unit name
        ctx.fillStyle = '#212b24';
        ctx.textAlign = 'left';
        ctx.font = 'bold 34px system-ui, sans-serif';
        ctx.fillText(u.unit, cx + 28, cy + 40, cardW - 125);

        // Count badge
        const badgeText = u.count + ' ' + t.itemsUnit;
        ctx.fillStyle = accent;
        roundRectPath(ctx, cx + cardW - 92, cy + 20, 76, 38, 19);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.font = 'bold 21px system-ui, sans-serif';
        ctx.fillText(badgeText, cx + cardW - 54, cy + 40);

        // Age & cold indicators
        ctx.textAlign = 'left';
        ctx.fillStyle = '#4e5951';
        ctx.font = '600 22px system-ui, sans-serif';
        const ageStr = u.maxDays === 0 ? t.todayLabel : (u.maxDays + t.daysSuffix);
        const coldBadge = u.cold ? '  ·  ' + t.coldTag : '';
        ctx.fillText(ageStr + coldBadge, cx + 28, cy + (showShelf ? 74 : 72), cardW - 44);

        if (showShelf) {
          ctx.fillStyle = '#737d75';
          ctx.font = '500 18px ui-monospace, monospace';
          ctx.fillText('[' + u.shelfLabel + ']', cx + 28, cy + 96, cardW - 44);
        }
      }
    }

    // Footer zero-PII seal
    const fy = H - footerH;
    ctx.strokeStyle = '#d5cfc0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(52, fy + 16);
    ctx.lineTo(W - 52, fy + 16);
    ctx.stroke();

    ctx.fillStyle = '#5c665e';
    ctx.textAlign = 'center';
    ctx.font = '600 22px system-ui, sans-serif';
    ctx.fillText(t.boardFooter, W / 2, fy + 58);

    return model;
  }

  function buildZeroPiiText(records, settings, t, nowMs = Date.now()) {
    const model = projectZeroPii(records, settings, nowMs, t);
    const now = new Date(nowMs);
    const pad2 = n => String(n).padStart(2, '0');
    const stamp = now.getFullYear() + '/' + pad2(now.getMonth() + 1) + '/' + pad2(now.getDate()) +
      ' ' + pad2(now.getHours()) + ':' + pad2(now.getMinutes());
    const prefix = settings.communityName ? '【' + settings.communityName + '】' : '';
    const lines = [
      prefix + t.boardHeaderTitle + '（' + stamp + '）',
      t.boardTotal + ': ' + model.counts.total +
        '｜🔴 ' + model.counts.urgent +
        '｜🟡 ' + model.counts.warn +
        '｜🟢 ' + model.counts.normal +
        (model.counts.cold ? '｜❄️ ' + model.counts.cold : '')
    ];
    if (model.units.length === 0) {
      lines.push('✨ ' + t.boardEmptyTitle);
    } else {
      lines.push('──────────');
      for (const u of model.units) {
        const lamp = u.level === 'urgent' ? '🔴' : u.level === 'warn' ? '🟡' : '🟢';
        const ageStr = u.maxDays === 0 ? t.todayLabel : (u.maxDays + t.daysSuffix);
        const shelfStr = settings.showShelf !== false ? ' [' + u.shelfLabel + ']' : '';
        const coldStr = u.cold ? ' ❄️' : '';
        lines.push(`${lamp} ${u.unit}：${u.count}${t.itemsUnit}（${ageStr}${coldStr}）${shelfStr}`);
      }
    }
    lines.push('──────────');
    lines.push(t.boardFooter);
    return lines.join('\n');
  }

  global.ParcelImaging = {
    applyIrreversibleMosaic,
    exportFlatThumbnail,
    renderDemoParcelPhoto,
    projectZeroPii,
    renderReminderBoard,
    buildZeroPiiText,
    ageDays
  };
})(typeof window !== 'undefined' ? window : globalThis);
