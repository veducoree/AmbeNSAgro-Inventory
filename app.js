/* ═══════════════════════════════════════════
   Data layer
═══════════════════════════════════════════ */
const KEY = 'ambe-inv-v2';
const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const today = () => day(0);

const seed = () => ({
  seq: 4,
  items: [
    { id: 1, name: 'Ashwagandha Root', type: 'Raw', unit: 'kg', min: 100, barcode: 'AMB-000001' },
    { id: 2, name: 'Ashwagandha Extract', type: 'Finished', unit: 'kg', min: 10, barcode: 'AMB-000002' },
    { id: 3, name: 'Shatavari Root', type: 'Raw', unit: 'kg', min: 50, barcode: 'AMB-000003' },
  ],
  batches: [
    { no: 'RM-001', item: 1, party: 'Herb Supplies Co.', exp: day(400), st: 'Approved' },
    { no: 'RM-002', item: 1, party: 'Herb Supplies Co.', exp: day(60), st: 'Quarantine' },
    { no: 'RM-003', item: 3, party: 'Green Roots Ltd.', exp: day(20), st: 'Approved' },
  ],
  ledger: [
    { d: today(), no: 'RM-001', q: 500, type: 'Inward' },
    { d: today(), no: 'RM-002', q: 80, type: 'Inward' },
    { d: today(), no: 'RM-003', q: 30, type: 'Inward' },
  ]
});

function load() { try { return JSON.parse(localStorage.getItem(KEY)) || seed(); } catch (e) { return seed(); } }
function save() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { toast('Could not save data.', 'err'); } }

let db = load(), page = 'Dashboard', barcodeResultId = null;
db.items.forEach(i => { if (!i.barcode) i.barcode = `AMB-${String(i.id).padStart(6, '0')}`; });

/* ═══════════════════════════════════════════
   Helpers
═══════════════════════════════════════════ */
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const item = id => db.items.find(i => i.id == id);
const qty = no => +db.ledger.filter(l => l.no === no).reduce((a, l) => a + l.q, 0).toFixed(3);
const usable = b => b.st === 'Approved' && b.exp >= today() && qty(b.no) > 0;
const stock = id => +db.batches.filter(b => b.item == id && usable(b)).reduce((a, b) => a + qty(b.no), 0).toFixed(3);
const items = t => db.items.filter(i => !t || i.type === t).map(i => [i.id, `${i.name} (${i.unit})`]);

/* Shared validation regex */
const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const VEH_RE   = /^[A-Z]{2}[0-9]{1,2}[A-Z]{1,3}[0-9]{4}$/;
const PIN_RE   = /^\d{6}$/;
const HSN_RE   = /^\d{4,8}$/;

/* Inline field error helper */
function inlineErr(el, msg) {
  if (!el) return;
  el.classList.toggle('has-error', !!msg);
  let span = el.parentNode.querySelector('.field-error');
  if (msg) {
    if (!span) { span = document.createElement('span'); span.className = 'field-error'; el.parentNode.appendChild(span); }
    span.textContent = msg;
  } else {
    if (span) span.remove();
  }
}
function clearInlineErrs(form) {
  if (!form) return;
  form.querySelectorAll('.has-error').forEach(el => el.classList.remove('has-error'));
  form.querySelectorAll('.field-error').forEach(el => el.remove());
}

const CODE39 = {
  '0':'nnnwwnwnn','1':'wnnwnnnnw','2':'nnwwnnnnw','3':'wnwwnnnnn','4':'nnnwwnnnw',
  '5':'wnnwwnnnn','6':'nnwwwnnnn','7':'nnnwnnwnw','8':'wnnwnnwnn','9':'nnwwnnwnn',
  A:'wnnnnwnnw',B:'nnwnnwnnw',C:'wnwnnwnnn',D:'nnnnwwnnw',E:'wnnnwwnnn',F:'nnwnwwnnn',
  G:'nnnnnwwnw',H:'wnnnnwwnn',I:'nnwnnwwnn',J:'nnnnwwwnn',K:'wnnnnnnww',L:'nnwnnnnww',
  M:'wnwnnnnwn',N:'nnnnwnnww',O:'wnnnwnnwn',P:'nnwnwnnwn',Q:'nnnnnnwwn',R:'wnnnnnwwn',
  S:'nnwnnnwwn',T:'nnnnwnwwn',U:'wwnnnnnnw',V:'nwwnnnnnw',W:'wwwnnnnnn',X:'nwnnwnnnw',
  Y:'wwnnwnnnn',Z:'nwwnwnnnn','-':'nwnnnnwnw','.':'wwnnnnwnn',' ':'nwwnnnwnn',
  '$':'nwnwnwnnn','/':'nwnwnnnwn','+':'nwnnnwnwn','%':'nnnwnwnwn','*':'nwnnwnwnn'
};
function barcodeSvg(value) {
  const code = String(value).toUpperCase();
  if (!code || !/^[0-9A-Z .$/+%-]+$/.test(code)) return '';
  let x = 8;
  const bars = [];
  for (const char of `*${code}*`) {
    const pattern = CODE39[char];
    for (let i = 0; i < pattern.length; i++) {
      const width = pattern[i] === 'w' ? 3 : 1;
      if (i % 2 === 0) bars.push(`<rect x="${x}" y="0" width="${width}" height="48"/>`);
      x += width;
    }
    x += 1;
  }
  return `<svg viewBox="0 0 ${x + 8} 48" role="img" aria-label="Barcode ${esc(code)}" preserveAspectRatio="none">${bars.join('')}</svg>`;
}

/* ═══════════════════════════════════════════
   Toast
═══════════════════════════════════════════ */
function toast(msg, type = 'ok') {
  const el = document.createElement('div');
  el.className = `toast-item ${type}`;
  const icons = { ok: '✓', err: '✕', warn: '⚠' };
  el.innerHTML = `<span>${icons[type] || '•'}</span>${esc(msg)}`;
  $('#toast').appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

/* ═══════════════════════════════════════════
   Badges & row colors
═══════════════════════════════════════════ */
function stBadge(st) {
  const map = { Approved: 'badge-green', Quarantine: 'badge-yellow', Rejected: 'badge-red' };
  return `<span class="badge ${map[st] || 'badge-purple'}">${esc(st)}</span>`;
}
function expCell(exp) {
  if (exp < today()) return `<span class="badge badge-red">${exp} Expired</span>`;
  if (exp <= day(30)) return `<span class="badge badge-red">${exp}</span>`;
  if (exp <= day(90)) return `<span class="badge badge-yellow">${exp}</span>`;
  return `<span style="color:var(--mute);font-size:13px">${exp}</span>`;
}
function typeBadge(t) {
  const map = { Inward: 'badge-green', 'Stock in': 'badge-green', 'Stock out': 'badge-red', QC: 'badge-yellow' };
  for (const [k, v] of Object.entries(map)) if (t.startsWith(k)) return `<span class="badge ${v}">${esc(t)}</span>`;
  return `<span class="badge badge-purple">${esc(t)}</span>`;
}

/* ═══════════════════════════════════════════
   Table builder with search
═══════════════════════════════════════════ */
function table(id, headers, rows, searchable = true) {
  const toolbar = `<div class="tbl-toolbar">
    ${searchable ? `<div class="search-box">
      <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.35-4.35"/></svg>
      <input id="search-${id}" placeholder="Search…" oninput="filterTable('${id}')">
    </div>` : ''}
    <button class="btn secondary" onclick="exportTableCsv('${id}')">
      <svg viewBox="0 0 24 24"><path d="M12 3v12M7 10l5 5 5-5M4 20h16"/></svg>
      CSV
    </button>
    <button class="btn secondary" onclick="window.print()">
      <svg viewBox="0 0 24 24"><path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
      Print
    </button>
  </div>`;
  const tHead = `<tr>${headers.map(h => `<th>${h}</th>`).join('')}</tr>`;
  const tBody = rows.length
    ? rows.map((r, i) => `<tr data-row="${i}">${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')
    : `<tr class="empty-row"><td colspan="${headers.length}">No entries found.</td></tr>`;
  return `<div class="scroll" id="tbl-${id}">${toolbar}<table><thead>${tHead}</thead><tbody id="tbody-${id}">${tBody}</tbody></table></div>`;
}

window.filterTable = function (id) {
  const q = $(`#search-${id}`).value.toLowerCase();
  $(`#tbody-${id}`).querySelectorAll('tr').forEach(tr => {
    tr.style.display = tr.textContent.toLowerCase().includes(q) ? '' : 'none';
  });
};

window.exportTableCsv = function (id) {
  const wrap = document.getElementById('tbl-' + id);
  const tbody = document.getElementById('tbody-' + id);
  if (!wrap || !tbody) return;
  const head = wrap.querySelector('thead tr');
  const headers = head ? Array.from(head.querySelectorAll('th')).map(th => th.textContent) : [];
  const rows = Array.from(tbody.querySelectorAll('tr'))
    .filter(tr => !tr.classList.contains('empty-row'))
    .map(tr => Array.from(tr.children).map(td => {
      const input = td.querySelector('input, select, textarea');
      return input ? input.value : td.textContent.trim();
    }));
  const cell = v => `"${String(v).replace(/"/g, '""')}"`;
  const csv = '\uFEFF' + [headers, ...rows].map(r => r.map(cell).join(',')).join('\r\n');
  downloadFile(`${id}-${today()}.csv`, csv, 'text/csv;charset=utf-8');
  toast('CSV exported.', 'ok');
};

/* ═══════════════════════════════════════════
   Form helpers
═══════════════════════════════════════════ */
const field = (l, n, t = 'text', x = '') =>
  `<label>${l}<input name="${n}" type="${t}" required ${t === 'number' ? 'min="0.001" step="0.001"' : ''} ${x}></label>`;
const pick = (l, n, list, selectedValue = null) =>
  `<label>${l}<select name="${n}" required>${list.map(([v, t]) => `<option value="${esc(v)}" ${selectedValue !== null && v == selectedValue ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;

/* ═══════════════════════════════════════════
   Batch rows
═══════════════════════════════════════════ */
const BH = ['Batch No.', 'Item', 'Qty', 'Expiry', 'QC Status', 'Supplier'];
const batchRows = list => list.map(b => [
  `<strong>${esc(b.no)}</strong>`,
  esc(item(b.item)?.name || '—'),
  `<strong>${qty(b.no)}</strong> ${item(b.item)?.unit || ''}`,
  expCell(b.exp),
  stBadge(b.st),
  esc(b.party || (b.src || []).join(', '))
]);

/* ═══════════════════════════════════════════
   Stock movement — FEFO
═══════════════════════════════════════════ */
function issue(id, need, type, date = today()) {
  if (need > stock(id)) return null;
  const used = [];
  db.batches.filter(b => b.item == id && usable(b))
    .sort((a, b) => a.exp.localeCompare(b.exp))
    .forEach(b => {
      const q = Math.min(need, qty(b.no));
      if (q <= 0) return;
      db.ledger.push({ d: date, no: b.no, q: -q, type });
      used.push(b.no); need = +(need - q).toFixed(3);
    });
  return used;
}
function addBatch(prefix, itemId, q, exp, extra, type, date = today()) {
  const no = prefix + '-' + String(db.seq++).padStart(3, '0');
  db.batches.push({ no, item: +itemId, exp, st: 'Quarantine', ...extra });
  db.ledger.push({ d: date, no, q: +q, type });
  return no;
}

/* ═══════════════════════════════════════════
   Nav icons
═══════════════════════════════════════════ */
const IC = {
  Dashboard: 'M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z',
  Items: 'M12 3l8 4v10l-8 4-8-4V7zM4 7l8 4 8-4M12 11v10',
  'Stock In': 'M12 3v12M7 10l5 5 5-5M4 20h16',
  QC: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM9 12l2 2 4-4',
  Stock: 'M4 4h16v6H4zM4 14h16v6H4z',
  'Stock Out': 'M12 15V3M7 8l5-5 5 5M4 20h16',
  Adjustments: 'M4 8h16M4 16h16M8 6v4M16 14v4M8 14v-4M16 10v4',
  Ledger: 'M6 3h12v18H6zM9 8h6M9 12h6M9 16h4',
  Recipes: 'M9 3h6M10 3v6l-5 10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2L14 9V3',
  Production: 'M3 21V9l6 4V9l6 4V4h6v17z',
  Barcode: 'M3 5v14M6 5v14M10 5v14M12 5v14M16 5v14M19 5v14M21 5v14',
  Backup: 'M12 4v11M8 11l4 4 4-4M5 15v5h14v-5',
  Alerts: 'M12 2L2 20h20L12 2zM12 10v4M12 16h.01',
  Settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z',
  Customers: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
  Invoices: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M16 13H8M16 17H8M10 9H8',
};
const icon = k => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${IC[k]}"/></svg>`;

/* ═══════════════════════════════════════════
   Alert banners
═══════════════════════════════════════════ */
function renderAlerts() {}

/* ═══════════════════════════════════════════
   Pages
═══════════════════════════════════════════ */
const pages = {

  Dashboard: () => {
    const live = db.batches.filter(b => qty(b.no) > 0);
    const n = f => live.filter(f).length;
    const low = db.items.filter(i => stock(i.id) < i.min).length;
    const soon = live.filter(b => b.exp <= day(90)).length;
    const inCount = db.ledger.filter(l => l.type.startsWith('Stock in')).length;
    const outCount = db.ledger.filter(l => l.type.startsWith('Stock out')).length;
    const cards = [
      ['Items',     db.items.length,                    'Total Items',       '#2e7d32', 'Items'],
      ['Stock',     live.length,                        'Batches in Stock',  '#1565c0', 'Stock'],
      ['QC',        n(b => b.st === 'Quarantine'),      'Pending QC',        '#e65100', 'QC'],
      ['Stock In',  inCount,                            'Receipts',          '#00695c', 'Stock In'],
      ['Stock Out', outCount,                           'Issues',            '#6a1b9a', 'Stock Out'],
      ['Ledger',    db.ledger.length,                   'Movements',         '#c62828', 'Ledger'],
      ['Alerts',    soon,                               'Expiring ≤ 90 days','#f57f17', 'Stock'],
      ['QC',        n(b => b.st === 'Rejected'),        'Rejected Batches',  '#ad1457', 'QC'],
    ];
    const max = Math.max(1, ...db.items.map(i => stock(i.id)));
    const expSoon = db.batches.filter(b => b.exp <= day(90) && qty(b.no) > 0);

    /* ── chart data from real db ── */
    const qcApproved  = n(b => b.st === 'Approved');
    const qcPending   = n(b => b.st === 'Quarantine');
    const qcRejected  = n(b => b.st === 'Rejected');
    const qcTotal     = qcApproved + qcPending + qcRejected;

    const expExpired  = db.batches.filter(b => qty(b.no) > 0 && b.exp < today()).length;
    const exp030      = db.batches.filter(b => qty(b.no) > 0 && b.exp >= today() && b.exp <= day(30)).length;
    const exp3160     = db.batches.filter(b => qty(b.no) > 0 && b.exp > day(30) && b.exp <= day(60)).length;
    const exp6190     = db.batches.filter(b => qty(b.no) > 0 && b.exp > day(60) && b.exp <= day(90)).length;

    return `
      <div class="cards">
        ${cards.map(([k, v, t, c, nav]) => `
          <div class="card" style="--c:${c}" data-p="${nav}" role="button" tabindex="0">
            <div class="card-top">
              <span class="ic" style="background:${c}">${icon(k)}</span>
            </div>
            <div class="card-body">
              <strong style="color:${c}">${v}</strong>
              <span>${t}</span>
            </div>
          </div>`).join('')}
      </div>

      <!-- ── 3 Chart cards (pure SVG) ── -->

      <div class="chart-row">
        <!-- 1. QC Status donut -->
        <div class="chart-card">
          <h3><svg viewBox="0 0 24 24"><path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM9 12l2 2 4-4"/></svg>QC Status</h3>
          ${(()=>{
            if(qcTotal===0) return '<p class="chart-empty">No batches yet.</p>';
            const R=60,r=42,cx=80,cy=80;
            const slices=[{v:qcApproved,c:'#1f6b3a',l:'Approved'},{v:qcPending,c:'#e8a33d',l:'Pending'},{v:qcRejected,c:'#b3261e',l:'Rejected'}].filter(s=>s.v>0);
            if(slices.length===1){const s=slices[0];return '<div class="svg-donut-wrap"><svg viewBox="0 0 160 160" style="display:block"><circle cx="80" cy="80" r="60" fill="'+s.c+'" stroke="none"/><circle cx="80" cy="80" r="42" fill="white" stroke="none"/></svg><div class="svg-donut-center"><strong>'+qcTotal+'</strong><span>Total</span></div></div><ul class="chart-legend"><li><i style="background:#1f6b3a"></i>Approved ('+qcApproved+')</li><li><i style="background:#e8a33d"></i>Pending ('+qcPending+')</li><li><i style="background:#b3261e"></i>Rejected ('+qcRejected+')</li></ul>';}
            let ang=-Math.PI/2;
            const paths=slices.map(s=>{
              const a=s.v/qcTotal*Math.PI*2;
              const x1=cx+R*Math.cos(ang),y1=cy+R*Math.sin(ang);
              const x2=cx+R*Math.cos(ang+a),y2=cy+R*Math.sin(ang+a);
              const xi=cx+r*Math.cos(ang),yi=cy+r*Math.sin(ang);
              const xe=cx+r*Math.cos(ang+a),ye=cy+r*Math.sin(ang+a);
              const lg=a>Math.PI?1:0;
              const d='M'+x1.toFixed(2)+','+y1.toFixed(2)+' A'+R+','+R+' 0 '+lg+',1 '+x2.toFixed(2)+','+y2.toFixed(2)+' L'+xe.toFixed(2)+','+ye.toFixed(2)+' A'+r+','+r+' 0 '+lg+',0 '+xi.toFixed(2)+','+yi.toFixed(2)+' Z';
              ang+=a;
              return '<path d="'+d+'" fill="'+s.c+'" stroke="none"><title>'+s.l+': '+s.v+'</title></path>';
            }).join('');
            return '<div class="svg-donut-wrap"><svg viewBox="0 0 160 160" style="display:block">'+paths+'</svg><div class="svg-donut-center"><strong>'+qcTotal+'</strong><span>Total</span></div></div><ul class="chart-legend"><li><i style="background:#1f6b3a"></i>Approved ('+qcApproved+')</li><li><i style="background:#e8a33d"></i>Pending ('+qcPending+')</li><li><i style="background:#b3261e"></i>Rejected ('+qcRejected+')</li></ul>';
          })()}
        </div>
        <!-- 2. Expiry Timeline bar -->
        <div class="chart-card">
          <h3><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>Expiry Timeline</h3>
          ${(()=>{
            const bars=[{l:'Expired',v:expExpired,c:'#b3261e'},{l:'0-30d',v:exp030,c:'#e8a33d'},{l:'31-60d',v:exp3160,c:'#f4c56a'},{l:'61-90d',v:exp6190,c:'#1f6b3a'}];
            const tot=bars.reduce((a,b)=>a+b.v,0);
            if(tot===0) return '<p class="chart-empty">No active batches.</p>';
            const W=280,H=180,topPad=24,botPad=28,bW=36,n=bars.length;
            const gap=(W-n*bW)/(n+1);
            const mx=Math.max(1,...bars.map(b=>b.v));
            const drawH=H-topPad-botPad;
            const rects=bars.map((b,i)=>{
              const bH=Math.max(4,(b.v/mx)*drawH);
              const x=gap+i*(bW+gap),y=topPad+drawH-bH;
              return '<g><rect x="'+x.toFixed(1)+'" y="'+y.toFixed(1)+'" width="'+bW+'" height="'+bH.toFixed(1)+'" rx="4" fill="'+b.c+'" stroke="none"><title>'+b.l+': '+b.v+'</title></rect><text class="svg-bar-val" x="'+( x+bW/2).toFixed(1)+'" y="'+( y-6).toFixed(1)+'" text-anchor="middle">'+b.v+'</text><text class="svg-bar-label" x="'+( x+bW/2).toFixed(1)+'" y="'+( H-8)+'" text-anchor="middle">'+b.l+'</text></g>';
            }).join('');
            return '<svg viewBox="0 0 '+W+' '+H+'" style="width:100%;height:180px;display:block;overflow:visible"><line x1="0" y1="'+(topPad+drawH)+'" x2="'+W+'" y2="'+(topPad+drawH)+'" stroke="#e4e9e4" stroke-width="1" fill="none"/>'+rects+'</svg>';
          })()}
        </div>
        <!-- 3. Stock vs Reorder hbar -->
        <div class="chart-card">
          <h3><svg viewBox="0 0 24 24"><path d="M12 3l8 4v10l-8 4-8-4V7zM4 7l8 4 8-4M12 11v10"/></svg>Stock vs Reorder</h3>
          ${(()=>{
            if(db.items.length===0) return '<p class="chart-empty">No items yet.</p>';
            const rowH=38,W=280,valW=56;
            const bW=W-valW;
            const H=db.items.length*rowH+4;
            const mx=Math.max(1,...db.items.flatMap(i=>[stock(i.id),i.min]));
            const rows=db.items.map((it,i)=>{
              const s=stock(it.id),isLow=s<it.min;
              const sw=Math.max(0,(s/mx)*bW),rw=Math.max(0,(it.min/mx)*bW);
              const y=i*rowH,col=isLow?'#b3261e':'#1f6b3a';
              return '<g><text class="svg-hbar-label" x="0" y="'+( y+10)+'" text-anchor="start">'+esc(it.name)+'</text><rect x="0" y="'+( y+14)+'" width="'+bW+'" height="10" rx="3" fill="#f0f4f0" stroke="none"/><rect x="0" y="'+( y+14)+'" width="'+sw.toFixed(1)+'" height="10" rx="3" fill="'+col+'" stroke="none"><title>'+it.name+': '+s+' '+it.unit+'</title></rect><line x1="'+rw.toFixed(1)+'" y1="'+( y+12)+'" x2="'+rw.toFixed(1)+'" y2="'+( y+26)+'" stroke="#e8a33d" stroke-width="2" stroke-dasharray="3,2" fill="none"><title>Reorder: '+it.min+'</title></line><text class="svg-hbar-val" x="'+( bW+6)+'" y="'+( y+23)+'" fill="'+col+'">' +s+' '+esc(it.unit)+'</text></g>';
            }).join('');
            return '<svg viewBox="0 0 '+W+' '+H+'" style="width:100%;height:'+H+'px;display:block;overflow:visible">'+rows+'</svg><ul class="chart-legend" style="margin-top:10px"><li><i style="background:#1f6b3a"></i>Stock</li><li><i style="background:#b3261e"></i>Low stock</li><li><i style="background:#e8a33d"></i>Reorder level</li></ul>';
          })()}
        </div>
      </div>
      <section class="panel" style="margin-top:18px">
        <h2><svg viewBox="0 0 24 24" style="width:16px;height:16px;stroke:var(--gold);margin-right:4px"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg> Expiry Alert (next 90 days)</h2>
        ${expSoon.length
          ? `<table style="width:100%"><thead><tr><th>Batch</th><th>Item</th><th>Expiry</th></tr></thead><tbody>
            ${expSoon.map(b => `<tr><td><strong>${esc(b.no)}</strong></td><td>${esc(item(b.item)?.name)}</td><td>${expCell(b.exp)}</td></tr>`).join('')}
            </tbody></table>`
          : `<p class="note">No batches expiring soon. ✓</p>`}
      </section>
    `;
  },
  Items: () => `
    <div class="form-card">
      <h2>+ Add New Item</h2>
      <form id="f">
        ${field('Item Name', 'name')}
        ${pick('Type', 'type', ['Raw', 'Finished', 'Packaging'].map(x => [x, x]))}
        ${pick('Unit', 'unit', ['kg', 'g', 'L', 'ml', 'pcs'].map(x => [x, x]))}
        ${field('Minimum Stock', 'min', 'number')}
        <label>HSN Code <input name="hsn" type="text" maxlength="8" placeholder="e.g. 12119099"></label>
        ${pick('GST Rate %', 'gstRate', [['0','0%'],['5','5%'],['12','12%'],['18','18%'],['28','28%']])}
        <label>Barcode (optional)<input name="barcode" type="text" maxlength="32" autocomplete="off" placeholder="Auto-generated if blank"></label>
        <button class="btn"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>Add Item</button>
      </form>
    </div>
    <p class="section-title">All Items</p>
    ${table('items', ['Name', 'Type', 'Barcode', 'Unit', 'HSN', 'GST%', 'Min Stock', 'Current Stock', 'Shortage', 'Status'],
      db.items.map(i => {
        const s = stock(i.id), isLow = s < i.min;
        const shortage = Math.max(0, +(i.min - s).toFixed(3));
        return [
          `<strong>${esc(i.name)}</strong>`,
          `<span class="badge ${i.type === 'Raw' ? 'badge-green' : i.type === 'Finished' ? 'badge-purple' : 'badge-yellow'}">${i.type}</span>`,
          `<code>${esc(i.barcode || '')}</code>`,
          i.unit,
          i.hsn ? `<code>${esc(i.hsn)}</code>` : `<span style="color:var(--mute)">—</span>`,
          i.gstRate != null ? `${i.gstRate}%` : `<span style="color:var(--mute)">—</span>`,
          i.min,
          `<strong>${s}</strong> ${i.unit}`,
          shortage > 0 ? `<strong>${shortage}</strong> ${i.unit}` : `<span style="color:var(--mute)">—</span>`,
          isLow ? '<span class="badge badge-red">Low Stock</span>' : '<span class="badge badge-green">OK</span>'
        ];
      })
    )}`,

  'Stock In': () => `
    <div class="form-card">
      <h2>Record Stock In</h2>
      <form id="f">
        ${pick('Item', 'item', items(), barcodeResultId)}
        ${field('Date', 'date', 'date', `value="${today()}"`)}
        ${field('Supplier / Party', 'party')}
        ${field('Quantity', 'q', 'number')}
        ${field('Expiry Date', 'exp', 'date')}
        <button class="btn"><svg viewBox="0 0 24 24"><path d="M12 3v12M7 10l5 5 5-5M4 20h16"/></svg>Save Stock In</button>
      </form>
    </div>
    <div class="alert-banner alert-info">
      <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>
      Newly added stock goes to QC Quarantine. Approve it in the QC section before it can be issued. You can enter a past date to record an earlier receipt.
    </div>`,

  Recipes: () => {
    const fin = items('Finished'), raw = items('Raw');
    const row = i => `<div class="pair"><label>Raw material ${i}<select name="r${i}"><option value="">—</option>${raw.map(([v, t]) => `<option value="${v}">${esc(t)}</option>`).join('')}</select></label>
      <label>Percent ${i}<input name="p${i}" type="number" min="0.001" max="100" step="0.001"></label></div>`;
    return `<div class="form-card"><h2>Save Recipe</h2><form id="f">
      ${pick('Finished product', 'item', fin)}${[1, 2, 3, 4, 5].map(row).join('')}
      <button class="btn">Save Recipe</button></form>
      <p class="note">Total must be 100%. Saving again replaces the old recipe.</p></div>
      ${table('recipes', ['Product', 'Recipe'], Object.entries(db.recipes || {}).map(([id, r]) =>
        [esc(item(id)?.name || '—'), r.map(([m, p]) => `${esc(item(m)?.name || '—')} ${p}%`).join(', ')]))}`;
  },

  Production: () => {
    const list = Object.keys(db.recipes || {}).map(id => [id, `${item(id)?.name} (${item(id)?.unit})`]);
    const done = db.batches.filter(b => b.made).reverse();
    return `${list.length ? `<div class="form-card"><h2>New Production Batch</h2><form id="f">
      ${pick('Product', 'item', list)}${field('Input quantity', 'q', 'number')}${field('Actual output', 'out', 'number')}${field('Expiry Date', 'exp', 'date', `min="${today()}"`)}
      <button class="btn">Confirm Production</button></form>
      <p class="note">Raw stock is deducted by recipe (earliest expiry first). The new batch goes to QC.</p></div>`
      : '<div class="alert-banner alert-info">Save a recipe first in the Recipes page.</div>'}
      <p class="section-title">Production History</p>
      ${table('prod', ['Batch', 'Product', 'Input', 'Output', 'Wastage', 'Raw batches used', 'QC'], done.map(b =>
        [esc(b.no), esc(item(b.item)?.name || '—'), b.made.input, b.made.out, b.made.waste,
         b.made.use.map(([n, q]) => `${esc(n)}: ${q}`).join(', '), stBadge(b.st)]))}`;
  },

  Stock: () => `
    <p class="section-title">All Batches</p>
    ${table('stock', BH, batchRows(db.batches))}`,

  Barcode: () => {
    const selected = db.items.find(i => i.id === barcodeResultId);
    return `<div class="form-card">
      <h2>Scan or find an item</h2>
      <form id="f">
        <label>Scan barcode<input name="barcode" type="text" autocomplete="off" autofocus required placeholder="Use a USB scanner or type barcode"></label>
        <button class="btn">Find Item</button>
      </form>
      <p class="note">Most USB barcode scanners work like a keyboard: click the box, scan, then press Enter (or configure the scanner to send Enter). Printed labels use Code 39; confirm your scanner supports it.</p>
    </div>
    ${selected ? `<section class="panel barcode-result">
      <h2>${esc(selected.name)}</h2>
      <p><strong>Barcode:</strong> <code>${esc(selected.barcode)}</code> &nbsp; <strong>On hand:</strong> ${stock(selected.id)} ${esc(selected.unit)} &nbsp; <strong>Reorder level:</strong> ${selected.min} ${esc(selected.unit)}</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
        <button class="btn secondary" data-p="Stock In">Receive this item</button>
        <button class="btn secondary" data-p="Stock Out">Issue this item</button>
      </div>
    </section>` : ''}
    <p class="section-title">Printable Item Labels</p>
    <div class="barcode-labels">${db.items.map(i => `<div class="barcode-label" data-item-id="${i.id}">
      <strong>${esc(i.name)}</strong>${barcodeSvg(i.barcode || '')}<code>${esc(i.barcode || '')}</code>
      <button class="btn secondary" data-print-barcode="${i.id}">Print label</button>
    </div>`).join('')}</div>`;
  },

  Invoices: () => {
    const custs = db.customers || [];
    const invList = (db.invoices || []).slice().reverse();
    const custOpts = custs.length
      ? custs.map(c => `<option value="${c.id}">${esc(c.name)}${c.gstin ? ' – '+esc(c.gstin) : ''}</option>`).join('')
      : '<option value="">— Add customers first —</option>';
    const itemOpts = db.items.map(i =>
      `<option value="${i.id}" data-hsn="${esc(i.hsn||'')}" data-gst="${i.gstRate||0}" data-unit="${esc(i.unit)}">${esc(i.name)} (${i.unit})</option>`
    ).join('');
    const s = db.settings || {};

    return `
      <div class="form-card">
        <h2>New Sales Invoice</h2>
        ${!s.gstin ? '<div class="alert-banner" style="margin-bottom:12px"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/></svg>Fill company details in Settings before creating invoices.</div>' : ''}
        <form id="f-inv" onsubmit="return false">
          <label>Invoice No.<input name="invNo" required placeholder="INV-001"></label>
          <label>Date<input name="date" type="date" required value="${today()}"></label>
          <label>Customer
            <select name="custId" required><option value="">— select —</option>${custOpts}</select>
          </label>
          <label>Transporter<input name="transporter" placeholder="Transporter name (optional)"></label>
          <label>Vehicle No.<input name="vehicleNo" placeholder="MH12AB1234 (optional)" maxlength="12"></label>
          <label>Distance (km)<input name="distance" type="number" min="0" placeholder="0"></label>
        </form>
        <div style="margin:18px 0 8px;font-size:13px;font-weight:700;color:var(--acc)">Invoice Line Items</div>
        <div id="inv-lines">
          <table style="width:100%;border-collapse:collapse" id="inv-line-tbl">
            <thead><tr>
              <th style="text-align:left;padding:6px 8px;font-size:11px;color:var(--mute);font-weight:600;background:var(--bg)">Item</th>
              <th style="text-align:left;padding:6px 8px;font-size:11px;color:var(--mute);font-weight:600;background:var(--bg)">HSN</th>
              <th style="text-align:left;padding:6px 8px;font-size:11px;color:var(--mute);font-weight:600;background:var(--bg)">Qty</th>
              <th style="text-align:left;padding:6px 8px;font-size:11px;color:var(--mute);font-weight:600;background:var(--bg)">Unit</th>
              <th style="text-align:left;padding:6px 8px;font-size:11px;color:var(--mute);font-weight:600;background:var(--bg)">Rate ₹</th>
              <th style="text-align:left;padding:6px 8px;font-size:11px;color:var(--mute);font-weight:600;background:var(--bg)">GST%</th>
              <th style="text-align:left;padding:6px 8px;font-size:11px;color:var(--mute);font-weight:600;background:var(--bg)">Taxable ₹</th>
              <th style="text-align:left;padding:6px 8px;font-size:11px;color:var(--mute);font-weight:600;background:var(--bg)">Tax ₹</th>
              <th style="padding:6px 4px;background:var(--bg)"></th>
            </tr></thead>
            <tbody id="inv-line-body"></tbody>
          </table>
        </div>
        <button class="btn secondary" id="btn-add-line" type="button" style="margin-top:10px">
          <svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>Add Line
        </button>
        <div id="inv-totals" style="margin-top:14px;padding:14px;background:var(--bg);border-radius:10px;font-size:13px;display:none">
          <div style="display:flex;justify-content:space-between;margin-bottom:4px"><span>Taxable Value</span><strong id="tot-taxable">₹0.00</strong></div>
          <div style="display:flex;justify-content:space-between;margin-bottom:4px"><span id="tot-tax-label">CGST + SGST</span><strong id="tot-tax">₹0.00</strong></div>
          <div style="display:flex;justify-content:space-between;border-top:1px solid var(--line);padding-top:8px;margin-top:8px;font-size:14px"><span><strong>Invoice Total</strong></span><strong id="tot-total" style="color:var(--acc)">₹0.00</strong></div>
        </div>
        <div style="margin-top:14px">
          <button class="btn" id="btn-save-inv" type="button">
            <svg viewBox="0 0 24 24"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2zM17 21v-8H7v8M7 3v5h8"/></svg>
            Save Invoice &amp; Issue Stock
          </button>
        </div>
      </div>

      <p class="section-title">Saved Invoices <span class="metric">${(db.invoices||[]).length} total</span></p>

      ${(db.invoices||[]).length ? `
      <div class="form-card" style="margin-bottom:16px">
        <h2>Export to Tally XML</h2>
        <div style="display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end">
          <label style="font-size:12px;font-weight:600;color:var(--mute)">From Date
            <input type="date" id="tally-from" style="height:38px;width:160px">
          </label>
          <label style="font-size:12px;font-weight:600;color:var(--mute)">To Date
            <input type="date" id="tally-to" style="height:38px;width:160px">
          </label>
          <button class="btn" id="btn-tally-export" type="button">
            <svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M12 11v6M9 14l3 3 3-3"/></svg>
            Export to Tally XML
          </button>
        </div>
        <p class="note" style="margin-top:8px">Leave dates blank to export all pending invoices. Already-exported invoices will show a warning.</p>
      </div>` : ''}

      ${invList.length ? `
      <div class="scroll">
        <table>
          <thead><tr>
            <th>Invoice No.</th><th>Date</th><th>Customer</th>
            <th>Taxable ₹</th><th>Tax ₹</th><th>Total ₹</th>
            <th>E-way Bill</th><th>Tally</th><th>Actions</th>
          </tr></thead>
          <tbody>
            ${invList.map(inv => {
              const cust = (db.customers||[]).find(c => c.id == inv.custId);
              const needEwb = inv.total > 50000;
              return `<tr>
                <td><strong>${esc(inv.invNo)}</strong></td>
                <td>${esc(inv.date)}</td>
                <td>${esc(cust ? cust.name : '—')}</td>
                <td>₹${(+inv.taxable).toFixed(2)}</td>
                <td>₹${(+inv.tax).toFixed(2)}</td>
                <td><strong>₹${(+inv.total).toFixed(2)}</strong></td>
                <td>
                  ${inv.ewbNo
                    ? `<code>${esc(inv.ewbNo)}</code>`
                    : needEwb
                      ? `<div style="display:flex;gap:4px;align-items:center">
                          <input id="ewb-${esc(inv.invNo)}" placeholder="EWB No." style="width:130px;height:28px;font-size:12px">
                          <button class="btn secondary" data-save-ewb="${esc(inv.invNo)}" style="height:28px;padding:0 8px;font-size:12px">Save</button>
                         </div>`
                      : '<span style="color:var(--mute);font-size:12px">Below ₹50k</span>'}
                </td>
                <td>${inv.tallyExported
                  ? `<span class="badge badge-green" title="Exported on ${esc(inv.tallyExportedOn||'')}">✓ Exported</span>`
                  : '<span class="badge badge-yellow">Pending</span>'}</td>
                <td>
                  ${needEwb
                    ? `<button class="btn secondary" data-ewb-json="${esc(inv.invNo)}" style="height:28px;padding:0 10px;font-size:12px">
                        <svg viewBox="0 0 24 24" style="width:13px;height:13px"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M12 11v6M9 14l3 3 3-3"/></svg>
                        E-way Bill JSON
                       </button>`
                    : ''}
                </td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>` : '<p class="note">No invoices yet.</p>'}


    `;
  },

  'Stock Out': () => `
    <div class="form-card">
      <h2>Issue Stock Out</h2>
      <form id="f">
        ${pick('Item', 'item', items(), barcodeResultId)}
        ${field('Date', 'date', 'date', `value="${today()}"`)}
        ${field('Quantity', 'q', 'number')}
        ${field('Issued To / Reason', 'party')}
        <button class="btn"><svg viewBox="0 0 24 24"><path d="M12 15V3M7 8l5-5 5 5M4 20h16"/></svg>Issue Stock</button>
      </form>
      <p class="note">⟳ FEFO method — earliest expiry issued first. Only approved batches are used. You can enter a past date to record an earlier issue.</p>
    </div>`,

  Adjustments: () => {
    const adjustments = [...db.ledger].filter(l => l.type.startsWith('Adjustment:')).reverse();
    const batchOf = no => db.batches.find(b => b.no === no);
    return `
    <div class="form-card">
      <h2>Stock Adjustment / Opening Stock</h2>
      <form id="f">
        ${field('Date', 'adjDate', 'date', `value="${today()}"`)}
        ${pick('Type', 'adjType', [['Add','Add stock'], ['Reduce','Reduce stock']])}
        ${pick('Item', 'adjItem', items())}
        <label>Batch
          <select name="adjBatch">
            <option value="">— select —</option>
            ${db.batches.map(b => `<option value="${esc(b.no)}">${esc(b.no)} — ${esc(item(b.item)?.name || '—')} (${qty(b.no)} ${esc(item(b.item)?.unit || '')})</option>`).join('')}
          </select>
        </label>
        ${field('Quantity', 'adjQty', 'number')}
        ${pick('Reason', 'adjReason', [
          ['Adjustment', 'Adjustment'],
          ['Damage', 'Damage / Breakage'],
          ['Expiry', 'Expiry / Scrap'],
          ['Return', 'Customer Return'],
          ['Stock Count', 'Stock Count'],
          ['Found', 'Found / Recovery'],
          ['Other', 'Other']
        ])}
        ${field('New Batch Expiry (for Add)', 'adjExp', 'date', `value="${day(365)}"`)}
        <label class="form-wide">Notes <input name="adjNotes" placeholder="Optional reference / note"></label>
        <button class="btn"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>Save Adjustment</button>
      </form>
      <p class="note">Use Add for opening stock, found stock or customer return (new batch, Approved). Use Reduce for damage, expiry/scrap or corrections. Normal receipts and issues should use Stock In / Stock Out.</p>
    </div>
    <p class="section-title">Recent Adjustments <span class="metric">${adjustments.length} total</span></p>
    ${table('adjustments',
      ['Date', 'Batch', 'Item', 'Qty Change', 'Reason', 'Notes'],
      adjustments.map(l => {
        const b = batchOf(l.no);
        return [
          `<span style="color:var(--mute);font-size:12px">${l.d}</span>`,
          `<strong>${esc(l.no)}</strong>`,
          esc(item(b?.item)?.name || '—'),
          `<span style="color:${l.q > 0 ? 'var(--acc)' : 'var(--warn)'}; font-weight:700">${l.q > 0 ? '+' : ''}${l.q}</span>`,
          esc(l.type.replace(/^Adjustment:\s*/, '')),
          esc(l.note || '')
        ];
      })
    )}`;

  },

  QC: () => {
    const pending = db.batches.filter(b => b.st === 'Quarantine');
    if (!pending.length) return `<div class="alert-banner alert-info"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M9 12l2 2 4-4"/></svg>No batches pending QC. All clear!</div>`;
    return table('qc',
      [...BH, 'Test Result / COA', 'Action'],
      pending.map(b => [
        ...batchRows([b])[0],
        `<input id="n-${b.no}" placeholder="Enter COA / result" style="min-width:150px">`,
        `<button class="btn" data-qc="${esc(b.no)}" data-st="Approved" style="margin-right:6px">✓ Approve</button>
         <button class="btn danger" data-qc="${esc(b.no)}" data-st="Rejected">✕ Reject</button>`
      ]), false);
  },

  Ledger: () => `
    <p class="section-title">Stock Movement Ledger</p>
    ${table('ledger',
      ['Date', 'Batch No.', 'Qty Change', 'Movement Type'],
      [...db.ledger].reverse().map(l => [
        `<span style="color:var(--mute);font-size:12px">${l.d}</span>`,
        `<strong>${esc(l.no)}</strong>`,
        `<span style="color:${l.q > 0 ? 'var(--acc)' : 'var(--warn)'}; font-weight:700">${l.q > 0 ? '+' : ''}${l.q}</span>`,
        typeBadge(l.type)
      ])
    )}`,

  Customers: () => {
    const stateOpts = [
      ['AN','Andaman & Nicobar'],['AP','Andhra Pradesh'],['AR','Arunachal Pradesh'],
      ['AS','Assam'],['BR','Bihar'],['CH','Chandigarh'],['CG','Chhattisgarh'],
      ['DN','Dadra & Nagar Haveli'],['DD','Daman & Diu'],['DL','Delhi'],
      ['GA','Goa'],['GJ','Gujarat'],['HR','Haryana'],['HP','Himachal Pradesh'],
      ['JK','Jammu & Kashmir'],['JH','Jharkhand'],['KA','Karnataka'],['KL','Kerala'],
      ['LA','Ladakh'],['LD','Lakshadweep'],['MP','Madhya Pradesh'],['MH','Maharashtra'],
      ['MN','Manipur'],['ML','Meghalaya'],['MZ','Mizoram'],['NL','Nagaland'],
      ['OD','Odisha'],['PY','Puducherry'],['PB','Punjab'],['RJ','Rajasthan'],
      ['SK','Sikkim'],['TN','Tamil Nadu'],['TS','Telangana'],['TR','Tripura'],
      ['UP','Uttar Pradesh'],['UK','Uttarakhand'],['WB','West Bengal'],
    ].map(([v,t]) => `<option value="${v}">${v} – ${t}</option>`).join('');
    const custs = db.customers || [];
    return `
      <div class="form-card">
        <h2>+ Add Customer</h2>
        <form id="f">
          ${field('Customer Name', 'name')}
          <label>GSTIN <small style="font-weight:400;color:var(--mute)">(leave blank for unregistered)</small>
            <input name="gstin" type="text" maxlength="15" placeholder="22AAAAA0000A1Z5" autocomplete="off">
          </label>
          <label>State
            <select name="state" required><option value="">— select —</option>${stateOpts}</select>
          </label>
          <label>Pincode
            <input name="pincode" type="text" maxlength="6" placeholder="400001" required>
          </label>
          <label class="form-wide">Address
            <input name="address" type="text" placeholder="Plot No, Street, City" required>
          </label>
          <button class="btn"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>Add Customer</button>
        </form>
      </div>
      <p class="section-title">All Customers <span class="metric">${custs.length} total</span></p>
      ${table('customers',
        ['Name', 'GSTIN', 'State', 'Pincode', 'Address'],
        custs.map(c => [
          `<strong>${esc(c.name)}</strong>`,
          c.gstin ? `<code>${esc(c.gstin)}</code>` : `<span class="badge badge-yellow">Unregistered</span>`,
          esc(c.state),
          esc(c.pincode),
          esc(c.address),
        ])
      )}
    `;
  },

  Settings: () => {
    const s = db.settings || {};
    const stateList = [
      ['AN','Andaman & Nicobar'],['AP','Andhra Pradesh'],['AR','Arunachal Pradesh'],
      ['AS','Assam'],['BR','Bihar'],['CH','Chandigarh'],['CG','Chhattisgarh'],
      ['DN','Dadra & Nagar Haveli'],['DD','Daman & Diu'],['DL','Delhi'],
      ['GA','Goa'],['GJ','Gujarat'],['HR','Haryana'],['HP','Himachal Pradesh'],
      ['JK','Jammu & Kashmir'],['JH','Jharkhand'],['KA','Karnataka'],['KL','Kerala'],
      ['LA','Ladakh'],['LD','Lakshadweep'],['MP','Madhya Pradesh'],['MH','Maharashtra'],
      ['MN','Manipur'],['ML','Meghalaya'],['MZ','Mizoram'],['NL','Nagaland'],
      ['OD','Odisha'],['PY','Puducherry'],['PB','Punjab'],['RJ','Rajasthan'],
      ['SK','Sikkim'],['TN','Tamil Nadu'],['TS','Telangana'],['TR','Tripura'],
      ['UP','Uttar Pradesh'],['UK','Uttarakhand'],['WB','West Bengal'],
    ].map(([v,t]) => `<option value="${v}" ${s.state===v?'selected':''}>${v} – ${t}</option>`).join('');
    return `
      <div class="form-card">
        <h2>Company Details</h2>
        <form id="f-settings" onsubmit="return false">
          <label>Company GSTIN
            <input name="gstin" value="${esc(s.gstin||'')}" placeholder="22AAAAA0000A1Z5" maxlength="15" required>
          </label>
          <label>Company State
            <select name="state" required><option value="">— select —</option>${stateList}</select>
          </label>
          <label>Pincode
            <input name="pincode" value="${esc(s.pincode||'')}" placeholder="400001" maxlength="6" pattern="[0-9]{6}" required>
          </label>
          <label class="form-wide">Address
            <input name="address" value="${esc(s.address||'')}" placeholder="Plot No, Street, City" required>
          </label>
        </form>
      </div>
      <div class="form-card">
        <h2>Tally Ledger Names <span style="font-weight:400;color:var(--mute)">(enter exactly as in TallyPrime)</span></h2>
        <form id="f-settings2" onsubmit="return false">
          <label>Sales Ledger
            <input name="tallyLedgerSales" value="${esc(s.tallyLedgerSales||'')}" placeholder="Sales Account" required>
          </label>
          <label>CGST Ledger
            <input name="tallyLedgerCGST" value="${esc(s.tallyLedgerCGST||'')}" placeholder="CGST" required>
          </label>
          <label>SGST Ledger
            <input name="tallyLedgerSGST" value="${esc(s.tallyLedgerSGST||'')}" placeholder="SGST" required>
          </label>
          <label>IGST Ledger
            <input name="tallyLedgerIGST" value="${esc(s.tallyLedgerIGST||'')}" placeholder="IGST" required>
          </label>
        </form>
      </div>
      <div style="margin-top:4px">
        <button class="btn" id="btn-settings-save-all" type="button">
          <svg viewBox="0 0 24 24"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2zM17 21v-8H7v8M7 3v5h8"/></svg>
          Save Settings
        </button>
      </div>
    `;
  },

  Backup: () => `
    <div class="form-card">
      <h2>Data Backup &amp; Restore</h2>
      <div class="alert-banner alert-info" style="margin-bottom:16px">
        <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>
        Data is stored only in this browser's local storage. Copy the text below to keep a backup.
      </div>
      <textarea id="bk" rows="8" style="width:100%;font-family:monospace;font-size:12px">${esc(JSON.stringify(db, null, 2))}</textarea>
      <div style="display:flex;gap:10px;margin-top:14px;flex-wrap:wrap">
        <button class="btn" id="btn-download-backup" type="button">
          <svg viewBox="0 0 24 24"><path d="M12 4v11M8 11l4 4 4-4M5 15v5h14v-5"/></svg>
          Download Backup
        </button>
        <button class="btn" id="restore" type="button"><svg viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>Restore Backup</button>
        <button class="btn danger" id="reset" type="button">Reset to Sample Data</button>
      </div>
    </div>`
};

/* ═══════════════════════════════════════════
   Nav structure
═══════════════════════════════════════════ */
const NAV_GROUPS = [
  { label: 'Overview', items: ['Dashboard'] },
  { label: 'Transactions', items: ['Stock In', 'Recipes', 'Production', 'Stock Out', 'Adjustments', 'Invoices'] },
  { label: 'Quality', items: ['QC'] },
  { label: 'Reports', items: ['Stock', 'Ledger', 'Items', 'Barcode'] },
  { label: 'Masters', items: ['Customers'] },
  { label: 'Settings', items: ['Backup', 'Settings'] },
];

/* ═══════════════════════════════════════════
   Render
═══════════════════════════════════════════ */
function buildNavHtml(currentPage) {
  let html = '';
  NAV_GROUPS.forEach(g => {
    html += `<div class="nav-section">${g.label}</div>`;
    g.items.forEach(p => {
      html += `<button data-p="${p}" aria-current="${p === currentPage}">${icon(p)}${p}</button>`;
    });
  });
  return html;
}

function render() {
  // Desktop sidebar
  $('#nav').innerHTML = buildNavHtml(page);
  // Mobile drawer nav (keep in sync)
  const mobNav = document.getElementById('mob-nav');
  if (mobNav) mobNav.innerHTML = buildNavHtml(page);
  // Page header
  const pageIconHtml = `<div class="page-icon">${icon(page)}</div>`;
  const viewEl = $('#view');
  viewEl.innerHTML = `<div class="page-hdr">${pageIconHtml}<h1>${page}</h1></div>` + (pages[page] ? pages[page]() : '');

  renderAlerts();
  if (page === 'Invoices') initInvoices();
}

/* ═══════════════════════════════════════════
   Mobile Hamburger Drawer
═══════════════════════════════════════════ */
(function initDrawer() {
  const burgerBtn  = document.getElementById('burger-btn');
  const drawerEl   = document.getElementById('mob-drawer');
  const overlayEl  = document.getElementById('mob-overlay');
  const closeBtn   = document.getElementById('drawer-close');
  const mobNavEl   = document.getElementById('mob-nav');
  if (!burgerBtn || !drawerEl || !overlayEl) return;

  function openDrawer() {
    overlayEl.style.display = 'block';
    requestAnimationFrame(() => {
      drawerEl.classList.add('open');
      overlayEl.classList.add('open');
    });
    drawerEl.setAttribute('aria-hidden', 'false');
    burgerBtn.classList.add('open');
    burgerBtn.setAttribute('aria-expanded', 'true');
    document.body.style.overflow = 'hidden';
    setTimeout(() => closeBtn && closeBtn.focus(), 60);
  }

  function closeDrawer() {
    drawerEl.classList.remove('open');
    overlayEl.classList.remove('open');
    drawerEl.setAttribute('aria-hidden', 'true');
    burgerBtn.classList.remove('open');
    burgerBtn.setAttribute('aria-expanded', 'false');
    document.body.style.overflow = '';
    setTimeout(() => { overlayEl.style.display = ''; }, 320);
    burgerBtn.focus();
  }

  burgerBtn.addEventListener('click', () => {
    drawerEl.classList.contains('open') ? closeDrawer() : openDrawer();
  });

  if (closeBtn) closeBtn.addEventListener('click', closeDrawer);
  overlayEl.addEventListener('click', closeDrawer);

  // Close after nav tap (item selected)
  if (mobNavEl) mobNavEl.addEventListener('click', e => {
    if (e.target.closest('[data-p]')) closeDrawer();
  });

  // Escape key closes drawer
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && drawerEl.classList.contains('open')) closeDrawer();
  });

  // Swipe-left gesture to close
  let touchStartX = 0;
  drawerEl.addEventListener('touchstart', e => {
    touchStartX = e.touches[0].clientX;
  }, { passive: true });
  drawerEl.addEventListener('touchend', e => {
    if (touchStartX - e.changedTouches[0].clientX > 60) closeDrawer();
  }, { passive: true });
})();

/* ═══════════════════════════════════════════
   Header date
═══════════════════════════════════════════ */
(function setDate() {
  const d = new Date();
  $('#hdr-date').textContent = d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
})();

/* ═══════════════════════════════════════════
   Theme toggle
═══════════════════════════════════════════ */
(function initTheme() {
  const saved = localStorage.getItem('ambe-theme');
  if (saved) document.documentElement.dataset.theme = saved;
  const btn = $('#theme-toggle');
  if (btn) btn.innerHTML = saved === 'dark'
    ? '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/></svg>'
    : '<svg viewBox="0 0 24 24"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
})();
document.getElementById('theme-toggle').addEventListener('click', () => {
  const isDark = document.documentElement.dataset.theme === 'dark';
  document.documentElement.dataset.theme = isDark ? 'light' : 'dark';
  localStorage.setItem('ambe-theme', isDark ? 'light' : 'dark');
  const btn = $('#theme-toggle');
  if (btn) btn.innerHTML = isDark
    ? '<svg viewBox="0 0 24 24"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>'
    : '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/></svg>';
});

/* ═══════════════════════════════════════════
   Events
═══════════════════════════════════════════ */
let armed = false;

document.addEventListener('click', e => {
  const printLabel = e.target.closest('[data-print-barcode]');
  if (printLabel) {
    const label = $(`.barcode-label[data-item-id="${printLabel.dataset.printBarcode}"]`);
    if (!label) return;
    document.body.classList.add('printing-label');
    label.classList.add('print-selected');
    window.print();
    label.classList.remove('print-selected');
    document.body.classList.remove('printing-label');
    return;
  }
  const t = e.target.closest('[data-p]') || e.target.closest('[data-qc]') || e.target.closest('#reset') || e.target.closest('#restore');
  if (!t) return;

  if (t.dataset.p) {
    page = t.dataset.p; armed = false; render(); return;
  }
  if (t.dataset.qc) {
    const b = db.batches.find(b => b.no === t.dataset.qc);
    if (b) {
      b.note = $(`#n-${b.no}`)?.value || '';
      b.st = t.dataset.st;
      save(); render();
      toast(`${b.no} marked as ${b.st}`, b.st === 'Approved' ? 'ok' : 'err');
    }
    return;
  }
  if (t.id === 'reset') {
    if (!armed) { armed = true; toast('Click Reset again to confirm — all data will be deleted!', 'warn'); return; }
    armed = false; db = seed(); save(); render(); toast('Data reset to sample.', 'warn'); return;
  }
  if (t.id === 'restore') {
    try {
      const x = JSON.parse($('#bk').value);
      if (!x.items || !x.batches || !x.ledger) throw 0;
      db = x; save(); render(); toast('Backup restored successfully.', 'ok');
    } catch (_) { toast('Invalid backup data.', 'err'); }
    return;
  }
});

document.addEventListener('submit', e => {
  e.preventDefault();
  const v = Object.fromEntries(new FormData(e.target));
  if (page === 'Items') {
    const id = Date.now();
    const barcode = String(v.barcode || `AMB-${String(id).padStart(6, '0')}`).trim().toUpperCase();
    if (db.items.some(i => String(i.barcode || '').toUpperCase() === barcode)) return toast('This barcode is already assigned to another item.', 'err');
    if (!/^[0-9A-Z .$/+%-]+$/.test(barcode)) return toast('Barcode can contain only Code 39 characters: A–Z, 0–9, space, and - . $ / + %.', 'err');
    const hsn = (v.hsn || '').trim();
    if (hsn && !/^\d{4,8}$/.test(hsn)) return toast('HSN code must be 4 to 8 digits.', 'err');
    db.items.push({ id, name: v.name, type: v.type, unit: v.unit, min: +v.min, barcode, hsn: hsn || '', gstRate: +v.gstRate });
    save(); render(); toast(`"${v.name}" added.`, 'ok');
  }
  if (page === 'Customers') {
    const form = document.getElementById('f');
    if (form) clearInlineErrs(form);
    let valid = true;
    const gstin = (v.gstin || '').trim().toUpperCase();
    if (gstin && !GSTIN_RE.test(gstin)) {
      if (form) inlineErr(form.elements['gstin'], 'Must be 15 chars, e.g. 22AAAAA0000A1Z5');
      else toast('GSTIN format is invalid.', 'err');
      valid = false;
    }
    const pincode = (v.pincode || '').trim();
    if (!PIN_RE.test(pincode)) {
      if (form) inlineErr(form.elements['pincode'], 'Must be exactly 6 digits');
      else toast('Pincode must be 6 digits.', 'err');
      valid = false;
    }
    if (!v.state) {
      if (form) inlineErr(form.elements['state'], 'Please select a state');
      else toast('State is required.', 'err');
      valid = false;
    }
    const address = (v.address || '').trim();
    if (!address) {
      if (form) inlineErr(form.elements['address'], 'Address is required');
      else toast('Address is required.', 'err');
      valid = false;
    }
    if (!valid) return;
    if (!db.customers) db.customers = [];
    const id = Date.now();
    db.customers.push({ id, name: v.name.trim(), gstin, state: v.state, pincode, address });
    save(); render(); toast(`"${v.name.trim()}" added.`, 'ok');
  }
  if (page === 'Barcode') {
    const code = String(v.barcode || '').trim().toUpperCase();
    const found = db.items.find(i => String(i.barcode || '').toUpperCase() === code);
    if (!found) { barcodeResultId = null; render(); toast('No item matches that barcode.', 'err'); return; }
    barcodeResultId = found.id;
    render();
  }
  if (page === 'Stock In') {
    if (!(+v.q > 0)) return toast('Quantity must be greater than zero.', 'err');
    const date = v.date || today();
    if (date > today()) return toast('Stock date cannot be in the future.', 'err');
    if (v.exp < date) return toast('Expiry date must be on or after the stock date.', 'err');
    if (v.exp < today()) return toast('Expiry date cannot be in the past.', 'err');
    const no = addBatch('RM', v.item, v.q, v.exp, { party: v.party }, 'Stock in', date);
    save(); render(); toast(`${no} added — pending QC.`, 'ok');
  }
  if (page === 'Recipes') {
    const r = [1, 2, 3, 4, 5].filter(i => v['r' + i] || v['p' + i]).map(i => [+v['r' + i], +v['p' + i]]);
    const unit = item(v.item).unit;
    if (!r.length || r.some(([m, p]) => !m || !(p > 0))) return toast('Fill both material and percent.', 'err');
    if (new Set(r.map(x => x[0])).size < r.length) return toast('Same material selected twice.', 'err');
    if (r.some(([m]) => item(m).unit !== unit)) return toast(`All materials must be in ${unit}.`, 'err');
    if (Math.abs(r.reduce((a, x) => a + x[1], 0) - 100) > 0.001) return toast('Total must be 100%.', 'err');
    (db.recipes ||= {})[v.item] = r;
    save(); render(); toast('Recipe saved.', 'ok');
  }

  if (page === 'Production') {
    const input = +v.q, out = +v.out;
    if (out > input) return toast('Output cannot be more than input.', 'err');
    if (v.exp < today()) return toast('Expiry date is in the past.', 'err');
    const needs = db.recipes[v.item].map(([m, p]) => [m, +(input * p / 100).toFixed(3)]);
    const short = needs.filter(([m, q]) => q > stock(m));
    if (short.length) return toast('Not enough: ' + short.map(([m, q]) => `${item(m).name} (need ${q}, have ${stock(m)})`).join(', '), 'err');
    const start = db.ledger.length;
    needs.forEach(([m, q]) => issue(m, q, 'Stock out: Production'));
    const use = db.ledger.slice(start).map(l => [l.no, -l.q]);
    const no = addBatch('FG', v.item, out, v.exp, { src: use.map(u => u[0]), made: { input, out, waste: +(input - out).toFixed(3), use } }, 'Stock in: Production');
    save(); render(); toast(`${no} created — pending QC.`, 'ok');
  }

  if (page === 'Stock Out') {
    const q = +v.q;
    if (!(q > 0)) return toast('Quantity must be greater than zero.', 'err');
    const date = v.date || today();
    if (date > today()) return toast('Issue date cannot be in the future.', 'err');
    const used = issue(v.item, q, `Stock out: ${v.party}`, date);
    if (!used) return toast('Not enough approved stock available.', 'err');
    save(); render(); toast(`Stock issued from: ${used.join(', ')}`, 'ok');
  }

  if (page === 'Adjustments') {
    const date = v.adjDate || today();
    const type = v.adjType;
    const itemId = +v.adjItem;
    const q = +v.adjQty;
    const reason = v.adjReason;
    const note = (v.adjNotes || '').trim();
    if (date > today()) return toast('Date cannot be in the future.', 'err');
    if (!(q > 0)) return toast('Quantity must be greater than zero.', 'err');
    if (!item(itemId)) return toast('Item not found.', 'err');
    if (type === 'Add') {
      const exp = v.adjExp;
      if (!exp || exp < date) return toast('Enter a valid expiry date on or after the adjustment date.', 'err');
      if (exp < today()) return toast('Expiry date cannot be in the past.', 'err');
      const no = addBatch('ADJ', itemId, q, exp, { st: 'Approved', party: 'Adjustment' }, `Adjustment: ${reason}`, date);
      const entry = db.ledger[db.ledger.length - 1];
      if (entry) entry.note = note;
      save(); render(); toast(`${no} added as an approved batch.`, 'ok');
      return;
    }
    if (type === 'Reduce') {
      const batch = db.batches.find(b => b.no === v.adjBatch);
      if (!batch) return toast('Select a valid batch.', 'err');
      if (+batch.item !== itemId) return toast('The selected batch does not belong to this item.', 'err');
      const available = qty(v.adjBatch);
      if (q > available + 1e-9) return toast(`Only ${available} ${item(itemId).unit} available in ${v.adjBatch}.`, 'err');
      db.ledger.push({ d: date, no: v.adjBatch, q: -q, type: `Adjustment: ${reason}`, note });
      save(); render(); toast(`Reduced ${q} ${item(itemId).unit} from ${v.adjBatch}.`, 'ok');
      return;
    }
    return toast('Select an adjustment type.', 'err');
  }
});

/* ═══════════════════════════════════════════
   Invoice save bridge (called from inline script)
═══════════════════════════════════════════ */
window._toast = (msg, type) => toast(msg, type);
window._invExists = (invNo) => (db.invoices || []).some(x => x.invNo === invNo);
window._saveInvoice = function(inv) {
  if (!db.invoices) db.invoices = [];
  // FEFO stock deduction for each line
  const ledgerStart = db.ledger.length;
  for (const l of inv.lines) {
    const used = issue(l.itemId, l.qty, `Stock out: ${inv.invNo}`, inv.date);
    if (!used) {
      // rollback ledger entries added so far
      db.ledger.splice(ledgerStart);
      return toast('Not enough approved stock for one or more items.', 'err');
    }
    l.batches = used;
  }
  db.invoices.push(inv);
  save();
  page = 'Invoices';
  render();
  toast(`Invoice ${inv.invNo} saved. Total ₹${inv.total.toFixed(2)}`, 'ok');
};

/* ═══════════════════════════════════════════
   Tally XML export
═══════════════════════════════════════════ */
function tallyEsc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function fmt2(n) { return (+n).toFixed(2); }

function buildTallyXML(invoices) {
  const s = db.settings || {};
  const now = new Date();
  const stamp = now.toLocaleDateString('en-IN', { day:'2-digit', month:'2-digit', year:'numeric' }).replace(/\//g,'-');

  const vouchers = invoices.map(inv => {
    const cust = (db.customers || []).find(c => c.id == inv.custId);
    const custName = cust ? cust.name : 'Unknown Party';
    const isInter = inv.interState;

    // Build ledger entries: party debit + sales + tax credits
    // All amounts in absolute values; sign controlled by DR/CR
    let salesTotal = fmt2(inv.taxable);

    // Per-rate tax grouping for multi-rate invoices
    const rateMap = {};
    inv.lines.forEach(l => {
      const r = l.gstRate || 0;
      if (!rateMap[r]) rateMap[r] = { taxable: 0, cgst: 0, sgst: 0, igst: 0 };
      rateMap[r].taxable += l.taxable || 0;
      rateMap[r].cgst    += l.cgst   || 0;
      rateMap[r].sgst    += l.sgst   || 0;
      rateMap[r].igst    += l.igst   || 0;
    });

    // Credit entries: Sales + each tax ledger
    let creditEntries = `
      <ALLLEDGERENTRIES.LIST>
        <LEDGERNAME>${tallyEsc(s.tallyLedgerSales || 'Sales Account')}</LEDGERNAME>
        <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
        <LEDGERFROMITEM>No</LEDGERFROMITEM>
        <REMOVEZEROENTRIES>No</REMOVEZEROENTRIES>
        <ISPARTYLEDGER>No</ISPARTYLEDGER>
        <ISLASTDEEMEDPOSITIVE>No</ISLASTDEEMEDPOSITIVE>
        <AMOUNT>-${salesTotal}</AMOUNT>
      </ALLLEDGERENTRIES.LIST>`;

    Object.entries(rateMap).forEach(([rate, t]) => {
      if (isInter) {
        if (t.igst > 0) creditEntries += `
      <ALLLEDGERENTRIES.LIST>
        <LEDGERNAME>${tallyEsc(s.tallyLedgerIGST || 'IGST')}</LEDGERNAME>
        <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
        <LEDGERFROMITEM>No</LEDGERFROMITEM>
        <REMOVEZEROENTRIES>No</REMOVEZEROENTRIES>
        <ISPARTYLEDGER>No</ISPARTYLEDGER>
        <ISLASTDEEMEDPOSITIVE>No</ISLASTDEEMEDPOSITIVE>
        <AMOUNT>-${fmt2(t.igst)}</AMOUNT>
      </ALLLEDGERENTRIES.LIST>`;
      } else {
        if (t.cgst > 0) creditEntries += `
      <ALLLEDGERENTRIES.LIST>
        <LEDGERNAME>${tallyEsc(s.tallyLedgerCGST || 'CGST')}</LEDGERNAME>
        <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
        <LEDGERFROMITEM>No</LEDGERFROMITEM>
        <REMOVEZEROENTRIES>No</REMOVEZEROENTRIES>
        <ISPARTYLEDGER>No</ISPARTYLEDGER>
        <ISLASTDEEMEDPOSITIVE>No</ISLASTDEEMEDPOSITIVE>
        <AMOUNT>-${fmt2(t.cgst)}</AMOUNT>
      </ALLLEDGERENTRIES.LIST>`;
        if (t.sgst > 0) creditEntries += `
      <ALLLEDGERENTRIES.LIST>
        <LEDGERNAME>${tallyEsc(s.tallyLedgerSGST || 'SGST')}</LEDGERNAME>
        <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
        <LEDGERFROMITEM>No</LEDGERFROMITEM>
        <REMOVEZEROENTRIES>No</REMOVEZEROENTRIES>
        <ISPARTYLEDGER>No</ISPARTYLEDGER>
        <ISLASTDEEMEDPOSITIVE>No</ISLASTDEEMEDPOSITIVE>
        <AMOUNT>-${fmt2(t.sgst)}</AMOUNT>
      </ALLLEDGERENTRIES.LIST>`;
      }
    });

    // Debit entry: party (total invoice value)
    const debitEntry = `
      <ALLLEDGERENTRIES.LIST>
        <LEDGERNAME>${tallyEsc(custName)}</LEDGERNAME>
        <ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE>
        <LEDGERFROMITEM>No</LEDGERFROMITEM>
        <REMOVEZEROENTRIES>No</REMOVEZEROENTRIES>
        <ISPARTYLEDGER>Yes</ISPARTYLEDGER>
        <ISLASTDEEMEDPOSITIVE>Yes</ISLASTDEEMEDPOSITIVE>
        <AMOUNT>${fmt2(inv.total)}</AMOUNT>
      </ALLLEDGERENTRIES.LIST>`;

    // Convert date YYYY-MM-DD → YYYYMMDD for Tally
    const tDate = (inv.date || '').replace(/-/g, '');

    return `
  <VOUCHER REMOTEID="${tallyEsc(inv.invNo)}" VCHTYPE="Sales" ACTION="Create" OBJVIEW="Invoice Voucher View">
    <DATE>${tallyEsc(tDate)}</DATE>
    <GUID>ambe-${tallyEsc(inv.invNo)}</GUID>
    <NARRATION>Sales Invoice ${tallyEsc(inv.invNo)} - ${tallyEsc(custName)}</NARRATION>
    <VOUCHERTYPENAME>Sales</VOUCHERTYPENAME>
    <REFERENCE>${tallyEsc(inv.invNo)}</REFERENCE>
    <PARTYLEDGERNAME>${tallyEsc(custName)}</PARTYLEDGERNAME>
    ${debitEntry}
    ${creditEntries}
  </VOUCHER>`;
  }).join('');

  return `<?xml version="1.0" encoding="UTF-8"?>
<ENVELOPE>
  <HEADER>
    <TALLYREQUEST>Import Data</TALLYREQUEST>
  </HEADER>
  <BODY>
    <IMPORTDATA>
      <REQUESTDESC>
        <REPORTNAME>Vouchers</REPORTNAME>
        <STATICVARIABLES>
          <SVCURRENTCOMPANY>${tallyEsc(s.gstin ? 'Ambe NS Agro Products' : 'Company')}</SVCURRENTCOMPANY>
        </STATICVARIABLES>
      </REQUESTDESC>
      <REQUESTDATA>
        <TALLYMESSAGE xmlns:UDF="TallyUDF">
          ${vouchers}
        </TALLYMESSAGE>
      </REQUESTDATA>
    </IMPORTDATA>
  <\/BODY>
</ENVELOPE>`;
}

function downloadFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/* ═══════════════════════════════════════════
   E-way Bill JSON (NIC bulk upload format)
═══════════════════════════════════════════ */
// NIC state code map (2-letter → 2-digit numeric as required by portal)
const STATE_CODE = {
  AN:'35',AP:'28',AR:'12',AS:'18',BR:'10',CH:'04',CG:'22',DN:'26',DD:'25',DL:'07',
  GA:'30',GJ:'24',HR:'06',HP:'02',JK:'01',JH:'20',KA:'29',KL:'32',LA:'38',LD:'31',
  MP:'23',MH:'27',MN:'14',ML:'17',MZ:'15',NL:'13',OD:'21',PY:'34',PB:'03',RJ:'08',
  SK:'11',TN:'33',TS:'36',TR:'16',UP:'09',UK:'05',WB:'19'
};

function ewbValidate(inv) {
  const errors = [];
  const s = db.settings || {};
  const cust = (db.customers || []).find(c => c.id == inv.custId);

  if (!s.gstin)              errors.push('Settings: Company GSTIN is missing.');
  else if (!GSTIN_RE.test(s.gstin)) errors.push('Settings: Company GSTIN format is invalid.');
  if (!s.state)              errors.push('Settings: Company state is missing.');
  if (!s.pincode || !PIN_RE.test(s.pincode)) errors.push('Settings: Company pincode must be 6 digits.');
  if (!s.address)            errors.push('Settings: Company address is missing.');

  if (!cust)                 errors.push('Customer not found on this invoice.');
  else {
    if (cust.gstin && !GSTIN_RE.test(cust.gstin)) errors.push('Customer GSTIN format is invalid.');
    if (!cust.state)         errors.push('Customer state is missing.');
    if (!cust.pincode || !PIN_RE.test(cust.pincode)) errors.push('Customer pincode must be 6 digits.');
    if (!cust.address)       errors.push('Customer address is missing.');
  }

  inv.lines.forEach((l, i) => {
    const it = db.items.find(x => x.id == l.itemId);
    const nm = it ? it.name : `Line ${i+1}`;
    if (!l.hsn || !HSN_RE.test(l.hsn)) errors.push(`${nm}: HSN code must be 4–8 digits.`);
  });

  if (inv.vehicleNo && !VEH_RE.test(inv.vehicleNo.replace(/\s/g,'')))
    errors.push('Vehicle number format is invalid (expected: MH12AB1234).');
  if (inv.distance < 0 || !Number.isFinite(inv.distance))
    errors.push('Distance must be a positive number.');

  return errors;
}

function buildEwbJSON(inv) {
  const s   = db.settings || {};
  const cust = (db.customers || []).find(c => c.id == inv.custId);

  // NIC supply type codes
  const supplyType   = 'O';   // Outward
  const subSupplyType = '1';  // Supply
  const docType      = 'INV';
  const transMode    = inv.transporter ? '1' : '1'; // 1=Road

  // Date format DD/MM/YYYY
  const [y,m,d] = (inv.date||'').split('-');
  const docDate  = d && m && y ? `${d}/${m}/${y}` : '';

  const itemList = inv.lines.map((l, i) => {
    const it = db.items.find(x => x.id == l.itemId);
    const taxableAmt = +(l.taxable || 0);
    const cgstRate   = inv.interState ? 0 : (l.gstRate || 0) / 2;
    const sgstRate   = inv.interState ? 0 : (l.gstRate || 0) / 2;
    const igstRate   = inv.interState ? (l.gstRate || 0) : 0;
    return {
      slNo:          String(i + 1),
      productName:   it ? it.name : '',
      productDesc:   it ? it.name : '',
      hsnCode:       String(l.hsn || ''),
      quantity:      l.qty,
      qtyUnit:       (l.unit || 'KGS').toUpperCase(),
      cgstRate:      cgstRate,
      sgstRate:      sgstRate,
      igstRate:      igstRate,
      cessRate:      0,
      taxableAmount: taxableAmt,
      cessAmount:    0,
      cgstAmount:    +(l.cgst || 0),
      sgstAmount:    +(l.sgst || 0),
      igstAmount:    +(l.igst || 0),
    };
  });

  const totalCgst = +inv.lines.reduce((a,l) => a + (l.cgst||0), 0).toFixed(2);
  const totalSgst = +inv.lines.reduce((a,l) => a + (l.sgst||0), 0).toFixed(2);
  const totalIgst = +inv.lines.reduce((a,l) => a + (l.igst||0), 0).toFixed(2);

  const ewbObj = {
    supplyType,
    subSupplyType,
    docType,
    docNo:         inv.invNo,
    docDate,
    fromGstin:     s.gstin || '',
    fromTrdName:   'Ambe NS Agro Products',
    fromAddr1:     s.address || '',
    fromAddr2:     '',
    fromPlace:     s.address || '',
    fromPincode:   +(s.pincode || 0),
    fromStateCode: +(STATE_CODE[s.state] || 0),
    toGstin:       cust && cust.gstin ? cust.gstin : 'URP',
    toTrdName:     cust ? cust.name : '',
    toAddr1:       cust ? cust.address : '',
    toAddr2:       '',
    toPlace:       cust ? cust.address : '',
    toPincode:     cust ? +(cust.pincode || 0) : 0,
    toStateCode:   cust ? +(STATE_CODE[cust.state] || 0) : 0,
    totalValue:    +inv.total,
    cgstValue:     totalCgst,
    sgstValue:     totalSgst,
    igstValue:     totalIgst,
    cessValue:     0,
    transporterId: '',
    transporterName: inv.transporter || '',
    transDocNo:    '',
    transMode,
    transDistance: inv.distance || 0,
    vehicleNo:     inv.vehicleNo || '',
    vehicleType:   'R',   // R = Regular
    itemList,
  };

  // NIC bulk upload wraps each invoice in an array
  return JSON.stringify([ewbObj], null, 2);
}

// E-way Bill JSON download button
document.addEventListener('click', e => {
  const btn = e.target.closest('[data-ewb-json]');
  if (!btn) return;
  const invNo = btn.dataset.ewbJson;
  const inv = (db.invoices || []).find(x => x.invNo === invNo);
  if (!inv) return toast('Invoice not found.', 'err');

  // Run validation
  const errors = ewbValidate(inv);
  if (errors.length) {
    toast('Fix these before export:', 'err');
    errors.forEach((e, i) => setTimeout(() => toast(e, 'err'), (i+1)*400));
    return;
  }

  const json = buildEwbJSON(inv);
  downloadFile(`ewb-${invNo}.json`, json, 'application/json');
  toast(`E-way Bill JSON downloaded for ${invNo}.`, 'ok');
});

// Save EWB number button
document.addEventListener('click', e => {
  const btn = e.target.closest('[data-save-ewb]');
  if (!btn) return;
  const invNo = btn.dataset.saveEwb;
  const inp = document.getElementById(`ewb-${invNo}`);
  const val = (inp?.value || '').trim();
  if (!val) return toast('Enter the E-way Bill number first.', 'err');
  const inv = (db.invoices || []).find(x => x.invNo === invNo);
  if (!inv) return toast('Invoice not found.', 'err');
  inv.ewbNo = val;
  save(); render();
  toast(`EWB No. ${val} saved on invoice ${invNo}.`, 'ok');
});

document.addEventListener('click', e => {
  if (!e.target.closest('#btn-tally-export')) return;
  const s = db.settings || {};
  if (!s.gstin)            return toast('Settings: Company GSTIN is missing.', 'err');
  if (!GSTIN_RE.test(s.gstin)) return toast('Settings: Company GSTIN format is invalid.', 'err');
  if (!s.tallyLedgerSales) return toast('Settings: Tally Sales ledger name is missing.', 'err');
  if (!s.tallyLedgerCGST)  return toast('Settings: Tally CGST ledger name is missing.', 'err');
  if (!s.tallyLedgerSGST)  return toast('Settings: Tally SGST ledger name is missing.', 'err');
  if (!s.tallyLedgerIGST)  return toast('Settings: Tally IGST ledger name is missing.', 'err');

  const from = document.getElementById('tally-from')?.value || '';
  const to   = document.getElementById('tally-to')?.value   || '';

  let pool = db.invoices || [];
  if (from) pool = pool.filter(inv => inv.date >= from);
  if (to)   pool = pool.filter(inv => inv.date <= to);
  if (!pool.length) return toast('No invoices found for the selected date range.', 'warn');

  // Per-invoice validation
  const invErrors = [];
  pool.forEach(inv => {
    const cust = (db.customers || []).find(c => c.id == inv.custId);
    if (!cust) { invErrors.push(`${inv.invNo}: Customer not found.`); return; }
    inv.lines.forEach((l, i) => {
      if (!l.hsn || !HSN_RE.test(l.hsn)) {
        const it = db.items.find(x => x.id == l.itemId);
        invErrors.push(`${inv.invNo} Line ${i+1} (${it ? it.name : '?'}): HSN code is missing or invalid.`);
      }
    });
  });
  if (invErrors.length) {
    toast(`${invErrors.length} error(s) found — fix before export:`, 'err');
    invErrors.forEach((msg, i) => setTimeout(() => toast(msg, 'err'), (i+1) * 400));
    return;
  }

  const alreadyExported = pool.filter(inv => inv.tallyExported);
  if (alreadyExported.length) {
    const nums = alreadyExported.map(i => i.invNo).join(', ');
    if (!confirm(`${alreadyExported.length} invoice(s) already exported to Tally: ${nums}\n\nExport again?`)) return;
  }

  const xml = buildTallyXML(pool);
  const dateTag = from && to ? `${from}_to_${to}` : new Date().toISOString().slice(0,10);
  downloadFile(`tally-sales-${dateTag}.xml`, xml, 'application/xml');

  const now = new Date().toISOString();
  pool.forEach(inv => { inv.tallyExported = true; inv.tallyExportedOn = now; });
  save(); render();
  toast(`Exported ${pool.length} invoice(s) to Tally XML.`, 'ok');
});

/* ═══════════════════════════════════════════
   Settings save (two forms, one button)
═══════════════════════════════════════════ */
document.addEventListener('click', e => {
  if (!e.target.closest('#btn-settings-save-all')) return;
  const f1 = document.getElementById('f-settings');
  const f2 = document.getElementById('f-settings2');
  if (!f1 || !f2) return;
  clearInlineErrs(f1); clearInlineErrs(f2);
  let valid = true;

  const gstin = (f1.elements['gstin']?.value || '').trim().toUpperCase();
  if (!GSTIN_RE.test(gstin)) {
    inlineErr(f1.elements['gstin'], 'Must be 15 chars, e.g. 22AAAAA0000A1Z5'); valid = false;
  }
  const pincode = (f1.elements['pincode']?.value || '').trim();
  if (!PIN_RE.test(pincode)) {
    inlineErr(f1.elements['pincode'], 'Must be exactly 6 digits'); valid = false;
  }
  const state = f1.elements['state']?.value || '';
  if (!state) { inlineErr(f1.elements['state'], 'Please select a state'); valid = false; }
  const address = (f1.elements['address']?.value || '').trim();
  if (!address) { inlineErr(f1.elements['address'], 'Address is required'); valid = false; }

  const tallyLedgerSales = (f2.elements['tallyLedgerSales']?.value || '').trim();
  const tallyLedgerCGST  = (f2.elements['tallyLedgerCGST']?.value  || '').trim();
  const tallyLedgerSGST  = (f2.elements['tallyLedgerSGST']?.value  || '').trim();
  const tallyLedgerIGST  = (f2.elements['tallyLedgerIGST']?.value  || '').trim();
  if (!tallyLedgerSales) { inlineErr(f2.elements['tallyLedgerSales'], 'Required'); valid = false; }
  if (!tallyLedgerCGST)  { inlineErr(f2.elements['tallyLedgerCGST'],  'Required'); valid = false; }
  if (!tallyLedgerSGST)  { inlineErr(f2.elements['tallyLedgerSGST'],  'Required'); valid = false; }
  if (!tallyLedgerIGST)  { inlineErr(f2.elements['tallyLedgerIGST'],  'Required'); valid = false; }

  if (!valid) { toast('Fix the highlighted fields above.', 'err'); return; }
  db.settings = { gstin, state, pincode, address, tallyLedgerSales, tallyLedgerCGST, tallyLedgerSGST, tallyLedgerIGST };
  save();
  toast('Settings saved.', 'ok');
});

document.addEventListener('click', e => {
  if (!e.target.closest('#btn-download-backup')) return;
  downloadFile(`ambe-backup-${today()}.json`, JSON.stringify(db, null, 2), 'application/json');
  toast('Backup downloaded.', 'ok');
});

function initInvoices() {
  const DATA_ITEMS = db.items.map(i=>({id:i.id,hsn:i.hsn||'',gstRate:i.gstRate||0,unit:i.unit,name:i.name,stock:stock(i.id)}));
  const DATA_CUSTS = db.customers||[];
  const CO_STATE = (db.settings||{}).state||'';
  let lineCount = 0;

  function addLine() {
    lineCount++;
    const n = lineCount;
    const opts = DATA_ITEMS.map(it =>
      '<option value="'+it.id+'" data-hsn="'+it.hsn+'" data-gst="'+it.gstRate+'" data-unit="'+it.unit+'">'+
      it.name+' ('+it.unit+')'+'</option>'
    ).join('');
    const tr = document.createElement('tr');
    tr.id = 'inv-line-'+n;
    tr.innerHTML =
      '<td><select name="lineItem'+n+'" onchange="window.invLineChange('+n+')" required>'+
      '<option value="">— select —</option>'+opts+'</select></td>'+
      '<td><input type="text" id="l-hsn-'+n+'" name="lineHsn'+n+'" placeholder="HSN" style="width:90px"></td>'+
      '<td><input type="number" name="lineQty'+n+'" id="l-qty-'+n+'" min="0.001" step="0.001" required onchange="window.invRecalc()" oninput="window.invRecalc()" style="width:80px"></td>'+
      '<td id="l-unit-'+n+'">—</td>'+
      '<td><input type="number" name="lineRate'+n+'" id="l-rate-'+n+'" min="0" step="0.01" required onchange="window.invRecalc()" oninput="window.invRecalc()" style="width:90px"></td>'+
      '<td id="l-gst-'+n+'">—</td>'+
      '<td id="l-taxable-'+n+'">—</td>'+
      '<td id="l-tax-'+n+'">—</td>'+
      '<td><button type="button" class="btn danger" style="height:28px;padding:0 8px" onclick="window.invRemoveLine('+n+')">✕</button></td>';
    document.getElementById('inv-line-body').appendChild(tr);
    window.invRecalc();
  }

  window.invLineChange = function(n) {
    const sel = document.querySelector('[name="lineItem'+n+'"]');
    if (!sel) return;
    const it = DATA_ITEMS.find(x => x.id == sel.value);
    if (!it) return;
    document.getElementById('l-hsn-'+n).value = it.hsn || '';
    document.getElementById('l-unit-'+n).textContent = it.unit;
    document.getElementById('l-gst-'+n).textContent = it.gstRate+'%';
    window.invRecalc();
  };

  window.invRemoveLine = function(n) {
    const tr = document.getElementById('inv-line-'+n);
    if (tr) tr.remove();
    window.invRecalc();
  };

  window.invRecalc = function() {
    const custSel = document.querySelector('[name="custId"]');
    const custId = custSel ? custSel.value : '';
    const cust = DATA_CUSTS.find(c => c.id == custId);
    const interState = cust && CO_STATE && cust.state !== CO_STATE;
    let taxable = 0, tax = 0;
    for (let i = 1; i <= lineCount; i++) {
      const tr = document.getElementById('inv-line-'+i);
      if (!tr) continue;
      const sel = tr.querySelector('[name="lineItem'+i+'"]');
      const qty = parseFloat(tr.querySelector('[name="lineQty'+i+'"]')?.value) || 0;
      const rate = parseFloat(tr.querySelector('[name="lineRate'+i+'"]')?.value) || 0;
      const it = sel ? DATA_ITEMS.find(x => x.id == sel.value) : null;
      const gstRate = it ? it.gstRate : 0;
      const tv = +(qty * rate).toFixed(2);
      const tx = +(tv * gstRate / 100).toFixed(2);
      taxable += tv; tax += tx;
      const taxEl = document.getElementById('l-tax-'+i);
      const taxableEl = document.getElementById('l-taxable-'+i);
      if (taxableEl) taxableEl.textContent = tv > 0 ? '₹'+tv.toFixed(2) : '—';
      if (taxEl) taxEl.textContent = tx > 0 ? '₹'+tx.toFixed(2) : '—';
    }
    const totDiv = document.getElementById('inv-totals');
    if (taxable > 0) {
      totDiv.style.display = '';
      document.getElementById('tot-taxable').textContent = '₹'+taxable.toFixed(2);
      document.getElementById('tot-tax').textContent = '₹'+tax.toFixed(2);
      document.getElementById('tot-total').textContent = '₹'+(taxable+tax).toFixed(2);
      document.getElementById('tot-tax-label').textContent = interState ? 'IGST' : 'CGST + SGST';
    } else { totDiv.style.display = 'none'; }
  };

  document.getElementById('btn-add-line').addEventListener('click', addLine);
  document.querySelector('[name="custId"]')?.addEventListener('change', window.invRecalc);

  document.getElementById('btn-save-inv').addEventListener('click', function() {
    const f = document.getElementById('f-inv');
    const v = Object.fromEntries(new FormData(f));
    const invNo = (v.invNo||'').trim();
    if (!invNo) return window._toast('Invoice number is required.','err');
    if (window._invExists && window._invExists(invNo)) return window._toast('Invoice number already exists.','err');
    const custId = v.custId;
    if (!custId) return window._toast('Select a customer.','err');
    const cust = DATA_CUSTS.find(c => c.id == custId);
    if (!cust) return window._toast('Customer not found.','err');

    // collect lines
    const lines = [];
    for (let i = 1; i <= lineCount; i++) {
      const tr = document.getElementById('inv-line-'+i);
      if (!tr) continue;
      const sel = tr.querySelector('[name="lineItem'+i+'"]');
      const hsnInp = tr.querySelector('[name="lineHsn'+i+'"]');
      const qtyInp = tr.querySelector('[name="lineQty'+i+'"]');
      const rateInp = tr.querySelector('[name="lineRate'+i+'"]');
      if (!sel || !sel.value) continue;
      const qty = parseFloat(qtyInp?.value);
      const rate = parseFloat(rateInp?.value);
      if (!(qty > 0)) return window._toast('Quantity must be > 0 on all lines.','err');
      if (!(rate >= 0)) return window._toast('Rate must be >= 0 on all lines.','err');
      const it = DATA_ITEMS.find(x => x.id == sel.value);
      if (!it) continue;
      if (qty > it.stock) return window._toast(it.name+': only '+it.stock+' '+it.unit+' available.','err');
      lines.push({ itemId: +sel.value, hsn: hsnInp?.value||it.hsn||'', gstRate: it.gstRate||0, qty, rate, unit: it.unit });
    }
    if (!lines.length) return window._toast('Add at least one line item.','err');

    // validate HSN on all lines
    for (let li = 0; li < lines.length; li++) {
      if (!lines[li].hsn || !/^\d{4,8}$/.test(lines[li].hsn)) {
        const it = DATA_ITEMS.find(x => x.id == lines[li].itemId);
        return window._toast('Line '+(li+1)+' ('+(it?it.name:'?')+'): HSN code must be 4–8 digits. Update in Items page.','err');
      }
    }
    // validate vehicle no if filled
    const rawVeh = (v.vehicleNo||'').trim().toUpperCase().replace(/\s/g,'');
    if (rawVeh && !/^[A-Z]{2}[0-9]{1,2}[A-Z]{1,3}[0-9]{4}$/.test(rawVeh))
      return window._toast('Vehicle number format is invalid. Expected format: MH12AB1234','err');
    // validate distance
    const dist = +(v.distance||0);
    if (dist < 0 || !isFinite(dist))
      return window._toast('Distance must be 0 or a positive number.','err');

    const interState = CO_STATE && cust.state !== CO_STATE;
    let taxable = 0, tax = 0;
    lines.forEach(l => {
      const tv = +(l.qty * l.rate).toFixed(2);
      const tx = +(tv * l.gstRate / 100).toFixed(2);
      l.taxable = tv; l.tax = tx;
      l.cgst = interState ? 0 : +(tx/2).toFixed(2);
      l.sgst = interState ? 0 : +(tx/2).toFixed(2);
      l.igst = interState ? tx : 0;
      taxable += tv; tax += tx;
    });

    window._saveInvoice({
      invNo, date: v.date, custId: +custId,
      transporter: (v.transporter||'').trim(),
      vehicleNo: (v.vehicleNo||'').trim().toUpperCase(),
      distance: +(v.distance||0),
      lines, taxable: +taxable.toFixed(2),
      tax: +tax.toFixed(2), total: +(taxable+tax).toFixed(2),
      interState, tallyExported: false, ewbNo: ''
    });
  });

  // add first line automatically
  addLine();
}

/* ═══════════════════════════════════════════
   Boot
═══════════════════════════════════════════ */
render();