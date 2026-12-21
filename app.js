'use strict';
/* ระบบวางบิล / เก็บเงิน / ใบเสร็จ / อายุลูกหนี้ / บันทึกบัญชี  — ข้อมูลเก็บใน localStorage */
const KEY = 'ar_billing_app_v1';
const ACC_DEFAULT = [
  ['1101', 'เงินสด', 'A'], ['1102', 'เงินฝากธนาคาร', 'A'], ['1103', 'เช็ครับ (เช็คในมือ)', 'A'],
  ['1131', 'ลูกหนี้การค้า', 'A'], ['1155', 'ภาษีเงินได้ถูกหัก ณ ที่จ่าย', 'A'],
  ['2135', 'ภาษีขาย', 'L'], ['3101', 'ทุนเรือนหุ้น', 'Q'], ['3201', 'กำไรสะสม', 'Q'],
  ['4101', 'รายได้จากการขาย', 'R'], ['4201', 'รายได้จากการให้บริการ', 'R'], ['6501', 'ค่าธรรมเนียมธนาคาร', 'E'], ['4901', 'ส่วนลดจ่าย / ส่วนลดการค้า (หักรายได้)', 'R'], ['4902', 'ผลต่างจากการรับชำระ / รายได้(ค่าใช้จ่าย)อื่น', 'R']
];
const TYPE_NAME = { A: 'สินทรัพย์', L: 'หนี้สิน', Q: 'ส่วนของเจ้าของ', R: 'รายได้', E: 'ค่าใช้จ่าย' };
const METHOD = { cash: 'เงินสด', transfer: 'เงินโอน', cheque: 'เช็ค' };

/* ---------- data ---------- */
function defaults() {
  return {
    company: { name: 'บริษัท ตัวอย่าง จำกัด', addr: '', tax: '', tel: '' },
    prefix: { inv: 'IV', bil: 'BL', rc: 'RC', tax: 'TX', ntc: 'IN', cn: 'CN', dn: 'DN' }, taxes: [], notices: [], notes: [],
    customers: [], invoices: [], billings: [], receipts: [], journals: [],
    accounts: ACC_DEFAULT.map(a => ({ code: a[0], name: a[1], type: a[2] }))
  };
}
function load() {
  try {
    const s = localStorage.getItem(KEY);
    if (s) { const d = Object.assign(defaults(), JSON.parse(s)); ACC_DEFAULT.forEach(a => { if (!d.accounts.some(x => x.code === a[0])) d.accounts.push({ code: a[0], name: a[1], type: a[2] }); }); return d; }
  } catch (e) { }
  return defaults();
}
let db = load();
function save() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { console.warn('บันทึกลง localStorage ไม่ได้', e); } }

/* ---------- helpers ---------- */
const $ = s => document.querySelector(s);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const num = v => Math.round((parseFloat(v) || 0) * 100) / 100;
const fmt = n => num(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const p2 = n => String(n).padStart(2, '0');
const iso = d => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
const today = () => iso(new Date());
function addDays(s, n) { const d = new Date(s + 'T00:00:00'); d.setDate(d.getDate() + n); return iso(d); }
function diffDays(a, b) { return Math.round((new Date(a + 'T00:00:00') - new Date(b + 'T00:00:00')) / 864e5); }
function thDate(s) { if (!s) return ''; const [y, m, d] = s.split('-'); return d + '/' + m + '/' + (+y + 543); }
const THM = ['', 'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cust = id => db.customers.find(c => c.id === id) || { code: '', name: '(ไม่พบลูกค้า)', credit: 0 };
const inv = id => db.invoices.find(i => i.id === id);
const acct = code => (db.accounts.find(a => a.code === code) || { name: '(ไม่พบบัญชี)' }).name;
const liveReceipts = () => db.receipts.filter(r => !r.void);

function bahtText(n) {
  n = num(n);
  if (n === 0) return 'ศูนย์บาทถ้วน';
  const d = ['ศูนย์', 'หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก', 'เจ็ด', 'แปด', 'เก้า'], u = ['', 'สิบ', 'ร้อย', 'พัน', 'หมื่น', 'แสน'];
  function rd(s) {
    let r = ''; const l = s.length;
    for (let i = 0; i < l; i++) {
      const c = +s[i], p = l - i - 1; if (c === 0) continue;
      if (p === 1) r += (c === 1 ? '' : c === 2 ? 'ยี่' : d[c]) + u[1];
      else if (p === 0) r += (c === 1 && l > 1) ? 'เอ็ด' : d[c];
      else r += d[c] + u[p];
    }
    return r;
  }
  function nt(i) { let s = String(i), out = ''; while (s.length > 6) { const hi = s.slice(0, s.length - 6); s = s.slice(-6); out += nt(+hi) + 'ล้าน'; } return out + rd(s); }
  const b = Math.floor(n), st = Math.round((n - b) * 100);
  return (b ? nt(b) + 'บาท' : '') + (st ? nt(st) + 'สตางค์' : 'ถ้วน');
}

/* เลขที่เอกสาร เช่น IV6812-0001 (ปี พ.ศ. 2 หลัก + เดือน) */
function nextNo(kind, date) {
  const pre = (db.prefix[kind] || ({ tax: 'TX', ntc: 'IN', cn: 'CN', dn: 'DN' }[kind] || '')) + p2((+date.slice(0, 4) + 543) % 100) + date.slice(5, 7) + '-';
  const list = kind === 'inv' ? db.invoices : kind === 'bil' ? db.billings : kind === 'tax' ? db.taxes : kind === 'ntc' ? db.notices : kind === 'cn' || kind === 'dn' ? db.notes : db.receipts;
  let mx = 0; list.forEach(x => { if (x.no && x.no.startsWith(pre)) mx = Math.max(mx, parseInt(x.no.slice(pre.length)) || 0); });
  return pre + String(mx + 1).padStart(4, '0');
}

/* ---------- ยอดค้าง ---------- */
function paidOf(i, asOf) {
  let s = 0;
  liveReceipts().forEach(r => { if (!asOf || r.date <= asOf) r.lines.forEach(l => { if (l.invId === i.id) s += l.amount; }); });
  return num(s);
}
/* ใบลดหนี้ (type cn) / ใบเพิ่มหนี้ (type dn) อ้างอิงใบส่งของ: base, vat, total เก็บเป็นบวกเสมอ */
const notesOf = id => db.notes.filter(n => !n.void && n.invId === id);
const sign = n => n.type === 'cn' ? -1 : 1;
const adjOf = (i, asOf) => num(notesOf(i.id).reduce((s, n) => s + (!asOf || n.date <= asOf ? sign(n) * n.total : 0), 0));
const outOf = (i, asOf) => num(i.total - paidOf(i, asOf) + adjOf(i, asOf));
function billingStatus(b) {
  const o = b.invIds.reduce((s, id) => s + (inv(id) ? outOf(inv(id)) : 0), 0);
  if (b.void) return 'x'; if (o <= 0.004) return 'paid';
  return b.invIds.some(id => inv(id) && paidOf(inv(id)) > 0) ? 'part' : 'open';
}
function invStatus(i) {
  if (i.void) return 'x'; const o = outOf(i); if (o <= 0.004) return 'paid';
  return paidOf(i) > 0 ? 'part' : 'open';
}
const ST = { open: ['ค้างชำระ', 'o'], part: ['ชำระบางส่วน', 'o'], paid: ['ชำระครบ', 'g'], x: ['ยกเลิก', 'x'] };
const tag = s => '<span class="tag ' + ST[s][1] + '">' + ST[s][0] + '</span>';

/* ---------- บันทึกบัญชีอัตโนมัติ ---------- */
function unpost(src, id) { db.journals = db.journals.filter(j => !(j.src === src && j.srcId === id)); }
function post(src, id, date, ref, desc, lines) {
  lines = lines.filter(l => num(l.dr) || num(l.cr));
  db.journals.push({ id: uid(), src, srcId: id, date, ref, desc, lines });
}
function postInvoice(i) {
  unpost('inv', i.id); if (i.void) return;
  const c = cust(i.custId), neg = i.total < 0, A = Math.abs;
  /* ยอดติดลบ = ใบลดหนี้: กลับด้านรายการบัญชี */
  const L = neg ? [{ acc: '1131', dr: 0, cr: A(i.total) }, { acc: i.revAcc, dr: A(i.base), cr: 0 }] : [{ acc: '1131', dr: i.total, cr: 0 }, { acc: i.revAcc, dr: 0, cr: i.base }];
  if (i.vat) L.push(neg ? { acc: '2135', dr: A(i.vat), cr: 0 } : { acc: '2135', dr: 0, cr: i.vat });
  post('inv', i.id, i.date, i.no, 'ขายเชื่อ ' + c.name + (i.desc ? ' - ' + i.desc : ''), L);
}
function postNote(n) {
  unpost('cdn', n.id); if (n.void) return;
  const i = inv(n.invId), cn = n.type === 'cn', side = (acc, amt, debit) => ({ acc, dr: debit ? amt : 0, cr: debit ? 0 : amt });
  post('cdn', n.id, n.date, n.no, (cn ? 'ลดหนี้ ' : 'เพิ่มหนี้ ') + cust(n.custId).name + ' อ้างอิง ' + i.no + ' - ' + n.reason,
    [side('1131', n.total, !cn), side(i.revAcc, n.base, cn), side('2135', n.vat, cn)]);
}
function postReceipt(r) {
  unpost('rc', r.id); if (r.void) return;
  const c = cust(r.custId), gross = num(r.lines.reduce((s, l) => s + l.amount, 0));
  const dacc = r.method === 'cash' ? '1101' : r.method === 'cheque' ? '1103' : (r.account || '1102');
  post('rc', r.id, r.date, r.no, 'รับชำระหนี้ ' + c.name + ' (' + METHOD[r.method] + ')', [
    { acc: dacc, dr: r.net, cr: 0 }, { acc: '1155', dr: r.wht, cr: 0 }, { acc: '4901', dr: r.disc || 0, cr: 0 }, { acc: '4902', dr: (r.diff || 0) < 0 ? -r.diff : 0, cr: (r.diff || 0) > 0 ? r.diff : 0 }, { acc: '1131', dr: 0, cr: gross }
  ]);
}
function postDeposit(r) {
  unpost('dep', r.id); if (!r.depDate) return;
  post('dep', r.id, r.depDate, r.no, 'นำฝากเช็ค ' + (r.chqNo || '') + ' ' + cust(r.custId).name, [
    { acc: r.account || '1102', dr: r.net, cr: 0 }, { acc: '1103', dr: 0, cr: r.net }]);
}

/* ---------- UI พื้นฐาน ---------- */
const PAGES = [
  ['dash', 'ภาพรวม'], ['cust', 'ลูกค้า'], ['inv', 'ใบส่งของ / ขายเชื่อ'], ['ntc', 'ใบแจ้งหนี้'], ['tax', 'ใบกำกับภาษี'], ['cdn', 'ใบลดหนี้ / เพิ่มหนี้'], ['bil', 'ใบวางบิล'], ['att', 'เอกสารประกอบใบวางบิล'], ['rc', 'รับชำระ / ใบเสร็จ'],
  ['-', 'รายงาน'], ['rep', 'รายงานวางบิลและเก็บเงิน'], ['aging', 'รายงานอายุลูกหนี้'],
  ['-', 'บัญชี'], ['jr', 'สมุดรายวัน'], ['coa', 'ผังบัญชี'],
  ['-', 'เครื่องมือ'], ['calc', 'เครื่องคิดเลข'],
  ['-', 'ระบบ'], ['set', 'ตั้งค่า / สำรองข้อมูล']
];
let page = 'dash';
function go(p) { page = p; render(); }
function render() {
  $('#nav').innerHTML = '<h1>Accounts receivable</h1>' + PAGES.map(p => p[0] === '-' ? '<div class="sep">' + p[1] + '</div>' :
    '<a class="' + (p[0] === page ? 'on' : '') + '" onclick="go(\'' + p[0] + '\')">' + p[1] + '</a>').join('');
  /* เครื่องคิดเลขอยู่ใน iframe ที่ไม่ถูกสร้างใหม่ เพื่อให้ค่าที่กรอกไว้ไม่หายเมื่อสลับเมนู */
  const calc = page === 'calc', fr = $('#calcFrame');
  if (calc && !fr.getAttribute('src')) fr.src = 'calc.html';
  fr.hidden = !calc; $('#main').hidden = calc;
  if (!calc) { $('#main').innerHTML = V[page](); dtInit($('#main')); }
}
function modal(html, wide) { const m = $('#modal'); m.innerHTML = '<div class="box' + (wide ? ' wide' : '') + '">' + html + '</div>'; m.classList.add('on'); dtInit(m); }
function closeModal() { $('#modal').classList.remove('on'); $('#modal').innerHTML = ''; }
function formData(id) {
  const form = document.getElementById(id), o = Object.fromEntries(new FormData(form).entries());
  form.querySelectorAll('[data-dt]').forEach(el => { if (el.name) o[el.name] = parseDisp(el.value) || ''; });
  return o;
}
/* วันที่แสดงเป็น dd/mm/yyyy (ปี พ.ศ. เหมือนในเอกสาร · พิมพ์ปี ค.ศ. ก็ได้) — เก็บภายในเป็น yyyy-mm-dd */
const dispDate = s => s ? thDate(s) : '';
function parseDisp(s) {
  s = String(s || '').trim(); if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/); if (!m) return null;
  let d = +m[1], mo = +m[2], y = +m[3]; if (m[3].length === 2) y += 2000; if (y > 2400) y -= 543;
  const dt = new Date(y, mo - 1, d); if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
  return y + '-' + p2(mo) + '-' + p2(d);
}
function dtInit(root) { root.querySelectorAll('[data-dt]').forEach(el => { if (/^\d{4}-\d{2}-\d{2}$/.test(el.value)) el.value = dispDate(el.value); }); }
document.addEventListener('input', e => {
  const el = e.target; if (!el.dataset || !el.dataset.dt || e.inputType === 'deleteContentBackward') return;
  const d = el.value.replace(/\D/g, '').slice(0, 8); el.value = d.length > 4 ? d.slice(0, 2) + '/' + d.slice(2, 4) + '/' + d.slice(4) : d.length > 2 ? d.slice(0, 2) + '/' + d.slice(2) : d;
});
document.addEventListener('change', e => {
  const el = e.target; if (!el.dataset || !el.dataset.dt) return;
  const iso = parseDisp(el.value); el.style.borderColor = ''; el.setCustomValidity(''); if (!el.value) return;
  if (iso) el.value = dispDate(iso); else { el.style.borderColor = 'var(--red)'; el.setCustomValidity('รูปแบบวันที่ไม่ถูกต้อง (วว/ดด/ปปปป)'); el.reportValidity && el.reportValidity(); }
}, true);
/* ย้ายแถวหัวตารางเข้า <thead> ให้เบราว์เซอร์พิมพ์ซ้ำทุกหน้า · ตารางที่มี data-cont จะมีแถวระบุเอกสารเพิ่มด้านบน */
function repeatHeads(root) {
  root.querySelectorAll('table').forEach(t => {
    const h = t.rows[0]; if (!h || !h.querySelector('th')) return;
    const head = t.createTHead(); head.appendChild(h);
    if (!t.dataset.cont) return;
    const c = document.createElement('th'); c.colSpan = h.cells.length; c.textContent = t.dataset.cont; c.style.textAlign = 'left';
    head.insertRow(0).appendChild(c);
  });
}
function printHTML(html, landscape) {
  let st = document.getElementById('pgstyle'); if (!st) { st = document.createElement('style'); st.id = 'pgstyle'; document.head.appendChild(st); }
  st.textContent = '@page{size:A4 ' + (landscape ? 'landscape' : 'portrait') + ';margin:10mm}';
  $('#printArea').innerHTML = '<div class="doc">' + html + '</div>'; repeatHeads($('#printArea')); window.print();
}
function download(name, text, type) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + text], { type: type || 'text/csv;charset=utf-8' }));
  a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
const csvCell = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
const custOpts = (sel) => db.customers.map(c => '<option value="' + c.id + '"' + (c.id === sel ? ' selected' : '') + '>' + esc(c.code + ' ' + c.name) + '</option>').join('');
/* จดทะเบียนภาษีมูลค่าเพิ่ม: 'yes' = เข้าระบบ (ค่าเริ่มต้น/ข้อมูลเดิม), 'no' = ยังไม่เข้าระบบ */
const vatReg = () => db.company.vatReg !== 'no';
const docHead =(title, branch) => '<div class="hd"><div><b style="font-size:16px">' + esc(db.company.name) + '</b><br>' + esc(db.company.addr) + '<br>' +
  (db.company.tax ? 'เลขประจำตัวผู้เสียภาษี ' + esc(db.company.tax) + ' ' : '') + (branch ? '(' + esc(db.company.branch || 'สำนักงานใหญ่') + ') ' : '') + (db.company.tel ? 'โทร ' + esc(db.company.tel) : '') + '</div></div><h1>' + title + '</h1>';

/* ---------- หน้าจอ ---------- */
const V = {};

V.dash = function () {
  const t = today(), ms = t.slice(0, 7);
  const act = db.invoices.filter(i => !i.void);
  const ar = act.reduce((s, i) => s + outOf(i), 0);
  const over = act.filter(i => outOf(i) > 0 && i.due < t).reduce((s, i) => s + outOf(i), 0);
  const billed = db.billings.filter(b => !b.void && b.date.startsWith(ms)).reduce((s, b) => s + b.total, 0);
  const coll = liveReceipts().filter(r => r.date.startsWith(ms)).reduce((s, r) => s + r.net, 0);
  const unbilled = act.filter(i => !i.billingId && outOf(i) > 0).reduce((s, i) => s + outOf(i), 0);
  const dueSoon = db.billings.filter(b => !b.void && billingStatus(b) !== 'paid').sort((a, b) => (a.dueDate || '').localeCompare(b.dueDate || '')).slice(0, 8);
  return '<h2>ภาพรวม</h2><div class="cards">' +
    '<div class="card"><div class="t">ลูกหนี้คงค้างทั้งหมด</div><div class="v">' + fmt(ar) + '</div></div>' +
    '<div class="card bad"><div class="t">เกินกำหนดชำระ</div><div class="v">' + fmt(over) + '</div></div>' +
    '<div class="card"><div class="t">ยังไม่วางบิล</div><div class="v">' + fmt(unbilled) + '</div></div>' +
    '<div class="card"><div class="t">วางบิลเดือนนี้</div><div class="v">' + fmt(billed) + '</div></div>' +
    '<div class="card"><div class="t">เก็บเงินเดือนนี้ (สุทธิ)</div><div class="v">' + fmt(coll) + '</div></div></div>' +
    '<h3>ใบวางบิลที่รอเก็บเงิน (ตามวันนัดชำระ)</h3><table><tr><th>เลขที่</th><th>ลูกค้า</th><th>วันที่วางบิล</th><th>นัดชำระ</th><th>ยอดวางบิล</th><th>ค้างอยู่</th></tr>' +
    (dueSoon.map(b => '<tr><td>' + esc(b.no) + '</td><td>' + esc(cust(b.custId).name) + '</td><td class="c">' + thDate(b.date) + '</td><td class="c ' + (b.dueDate < t ? 'neg' : '') + '">' + thDate(b.dueDate) +
      '</td><td class="r">' + fmt(b.total) + '</td><td class="r">' + fmt(b.invIds.reduce((s, id) => s + (inv(id) ? outOf(inv(id)) : 0), 0)) + '</td></tr>').join('') || '<tr><td colspan="6" class="c note">ไม่มีรายการ</td></tr>') + '</table>' +
    (db.customers.length ? '' : '<p class="note">เริ่มต้น: เพิ่มลูกค้า → บันทึกใบส่งของ → ออกใบวางบิล → บันทึกรับชำระ/ออกใบเสร็จ  หรือไปที่ "ตั้งค่า" เพื่อโหลดข้อมูลตัวอย่าง</p>');
};

/* ลูกค้า */
/* ข้อมูลลูกค้าตามเงื่อนไขในไฟล์ "ข้อมูลลูกค้า": ประเภท VAT, Vat Free, ส่วนลดเงินสด, ส่วนลดการค้า, เงื่อนไขการวางบิล */
const CX_DEF = { vatType: 'N', vfPct: 0, vfNote: '', cash: false, t1: false, t2: false, t3: false, t35: false, t4: false, sched: '', cond: '', docs: '', place: '' };
const cx = c => Object.assign({}, CX_DEF, c);
function custRules(c) {
  c = cx(c); const t = [];
  if (c.t1) t.push('1% (ยอดตั้งแต่ 1 ล้าน)'); if (c.t2) t.push('2% (ยอดตั้งแต่ 3 ล้าน)'); if (c.t3) t.push('3%'); if (c.t35) t.push('3.5%'); if (c.t4) t.push('4%');
  return '<div class="note" style="background:#f3f6fa;border:1px solid var(--bd);border-radius:6px;padding:6px 10px;margin-top:8px;line-height:1.6">' +
    '<b>เงื่อนไขลูกค้า</b> · ประเภท VAT: <b>' + esc(c.vatType) + '</b>' + (c.vfPct > 0 ? ' · Vat Free ' + (c.vfPct * 100) + '%' + (c.vfNote ? ' (' + esc(c.vfNote) + ')' : '') : '') +
    ' · ส่วนลดเงินสด: <b>' + (c.cash ? '5% (จ่ายภายในกำหนด)' : 'ไม่มี') + '</b> · ส่วนลดการค้า: <b>' + (t.join(' / ') || 'ไม่มี') + '</b>' +
    (c.sched ? '<br>กำหนดรับวางบิล: ' + esc(c.sched) : '') + (c.cond ? ' · เงื่อนไข: ' + esc(c.cond) : '') + (c.docs ? '<br>เอกสารที่ใช้วางบิล: ' + esc(c.docs) : '') + (c.place ? '<br>สถานที่วางบิล: ' + esc(c.place) : '') + '</div>';
}
V.cust = function () {
  return '<h2>ลูกค้า</h2><div class="bar"><button onclick="custForm()">+ เพิ่มลูกค้า</button><label class="btn sec" style="border:1px solid var(--pri);color:var(--pri);background:#fff">นำเข้า Excel/CSV<input type="file" accept=".xlsx,.xlsm,.csv,.txt,.tsv" hidden onchange="custImportFile(this)"></label><button class="sec" onclick="custTemplate()">ดาวน์โหลดแม่แบบ</button></div><table><tr><th>รหัส</th><th>ชื่อลูกค้า</th><th>VAT</th><th>ส่วนลด</th><th>กำหนดรับวางบิล</th><th>เครดิต (วัน)</th><th>ลูกหนี้คงค้าง</th><th></th></tr>' +
    db.customers.map(k => {
      const c = cx(k), o = db.invoices.filter(i => i.custId === c.id && !i.void).reduce((s, i) => s + outOf(i), 0);
      const d = [c.cash ? 'เงินสด 5%' : '', c.t1 ? 'การค้า 1%' : '', c.t2 ? '2%' : '', c.t3 ? '3%' : '', c.t35 ? '3.5%' : '', c.t4 ? '4%' : ''].filter(Boolean).join(', ');
      return '<tr><td>' + esc(c.code) + '</td><td>' + esc(c.name) + '<br><span class="note">' + esc(c.addr) + '</span></td><td class="c">' + esc(c.vatType) + (c.vfPct > 0 ? '<br><span class="note">Vat Free</span>' : '') + '</td><td class="note">' + esc(d) + '</td><td class="note">' + esc(c.sched) + '</td><td class="c">' + c.credit + '</td><td class="r">' + fmt(o) +
        '</td><td class="c"><button class="sm sec" onclick="custForm(\'' + c.id + '\')">แก้ไข</button> <button class="sm red" onclick="custDel(\'' + c.id + '\')">ลบ</button></td></tr>';
    }).join('') + '</table>';
};
function custForm(id) {
  const c = cx(db.customers.find(x => x.id === id) || { code: '', name: '', addr: '', tax: '', tel: '', credit: 30 });
  const ck = (n, l) => '<label style="flex-direction:row;align-items:center;gap:6px"><input type="checkbox" name="' + n + '" ' + (c[n] ? 'checked' : '') + '> ' + l + '</label>';
  modal('<h2>' + (id ? 'แก้ไข' : 'เพิ่ม') + 'ลูกค้า</h2><form id="f" onsubmit="return custSave(event,\'' + (id || '') + '\')"><div class="frm">' +
    '<label>รหัสลูกค้า<input name="code" required value="' + esc(c.code) + '"></label><label>เครดิต (วัน)<input type="number" name="credit" value="' + c.credit + '"></label>' +
    '<label class="full">ชื่อลูกค้า<input name="name" required value="' + esc(c.name) + '"></label><label class="full">ที่อยู่<textarea name="addr" rows="2">' + esc(c.addr) + '</textarea></label>' +
    '<label>เลขประจำตัวผู้เสียภาษี<input name="tax" value="' + esc(c.tax) + '"></label><label>สำนักงานใหญ่ / สาขา<input name="branch" placeholder="สำนักงานใหญ่ หรือ สาขา 00001" value="' + esc(c.branch || '') + '"></label><label>โทร<input name="tel" value="' + esc(c.tel) + '"></label>' +
    '<label>ประเภท VAT<select name="vatType">' + [['N', 'N - ไม่มี VAT'], ['V', 'V - มี VAT 7% / หัก ณ ที่จ่าย 3%'], ['N+V', 'N+V - ทั้งสองแบบ (ระบุยอดที่ขอ VAT ตอนวางบิล)']].map(o => '<option value="' + o[0] + '"' + (c.vatType === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select></label>' +
    '<label>% Vat Free (เช่น 4 = 4%, 0 = ไม่มี)<input type="number" step="0.01" name="vfPct" value="' + (c.vfPct * 100) + '"></label><label class="full">หมายเหตุ % Vat Free<input name="vfNote" value="' + esc(c.vfNote) + '"></label>' +
    '<label class="full"><b>ส่วนลด</b></label>' + ck('cash', 'ส่วนลดเงินสด 5% (จ่ายภายในกำหนด)') + ck('t1', 'ส่วนลดการค้า 1% (เมื่อยอดวางบิลตั้งแต่ 1 ล้าน)') + ck('t2', 'ส่วนลดการค้า 2% (เมื่อยอดตั้งแต่ 3 ล้าน)') + ck('t3', 'ส่วนลดการค้า 3%') + ck('t35', 'ส่วนลดการค้า 3.5%') + ck('t4', 'ส่วนลดการค้า 4%') +
    '<label class="full"><b>เงื่อนไขการวางบิล</b></label><label>กำหนดรับวางบิล<input name="sched" value="' + esc(c.sched) + '" placeholder="เช่น ทุกวันที่ 1-5 ของเดือนถัดไป"></label><label>เงื่อนไขการรับวางบิล<input name="cond" value="' + esc(c.cond) + '"></label>' +
    '<label>เอกสารที่ใช้วางบิล<input name="docs" value="' + esc(c.docs) + '" placeholder="ใบวางบิล+ใบส่งของต้นฉบับ"></label><label>สถานที่วางบิล<input name="place" value="' + esc(c.place) + '"></label></div>' +
    '<p class="note">ถ้าติ๊กส่วนลดการค้าหลายอัตรา ระบบเลือกอัตราตามยอดวางบิล: 2% เมื่อ ≥ 3 ล้าน, 1% เมื่อ ≥ 1 ล้าน (เฉพาะรายที่ไม่มีอัตรา 2/3/3.5/4%) ส่วน 3%, 3.5%, 4% ใช้ทุกยอด</p>' +
    '<div class="bar" style="margin-top:14px"><button>บันทึก</button><button type="button" class="sec" onclick="closeModal()">ยกเลิก</button></div></form>', true);
}
function custSave(e, id) {
  e.preventDefault(); const f = formData('f'); f.credit = parseInt(f.credit) || 0; f.vfPct = num(f.vfPct) / 100;
  ['cash', 't1', 't2', 't3', 't35', 't4'].forEach(k => { f[k] = !!f[k]; });
  if (db.customers.some(c => c.code === f.code && c.id !== id)) { alert('รหัสลูกค้านี้มีอยู่แล้ว'); return false; }
  if (id) Object.assign(db.customers.find(c => c.id === id), f); else db.customers.push(Object.assign({ id: uid() }, f));
  save(); closeModal(); render(); return false;
}
function custDel(id) {
  if (db.invoices.some(i => i.custId === id)) { alert('ลูกค้ารายนี้มีเอกสารแล้ว ลบไม่ได้'); return; }
  if (confirm('ลบลูกค้า?')) { db.customers = db.customers.filter(c => c.id !== id); save(); render(); }
}

/* ใบส่งของ */
let invFilter = 'all';
V.inv = function () {
  const rows = db.invoices.filter(i => invFilter === 'all' || (invFilter === 'unbilled' ? (!i.billingId && !i.void && outOf(i) > 0) : invStatus(i) === invFilter))
    .sort((a, b) => b.date.localeCompare(a.date) || b.no.localeCompare(a.no));
  return '<h2>ใบส่งของ / ขายเชื่อ</h2><div class="bar"><button onclick="invForm()">+ บันทึกใบส่งของ</button><label class="btn sec" style="border:1px solid var(--pri);color:var(--pri);background:#fff">นำเข้า Excel/CSV<input type="file" accept=".xlsx,.xlsm,.csv,.txt,.tsv" hidden onchange="importFile(this)"></label><button class="sec" onclick="impTemplate()">ดาวน์โหลดแม่แบบ</button><select onchange="invFilter=this.value;render()">' +
    [['all', 'ทั้งหมด'], ['unbilled', 'ยังไม่วางบิล'], ['open', 'ค้างชำระ'], ['part', 'ชำระบางส่วน'], ['paid', 'ชำระครบ'], ['x', 'ยกเลิก']].map(o => '<option value="' + o[0] + '"' + (o[0] === invFilter ? ' selected' : '') + '>' + o[1] + '</option>').join('') +
    '</select></div><table><tr><th>เลขที่</th><th>วันที่</th><th>ลูกค้า</th><th>รายการ</th><th>มูลค่า</th><th>VAT</th><th>รวม</th><th>ครบกำหนด</th><th>ค้างชำระ</th><th>ใบกำกับภาษี</th><th>วางบิล</th><th>สถานะ</th><th></th></tr>' +
    rows.map(i => '<tr><td>' + esc(i.no) + '</td><td class="c">' + thDate(i.date) + '</td><td>' + esc(cust(i.custId).name) + '<br><span class="note">' + esc(cust(i.custId).branch || 'สำนักงานใหญ่') + '</span></td><td>' + esc(i.desc) + '</td><td class="r">' + fmt(i.base) + '</td><td class="r">' + fmt(i.vat) +
      '</td><td class="r">' + fmt(i.total) + '</td><td class="c">' + thDate(i.due) + '</td><td class="r">' + fmt(i.void ? 0 : outOf(i)) + '</td><td class="c">' + esc(i.taxId ? taxNo(i.taxId) : '-') + '</td><td class="c">' + esc(i.billingId ? (db.billings.find(b => b.id === i.billingId) || {}).no : '-') +
      '</td><td class="c">' + tag(invStatus(i)) + '</td><td class="c">' + '<button class="sm" onclick="invPrint(\'' + i.id + '\')">พิมพ์</button> ' + (i.void ? '' : '<button class="sm sec" onclick="invForm(\'' + i.id + '\')">แก้ไข</button> <button class="sm red" onclick="invVoid(\'' + i.id + '\')">ยกเลิก</button>') + '</td></tr>').join('') + '</table>';
};
function invPrint(id) {
  const i = inv(id), c = cust(i.custId), refs = i.ref ? '<br>เลขที่อ้างอิง: ' + esc(i.ref) : '';
  const page = copy => docHead('ใบส่งของ', true) + '<div style="text-align:center;margin-top:-4px">' + copy + '</div>' + (i.void ? '<h1 style="color:red">** ยกเลิก **</h1>' : '') +
    '<div class="hd" style="margin-top:8px"><div><b>ลูกค้า:</b> ' + esc(c.name) + '<br>' + esc(c.addr) + '<br>' + (c.tax ? 'เลขประจำตัวผู้เสียภาษี ' + esc(c.tax) + ' ' : '') + '(' + esc(c.branch || 'สำนักงานใหญ่') + ')</div>' +
    '<div style="text-align:right;white-space:nowrap"><b>เลขที่</b> ' + esc(i.no) + '<br><b>วันที่</b> ' + thDate(i.date) + '<br><b>ครบกำหนด</b> ' + thDate(i.due) + '</div></div>' +
    '<table style="margin-top:8px"><tr><th style="width:50px">ลำดับ</th><th>รายการ</th><th>จำนวนเงิน</th></tr><tr><td class="c">1</td><td>' + esc(i.desc || 'ขายสินค้า/บริการ') + refs + '</td><td class="r">' + fmt(i.base) + '</td></tr>' +
    '<tr><td colspan="2" class="r">ภาษีมูลค่าเพิ่ม ' + (i.vat ? '7%' : '0%') + '</td><td class="r">' + fmt(i.vat) + '</td></tr><tr class="tot"><td colspan="2" class="r">รวมทั้งสิ้น</td><td class="r">' + fmt(i.total) + '</td></tr></table>' +
    '<p>(' + bahtText(i.total) + ')</p><div class="sign"><div>ผู้รับสินค้า / วันที่</div><div>ผู้ส่งสินค้า / วันที่</div></div>';
  printHTML(page('ต้นฉบับ') + '<div style="page-break-after:always"></div>' + page('สำเนา'));
}
/* ใบแจ้งหนี้: ขอให้ลูกค้าชำระ — ดึงใบส่งของที่ค้างชำระมาออก (เอกสารแจ้งยอดเท่านั้น ไม่ลงบัญชี เพราะลงบัญชีตอนบันทึกใบส่งของแล้ว) */
V.ntc = function () {
  return '<h2>ใบแจ้งหนี้</h2><div class="bar"><button onclick="ntcForm()">+ ออกใบแจ้งหนี้ (ดึงใบส่งของที่ค้างชำระ)</button></div><table><tr><th>เลขที่</th><th>วันที่</th><th>ลูกค้า</th><th>จำนวนใบส่งของ</th><th>ยอดแจ้งหนี้</th><th>ครบกำหนดชำระ</th><th>สถานะ</th><th></th></tr>' +
    db.notices.slice().sort((a, b) => b.date.localeCompare(a.date) || b.no.localeCompare(a.no)).map(n => '<tr' + (n.void ? ' style="color:#999;text-decoration:line-through"' : '') + '><td>' + esc(n.no) + '</td><td class="c">' + thDate(n.date) + '</td><td>' + esc(cust(n.custId).name) + '<br><span class="note">' + esc(cust(n.custId).branch || 'สำนักงานใหญ่') + '</span></td><td class="c">' + n.invIds.length + '</td><td class="r">' + fmt(n.total) + '</td><td class="c">' + thDate(n.due) + '</td><td class="c">' + (n.void ? '<span class="tag x">ยกเลิก</span>' : '<span class="tag g">ออกแล้ว</span>') +
      '</td><td class="c"><button class="sm" onclick="ntcPrint(\'' + n.id + '\')">พิมพ์</button>' + (n.void ? '' : ' <button class="sm red" onclick="ntcVoid(\'' + n.id + '\')">ยกเลิก</button>') + '</td></tr>').join('') + '</table>' +
    '<p class="note">ใบแจ้งหนี้เป็นเอกสารแจ้งยอดค้างชำระถึงลูกค้า ไม่มีรายการบัญชี (บันทึกบัญชีตอนบันทึกใบส่งของแล้ว) · ยอดในใบคือยอดค้างชำระ ณ วันที่ออก</p>';
};
function ntcForm(custId) {
  if (!db.customers.length) { alert('กรุณาเพิ่มลูกค้าก่อน'); return; }
  custId = custId || db.customers[0].id; const c = cust(custId), d = today();
  const list = db.invoices.filter(i => i.custId === custId && !i.void && outOf(i) > 0.004).sort((a, b) => a.date.localeCompare(b.date));
  modal('<h2>ออกใบแจ้งหนี้</h2><form id="f" onsubmit="return ntcSave(event)"><div class="frm">' +
    '<label class="full">ลูกค้า<select name="custId" onchange="ntcForm(this.value)">' + custOpts(custId) + '</select><span class="note">' + esc(c.branch || 'สำนักงานใหญ่') + '</span></label>' +
    '<label>เลขที่ใบแจ้งหนี้<input name="no" required value="' + nextNo('ntc', d) + '"></label><label>วันที่<input type="text" data-dt="1" inputmode="numeric" maxlength="10" placeholder="วว/ดด/ปปปป" name="date" value="' + d + '"></label>' +
    '<label>กำหนดชำระ<input type="text" data-dt="1" inputmode="numeric" maxlength="10" placeholder="วว/ดด/ปปปป" name="due" value="' + addDays(d, c.credit) + '"></label><label>หมายเหตุ<input name="note"></label></div>' +
    '<h3>เลือกใบส่งของที่ค้างชำระ</h3>' + (list.length ? '<table><tr><th></th><th>เลขที่</th><th>วันที่</th><th>ครบกำหนด</th><th>ยอดรวม</th><th>ค้างชำระ</th></tr>' +
      list.map(i => '<tr><td class="c"><input type="checkbox" name="iv" value="' + i.id + '" checked data-amt="' + outOf(i) + '" onchange="ntcTot()"></td><td>' + esc(i.no) + '</td><td class="c">' + thDate(i.date) + '</td><td class="c">' + thDate(i.due) + '</td><td class="r">' + fmt(i.total) + '</td><td class="r">' + fmt(outOf(i)) + '</td></tr>').join('') +
      '<tr class="tot"><td colspan="5" class="r">รวมยอดแจ้งหนี้</td><td class="r" id="ntcTot"></td></tr></table>' : '<p class="note">ลูกค้ารายนี้ไม่มีใบส่งของค้างชำระ</p>') +
    '<div class="bar" style="margin-top:14px"><button>บันทึกและออกใบแจ้งหนี้</button><button type="button" class="sec" onclick="closeModal()">ยกเลิก</button></div></form>', true);
  ntcTot();
}
function ntcTot() { const e = $('#ntcTot'); if (e) e.textContent = fmt(num([...document.querySelectorAll('[name=iv]:checked')].reduce((s, c) => s + +c.dataset.amt, 0))); }
function ntcSave(e) {
  e.preventDefault(); const f = formData('f'), ids = [...document.querySelectorAll('[name=iv]:checked')].map(c => c.value);
  if (!ids.length) { alert('กรุณาเลือกใบส่งของอย่างน้อย 1 ใบ'); return false; }
  if (!f.date || !f.due) { alert('กรุณาระบุวันที่ให้ถูกต้อง (วว/ดด/ปปปป)'); return false; }
  if (db.notices.some(n => n.no === f.no)) { alert('เลขที่ซ้ำ'); return false; }
  const items = ids.map(id => ({ id, amount: outOf(inv(id)) })), n = { id: uid(), no: f.no, date: f.date, due: f.due, custId: f.custId, invIds: ids, items, total: num(items.reduce((s, x) => s + x.amount, 0)), note: f.note || '', void: false };
  db.notices.push(n); save(); closeModal(); render(); ntcPrint(n.id); return false;
}
function ntcVoid(id) { const n = db.notices.find(x => x.id === id); if (!confirm('ยกเลิกใบแจ้งหนี้ ' + n.no + ' ?')) return; n.void = true; save(); render(); }
function ntcPrint(id) {
  const n = db.notices.find(x => x.id === id), c = cust(n.custId);
  const rows = n.items.map((x, k) => { const i = inv(x.id) || {}; return '<tr><td class="c">' + (k + 1) + '</td><td>' + esc(i.no) + (i.desc ? '<br><span class="note">' + esc(i.desc) + '</span>' : '') + '</td><td class="c">' + thDate(i.date) + '</td><td class="c">' + thDate(i.due) + '</td><td class="r">' + fmt(x.amount) + '</td></tr>'; });
  const page = copy => docHead('ใบแจ้งหนี้', true) + '<div style="text-align:center;margin-top:-4px">' + copy + '</div>' + (n.void ? '<h1 style="color:red">** ยกเลิก **</h1>' : '') +
    '<div class="hd" style="margin-top:8px"><div><b>ลูกค้า:</b> ' + esc(c.name) + '<br>' + esc(c.addr) + '<br>' + (c.tax ? 'เลขประจำตัวผู้เสียภาษี ' + esc(c.tax) + ' ' : '') + '(' + esc(c.branch || 'สำนักงานใหญ่') + ')</div>' +
    '<div style="text-align:right;white-space:nowrap"><b>เลขที่</b> ' + esc(n.no) + '<br><b>วันที่</b> ' + thDate(n.date) + '<br><b>กำหนดชำระ</b> ' + thDate(n.due) + '</div></div>' +
    '<table style="margin-top:8px" data-cont="' + esc('ใบแจ้งหนี้ เลขที่ ' + n.no + ' · ' + c.name) + '"><tr><th style="width:50px">ลำดับ</th><th>เลขที่ใบส่งของ</th><th>วันที่</th><th>ครบกำหนด</th><th>ยอดค้างชำระ</th></tr>' + rows.join('') +
    '<tr class="tot"><td colspan="4" class="r">รวมยอดแจ้งหนี้</td><td class="r">' + fmt(n.total) + '</td></tr></table>' +
    '<p>(' + bahtText(n.total) + ')</p>' + (n.note ? '<p>หมายเหตุ: ' + esc(n.note) + '</p>' : '') + '<p>กรุณาชำระเงินภายในวันที่ <b>' + thDate(n.due) + '</b></p><div class="sign"><div>ผู้รับเอกสาร / วันที่</div><div>ผู้ออกเอกสาร / วันที่</div></div>';
  printHTML(page('ต้นฉบับ') + '<div style="page-break-after:always"></div>' + page('สำเนา'));
}
function invForm(id) {
  if (!db.customers.length) { alert('กรุณาเพิ่มลูกค้าก่อน'); return; }
  const o = inv(id);
  if (o && notesOf(o.id).length) { alert('ใบส่งของนี้มีใบลดหนี้/เพิ่มหนี้อ้างอิงอยู่ แก้ไขไม่ได้ (ยกเลิกใบลดหนี้/เพิ่มหนี้ก่อน)'); return; }
  if (o && (o.billingId || o.taxId || paidOf(o) > 0)) { alert('ใบส่งของนี้ถูกออกใบกำกับภาษี วางบิล หรือรับชำระแล้ว แก้ไขไม่ได้ (ยกเลิกใบกำกับภาษี/ใบวางบิล/ใบเสร็จก่อน)'); return; }
  const i = o || { no: nextNo('inv', today()), date: today(), custId: db.customers[0].id, desc: '', base: '', vatRate: vatReg() ? 7 : 0, revAcc: '4101', creditDays: db.customers[0].credit };
  modal('<h2>' + (id ? 'แก้ไข' : 'บันทึก') + 'ใบส่งของ (ขายเชื่อ)</h2><form id="f" onsubmit="return invSave(event,\'' + (id || '') + '\')"><div class="frm">' +
    '<label>เลขที่<input name="no" required value="' + esc(i.no) + '"></label><label>วันที่<input type="text" data-dt="1" inputmode="numeric" maxlength="10" placeholder="วว/ดด/ปปปป" name="date" required value="' + i.date + '"></label>' +
    '<label class="full">ลูกค้า<select name="custId" onchange="invCredit(this)">' + custOpts(i.custId) + '</select><span class="note" id="invBr">' + esc(cust(i.custId).branch || 'สำนักงานใหญ่') + '</span></label>' +
    '<label class="full">รายการ / หมายเหตุ<input name="desc" value="' + esc(i.desc) + '"></label>' +
    '<label>มูลค่าก่อน VAT<input type="number" step="0.01" name="base" required value="' + i.base + '" oninput="invCalc()"></label>' +
    '<label>VAT<select name="vatRate" onchange="invCalc()"><option value="7"' + (i.vatRate == 7 ? ' selected' : '') + '>7%</option><option value="0"' + (i.vatRate == 0 ? ' selected' : '') + '>ไม่มี VAT</option></select></label>' +
    '<label>เครดิต (วัน)<input type="number" name="creditDays" value="' + i.creditDays + '"></label>' +
    '<label>บัญชีรายได้<select name="revAcc">' + db.accounts.filter(a => a.type === 'R').map(a => '<option value="' + a.code + '"' + (a.code === i.revAcc ? ' selected' : '') + '>' + a.code + ' ' + esc(a.name) + '</option>').join('') + '</select></label>' +
    '<label class="full">รวมทั้งสิ้น<input id="invTot" readonly style="font-weight:700"></label></div>' +
    '<div class="bar" style="margin-top:14px"><button>บันทึก</button><button type="button" class="sec" onclick="closeModal()">ยกเลิก</button></div></form>');
  invCalc();
}
function invCredit(sel) { document.querySelector('[name=creditDays]').value = cust(sel.value).credit; $('#invBr').textContent = cust(sel.value).branch || 'สำนักงานใหญ่'; }
function invCalc() { const f = formData('f'), b = num(f.base); $('#invTot').value = fmt(b + num(b * f.vatRate / 100)); }
function invSave(e, id) {
  e.preventDefault(); const f = formData('f'), base = num(f.base), vat = num(base * f.vatRate / 100);
  if (base <= 0) { alert('มูลค่าต้องมากกว่า 0'); return false; }
  if (db.invoices.some(x => x.no === f.no && x.id !== id)) { alert('เลขที่ซ้ำ'); return false; }
  const rec = { no: f.no, date: f.date, custId: f.custId, desc: f.desc, base, vatRate: +f.vatRate, vat, total: num(base + vat), creditDays: parseInt(f.creditDays) || 0, due: addDays(f.date, parseInt(f.creditDays) || 0), revAcc: f.revAcc };
  let r; if (id) { r = inv(id); Object.assign(r, rec); } else { r = Object.assign({ id: uid(), billingId: null, void: false }, rec); db.invoices.push(r); }
  postInvoice(r); save(); closeModal(); render(); return false;
}
function invVoid(id) {
  const i = inv(id);
  if (notesOf(id).length) { alert('ใบส่งของนี้มีใบลดหนี้/เพิ่มหนี้อ้างอิงอยู่ กรุณายกเลิกใบลดหนี้/เพิ่มหนี้ก่อน'); return; }
  if (i.billingId || i.taxId || paidOf(i) > 0) { alert('ใบส่งของนี้ถูกออกใบกำกับภาษี วางบิล หรือรับชำระแล้ว กรุณายกเลิกใบกำกับภาษี/ใบวางบิล/ใบเสร็จก่อน'); return; }
  if (confirm('ยกเลิกใบส่งของ ' + i.no + ' ?  (รายการบัญชีจะถูกลบ)')) { i.void = true; postInvoice(i); save(); render(); }
}

/* ใบลดหนี้ / ใบเพิ่มหนี้ */
const NOTE_NAME = { cn: 'ใบลดหนี้', dn: 'ใบเพิ่มหนี้' };
V.cdn = function () {
  return '<h2>ใบลดหนี้ / ใบเพิ่มหนี้</h2><div class="bar"><button onclick="noteForm(\'cn\')">+ ออกใบลดหนี้</button><button class="sec" onclick="noteForm(\'dn\')">+ ออกใบเพิ่มหนี้</button></div><table><tr><th>เลขที่</th><th>ประเภท</th><th>วันที่</th><th>ลูกค้า</th><th>อ้างอิง</th><th>เหตุผล</th><th>มูลค่า</th><th>VAT</th><th>รวม</th><th>สถานะ</th><th></th></tr>' +
    (db.notes.slice().sort((a, b) => b.date.localeCompare(a.date) || b.no.localeCompare(a.no)).map(n => '<tr' + (n.void ? ' style="color:#999;text-decoration:line-through"' : '') + '><td>' + esc(n.no) + '</td><td>' + NOTE_NAME[n.type] + '</td><td class="c">' + thDate(n.date) + '</td><td>' + esc(cust(n.custId).name) + '</td><td>' + esc(noteRef(n)) + '</td><td>' + esc(n.reason) + '</td><td class="r">' + fmt(n.base) + '</td><td class="r">' + fmt(n.vat) + '</td><td class="r">' + fmt(n.total) +
      '</td><td class="c">' + (n.void ? '<span class="tag x">ยกเลิก</span>' : '<span class="tag g">ออกแล้ว</span>') + '</td><td class="c"><button class="sm" onclick="notePrint(\'' + n.id + '\')">พิมพ์</button>' + (n.void ? '' : ' <button class="sm red" onclick="noteVoid(\'' + n.id + '\')">ยกเลิก</button>') + '</td></tr>').join('') || '<tr><td colspan="11" class="c note">ไม่มีรายการ</td></tr>') + '</table>';
};
function noteRef(n) { const i = inv(n.invId); return (i.taxId ? taxNo(i.taxId) + ' / ' : '') + i.no; }
const noteInvoices = (type, custId) => db.invoices.filter(i => i.custId === custId && !i.void && i.total > 0 && (type === 'dn' || outOf(i) > 0.004)).sort((a, b) => a.date.localeCompare(b.date));
function noteForm(type, custId, invId) {
  if (!db.customers.length) { alert('กรุณาเพิ่มลูกค้าก่อน'); return; }
  custId = custId || (db.customers.find(c => noteInvoices(type, c.id).length) || db.customers[0]).id;
  const list = noteInvoices(type, custId), ref = list.find(i => i.id === invId) || list[0], d = today();
  modal('<h2>ออก' + NOTE_NAME[type] + '</h2><form id="f" onsubmit="return noteSave(event,\'' + type + '\')"><div class="frm">' +
    '<label class="full">ลูกค้า<select name="custId" onchange="noteForm(\'' + type + '\',this.value)">' + custOpts(custId) + '</select></label>' +
    (ref ? '<label class="full">อ้างอิงใบส่งของ / ใบกำกับภาษี<select name="invId" onchange="noteForm(\'' + type + '\',\'' + custId + '\',this.value)">' + list.map(i => '<option value="' + i.id + '"' + (i.id === ref.id ? ' selected' : '') + '>' + esc(i.no + (i.taxId ? ' (' + taxNo(i.taxId) + ')' : '') + ' · ' + thDate(i.date) + ' · ยอด ' + fmt(i.total) + ' · ค้าง ' + fmt(outOf(i))) + '</option>').join('') + '</select></label>' +
      '<label>เลขที่<input name="no" required value="' + nextNo(type, d) + '"></label><label>วันที่<input type="text" data-dt="1" inputmode="numeric" maxlength="10" placeholder="วว/ดด/ปปปป" name="date" required value="' + d + '"></label>' +
      '<label>' + (type === 'cn' ? 'มูลค่าที่ลด' : 'มูลค่าที่เพิ่ม') + ' (ก่อน VAT)<input type="number" step="0.01" min="0.01" name="base" required oninput="noteCalc()"></label><label>VAT ' + (ref.vat ? '7%' : '(ใบอ้างอิงไม่มี VAT)') + '<input id="ntVat" readonly></label>' +
      '<label>รวมทั้งสิ้น<input id="ntTot" readonly style="font-weight:700"></label><label class="full">เหตุผล<input name="reason" required placeholder="' + (type === 'cn' ? 'เช่น คืนสินค้า สินค้าชำรุด คำนวณราคาสูงไป' : 'เช่น คำนวณราคาต่ำไป ส่งของเกินจำนวน') + '"></label></div>'
      : '</div><p class="note">ลูกค้ารายนี้ไม่มีใบส่งของที่' + (type === 'cn' ? 'ยังมียอดค้างให้ลดหนี้' : 'ใช้อ้างอิงได้') + '</p>') +
    '<div class="bar" style="margin-top:14px">' + (ref ? '<button>บันทึกและพิมพ์</button>' : '') + '<button type="button" class="sec" onclick="closeModal()">ยกเลิก</button></div></form>', true);
}
function noteAmounts(f) { const ref = inv(f.invId), base = num(f.base), vat = ref.vat ? num(base * 0.07) : 0; return { ref, base, vat, total: num(base + vat) }; }
function noteCalc() { const a = noteAmounts(formData('f')); $('#ntVat').value = fmt(a.vat); $('#ntTot').value = fmt(a.total); }
function noteSave(e, type) {
  e.preventDefault(); const f = formData('f'), a = noteAmounts(f), reason = (f.reason || '').trim();
  if (a.base <= 0) { alert('มูลค่าต้องมากกว่า 0'); return false; }
  if (!reason) { alert('กรุณาระบุเหตุผล'); return false; }
  if (!f.date || f.date < a.ref.date) { alert('วันที่ต้องไม่ก่อนวันที่ใบส่งของที่อ้างอิง'); return false; }
  if (type === 'cn' && a.total > outOf(a.ref) + 0.004) { alert('ยอดลดหนี้เกินยอดค้างชำระ ' + fmt(outOf(a.ref)) + ' (กรณีต้องคืนเงินยังไม่รองรับ)'); return false; }
  if (db.notes.some(n => n.no === f.no)) { alert('เลขที่ซ้ำ'); return false; }
  const n = { id: uid(), type, no: f.no, date: f.date, custId: f.custId, invId: a.ref.id, base: a.base, vat: a.vat, total: a.total, reason, void: false };
  db.notes.push(n); postNote(n); save(); closeModal(); render(); notePrint(n.id); return false;
}
function noteVoid(id) {
  const n = db.notes.find(x => x.id === id);
  if (n.type === 'dn' && outOf(inv(n.invId)) - n.total < -0.004) { alert('รับชำระยอดที่เพิ่มหนี้ไปแล้ว กรุณายกเลิกใบเสร็จก่อน'); return; }
  if (confirm('ยกเลิก' + NOTE_NAME[n.type] + ' ' + n.no + ' ? (รายการบัญชีจะถูกลบ)')) { n.void = true; postNote(n); save(); render(); }
}
function notePrint(id) {
  const n = db.notes.find(x => x.id === id), c = cust(n.custId), i = inv(n.invId), t = db.taxes.find(x => x.id === i.taxId);
  /* มูลค่าเดิม = ใบส่งของ + ใบลดหนี้/เพิ่มหนี้ที่ออกก่อนใบนี้ */
  const before = num(i.base + db.notes.slice(0, db.notes.indexOf(n)).filter(x => !x.void && x.invId === i.id).reduce((s, x) => s + sign(x) * x.base, 0));
  const title = NOTE_NAME[n.type] + (n.vat ? ' / ใบกำกับภาษี' : ''), R = (l, v, tot) => '<tr' + (tot ? ' class="tot"' : '') + '><td class="r">' + l + '</td><td class="r" style="width:180px">' + fmt(v) + '</td></tr>';
  const page = copy => docHead(title, true) + '<div style="text-align:center;margin-top:-4px">' + copy + '</div>' + (n.void ? '<h1 style="color:red">** ยกเลิก **</h1>' : '') +
    '<div class="hd" style="margin-top:8px"><div><b>ลูกค้า:</b> ' + esc(c.name) + '<br>' + esc(c.addr) + '<br>' + (c.tax ? 'เลขประจำตัวผู้เสียภาษี ' + esc(c.tax) + ' ' : '') + '(' + esc(c.branch || 'สำนักงานใหญ่') + ')</div><div style="text-align:right;white-space:nowrap"><b>เลขที่</b> ' + esc(n.no) + '<br><b>วันที่</b> ' + thDate(n.date) + '</div></div>' +
    '<p><b>อ้างอิง</b> ' + (t ? 'ใบกำกับภาษีเลขที่ ' + esc(t.no) + ' วันที่ ' + thDate(t.date) + ' · ' : '') + 'ใบส่งของเลขที่ ' + esc(i.no) + ' วันที่ ' + thDate(i.date) + '<br><b>เหตุผลในการ' + (n.type === 'cn' ? 'ลดหนี้' : 'เพิ่มหนี้') + ':</b> ' + esc(n.reason) + '</p>' +
    '<table>' + R('มูลค่าสินค้า/บริการตามเอกสารเดิม', before) + R('มูลค่าที่ถูกต้อง', num(before + sign(n) * n.base)) + R('ผลต่าง', n.base) + R('ภาษีมูลค่าเพิ่ม ' + (n.vat ? '7%' : '0%') + ' ของผลต่าง', n.vat) + R('รวมทั้งสิ้น', n.total, 1) + '</table>' +
    '<p>(' + bahtText(n.total) + ')</p><div class="sign"><div>ผู้รับเอกสาร / วันที่</div><div>ผู้มีอำนาจลงนาม</div></div>';
  printHTML(page('ต้นฉบับ') + '<div style="page-break-after:always"></div>' + page('สำเนา'));
}

/* ใบวางบิล */
V.bil = function () {
  return '<h2>ใบวางบิล</h2><div class="bar"><button onclick="bilForm()">+ ออกใบวางบิล</button></div><table><tr><th>เลขที่</th><th>วันที่วางบิล</th><th>ลูกค้า</th><th>จำนวน</th><th>ยอดวางบิล</th><th>นัดชำระ</th><th>ค้างอยู่</th><th>สถานะ</th><th></th></tr>' +
    db.billings.slice().sort((a, b) => b.date.localeCompare(a.date) || b.no.localeCompare(a.no)).map(b => {
      const o = b.invIds.reduce((s, id) => s + (inv(id) ? outOf(inv(id)) : 0), 0);
      return '<tr><td>' + esc(b.no) + '</td><td class="c">' + thDate(b.date) + '</td><td>' + esc(cust(b.custId).name) + '</td><td class="c">' + b.invIds.length + '</td><td class="r">' + fmt(b.total) + '</td><td class="c">' + thDate(b.dueDate) +
        '</td><td class="r">' + fmt(b.void ? 0 : o) + '</td><td class="c">' + tag(billingStatus(b)) + (b.att || b.void ? '' : '<br><span class="note">ยังไม่มีรายละเอียด</span>') + '</td><td class="c"><button class="sm sec" onclick="bilDetail(\'' + b.id + '\')">รายละเอียด</button> <button class="sm" onclick="bilPrint(\'' + b.id + '\')">พิมพ์</button> ' +
        (b.void ? '' : '<button class="sm sec" onclick="rcForm(\'' + b.custId + '\',\'' + b.id + '\')">รับชำระ</button> <button class="sm red" onclick="bilVoid(\'' + b.id + '\')">ยกเลิก</button>') + '</td></tr>';
    }).join('') + '</table>';
};
function bilForm(custId) {
  if (!db.customers.length) { alert('กรุณาเพิ่มลูกค้าก่อน'); return; }
  custId = custId || db.customers[0].id;
  const list = db.invoices.filter(i => i.custId === custId && !i.void && !i.billingId && outOf(i) > 0).sort((a, b) => a.date.localeCompare(b.date));
  const d = today();
  modal('<h2>ออกใบวางบิล</h2><form id="f" onsubmit="return bilSave(event)"><div class="frm">' +
    '<label class="full">ลูกค้า<select name="custId" onchange="bilForm(this.value)">' + custOpts(custId) + '</select></label>' +
    '<label>เลขที่ใบวางบิล<input name="no" required value="' + nextNo('bil', d) + '"></label><label>วันที่วางบิล<input type="text" data-dt="1" inputmode="numeric" maxlength="10" placeholder="วว/ดด/ปปปป" name="date" value="' + d + '" onchange="bilDue()"></label>' +
    '<label>นัดชำระเงิน<input type="text" data-dt="1" inputmode="numeric" maxlength="10" placeholder="วว/ดด/ปปปป" name="dueDate" value="' + addDays(d, cust(custId).credit) + '"></label><label>หมายเหตุ<input name="note"></label></div>' + custRules(cust(custId)) +
    '<h3>เลือกใบส่งของที่ต้องการวางบิล</h3>' + (list.length ? '<table><tr><th></th><th>เลขที่</th><th>วันที่</th><th>ครบกำหนด</th><th>ค้างชำระ</th></tr>' +
      list.map(i => '<tr><td class="c"><input type="checkbox" name="iv" value="' + i.id + '" checked onchange="bilTot()" data-amt="' + outOf(i) + '"></td><td>' + esc(i.no) + '</td><td class="c">' + thDate(i.date) + '</td><td class="c">' + thDate(i.due) + '</td><td class="r">' + fmt(outOf(i)) + '</td></tr>').join('') +
      '<tr class="tot"><td colspan="4" class="r">ยอดวางบิลรวม</td><td class="r" id="bilTot"></td></tr></table>' : '<p class="note">ลูกค้ารายนี้ไม่มีใบส่งของที่ยังไม่ได้วางบิล</p>') +
    '<div class="bar" style="margin-top:14px"><button>บันทึกและออกใบวางบิล</button><button type="button" class="sec" onclick="closeModal()">ยกเลิก</button></div></form>', true);
  bilTot();
}
function bilDue() { const f = formData('f'); document.querySelector('[name=dueDate]').value = dispDate(addDays(f.date || today(), cust(f.custId).credit)); }
function bilTot() { let s = 0; document.querySelectorAll('[name=iv]:checked').forEach(c => s += +c.dataset.amt); const e = $('#bilTot'); if (e) e.textContent = fmt(s); }
function bilSave(e) {
  e.preventDefault(); const f = formData('f'), ids = [...document.querySelectorAll('[name=iv]:checked')].map(c => c.value);
  if (!ids.length) { alert('กรุณาเลือกใบส่งของอย่างน้อย 1 ใบ'); return false; }
  if (db.billings.some(b => b.no === f.no)) { alert('เลขที่ซ้ำ'); return false; }
  const b = { id: uid(), no: f.no, date: f.date, custId: f.custId, dueDate: f.dueDate, note: f.note, invIds: ids, noteIds: ids.flatMap(id => notesOf(id).map(n => n.id)), total: num(ids.reduce((s, id) => s + outOf(inv(id)), 0)), void: false };
  db.billings.push(b); ids.forEach(id => inv(id).billingId = b.id); save(); closeModal(); render(); bilDetail(b.id); return false;
}
function bilVoid(id) {
  const b = db.billings.find(x => x.id === id);
  if (liveReceipts().some(r => r.billingId === id)) { alert('มีการรับชำระอ้างอิงใบวางบิลนี้แล้ว กรุณายกเลิกใบเสร็จก่อน'); return; }
  if ((b.vatAdj || []).length && b.invIds.some(i => notesOf(i).length)) { alert('ใบส่งของในใบวางบิลนี้มีใบลดหนี้/เพิ่มหนี้อ้างอิงอยู่ กรุณายกเลิกใบลดหนี้/เพิ่มหนี้ก่อน'); return; }
  if (confirm('ยกเลิกใบวางบิล ' + b.no + ' ? (ใบส่งของจะกลับไปเป็นสถานะยังไม่วางบิล)')) {
    revertBillVat(b); b.void = true; b.invIds.forEach(i => { if (inv(i) && inv(i).billingId === id) inv(i).billingId = null; }); save(); render();
  }
}
/* พิมพ์ใบวางบิล + เอกสารประกอบใบวางบิล (คำนวณตามเงื่อนไขลูกค้า) */
function bilSums(b) {
  const L = b.invIds.map(inv).filter(Boolean);
  (b.noteIds || []).map(id => db.notes.find(n => n.id === id)).filter(n => n && !n.void).forEach(n => {
    const k = sign(n), ref = inv(n.invId);
    L.push({ no: n.no, date: n.date, base: k * n.base, vat: k * n.vat, total: k * n.total, taxId: ref.taxId, desc: (n.type === 'cn' ? 'ใบลดหนี้' : 'ใบเพิ่มหนี้') + ' อ้างอิง ' + ref.no });
  });
  return { L, base: num(L.reduce((s, i) => s + i.base, 0)), vat: num(L.reduce((s, i) => s + i.vat, 0)), total: num(L.reduce((s, i) => s + i.total, 0)), vatBase: num(L.filter(i => i.vat > 0).reduce((s, i) => s + i.base, 0)) };
}
const ATT_DEF = { form: true, att: true, promos: [], other1: [], other2: [], deducts: [], vatReq: 0, prevO: null, tdO: null, cdO: null, vatO: null, whtO: null, bank: '', note: '', maker: '' };
/* สูตรตามชีต "เอกสาร" ในไฟล์สรุปใบวางบิล */
function calcBill(b, a) {
  const c = cx(cust(b.custId)), S = bilSums(b), A = S.base, sum = arr => num((arr || []).reduce((s, x) => s + num(x.amt), 0)), ov = (o, v) => (o == null ? v : o);
  const promo = sum(a.promos), F12 = num(A - promo), o1 = sum(a.other1), F15 = num(F12 + o1);
  const k4 = c.t2 && A >= 3000000, j4 = c.t1 && !(c.t3 || c.t35 || c.t4) && !k4 && A >= 1000000;
  const tRate = k4 ? 0.02 : j4 ? 0.01 : c.t3 ? 0.03 : c.t35 ? 0.035 : c.t4 ? 0.04 : 0;
  const trade = ov(a.tdO, num(F15 * tRate)), F17 = num(F15 - trade);
  const cRate = c.cash ? 0.05 : 0, cash = ov(a.cdO, num(F17 * cRate)), F19 = num(F17 - cash);
  const o2 = sum(a.other2), F21 = num(F19 + o2);
  const vatOn = c.vatType === 'V' || c.vatType === 'N+V', vbase = num(a.vatReq) > 0 ? num(a.vatReq) : F21;
  const fixed = S.L.length > 0 && S.L.every(i => i.taxId); /* ออกใบกำกับภาษีแล้ว: ใช้ VAT ตามใบกำกับภาษี */
  const vat = ov(a.vatO, fixed ? S.vat : vatOn && vatReg() ? num(vbase * 0.07) : 0), wht = ov(a.whtO, vatOn ? num(vbase * 0.03) : 0);
  const F23 = num(F21 + vat), F25 = num(F23 - wht), vf = c.vfPct > 0, vfAdj = vf ? num(-vat + wht) : 0, F27 = num(F25 + vfAdj);
  const others = db.invoices.filter(i => i.custId === b.custId && !i.void && !b.invIds.includes(i.id) && i.date <= b.date && Math.abs(outOf(i)) > 0.004), groups = {};
  others.forEach(i => { const k = i.date.slice(0, 7); groups[k] = num((groups[k] || 0) + outOf(i)); });
  const prevAuto = num(others.reduce((s, i) => s + outOf(i), 0)), prev = ov(a.prevO, prevAuto), ded = sum(a.deducts), final = num(F27 + prev - ded);
  const cnB = num(promo - promo * 5 / 100), cnV = vatOn ? num(cnB * 0.07) : 0;
  return { fixed, c, S, A, promo, F12, o1, F15, tRate, trade, F17, cRate, cash, F19, o2, F21, vatOn, vbase, vat, wht, F23, F25, vf, vfAdj, F27, prev, prevAuto, groups, ded, final, cnB, cnV };
}
function attTable(b, a, m) {
  const [y, mo] = b.date.split('-'), rows = [], neg = v => '(' + fmt(v) + ')';
  const R = (l, v, st) => rows.push('<tr' + (st ? ' class="tot"' : '') + '><td>' + l + '</td><td class="r">' + v + '</td></tr>');
  R('ยอดตามใบวางบิล เดือน ' + mo + '/' + (+y + 543), fmt(m.A));
  (a.promos || []).forEach(p => R('หัก โปรโมชั่น ' + esc(p.l), neg(p.amt))); if (m.promo) R('ยอดรวมหลังหัก โปรโมชั่น', fmt(m.F12), 1);
  (a.other1 || []).forEach(p => R((p.amt < 0 ? 'หัก ' : 'บวก ') + esc(p.l || 'อื่น ๆ'), p.amt < 0 ? neg(-p.amt) : fmt(p.amt))); if (m.o1) R('ยอดรวมหลังหัก โปรโมชั่น และหัก อื่น ๆ', fmt(m.F15), 1);
  if (m.trade) { R('หัก ส่วนลดการค้า ' + (m.tRate ? m.tRate * 100 + '%' : ''), neg(m.trade)); R('ยอดรวมหลังหัก ส่วนลด', fmt(m.F17), 1); }
  if (m.cash) { R('หัก ส่วนลดเงินสด ' + (m.cRate ? m.cRate * 100 + '% (จ่ายภายในกำหนด)' : ''), neg(m.cash)); R('ยอดรวมหลังหัก ส่วนลด', fmt(m.F19), 1); }
  (a.other2 || []).forEach(p => R((p.amt < 0 ? 'หัก ' : 'บวก ') + esc(p.l || 'อื่น ๆ'), p.amt < 0 ? neg(-p.amt) : fmt(p.amt))); if (m.o2) R('ยอดรวมหลังหัก อื่น ๆ', fmt(m.F21), 1);
  if (m.vatOn || m.vat) { R('บวก ภาษีมูลค่าเพิ่ม 7%' + (num(a.vatReq) > 0 ? ' (คิดจากยอดที่ลูกค้าขอ VAT ' + fmt(a.vatReq) + ')' : ''), fmt(m.vat)); R('ยอดรวมทั้งหมด', fmt(m.F23), 1); R('หัก ภาษีหัก ณ ที่จ่าย 3%', neg(m.wht)); R('ยอดรวมทั้งหมดหลังหักภาษี ณ ที่จ่าย', fmt(m.F25), 1); }
  if (m.vf) R('หัก Vat Free (ตัด VAT และภาษีหัก ณ ที่จ่าย)', m.vfAdj < 0 ? neg(-m.vfAdj) : fmt(m.vfAdj));
  R('ยอดรวมทั้งหมดที่ต้องชำระ - เดือนนี้', fmt(m.F27), 1);
  if (m.prev) R('บวก ยอดค้างชำระ / รายการคิดเกินเดือนก่อน (Aging report)', fmt(m.prev));
  (a.deducts || []).forEach(p => R('หัก ' + esc(p.l || 'รายการหักลดยอดลูกค้า'), neg(p.amt)));
  R('ยอดรวมทั้งหมดที่ต้องชำระ', fmt(m.final), 1);
  return '<table>' + rows.join('') + '</table>';
}
function agingBox(m) {
  const ks = Object.keys(m.groups).sort(); if (!ks.length) return '';
  return '<h3 style="color:#000">รายละเอียดยอดค้างชำระ (Aging report)</h3><table style="width:auto"><tr><th>เดือน/ปี</th><th>จำนวนเงิน</th></tr>' + ks.map(k => '<tr><td class="c">' + k.slice(5) + '/' + (+k.slice(0, 4) + 543) + '</td><td class="r">' + fmt(m.groups[k]) + '</td></tr>').join('') +
    '<tr class="tot"><td class="r">รวม</td><td class="r">' + fmt(m.prevAuto) + '</td></tr></table>';
}
function cnBox(m) {
  if (!m.promo) return '';
  return '<h3 style="color:#000">ใบลดหนี้ (โปรโมชั่น)</h3><table style="width:auto"><tr><td>ยอดก่อน VAT (โปรโมชั่น หัก 5%)</td><td class="r">' + fmt(m.cnB) + '</td></tr><tr><td>VAT 7%</td><td class="r">' + fmt(m.cnV) + '</td></tr><tr class="tot"><td>ยอดรวมใบลดหนี้</td><td class="r">' + fmt(m.cnB + m.cnV) + '</td></tr></table>';
}
let bilEditId = '';
function bilDetail(id) {
  bilEditId = id; const b = db.billings.find(x => x.id === id), a = Object.assign({}, ATT_DEF, b.att || {});
  const row = (p, n, i, v, ph) => '<tr><td><input name="' + p + 'l' + i + '" value="' + esc(v ? v.l : '') + '" placeholder="' + ph + '" style="width:100%"></td><td><input type="number" step="0.01" name="' + p + 'a' + i + '" value="' + (v ? v.amt : '') + '" style="width:140px"></td></tr>';
  const grp = (t, p, n, arr, ph) => '<h3>' + t + '</h3><table style="width:auto;min-width:420px"><tr><th>รายการ</th><th>จำนวนเงิน</th></tr>' + [...Array(n)].map((_, i) => row(p, n, i, (arr || [])[i], ph)).join('') + '</table>';
  const nv = v => v == null ? '' : v;
  modal('<h2>รายละเอียดการวางบิล ' + esc(b.no) + ' · ' + esc(cust(b.custId).name) + '</h2>' + custRules(cust(b.custId)) +
    '<form id="f" oninput="bilPreview()" onsubmit="return bilDetailSave(event,\'' + id + '\',false)"><div class="frm" style="margin-top:10px">' +
    '<label><span><input type="checkbox" name="form" ' + (a.form ? 'checked' : '') + '> พิมพ์แบบฟอร์มใบวางบิล</span></label><label><span><input type="checkbox" name="att" ' + (a.att ? 'checked' : '') + '> พิมพ์เอกสารประกอบใบวางบิล</span></label></div>' +
    grp('หัก โปรโมชั่น (ใส่เป็นจำนวนบวก ระบบหักให้)', 'p', 5, a.promos, 'โปรโมชั่น เดือน ...') +
    grp('บวก/หัก อื่น ๆ ก่อนส่วนลด เช่น ผ้าส่งแก้ไข (ใส่ติดลบ = หัก)', 'o1', 2, a.other1, 'เช่น ผ้าส่งแก้ไข เดือน ...') +
    grp('บวก/หัก อื่น ๆ หลังส่วนลด (ใส่ติดลบ = หัก)', 'o2', 2, a.other2, 'อื่น ๆ') +
    grp('รายการหักลดยอดลูกค้า เช่น ผ้าซ่อม หายเยอะ (ใส่เป็นจำนวนบวก)', 'd', 1, a.deducts, 'ผ้าซ่อม, หาย') +
    '<div class="frm" style="margin-top:10px"><label>ยอดที่ลูกค้าขอ VAT (ว่าง = คิดจากยอดทั้งหมด · ใช้กับลูกค้า N+V)<input type="number" step="0.01" name="vatReq" value="' + (a.vatReq || '') + '"></label>' +
    '<label>ยอดค้างชำระ Aging (ว่าง = ระบบดึงให้)<input type="number" step="0.01" name="prevO" value="' + nv(a.prevO) + '"></label>' +
    '<label class="full"><b>แก้ตัวเลขเอง</b> (เว้นว่าง = ใช้ค่าที่ระบบคำนวณ)</label>' +
    '<label>ส่วนลดการค้า (จำนวนเงิน)<input type="number" step="0.01" name="tdO" value="' + nv(a.tdO) + '"></label><label>ส่วนลดเงินสด (จำนวนเงิน)<input type="number" step="0.01" name="cdO" value="' + nv(a.cdO) + '"></label>' +
    '<label>VAT (จำนวนเงิน)<input type="number" step="0.01" name="vatO" value="' + nv(a.vatO) + '"></label><label>ภาษีหัก ณ ที่จ่าย (จำนวนเงิน)<input type="number" step="0.01" name="whtO" value="' + nv(a.whtO) + '"></label>' +
    '<label>ชำระเข้าบัญชี (ข้อความ)<input name="bank" value="' + esc(a.bank) + '" placeholder="เช่น ธ.กสิกรไทย เลขที่ xxx"></label><label>ผู้จัดทำ<input name="maker" value="' + esc(a.maker) + '"></label>' +
    '<label class="full">หมายเหตุท้ายเอกสาร<textarea name="note" rows="2">' + esc(a.note) + '</textarea></label></div>' +
    '<h3>ตัวอย่างการคำนวณ</h3><div id="bilPrev"></div>' +
    '<div class="bar" style="margin-top:14px"><button>บันทึกรายละเอียด</button><button type="button" onclick="bilDetailSave(null,\'' + id + '\',true)">บันทึกและพิมพ์</button><button type="button" class="sec" onclick="closeModal()">ปิด</button></div></form>', true);
  bilPreview();
}
function readAtt(f) {
  const rows = (p, n) => [...Array(n)].map((_, i) => ({ l: f[p + 'l' + i] || '', amt: num(f[p + 'a' + i]) })).filter(x => x.amt !== 0), nv = k => f[k] === '' || f[k] == null ? null : num(f[k]);
  return { form: !!f.form, att: !!f.att, promos: rows('p', 5), other1: rows('o1', 2), other2: rows('o2', 2), deducts: rows('d', 1), vatReq: num(f.vatReq), prevO: nv('prevO'), tdO: nv('tdO'), cdO: nv('cdO'), vatO: nv('vatO'), whtO: nv('whtO'), bank: f.bank || '', note: f.note || '', maker: f.maker || '' };
}
function bilPreview() {
  const e = $('#bilPrev'); if (!e) return; const b = db.billings.find(x => x.id === bilEditId), a = readAtt(formData('f')), m = calcBill(b, a);
  const adj = num((b.vatAdj || []).reduce((s, x) => s + x.v, 0)), extra = m.vf || m.fixed || !vatReg() ? 0 : num(m.vat - (m.S.vat - adj));
  e.innerHTML = attTable(b, a, m) + (extra ? '<p class="note">เมื่อบันทึก ระบบจะลงบัญชีภาษีขายเพิ่ม <b>' + fmt(extra) + '</b> (เดบิต ลูกหนี้การค้า / เครดิต ภาษีขาย) และเพิ่ม VAT นี้เข้าใบส่งของในใบวางบิล</p>' : '') + '<div class="scroll">' + agingBox(m) + cnBox(m) + '</div>';
}
/* VAT ที่คำนวณตอนวางบิล (ตามเงื่อนไขลูกค้า) → บันทึกเข้าใบส่งของตามสัดส่วนมูลค่า แล้วลงบัญชี Dr ลูกหนี้ / Cr ภาษีขาย */
function revertBillVat(b) {
  (b.vatAdj || []).forEach(x => { const i = inv(x.id); if (i) { i.vat = num(i.vat - x.v); i.total = num(i.total - x.v); i.vatRate = i.vat ? 7 : 0; postInvoice(i); } });
  b.vatAdj = []; b.total = num(b.invIds.reduce((s, id) => s + (inv(id) ? inv(id).total : 0), 0));
}
function applyBillVat(b, a) {
  const L = b.invIds.map(inv).filter(Boolean);
  if (L.some(i => paidOf(i) !== 0)) return 'มีการรับชำระใบส่งของในใบวางบิลนี้แล้ว จึงไม่ปรับ VAT เข้าบัญชีอัตโนมัติ';
  if (L.some(i => notesOf(i.id).length)) return 'ใบส่งของในใบวางบิลนี้มีใบลดหนี้/เพิ่มหนี้อ้างอิงอยู่ จึงไม่ปรับ VAT เข้าบัญชีอัตโนมัติ';
  revertBillVat(b);
  const m = calcBill(b, a), extra = m.vf || m.fixed || !vatReg() ? 0 : num(m.vat - m.S.vat), base = m.S.base; let left = extra;
  if (!extra || !base) return '';
  L.forEach((i, k) => {
    const v = k === L.length - 1 ? left : num(extra * i.base / base); left = num(left - v);
    if (!v) return; i.vat = num(i.vat + v); i.total = num(i.total + v); i.vatRate = 7; b.vatAdj.push({ id: i.id, v }); postInvoice(i);
  });
  b.total = num(L.reduce((s, i) => s + i.total, 0)); return '';
}
function bilDetailSave(e, id, andPrint) {
  if (e) e.preventDefault(); const b = db.billings.find(x => x.id === id), a = readAtt(formData('f'));
  if (!a.form && !a.att) { alert('กรุณาเลือกอย่างน้อย 1 เอกสาร'); return false; }
  b.att = a; const w = applyBillVat(b, a); if (w) alert(w); save(); closeModal(); render();
  if (andPrint) bilPrint(id);
  return false;
}
function bilPrint(id) {
  const b = db.billings.find(x => x.id === id);
  if (!b.att) { alert('กรุณากรอกรายละเอียดการวางบิลก่อนพิมพ์'); bilDetail(id); return; }
  const parts = []; if (b.att.form !== false) parts.push(bilFormHTML(b)); if (b.att.att !== false) parts.push(bilAttHTML(b, b.att));
  printHTML(parts.join('<div style="page-break-after:always"></div>'));
}
function bilFormHTML(b) {
  const c = cust(b.custId), S = bilSums(b), rows = S.L.map((i, n) => '<tr><td class="c">' + (n + 1) + '</td><td>' + esc(i.no) + '</td><td class="c">' + thDate(i.date) + '</td><td class="r">' + fmt(i.base) + '</td><td>' + esc(i.desc || (i.taxId ? taxNo(i.taxId) : '')) + '</td></tr>');
  while (rows.length < 18) rows.push('<tr><td style="height:22px">&nbsp;</td><td></td><td></td><td></td><td></td></tr>');
  return docHead('ใบวางบิล', true) + '<div style="text-align:center;margin-top:-4px">ต้นฉบับ</div>' +
    '<div class="hd" style="margin-top:8px"><div><b>ชื่อ</b> ' + esc(c.name) + '<br><b>ที่อยู่</b> ' + esc(c.addr) + '<br>' + (c.tax ? 'เลขผู้เสียภาษี ' + esc(c.tax) + ' ' : '') + '(' + esc(c.branch || 'สำนักงานใหญ่') + ')</div>' +
    '<div style="text-align:right;white-space:nowrap"><b>เลขที่</b> ' + esc(b.no) + '<br><b>วันที่</b> ' + thDate(b.date) + '<br><b>วันครบกำหนด</b> ' + thDate(b.dueDate) + '</div></div>' +
    '<table style="margin-top:8px" data-cont="' + esc('ใบวางบิล เลขที่ ' + b.no + ' · ' + c.name) + '"><tr><th style="width:50px">ลำดับ</th><th>เลขที่</th><th>วันที่</th><th>จำนวนเงิน (ก่อน VAT)</th><th>หมายเหตุ</th></tr>' + rows.join('') +
    '<tr class="tot"><td colspan="3" class="r">รวมเงิน</td><td class="r">' + fmt(S.base) + '</td><td></td></tr></table>' +
    '<p>ได้รับบิลตามรายการข้างต้นไว้เรียบร้อยแล้ว &nbsp; รวม <b>' + S.L.length + '</b> ฉบับ &nbsp;&nbsp; นัดเก็บเงิน วันที่ <b>' + thDate(b.dueDate) + '</b> เวลา ................</p>' + (b.note ? '<p>หมายเหตุ: ' + esc(b.note) + '</p>' : '') +
    '<div class="sign"><div>ผู้รับบิล / วันที่</div><div>ผู้วางบิล / วันที่</div></div>';
}
function bilAttHTML(b, a) {
  a = Object.assign({}, ATT_DEF, a); const c = cust(b.custId), m = calcBill(b, a);
  return docHead('เอกสารประกอบใบวางบิล', true) +
    '<table style="width:auto;border:0;margin:6px auto"><tr><td style="border:0">รหัสลูกค้า</td><td style="border:0"><b>' + esc(c.code) + '</b></td><td style="border:0;padding-left:30px">ชื่อลูกค้า</td><td style="border:0"><b>' + esc(c.name) + '</b> (' + esc(c.branch || 'สำนักงานใหญ่') + ')</td></tr>' +
    '<tr><td style="border:0">วันที่</td><td style="border:0">' + thDate(b.date) + '</td><td style="border:0;padding-left:30px">เลขที่ใบวางบิล</td><td style="border:0">' + esc(b.no) + '</td></tr></table>' +
    attTable(b, a, m) + agingBox(m) + cnBox(m) +
    '<p style="margin-top:14px">ชำระเข้าบัญชี ' + esc(a.bank || '..............................') + ' จำนวน <b>' + fmt(m.final) + '</b> บาท<br>(' + bahtText(m.final) + ')</p>' + (a.note ? '<p>' + esc(a.note).replace(/\n/g, '<br>') + '</p>' : '') +
    '<div class="sign"><div>' + esc(a.maker) + '<br>ผู้จัดทำ</div><div>ฝ่ายบัญชีการเงิน</div></div>';
}
/* ใบกำกับภาษี: ดึงใบส่งของมาออก (ก่อนวางบิล) — VAT ที่ออกจะถูกบันทึกเข้าใบส่งของและลงบัญชีภาษีขาย */
const taxNo = id => (db.taxes.find(t => t.id === id) || { no: '' }).no;
V.tax = function () {
  return '<h2>ใบกำกับภาษี</h2>' + (vatReg() ? '' : '<p class="note" style="color:#b45309;font-weight:600">⚠ ตั้งค่าไว้ว่า "ยังไม่เข้าระบบภาษีมูลค่าเพิ่ม" — ออกใบกำกับภาษีไม่ได้ และไม่คิด VAT ในใบส่งของ/ใบวางบิล</p>') + '<div class="bar"><button onclick="taxForm()">+ ออกใบกำกับภาษี (ดึงใบส่งของ)</button></div><table><tr><th>เลขที่</th><th>วันที่</th><th>ลูกค้า</th><th>จำนวนใบส่งของ</th><th>มูลค่าก่อน VAT</th><th>VAT</th><th>รวม</th><th>สถานะ</th><th></th></tr>' +
    db.taxes.slice().sort((a, b) => b.date.localeCompare(a.date) || b.no.localeCompare(a.no)).map(t => '<tr' + (t.void ? ' style="color:#999;text-decoration:line-through"' : '') + '><td>' + esc(t.no) + '</td><td class="c">' + thDate(t.date) + '</td><td>' + esc(cust(t.custId).name) + '</td><td class="c">' + t.invIds.length + '</td><td class="r">' + fmt(t.base) + '</td><td class="r">' + fmt(t.vat) + '</td><td class="r">' + fmt(t.total) +
      '</td><td class="c">' + (t.void ? '<span class="tag x">ยกเลิก</span>' : '<span class="tag g">ออกแล้ว</span>') + '</td><td class="c"><button class="sm" onclick="taxPrint(\'' + t.id + '\')">พิมพ์</button>' + (t.void ? '' : ' <button class="sm red" onclick="taxVoid(\'' + t.id + '\')">ยกเลิก</button>') + '</td></tr>').join('') + '</table>' +
    '<p class="note">ขั้นตอน: ใบส่งของ → <b>ใบกำกับภาษี</b> → ใบวางบิล → รับชำระ · ใบส่งของที่ออกใบกำกับภาษีแล้วจะใช้ VAT ตามใบกำกับภาษีในเอกสารประกอบใบวางบิล</p>';
};
function taxForm(custId) {
  if (!vatReg()) { alert('บริษัทยังไม่เข้าระบบภาษีมูลค่าเพิ่ม ออกใบกำกับภาษีไม่ได้ (เปลี่ยนที่เมนู ตั้งค่า → จดภาษีมูลค่าเพิ่ม)'); return; }
  if (!db.customers.length) { alert('กรุณาเพิ่มลูกค้าก่อน'); return; }
  custId = custId || db.customers[0].id; const c = cx(cust(custId)), d = today();
  const list = db.invoices.filter(i => i.custId === custId && !i.void && !i.taxId && !i.billingId && paidOf(i) === 0 && !notesOf(i.id).length).sort((a, b) => a.date.localeCompare(b.date));
  modal('<h2>ออกใบกำกับภาษี</h2><form id="f" onsubmit="return taxSave(event)"><div class="frm">' +
    '<label class="full">ลูกค้า<select name="custId" onchange="taxForm(this.value)">' + custOpts(custId) + '</select></label>' +
    '<label>เลขที่ใบกำกับภาษี<input name="no" required value="' + nextNo('tax', d) + '"></label><label>วันที่<input type="text" data-dt="1" inputmode="numeric" maxlength="10" placeholder="วว/ดด/ปปปป" name="date" value="' + d + '"></label>' +
    '<label>อัตรา VAT<select name="rate" onchange="taxCalc()"><option value="7"' + (c.vatType !== 'N' ? ' selected' : '') + '>7%</option><option value="0"' + (c.vatType === 'N' ? ' selected' : '') + '>0% (ไม่มี VAT)</option></select></label>' +
    '<label>ยอดที่ขอ VAT (ลูกค้า N+V · ว่าง = ทุกใบที่เลือก)<input type="number" step="0.01" name="vatBase" oninput="taxCalc()"></label></div>' + custRules(c) +
    '<h3>เลือกใบส่งของที่ต้องการออกใบกำกับภาษี</h3>' + (list.length ? '<table><tr><th></th><th>เลขที่</th><th>วันที่</th><th>มูลค่าก่อน VAT</th><th>VAT เดิม</th></tr>' +
      list.map(i => '<tr><td class="c"><input type="checkbox" name="iv" value="' + i.id + '" checked onchange="taxCalc()" data-base="' + i.base + '" data-vat="' + i.vat + '"></td><td>' + esc(i.no) + '</td><td class="c">' + thDate(i.date) + '</td><td class="r">' + fmt(i.base) + '</td><td class="r">' + fmt(i.vat) + '</td></tr>').join('') +
      '<tr class="tot"><td colspan="3" class="r">รวมมูลค่า / VAT / รวมทั้งสิ้น</td><td class="r" id="txBase"></td><td class="r" id="txVat"></td></tr><tr class="tot"><td colspan="4" class="r">รวมทั้งสิ้น</td><td class="r" id="txTot"></td></tr></table>' : '<p class="note">ลูกค้ารายนี้ไม่มีใบส่งของที่ยังไม่ได้ออกใบกำกับภาษี (ที่วางบิลหรือรับชำระแล้วจะไม่แสดง)</p>') +
    '<div class="bar" style="margin-top:14px"><button>บันทึกและออกใบกำกับภาษี</button><button type="button" class="sec" onclick="closeModal()">ยกเลิก</button></div></form>', true);
  taxCalc();
}
function taxSums() {
  const f = formData('f'), ch = [...document.querySelectorAll('[name=iv]:checked')], base = num(ch.reduce((s, c) => s + +c.dataset.base, 0)), old = num(ch.reduce((s, c) => s + +c.dataset.vat, 0));
  const elig = num(ch.filter(c => !(+c.dataset.vat)).reduce((s, c) => s + +c.dataset.base, 0)), r = +f.rate || 0, vb = num(f.vatBase) > 0 ? Math.min(num(f.vatBase), elig) : elig;
  const add = num(vb * r / 100); return { ids: ch.map(c => c.value), base, old, add, vat: num(old + add), total: num(base + old + add), r, f };
}
function taxCalc() { const s = taxSums(); if (!$('#txBase')) return; $('#txBase').textContent = fmt(s.base); $('#txVat').textContent = fmt(s.vat); $('#txTot').textContent = fmt(s.total); }
function taxSave(e) {
  e.preventDefault(); if (!vatReg()) { alert('บริษัทยังไม่เข้าระบบภาษีมูลค่าเพิ่ม ออกใบกำกับภาษีไม่ได้'); return false; }
  const s = taxSums(), f = s.f;
  if (!s.ids.length) { alert('กรุณาเลือกใบส่งของอย่างน้อย 1 ใบ'); return false; }
  if (db.taxes.some(t => t.no === f.no)) { alert('เลขที่ซ้ำ'); return false; }
  if (cx(cust(f.custId)).vatType === 'N' && s.r > 0 && !confirm('ลูกค้าประเภท N (ไม่มี VAT) ต้องการออกใบกำกับภาษีที่มี VAT 7% หรือไม่?')) return false;
  const t = { id: uid(), no: f.no, date: f.date, custId: f.custId, invIds: s.ids, base: s.base, vat: s.vat, total: s.total, adj: [], void: false };
  const L = s.ids.map(inv), el = L.filter(i => !i.vat), eb = num(el.reduce((a, i) => a + i.base, 0)); let left = s.add;
  if (s.add && eb) el.forEach((i, k) => { const v = k === el.length - 1 ? left : num(s.add * i.base / eb); left = num(left - v); if (!v) return; i.vat = num(i.vat + v); i.total = num(i.total + v); i.vatRate = 7; t.adj.push({ id: i.id, v }); });
  L.forEach(i => { i.taxId = t.id; postInvoice(i); });
  db.taxes.push(t); save(); closeModal(); render(); taxPrint(t.id); return false;
}
function taxVoid(id) {
  const t = db.taxes.find(x => x.id === id), L = t.invIds.map(inv).filter(Boolean);
  if (L.some(i => notesOf(i.id).length)) { alert('ใบส่งของในใบกำกับภาษีนี้มีใบลดหนี้/เพิ่มหนี้อ้างอิงอยู่ กรุณายกเลิกใบลดหนี้/เพิ่มหนี้ก่อน'); return; }
  if (L.some(i => i.billingId || paidOf(i) > 0)) { alert('ใบส่งของในใบกำกับภาษีนี้ถูกวางบิลหรือรับชำระแล้ว กรุณายกเลิกใบวางบิล/ใบเสร็จก่อน'); return; }
  if (!confirm('ยกเลิกใบกำกับภาษี ' + t.no + ' ? (VAT ที่เพิ่มจะถูกถอนคืน และรายการบัญชีปรับกลับ)')) return;
  t.adj.forEach(x => { const i = inv(x.id); if (i) { i.vat = num(i.vat - x.v); i.total = num(i.total - x.v); i.vatRate = i.vat ? 7 : 0; } });
  L.forEach(i => { i.taxId = null; postInvoice(i); }); t.void = true; save(); render();
}
function taxPrint(id) {
  const t = db.taxes.find(x => x.id === id), c = cust(t.custId), L = t.invIds.map(inv).filter(Boolean);
  const page = copy => docHead('ใบกำกับภาษี', true) + '<div style="text-align:center;margin-top:-4px">' + copy + '</div>' + (t.void ? '<h1 style="color:red">** ยกเลิก **</h1>' : '') +
    '<div class="hd" style="margin-top:8px"><div><b>ลูกค้า:</b> ' + esc(c.name) + '<br>' + esc(c.addr) + '<br>' + (c.tax ? 'เลขประจำตัวผู้เสียภาษี ' + esc(c.tax) + ' ' : '') + '(' + esc(c.branch || 'สำนักงานใหญ่') + ')</div><div style="text-align:right;white-space:nowrap">เลขที่ ' + esc(t.no) + '<br>วันที่ ' + thDate(t.date) + '</div></div>' +
    '<table style="margin-top:8px" data-cont="' + esc('ใบกำกับภาษี เลขที่ ' + t.no + ' · ' + c.name) + '"><tr><th style="width:50px">ลำดับ</th><th>เลขที่ใบส่งของ</th><th>วันที่</th><th>มูลค่าสินค้า/บริการ</th></tr>' + L.map((i, n) => '<tr><td class="c">' + (n + 1) + '</td><td>' + esc(i.no) + '</td><td class="c">' + thDate(i.date) + '</td><td class="r">' + fmt(i.base) + '</td></tr>').join('') +
    '<tr><td colspan="3" class="r">รวมมูลค่าสินค้า/บริการ</td><td class="r">' + fmt(t.base) + '</td></tr><tr><td colspan="3" class="r">ภาษีมูลค่าเพิ่ม ' + (t.vat ? '7%' : '0%') + '</td><td class="r">' + fmt(t.vat) + '</td></tr><tr class="tot"><td colspan="3" class="r">รวมทั้งสิ้น</td><td class="r">' + fmt(t.total) + '</td></tr></table>' +
    '<p>(' + bahtText(t.total) + ')</p><div class="sign"><div>ผู้รับสินค้า / วันที่</div><div>ผู้มีอำนาจลงนาม</div></div>';
  printHTML(page('ต้นฉบับ') + '<div style="page-break-after:always"></div>' + page('สำเนา'));
}

/* เมนู เอกสารประกอบใบวางบิล (แยกจากใบวางบิล) */
let attMonth = '', attCust = '';
V.att = function () {
  const list = db.billings.filter(b => !b.void && (!attMonth || b.date.startsWith(attMonth)) && (!attCust || b.custId === attCust)).sort((a, b) => b.date.localeCompare(a.date) || b.no.localeCompare(a.no));
  let sumA = 0, sumF = 0;
  const rows = list.map(b => {
    const m = b.att ? calcBill(b, Object.assign({}, ATT_DEF, b.att)) : null; if (m) { sumA += m.A; sumF += m.final; }
    return '<tr><td class="c"><input type="checkbox" class="attck" value="' + b.id + '"' + (b.att ? '' : ' disabled') + '></td><td>' + esc(b.no) + '</td><td class="c">' + thDate(b.date) + '</td><td>' + esc(cust(b.custId).name) + '</td>' +
      '<td class="r">' + (m ? fmt(m.A) : '-') + '</td><td class="r">' + (m ? fmt(m.promo + m.trade + m.cash) : '-') + '</td><td class="r">' + (m ? fmt(m.vat) : '-') + '</td><td class="r">' + (m ? fmt(m.wht) : '-') + '</td><td class="r"><b>' + (m ? fmt(m.final) : '-') + '</b></td>' +
      '<td class="c">' + (b.att ? '<span class="tag g">กรอกแล้ว</span>' : '<span class="tag o">ยังไม่กรอก</span>') + '</td>' +
      '<td class="c"><button class="sm sec" onclick="bilDetail(\'' + b.id + '\')">' + (b.att ? 'แก้ไข' : 'กรอกรายละเอียด') + '</button>' + (b.att ? ' <button class="sm sec" onclick="attView(\'' + b.id + '\')">ดู</button> <button class="sm" onclick="attPrint([\'' + b.id + '\'])">พิมพ์</button>' : '') + (billingStatus(b) === 'paid' ? ' <span class="tag g">ชำระครบ</span>' : ' <button class="sm" style="background:var(--grn)" onclick="rcForm(\'' + b.custId + '\',\'' + b.id + '\')">รับชำระ</button>') + '</td></tr>';
  }).join('');
  return '<h2>เอกสารประกอบใบวางบิล</h2><div class="bar"><label>เดือน <input type="month" value="' + attMonth + '" onchange="attMonth=this.value;render()"></label><label>ลูกค้า <select onchange="attCust=this.value;render()"><option value="">ทั้งหมด</option>' + custOpts(attCust) + '</select></label>' +
    '<button onclick="attPrintSel()">พิมพ์ที่เลือก</button><button class="sec" onclick="document.querySelectorAll(\'.attck:not(:disabled)\').forEach(c=>c.checked=true)">เลือกทั้งหมด</button></div>' +
    '<div class="scroll"><table><tr><th></th><th>เลขที่ใบวางบิล</th><th>วันที่</th><th>ลูกค้า</th><th>ยอดตามใบวางบิล</th><th>ส่วนลด/โปรฯ รวม</th><th>VAT</th><th>หัก ณ ที่จ่าย</th><th>ยอดที่ต้องชำระ</th><th>รายละเอียด</th><th></th></tr>' + rows +
    '<tr class="tot"><td colspan="4" class="r">รวม (เฉพาะที่กรอกแล้ว)</td><td class="r">' + fmt(sumA) + '</td><td colspan="3"></td><td class="r">' + fmt(sumF) + '</td><td colspan="2"></td></tr></table></div>' +
    '<p class="note">เอกสารประกอบคำนวณตามเงื่อนไขของลูกค้าแต่ละราย (ส่วนลด VAT หัก ณ ที่จ่าย ยอดค้างชำระ) · ออกใบวางบิลที่เมนู "ใบวางบิล" ก่อน แล้วกรอกรายละเอียดที่นี่หรือที่ใบวางบิลก็ได้</p>';
};
function attView(id) {
  const b = db.billings.find(x => x.id === id);
  modal('<div class="doc">' + bilAttHTML(b, b.att) + '</div><div class="bar" style="margin-top:14px"><button onclick="closeModal();attPrint([\'' + id + '\'])">พิมพ์</button><button class="sec" onclick="closeModal()">ปิด</button></div>', true);
}
function attPrint(ids) {
  const parts = ids.map(id => db.billings.find(x => x.id === id)).filter(b => b && b.att).map(b => bilAttHTML(b, b.att));
  if (!parts.length) { alert('ยังไม่มีรายละเอียดการวางบิล'); return; }
  printHTML(parts.join('<div style="page-break-after:always"></div>'));
}
function attPrintSel() { const ids = [...document.querySelectorAll('.attck:checked')].map(c => c.value); if (!ids.length) { alert('กรุณาเลือกอย่างน้อย 1 รายการ'); return; } attPrint(ids); }

/* รับชำระ / ใบเสร็จ */
V.rc = function () {
  return '<h2>รับชำระ / ใบเสร็จรับเงิน</h2><div class="bar"><button onclick="rcForm()">+ บันทึกรับชำระ</button></div><table><tr><th>เลขที่ใบเสร็จ</th><th>วันที่</th><th>ลูกค้า</th><th>วิธีรับ</th><th>รับชำระรวม</th><th>หัก ณ ที่จ่าย</th><th>รับสุทธิ</th><th>สถานะเช็ค</th><th></th></tr>' +
    db.receipts.slice().sort((a, b) => b.date.localeCompare(a.date) || b.no.localeCompare(a.no)).map(r => {
      const g = r.lines.reduce((s, l) => s + l.amount, 0);
      const chq = r.method !== 'cheque' ? '-' : r.depDate ? 'นำฝากแล้ว ' + thDate(r.depDate) : (r.void ? '-' : '<button class="sm sec" onclick="rcDeposit(\'' + r.id + '\')">นำฝาก</button>');
      return '<tr' + (r.void ? ' style="color:#999;text-decoration:line-through"' : '') + '><td>' + esc(r.no) + '</td><td class="c">' + thDate(r.date) + '</td><td>' + esc(cust(r.custId).name) + '</td><td class="c">' + METHOD[r.method] + (r.chqNo ? '<br><span class="note">' + esc(r.chqNo) + '</span>' : '') + '</td><td class="r">' + fmt(g) + '</td><td class="r">' + fmt(r.wht) + '</td><td class="r">' + fmt(r.net) +
        '</td><td class="c">' + chq + '</td><td class="c"><button class="sm" onclick="rcPrint(\'' + r.id + '\')">พิมพ์</button> ' + (r.void ? '<span class="tag x">ยกเลิก</span>' : '<button class="sm red" onclick="rcVoid(\'' + r.id + '\')">ยกเลิก</button>') + '</td></tr>';
    }).join('') + '</table>';
};
function rcForm(custId, billingId) {
  if (!db.customers.length) { alert('กรุณาเพิ่มลูกค้าก่อน'); return; }
  custId = custId || db.customers[0].id;
  const list = db.invoices.filter(i => i.custId === custId && !i.void && outOf(i) > 0).sort((a, b) => a.date.localeCompare(b.date));
  const bl = db.billings.find(b => b.id === billingId), blist = db.billings.filter(b => b.custId === custId && !b.void && billingStatus(b) !== 'paid');
  /* ค่าตั้งต้นจากรายละเอียดใบวางบิล: หัก ณ ที่จ่าย และส่วนลด/รายการหัก (ยอดตามใบวางบิล − ยอดหลังส่วนลดก่อน VAT + รายการหักลดยอด) */
  let dW = 0, dD = 0; if (bl && bl.att) { const m = calcBill(bl, bl.att); dW = m.vf ? 0 : m.wht; dD = Math.max(0, num(m.A - m.F21 + m.ded)); }
  const d = today(), banks = db.accounts.filter(a => a.code.startsWith('110') && a.code !== '1101' && a.code !== '1103');
  modal('<h2>บันทึกรับชำระ / ออกใบเสร็จรับเงิน</h2><form id="f" onsubmit="return rcSave(event)"><div class="frm">' +
    '<label>ลูกค้า<select name="custId" onchange="rcForm(this.value)">' + custOpts(custId) + '</select></label>' +
    '<label>อ้างอิงใบวางบิล<select name="billingId" onchange="rcForm(\'' + custId + '\',this.value)"><option value="">- ไม่ระบุ -</option>' + blist.map(b => '<option value="' + b.id + '"' + (b.id === billingId ? ' selected' : '') + '>' + esc(b.no) + '</option>').join('') + '</select></label>' +
    '<label>เลขที่ใบเสร็จ<input name="no" required value="' + nextNo('rc', d) + '"></label><label>วันที่รับเงิน<input type="text" data-dt="1" inputmode="numeric" maxlength="10" placeholder="วว/ดด/ปปปป" name="date" value="' + d + '"></label>' +
    '<label>วิธีรับชำระ<select name="method" onchange="rcMethod()"><option value="cash">เงินสด</option><option value="transfer">เงินโอน</option><option value="cheque">เช็ค</option></select></label>' +
    '<label>เข้าบัญชี (โอน/นำฝาก)<select name="account">' + banks.map(a => '<option value="' + a.code + '">' + a.code + ' ' + esc(a.name) + '</option>').join('') + '</select></label>' +
    '</div><div class="frm" id="chqBox" style="display:none;margin-top:8px"><label>เลขที่เช็ค<input name="chqNo"></label><label>เช็คลงวันที่<input type="text" data-dt="1" inputmode="numeric" maxlength="10" placeholder="วว/ดด/ปปปป" name="chqDate"></label><label>ธนาคาร<input name="chqBank"></label><label>สาขา<input name="chqBranch"></label></div>' +
    '<h3>รายการใบส่งของที่ชำระ</h3>' + (list.length ? '<table><tr><th>เลขที่</th><th>ครบกำหนด</th><th>ค้างชำระ</th><th>จ่ายเต็ม</th><th>ยอดรับชำระ</th></tr>' +
      list.map(i => { const on = bl && bl.invIds.includes(i.id); return '<tr><td>' + esc(i.no) + '</td><td class="c">' + thDate(i.due) + '</td><td class="r">' + fmt(outOf(i)) + '</td><td class="c"><input type="checkbox" onchange="rcFull(this,\'' + i.id + '\',' + outOf(i) + ')"' + (on ? ' checked' : '') + '></td><td class="r"><input type="number" step="0.01" min="0" max="' + outOf(i) + '" class="al" id="al_' + i.id + '" data-id="' + i.id + '" value="' + (on ? outOf(i) : '') + '" oninput="rcCalc()" style="width:130px"></td></tr>'; }).join('') + '</table>' : '<p class="note">ลูกค้ารายนี้ไม่มียอดค้างชำระ</p>') +
    '<div class="frm" style="margin-top:10px"><label>ภาษีหัก ณ ที่จ่าย (ลูกค้าหักไว้)<input type="number" step="0.01" min="0" name="wht" value="' + dW + '" oninput="rcCalc()"></label><label>ส่วนลด / รายการหักอื่น (ส่วนลดการค้า เงินสด โปรโมชั่น)<input type="number" step="0.01" min="0" name="disc" value="' + dD + '" oninput="rcCalc()"></label><label>ผลต่างอื่น ๆ (+ รับเกิน / − รับขาด)<input type="number" step="0.01" name="diff" value="0" oninput="rcCalc()"></label><label>สาเหตุผลต่าง<input name="diffNote" placeholder="เช่น ปัดเศษ ค่าธรรมเนียมโอน"></label><label class="full">หมายเหตุ<input name="note"></label>' +
    (bl && bl.att ? '<p class="note full" style="grid-column:1/-1">ค่าหัก ณ ที่จ่ายและส่วนลดตั้งต้นมาจากรายละเอียดใบวางบิล ' + esc(bl.no) + ' แก้ไขได้</p>' : '') +
    '<label>ผู้ตรวจสอบ<input name="checker"></label><label>รับสุทธิ<input id="rcNet" readonly style="font-weight:700"></label></div>' +
    '<div class="bar" style="margin-top:14px"><button>บันทึกและออกใบเสร็จ</button><button type="button" class="sec" onclick="closeModal()">ยกเลิก</button></div></form>', true);
  rcCalc();
}
function rcMethod() { const m = document.querySelector('[name=method]').value; $('#chqBox').style.display = m === 'cheque' ? 'grid' : 'none'; }
function rcFull(cb, id, amt) { $('#al_' + id).value = cb.checked ? amt : ''; rcCalc(); }
function rcCalc() { let s = 0; document.querySelectorAll('.al').forEach(a => s += num(a.value)); const w = num(document.querySelector('[name=wht]').value) + num(document.querySelector('[name=disc]').value) - num(document.querySelector('[name=diff]').value); $('#rcNet').value = fmt(s - w) + '   (รวม ' + fmt(s) + ')'; }
function rcSave(e) {
  e.preventDefault(); const f = formData('f'), lines = []; let bad = false;
  document.querySelectorAll('.al').forEach(a => { const v = num(a.value); if (v > 0) { if (v > outOf(inv(a.dataset.id)) + 0.004) { alert('ยอดรับเกินยอดค้างชำระ ' + inv(a.dataset.id).no); bad = true; } lines.push({ invId: a.dataset.id, amount: v }); } });
  if (bad) return false;
  const gross = num(lines.reduce((s, l) => s + l.amount, 0)), wht = num(f.wht);
  if (!lines.length) { alert('กรุณาระบุยอดรับชำระ'); return false; }
  const disc = num(f.disc), diff = num(f.diff);
  if (wht + disc > gross + 0.004) { alert('ภาษีหัก ณ ที่จ่าย + ส่วนลด มากกว่ายอดรับชำระ'); return false; }
  if (gross - wht - disc + diff < 0) { alert('ยอดรับสุทธิติดลบ ตรวจสอบผลต่างอื่น ๆ'); return false; }
  if (db.receipts.some(r => r.no === f.no)) { alert('เลขที่ใบเสร็จซ้ำ'); return false; }
  const r = { id: uid(), no: f.no, date: f.date, custId: f.custId, billingId: f.billingId || null, lines, method: f.method, account: f.account, chqNo: f.chqNo || '', chqDate: f.chqDate || '', chqBank: f.chqBank || '', chqBranch: f.chqBranch || '', wht, disc, diff, diffNote: f.diffNote || '', net: num(gross - wht - disc + diff), note: f.note, checker: f.checker, void: false, depDate: '' };
  db.receipts.push(r); postReceipt(r); save(); closeModal(); render(); rcPrint(r.id); return false;
}
function rcVoid(id) {
  const r = db.receipts.find(x => x.id === id);
  if (confirm('ยกเลิกใบเสร็จ ' + r.no + ' ? ยอดลูกหนี้จะกลับมาค้างชำระ และรายการบัญชีจะถูกลบ')) { r.void = true; unpost('rc', id); unpost('dep', id); save(); render(); }
}
function rcDeposit(id) {
  const r = db.receipts.find(x => x.id === id), d0 = prompt('วันที่นำฝากเช็ค (วว/ดด/ปปปป)', dispDate(today())), d = parseDisp(d0);
  if (d0 && !d) alert('รูปแบบวันที่ไม่ถูกต้อง'); if (!d) return; r.depDate = d; postDeposit(r); save(); render();
}
function rcPrint(id) {
  const r = db.receipts.find(x => x.id === id), c = cust(r.custId), gross = r.lines.reduce((s, l) => s + l.amount, 0);
  printHTML(docHead('ใบเสร็จรับเงิน', true) + (r.void ? '<h1 style="color:red">** ยกเลิก **</h1>' : '') + '<div class="hd"><div><b>ได้รับเงินจาก:</b> ' + esc(c.name) + '<br>' + esc(c.addr) + '<br>' + (c.tax ? 'เลขผู้เสียภาษี ' + esc(c.tax) + ' ' : '') + '(' + esc(c.branch || 'สำนักงานใหญ่') + ')</div>' +
    '<div style="text-align:right">เลขที่ ' + esc(r.no) + '<br>วันที่ ' + thDate(r.date) + '</div></div>' +
    '<table style="margin-top:10px" data-cont="' + esc('ใบเสร็จรับเงิน เลขที่ ' + r.no + ' · ' + c.name) + '"><tr><th>ลำดับ</th><th>ชำระค่าใบส่งของเลขที่</th><th>วันที่</th><th>จำนวนเงิน</th></tr>' +
    r.lines.map((l, n) => { const i = inv(l.invId); return '<tr><td class="c">' + (n + 1) + '</td><td>' + esc(i.no) + '</td><td class="c">' + thDate(i.date) + '</td><td class="r">' + fmt(l.amount) + '</td></tr>'; }).join('') +
    '<tr><td colspan="3" class="r">รวมรับชำระ</td><td class="r">' + fmt(gross) + '</td></tr>' + (r.diff ? '<tr><td colspan="3" class="r">' + (r.diff > 0 ? 'บวก' : 'หัก') + ' ผลต่างอื่น ๆ' + (r.diffNote ? ' (' + esc(r.diffNote) + ')' : '') + '</td><td class="r">' + (r.diff > 0 ? fmt(r.diff) : '(' + fmt(-r.diff) + ')') + '</td></tr>' : '') + (r.disc ? '<tr><td colspan="3" class="r">หัก ส่วนลด</td><td class="r">(' + fmt(r.disc) + ')</td></tr>' : '') + (r.wht ? '<tr><td colspan="3" class="r">หัก ภาษีเงินได้ ณ ที่จ่าย</td><td class="r">(' + fmt(r.wht) + ')</td></tr>' : '') +
    '<tr class="tot"><td colspan="3" class="r">รับเงินสุทธิ</td><td class="r">' + fmt(r.net) + '</td></tr></table><p>(' + bahtText(r.net) + ')</p>' +
    '<p>ชำระโดย: ' + METHOD[r.method] + (r.method === 'cheque' ? ' เลขที่เช็ค ' + esc(r.chqNo) + ' ธนาคาร ' + esc(r.chqBank) + ' สาขา ' + esc(r.chqBranch) + ' ลงวันที่ ' + thDate(r.chqDate) : '') + (r.note ? '<br>หมายเหตุ: ' + esc(r.note) : '') + '</p>' +
    '<div class="sign"><div>ผู้ชำระเงิน</div><div>ผู้รับเงิน / วันที่</div></div>');
}

/* รายงานวางบิลและเก็บเงิน (ตามฟอร์มเดิม) */
let repMonth = today().slice(0, 7);
function repData() {
  const start = repMonth + '-01', bills = db.billings.filter(b => !b.void);
  const outAt = (b, asOf) => num(b.invIds.reduce((s, id) => s + (inv(id) ? Math.max(0, outOf(inv(id), asOf)) : 0), 0));
  const bf = num(bills.filter(b => b.date < start).reduce((s, b) => s + outAt(b, addDays(start, -1)), 0));
  const rows = bills.filter(b => b.date.startsWith(repMonth)).sort((a, b) => a.no.localeCompare(b.no)).map(b => {
    const rcs = liveReceipts().filter(r => r.lines.some(l => b.invIds.includes(l.invId))).sort((x, y) => x.date.localeCompare(y.date));
    return { b, rcs, c: cust(b.custId) };
  });
  return { bf, rows, total: num(rows.reduce((s, r) => s + r.b.total, 0)) };
}
function repHTML(forPrint) {
  const d = repData(), [y, m] = repMonth.split('-');
  let h = '<h3 style="margin:0">' + esc(db.company.name) + '</h3><div>รายงานการวางบิลและเก็บเงิน</div><b>สำหรับงวดประจำเดือน ' + THM[+m] + ' ' + (+y + 543) + '</b>' +
    '<div class="scroll"><table style="margin-top:8px"><tr><th>รหัส</th><th>ชื่อลูกค้า</th><th>จำนวน</th><th>ใบวางบิลเลขที่</th><th>จำนวนเงิน</th><th>ผู้ตรวจสอบ</th><th>วันที่รับเช็ค</th><th>เช็คลงวันที่</th><th>ธนาคาร</th><th>สาขา</th><th>เลขที่เช็ค</th><th>จำนวนเงินสุทธิ</th><th>ใบเสร็จรับทราบ</th><th>เพื่อเข้าบัญชี</th></tr>' +
    '<tr><td></td><td><b>ยอดยกมา</b></td><td></td><td></td><td class="r"><b>' + fmt(d.bf) + '</b></td><td colspan="9"></td></tr>';
  d.rows.forEach(x => {
    const r = x.rcs[0] || {}, net = x.rcs.reduce((s, q) => s + q.net, 0);
    h += '<tr><td>' + esc(x.c.code) + '</td><td>' + esc(x.c.name) + '</td><td class="c">' + x.b.invIds.length + '</td><td>' + esc(x.b.no) + '</td><td class="r">' + fmt(x.b.total) + '</td><td>' + esc(r.checker || '') + '</td><td class="c">' + thDate(r.date) + '</td><td class="c">' + thDate(r.chqDate) +
      '</td><td>' + esc(r.chqBank || '') + '</td><td>' + esc(r.chqBranch || '') + '</td><td>' + esc(r.chqNo || '') + '</td><td class="r">' + (x.rcs.length ? fmt(net) : '') + '</td><td>' + esc(x.rcs.map(q => q.no).join(', ')) + '</td><td>' + esc(r.account ? r.account + ' ' + acct(r.account) : '') + '</td></tr>';
  });
  const coll = d.rows.reduce((s, x) => s + x.rcs.reduce((a, q) => a + q.net, 0), 0);
  h += '<tr class="tot"><td colspan="3"></td><td class="r">รวมเงินสุทธิ</td><td class="r">' + fmt(d.total) + '</td><td colspan="6" class="r">รวมรับสุทธิ</td><td class="r">' + fmt(coll) + '</td><td colspan="2"></td></tr></table></div>' +
    '<table style="width:auto;margin-top:8px"><tr class="tot"><td>ยอดรวมทั้งหมด (ยกมา + วางบิลงวดนี้)</td><td class="r">' + fmt(d.bf + d.total) + '</td></tr></table>';
  if (forPrint) h += '<div class="sign"><div>ผู้จัดทำ</div><div>ผู้ตรวจสอบ</div><div>ผู้อนุมัติ</div></div>';
  return h;
}
V.rep = function () {
  return '<h2>รายงานวางบิลและเก็บเงิน</h2><div class="bar"><label>เดือน <input type="month" value="' + repMonth + '" onchange="repMonth=this.value;render()"></label><button onclick="printHTML(repHTML(true),true)">พิมพ์</button><button class="sec" onclick="repCsv()">ส่งออก CSV</button></div>' + repHTML(false);
};
function repCsv() {
  const d = repData(), L = [['รหัส', 'ชื่อลูกค้า', 'จำนวน', 'ใบวางบิลเลขที่', 'จำนวนเงิน', 'ผู้ตรวจสอบ', 'วันที่รับเช็ค', 'เช็คลงวันที่', 'ธนาคาร', 'สาขา', 'เลขที่เช็ค', 'จำนวนเงินสุทธิ', 'ใบเสร็จ', 'เข้าบัญชี'], ['', 'ยอดยกมา', '', '', d.bf]];
  d.rows.forEach(x => { const r = x.rcs[0] || {}; L.push([x.c.code, x.c.name, x.b.invIds.length, x.b.no, x.b.total, r.checker || '', r.date || '', r.chqDate || '', r.chqBank || '', r.chqBranch || '', r.chqNo || '', x.rcs.reduce((s, q) => s + q.net, 0), x.rcs.map(q => q.no).join(' '), r.account || '']); });
  L.push(['', '', '', 'รวมเงินสุทธิ', d.total], ['', '', '', 'ยอดรวมทั้งหมด', num(d.bf + d.total)]);
  download('report-billing-' + repMonth + '.csv', L.map(r => r.map(csvCell).join(',')).join('\r\n'));
}

/* อายุลูกหนี้ */
let agAsOf = today(), agDetail = false, agMode = 'due';
const BK = ['ยังไม่ถึงกำหนด', '1-30 วัน', '31-60 วัน', '61-90 วัน', 'เกิน 90 วัน'];
const bucket = d => d <= 0 ? 0 : d <= 30 ? 1 : d <= 60 ? 2 : d <= 90 ? 3 : 4;
function agData() {
  const m = {};
  db.invoices.filter(i => !i.void && i.date <= agAsOf).forEach(i => {
    const o = outOf(i, agAsOf); if (Math.abs(o) <= 0.004) return;
    const days = diffDays(agAsOf, i.due), ym = i.date.slice(0, 7), g = m[i.custId] = m[i.custId] || { c: cust(i.custId), b: [0, 0, 0, 0, 0], m: {}, items: [] };
    g.b[bucket(days)] += o; g.m[ym] = (g.m[ym] || 0) + o; g.items.push({ i, o, days, ym });
  });
  return Object.values(m).sort((a, b) => a.c.code.localeCompare(b.c.code));
}
function agCols(d) {
  if (agMode === 'due') return BK.map(l => ({ l }));
  const s = new Set(); d.forEach(g => Object.keys(g.m).forEach(k => s.add(k)));
  return [...s].sort().map(k => ({ l: k.slice(5) + '/' + (+k.slice(0, 4) + 543), k }));
}
const agVals = (g, cols) => agMode === 'due' ? g.b : cols.map(c => g.m[c.k] || 0);
function agHTML() {
  const d = agData(), cols = agCols(d), n = cols.length, tot = new Array(n).fill(0);
  let h = '<h3 style="margin:0">' + esc(db.company.name) + '</h3><b>รายงานอายุลูกหนี้ ณ วันที่ ' + thDate(agAsOf) + '</b> <span class="note">(' + (agMode === 'due' ? 'นับอายุจากวันครบกำหนดชำระ' : 'แยกตามเดือนที่ขาย') + ')</span><div class="scroll"><table style="margin-top:8px"><tr><th>รหัส</th><th>ชื่อลูกค้า</th>' + cols.map(c => '<th>' + c.l + '</th>').join('') + '<th>รวม</th></tr>';
  d.forEach(g => {
    const v = agVals(g, cols); v.forEach((x, k) => tot[k] += x);
    h += '<tr><td>' + esc(g.c.code) + '</td><td>' + esc(g.c.name) + '</td>' + v.map(x => '<td class="r">' + (x ? fmt(x) : '-') + '</td>').join('') + '<td class="r"><b>' + fmt(v.reduce((a, b) => a + b, 0)) + '</b></td></tr>';
    if (agDetail) g.items.sort((a, b) => a.i.due.localeCompare(b.i.due)).forEach(x => {
      const at = agMode === 'due' ? bucket(x.days) : cols.findIndex(c => c.k === x.ym);
      h += '<tr style="color:#555"><td></td><td>&nbsp;&nbsp;' + esc(x.i.no) + ' &nbsp; ครบกำหนด ' + thDate(x.i.due) + ' (' + (x.days > 0 ? 'เกิน ' + x.days : 'อีก ' + (-x.days)) + ' วัน)</td>' + cols.map((_, k) => '<td class="r">' + (at === k ? fmt(x.o) : '') + '</td>').join('') + '<td class="r">' + fmt(x.o) + '</td></tr>';
    });
  });
  const T = tot.reduce((a, b) => a + b, 0);
  h += '<tr class="tot"><td colspan="2" class="r">รวมทั้งสิ้น</td>' + tot.map(v => '<td class="r">' + fmt(v) + '</td>').join('') + '<td class="r">' + fmt(T) + '</td></tr>' +
    '<tr><td colspan="2" class="r note">สัดส่วน %</td>' + tot.map(v => '<td class="r note">' + (T ? (v / T * 100).toFixed(1) : '0.0') + '%</td>').join('') + '<td></td></tr></table></div>';
  const gl = db.journals.filter(j => j.date <= agAsOf).reduce((s, j) => s + j.lines.filter(l => l.acc === '1131').reduce((a, l) => a + num(l.dr) - num(l.cr), 0), 0);
  h += '<p class="note">ยอดลูกหนี้การค้าในบัญชี 1131 (สมุดรายวัน) ณ วันที่นี้: ' + fmt(gl) + ' &nbsp;' + (Math.abs(gl - T) < 0.01 ? '✔ ตรงกับรายงานอายุลูกหนี้' : '<span class="neg">✘ ไม่ตรง ผลต่าง ' + fmt(gl - T) + ' (อาจมีรายการบัญชีที่บันทึกเอง)</span>') + '</p>';
  return h;
}
V.aging = function () {
  return '<h2>รายงานอายุลูกหนี้</h2><div class="bar"><label>ณ วันที่ <input type="text" data-dt="1" inputmode="numeric" maxlength="10" placeholder="วว/ดด/ปปปป" value="' + agAsOf + '" onchange="agAsOf=parseDisp(this.value)||agAsOf;render()"></label>' +
    '<select onchange="agMode=this.value;render()"><option value="due"' + (agMode === 'due' ? ' selected' : '') + '>แบ่งตามช่วงวันเกินกำหนด</option><option value="month"' + (agMode === 'month' ? ' selected' : '') + '>แบ่งตามเดือนที่ขาย</option></select>' +
    '<label><input type="checkbox" ' + (agDetail ? 'checked' : '') + ' onchange="agDetail=this.checked;render()"> แสดงรายใบส่งของ</label>' +
    '<button onclick="printHTML(agHTML(),true)">พิมพ์</button><button class="sec" onclick="agCsv()">ส่งออก CSV</button></div>' + agHTML();
};
function agCsv() {
  const d = agData(), cols = agCols(d), L = [['รหัส', 'ชื่อลูกค้า'].concat(cols.map(c => c.l), ['รวม'])];
  d.forEach(g => { const v = agVals(g, cols); L.push([g.c.code, g.c.name].concat(v, [v.reduce((a, b) => a + b, 0)])); });
  download('ar-aging-' + agAsOf + '.csv', L.map(r => r.map(csvCell).join(',')).join('\r\n'));
}

/* บัญชี */
let jrMonth = '';
V.jr = function () {
  const list = db.journals.filter(j => !jrMonth || j.date.startsWith(jrMonth)).sort((a, b) => a.date.localeCompare(b.date) || a.ref.localeCompare(b.ref));
  const SRC = { cdn: 'ลด/เพิ่มหนี้', inv: 'ขายเชื่อ', rc: 'รับชำระ', dep: 'นำฝากเช็ค', man: 'ปรับปรุง' };
  let dr = 0, cr = 0;
  return '<h2>สมุดรายวัน</h2><div class="bar"><label>เดือน <input type="month" value="' + jrMonth + '" onchange="jrMonth=this.value;render()"></label><button onclick="jrForm()">+ บันทึกรายการปรับปรุง</button><button class="sec" onclick="jrCsv()">ส่งออก CSV</button></div>' +
    '<table><tr><th>วันที่</th><th>เลขที่อ้างอิง</th><th>ประเภท</th><th>บัญชี</th><th>เดบิต</th><th>เครดิต</th><th></th></tr>' +
    list.map(j => j.lines.map((l, k) => { dr += num(l.dr); cr += num(l.cr); return '<tr>' + (k === 0 ? '<td class="c" rowspan="' + j.lines.length + '">' + thDate(j.date) + '</td><td rowspan="' + j.lines.length + '">' + esc(j.ref) + '<br><span class="note">' + esc(j.desc) + '</span></td><td class="c" rowspan="' + j.lines.length + '">' + SRC[j.src] + '</td>' : '') +
      '<td style="padding-left:' + (num(l.cr) ? 30 : 8) + 'px">' + l.acc + ' ' + esc(acct(l.acc)) + '</td><td class="r">' + (num(l.dr) ? fmt(l.dr) : '') + '</td><td class="r">' + (num(l.cr) ? fmt(l.cr) : '') + '</td>' +
      (k === 0 ? '<td class="c" rowspan="' + j.lines.length + '">' + (j.src === 'man' ? '<button class="sm red" onclick="jrDel(\'' + j.id + '\')">ลบ</button>' : '') + '</td>' : '') + '</tr>'; }).join('')).join('') +
    '<tr class="tot"><td colspan="4" class="r">รวม</td><td class="r">' + fmt(dr) + '</td><td class="r">' + fmt(cr) + '</td><td></td></tr></table>';
};
function jrCsv() {
  const L = [['วันที่', 'เลขที่', 'คำอธิบาย', 'รหัสบัญชี', 'ชื่อบัญชี', 'เดบิต', 'เครดิต']];
  db.journals.slice().sort((a, b) => a.date.localeCompare(b.date)).forEach(j => j.lines.forEach(l => L.push([j.date, j.ref, j.desc, l.acc, acct(l.acc), num(l.dr), num(l.cr)])));
  download('journal.csv', L.map(r => r.map(csvCell).join(',')).join('\r\n'));
}
function jrForm() {
  const ao = db.accounts.map(a => '<option value="' + a.code + '">' + a.code + ' ' + esc(a.name) + '</option>').join('');
  modal('<h2>บันทึกรายการปรับปรุง (ทั่วไป)</h2><form id="f" onsubmit="return jrSave(event)"><div class="frm"><label>วันที่<input type="text" data-dt="1" inputmode="numeric" maxlength="10" placeholder="วว/ดด/ปปปป" name="date" value="' + today() + '" required></label><label>เลขที่อ้างอิง<input name="ref" value="JV-' + Date.now().toString().slice(-6) + '"></label><label class="full">คำอธิบาย<input name="desc"></label></div>' +
    '<table style="margin-top:10px"><tr><th>บัญชี</th><th>เดบิต</th><th>เครดิต</th></tr>' + [0, 1, 2, 3].map(k => '<tr><td><select name="a' + k + '"><option value="">-</option>' + ao + '</select></td><td><input type="number" step="0.01" name="d' + k + '"></td><td><input type="number" step="0.01" name="c' + k + '"></td></tr>').join('') +
    '</table><div class="bar" style="margin-top:14px"><button>บันทึก</button><button type="button" class="sec" onclick="closeModal()">ยกเลิก</button></div></form>');
}
function jrSave(e) {
  e.preventDefault(); const f = formData('f'), L = [];
  for (let k = 0; k < 4; k++) if (f['a' + k] && (num(f['d' + k]) || num(f['c' + k]))) L.push({ acc: f['a' + k], dr: num(f['d' + k]), cr: num(f['c' + k]) });
  const dr = num(L.reduce((s, l) => s + l.dr, 0)), cr = num(L.reduce((s, l) => s + l.cr, 0));
  if (L.length < 2 || dr !== cr) { alert('เดบิตต้องเท่ากับเครดิต (เดบิต ' + fmt(dr) + ' / เครดิต ' + fmt(cr) + ')'); return false; }
  db.journals.push({ id: uid(), src: 'man', srcId: '', date: f.date, ref: f.ref, desc: f.desc, lines: L }); save(); closeModal(); render(); return false;
}
function jrDel(id) { if (confirm('ลบรายการ?')) { db.journals = db.journals.filter(j => j.id !== id); save(); render(); } }

V.coa = function () {
  return '<h2>ผังบัญชี</h2><div class="bar"><button onclick="coaForm()">+ เพิ่มบัญชี</button></div><p class="note">เพิ่มบัญชีธนาคารเป็นรหัส 1102x เพื่อให้เลือกเป็น "เข้าบัญชี" ตอนรับชำระ เช่น 1102-1 ธ.กสิกรไทย</p><table><tr><th>รหัส</th><th>ชื่อบัญชี</th><th>หมวด</th><th></th></tr>' +
    db.accounts.slice().sort((a, b) => a.code.localeCompare(b.code)).map(a => '<tr><td>' + a.code + '</td><td>' + esc(a.name) + '</td><td>' + TYPE_NAME[a.type] + '</td><td class="c">' + (ACC_DEFAULT.some(d => d[0] === a.code) ? '' : '<button class="sm red" onclick="coaDel(\'' + a.code + '\')">ลบ</button>') + '</td></tr>').join('') + '</table>';
};
function coaForm() {
  modal('<h2>เพิ่มบัญชี</h2><form id="f" onsubmit="return coaSave(event)"><div class="frm"><label>รหัส<input name="code" required></label><label>หมวด<select name="type">' + Object.keys(TYPE_NAME).map(k => '<option value="' + k + '">' + TYPE_NAME[k] + '</option>').join('') + '</select></label><label class="full">ชื่อบัญชี<input name="name" required></label></div><div class="bar" style="margin-top:14px"><button>บันทึก</button><button type="button" class="sec" onclick="closeModal()">ยกเลิก</button></div></form>');
}
function coaSave(e) { e.preventDefault(); const f = formData('f'); if (db.accounts.some(a => a.code === f.code)) { alert('รหัสซ้ำ'); return false; } db.accounts.push(f); save(); closeModal(); render(); return false; }
function coaDel(c) { if (db.journals.some(j => j.lines.some(l => l.acc === c))) { alert('บัญชีนี้มีรายการแล้ว ลบไม่ได้'); return; } db.accounts = db.accounts.filter(a => a.code !== c); save(); render(); }

/* ตั้งค่า */
V.set = function () {
  const c = db.company;
  return '<h2>ตั้งค่า / สำรองข้อมูล</h2><form id="f" onsubmit="return setSave(event)"><div class="frm" style="max-width:680px"><label class="full">ชื่อบริษัท<input name="name" value="' + esc(c.name) + '"></label><label class="full">ที่อยู่<textarea name="addr" rows="2">' + esc(c.addr) + '</textarea></label>' +
    '<label>เลขประจำตัวผู้เสียภาษี<input name="tax" value="' + esc(c.tax) + '"></label><label>สำนักงานใหญ่ / สาขา<input name="branch" placeholder="สำนักงานใหญ่ หรือ สาขา 00001" value="' + esc(c.branch || 'สำนักงานใหญ่') + '"></label><label>โทร<input name="tel" value="' + esc(c.tel) + '"></label>' +
    '<label>จดภาษีมูลค่าเพิ่ม<select name="vatReg"><option value="no"' + (vatReg() ? '' : ' selected') + '>ยังไม่เข้าระบบภาษีมูลค่าเพิ่ม</option><option value="yes"' + (vatReg() ? ' selected' : '') + '>เข้าระบบภาษีมูลค่าเพิ่ม</option></select></label>' +
    '<label>อักษรนำหน้า ใบส่งของ<input name="pi" value="' + esc(db.prefix.inv) + '"></label><label>อักษรนำหน้า ใบแจ้งหนี้<input name="pn" value="' + esc(db.prefix.ntc || 'IN') + '"></label><label>อักษรนำหน้า ใบกำกับภาษี<input name="pt" value="' + esc(db.prefix.tax || 'TX') + '"></label><label>อักษรนำหน้า ใบวางบิล<input name="pb" value="' + esc(db.prefix.bil) + '"></label><label>อักษรนำหน้า ใบเสร็จ<input name="pr" value="' + esc(db.prefix.rc) + '"></label></div>' +
    '<div class="bar" style="margin-top:12px"><button>บันทึกการตั้งค่า</button></div></form><h3>ข้อมูล</h3><div class="bar"><button class="sec" onclick="backup()">สำรองข้อมูล (JSON)</button><label class="btn sec" style="border:1px solid var(--pri);color:var(--pri);background:#fff">นำเข้าข้อมูลสำรอง<input type="file" accept=".json" hidden onchange="restore(this)"></label>' +
    '<button class="sec" onclick="sample()">ล้างข้อมูล แล้วโหลดข้อมูลทดสอบ</button><button class="red" onclick="resetAll()">ล้างข้อมูลทั้งหมด</button></div><p class="note">ข้อมูลเก็บในเบราว์เซอร์ของเครื่องนี้ (localStorage) ควรสำรองข้อมูลเป็นระยะ</p>';
};
function setSave(e) { e.preventDefault(); const f = formData('f'); db.company = { name: f.name, addr: f.addr, tax: f.tax, tel: f.tel, branch: f.branch || 'สำนักงานใหญ่', vatReg: f.vatReg === 'no' ? 'no' : 'yes' }; db.prefix = { inv: f.pi || 'IV', bil: f.pb || 'BL', rc: f.pr || 'RC', tax: f.pt || 'TX', ntc: f.pn || 'IN' }; save(); alert('บันทึกแล้ว'); return false; }
function backup() { download('ar-backup-' + today() + '.json', JSON.stringify(db), 'application/json'); }
function restore(inp) {
  const f = inp.files[0]; if (!f) return; const rd = new FileReader();
  rd.onload = () => { try { const d = JSON.parse(String(rd.result).replace(/^﻿/, '')); if (!d.customers) throw 0; if (confirm('แทนที่ข้อมูลปัจจุบันด้วยข้อมูลสำรอง?')) { db = Object.assign(defaults(), d); save(); render(); } } catch (e) { alert('ไฟล์ไม่ถูกต้อง'); } };
  rd.readAsText(f);
}
function resetAll() { if (confirm('ล้างข้อมูลทั้งหมด? ไม่สามารถกู้คืนได้') && confirm('ยืนยันอีกครั้ง')) { db = defaults(); save(); render(); } }
/* ลูกค้าตัวอย่างตามไฟล์ customer-import-template.csv (รหัส, ชื่อ, ที่อยู่, เลขผู้เสียภาษี, สำนักงานใหญ่/สาขา, โทร, ช่องอื่น ๆ) — ใช้กับ ล้างข้อมูล แล้วโหลดข้อมูลทดสอบ */
const TEST_CUSTOMERS = [
  ['T006', 'บริษัท ตัวอย่าง จำกัด', '123 ถ.สุขุมวิท กรุงเทพฯ', '0105500000000', 'สำนักงานใหญ่', '02-000-0000', { credit: 30, vatType: 'V', sched: 'ทุกวันที่ 1-5 ของเดือนถัดไป', cond: '', docs: 'ใบวางบิล+ใบส่งของต้นฉบับ+ใบกำกับภาษี', place: 'ตามที่อยู่ในใบวางบิล' }]
];
/* ล้างข้อมูลทั้งหมด แล้วสร้างข้อมูลทดสอบ (ครบทุกขั้นตอน: ใบส่งของ → ใบกำกับภาษี → ใบวางบิล+เอกสารประกอบ → รับชำระ/นำฝากเช็ค/ใบลดหนี้) */
function sample() {
  if ((db.customers.length || db.invoices.length) && !(confirm('ล้างข้อมูลทั้งหมดที่มีอยู่ แล้วโหลดข้อมูลทดสอบ?\n(ข้อมูลเดิมกู้คืนไม่ได้ — ควรกด "สำรองข้อมูล (JSON)" ก่อน)') && confirm('ยืนยันอีกครั้ง: ล้างแล้วโหลดข้อมูลทดสอบ'))) return;
  const keep = { company: db.company, prefix: db.prefix }; db = defaults(); db.company = Object.assign(db.company, keep.company, { vatReg: 'yes' }); db.prefix = Object.assign(db.prefix, keep.prefix);
  if (!db.company.addr) Object.assign(db.company, { addr: '99/9 ถ.พระราม 2 ต.ท่าทราย อ.เมือง จ.สมุทรสาคร 74000', tax: '0105500000001', tel: '034-000-000', branch: 'สำนักงานใหญ่' });
  const t = today(), D = n => addDays(t, -n), sum = (L, k) => num(L.reduce((s, x) => s + x[k || 'total'], 0));
  const tc = {}; TEST_CUSTOMERS.forEach(r => tc[r[0]] = r);
  const mkC = o => { const r = tc[o.code] || [], c = Object.assign({ id: uid(), addr: r[2] || '', tax: r[3] || '', tel: r[5] || '', credit: 30, branch: 'สำนักงานใหญ่' }, o, r[1] ? { name: r[1] } : {}); if (r[2]) c.addr = r[2]; delete tc[o.code]; db.customers.push(c); return c; };
  const c1 = mkC({ code: 'T001', name: 'บริษัท ลูกค้าตัวอย่าง ก จำกัด', addr: '10 ถ.เพชรเกษม กรุงเทพฯ 10160', tax: '0105511100011', tel: '02-111-1111', vatType: 'V', cash: true, t1: true, sched: 'ทุกวันที่ 1-5 ของเดือนถัดไป', docs: 'ใบวางบิล+ใบส่งของต้นฉบับ+ใบกำกับภาษี' });
  const c2 = mkC({ code: 'T002', name: 'ห้างหุ้นส่วนจำกัด ลูกค้าตัวอย่าง ข', addr: '25 ถ.ศรีนครินทร์ สมุทรปราการ 10270', tax: '0113500022222', tel: '02-222-2222', credit: 45, vatType: 'N+V', t3: true, branch: 'สาขา 00001' });
  const c3 = mkC({ code: 'T003', name: 'คุณลูกค้าตัวอย่าง ค', addr: '7 ถ.บางนา-ตราด กรุงเทพฯ 10260', tel: '081-333-3333', vatType: 'N' });
  const c4 = mkC({ code: 'T004', name: 'บริษัท ลูกค้าตัวอย่าง ง จำกัด', addr: '88 ถ.พุทธมณฑลสาย 2 นครปฐม 73170', tax: '0735500044444', tel: '034-444-444', credit: 60, vatType: 'V', vfPct: 0.04, vfNote: 'Vat Free 4%' });
  const mk = (c, n, base, desc) => { const date = D(n), i = { id: uid(), no: nextNo('inv', date), date, custId: c.id, desc, base: num(base), vatRate: 0, vat: 0, total: num(base), creditDays: c.credit, due: addDays(date, c.credit), revAcc: '4101', billingId: null, taxId: null, void: false }; db.invoices.push(i); postInvoice(i); return i; };
  const mkTax = (c, n, L) => {
    const date = D(n), base = sum(L, 'base'), add = num(base * 0.07), tx = { id: uid(), no: nextNo('tax', date), date, custId: c.id, invIds: L.map(i => i.id), base, vat: add, total: num(base + add), adj: [], void: false }; let left = add;
    L.forEach((i, k) => { const v = k === L.length - 1 ? left : num(i.base * 0.07); left = num(left - v); i.vat = v; i.total = num(i.base + v); i.vatRate = 7; i.taxId = tx.id; tx.adj.push({ id: i.id, v }); postInvoice(i); });
    db.taxes.push(tx); return tx;
  };
  const mkB = (c, n, L, att) => { const date = D(n), b = { id: uid(), no: nextNo('bil', date), date, custId: c.id, dueDate: addDays(date, c.credit), note: '', invIds: L.map(i => i.id), total: sum(L), void: false }; db.billings.push(b); L.forEach(i => i.billingId = b.id); if (att) { b.att = Object.assign({}, ATT_DEF, att); applyBillVat(b, b.att); } return b; };
  const mkR = (c, n, lines, o) => {
    o = o || {}; const date = D(n), gross = num(lines.reduce((s, l) => s + l.amount, 0)), wht = o.wht || 0, disc = o.disc || 0, diff = o.diff || 0;
    const r = { id: uid(), no: nextNo('rc', date), date, custId: c.id, billingId: o.b ? o.b.id : null, lines, method: o.method || 'cash', account: o.account || '', chqNo: o.chqNo || '', chqDate: o.chqNo ? D(o.chqN || 0) : '', chqBank: o.bank || '', chqBranch: '', wht, disc, diff, diffNote: o.diffNote || '', net: num(gross - wht - disc + diff), note: o.note || '', checker: '', void: false, depDate: '' };
    db.receipts.push(r); postReceipt(r); if (o.dep != null) { r.depDate = D(o.dep); postDeposit(r); } return r;
  };
  /* ลูกค้าสมมติที่เหลือ (ยังไม่มีเอกสาร) */
  Object.values(tc).forEach(r => db.customers.push(Object.assign({ id: uid(), code: r[0], name: r[1], addr: r[2], tax: r[3], branch: r[4], tel: r[5], credit: 30, vatType: r[3] ? 'V' : 'N' }, r[6] || {})));
  /* A: T001 — ใบส่งของ 3 ใบ → ใบกำกับภาษี → ใบวางบิล (โปรโมชั่น) → รับโอน หัก ณ ที่จ่าย + ส่วนลด + ค่าธรรมเนียม (ชำระครบ) */
  const A = [mk(c1, 80, 180000, 'ผ้าฝ้ายพิมพ์ลาย'), mk(c1, 76, 95000.5, 'ผ้าโพลีเอสเตอร์'), mk(c1, 74, 60000.25, 'งานย้อมสีพิเศษ')]; mkTax(c1, 70, A);
  const bA = mkB(c1, 65, A, { promos: [{ l: 'โปรโมชั่นสิ้นปี', amt: 10000 }], bank: 'ธนาคารกสิกรไทย 000-0-00000-0', maker: 'ฝ่ายบัญชี' }), mA = calcBill(bA, bA.att), gA = sum(A);
  mkR(c1, 40, A.map(i => ({ invId: i.id, amount: i.total })), { b: bA, method: 'transfer', account: '1102', wht: mA.wht, disc: num(gA - mA.wht - mA.F27), diff: -35, diffNote: 'ค่าธรรมเนียมโอน' });
  /* B: T001 — ใบส่งของที่ยังไม่ออกใบกำกับภาษี/ไม่วางบิล + ค้างเก่า */
  mk(c1, 20, 120000, 'ผ้าฝ้ายพิมพ์ลาย'); mk(c1, 12, 45000, 'ผ้าสำลี'); mk(c1, 130, 25000, 'ค้างชำระนาน');
  /* C: T002 (N+V) — ใบวางบิลขอ VAT เฉพาะบางส่วน → รับเช็คนำฝากแล้ว 1 ใบ + เช็คยังไม่นำฝาก */
  const C = [mk(c2, 55, 250000, 'ผ้าถัก'), mk(c2, 50, 80000, 'ผ้าตาข่าย')];
  const bC = mkB(c2, 45, C, { vatReq: 200000, other1: [{ l: 'ค่าขนส่ง', amt: 1500 }], bank: 'ธนาคารกรุงเทพ 111-1-11111-1', maker: 'ฝ่ายบัญชี' });
  mkR(c2, 20, [{ invId: C[0].id, amount: C[0].total }], { b: bC, method: 'cheque', chqNo: 'CH123456', chqN: 5, bank: 'กสิกรไทย', dep: 15, wht: 0 });
  mkR(c2, 6, [{ invId: C[1].id, amount: 30000 }], { b: bC, method: 'cheque', chqNo: 'CH123457', chqN: -10, bank: 'กรุงเทพ', note: 'เช็คลงวันที่ล่วงหน้า ยังไม่นำฝาก' });
  /* D: T003 (ไม่มี VAT) — วางบิลแล้ว ชำระบางส่วน + ใบลดหนี้ + ค้างเกินกำหนด */
  const Dn = [mk(c3, 100, 30000, 'ผ้าพิมพ์'), mk(c3, 95, 15500.75, 'ผ้าพิมพ์ลายพิเศษ')], bD = mkB(c3, 90, Dn, { maker: 'ฝ่ายบัญชี' });
  mkR(c3, 60, [{ invId: Dn[0].id, amount: 20000 }], { b: bD });
  mk(c3, 40, -2500, 'ลดหนี้ — คืนสินค้า');
  /* E: T004 (Vat Free 4%) — ใบส่งของยังไม่วางบิล */
  mk(c4, 25, 500000, 'ผ้าซาติน'); mk(c4, 5, 80000, 'ผ้ายืด');
  save(); render();
}

/* ---------- นำเข้าใบส่งของจาก Excel / CSV ---------- */
function parseCSV(t) {
  const rows = []; let r = [], c = '', q = false;
  if (t.charCodeAt(0) === 0xfeff) t = t.slice(1);
  const l1 = t.split('\n')[0], delim = (l1.match(/\t/g) || []).length > (l1.match(/,/g) || []).length ? '\t' : ',';
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) { if (ch === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch; }
    else if (ch === '"') q = true;
    else if (ch === delim) { r.push(c); c = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && t[i + 1] === '\n') i++; r.push(c); c = ''; rows.push(r); r = []; }
    else c += ch;
  }
  if (c !== '' || r.length) { r.push(c); rows.push(r); }
  return rows;
}
async function inflateRaw(u8) {
  const ds = new DecompressionStream('deflate-raw'), w = ds.writable.getWriter(); w.write(u8); w.close();
  return new Uint8Array(await new Response(ds.readable).arrayBuffer());
}
let xlsxNames = [];
async function readXlsx(buf, sheetName) {
  const dv = new DataView(buf), u8 = new Uint8Array(buf), td = new TextDecoder();
  let e = u8.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('ไม่ใช่ไฟล์ xlsx');
  let p = dv.getUint32(e + 16, true); const n = dv.getUint16(e + 10, true), files = {};
  for (let k = 0; k < n; k++) {
    const method = dv.getUint16(p + 10, true), cs = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true);
    const name = td.decode(u8.subarray(p + 46, p + 46 + nl));
    const st = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true);
    files[name] = { method, data: u8.subarray(st, st + cs) }; p += 46 + nl + el + cl;
  }
  const get = async nm => { const f = files[nm]; if (!f) return null; return td.decode(f.method === 8 ? await inflateRaw(f.data) : f.data); };
  const dp = new DOMParser(), xml = s => dp.parseFromString(s, 'application/xml');
  const ss = [], sx = await get('xl/sharedStrings.xml');
  if (sx) xml(sx).querySelectorAll('si').forEach(si => ss.push([...si.querySelectorAll('t')].map(t => t.textContent).join('')));
  let sn = Object.keys(files).filter(x => /^xl\/worksheets\/sheet\d+\.xml$/.test(x)).sort((a, b) => parseInt(a.match(/\d+/)[0]) - parseInt(b.match(/\d+/)[0]))[0];
  try {
    const wb = xml(await get('xl/workbook.xml')), rel = xml(await get('xl/_rels/workbook.xml.rels')), sheets = [...wb.querySelectorAll('sheet')].map(s => ({ name: s.getAttribute('name'), rid: s.getAttribute('r:id') || s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') }));
    const target = rid => { const r = [...rel.querySelectorAll('Relationship')].find(x => x.getAttribute('Id') === rid); if (!r) return null; let t = r.getAttribute('Target'); return t.startsWith('/') ? t.slice(1) : 'xl/' + t; };
    xlsxNames = sheets.map(s => s.name);
    const pick = sheets.find(s => s.name === sheetName) || sheets[0]; if (pick && target(pick.rid) && files[target(pick.rid)]) sn = target(pick.rid);
  } catch (e) { xlsxNames = []; }
  if (!sn) throw new Error('ไม่พบชีต');
  const rows = [];
  xml(await get(sn)).querySelectorAll('sheetData > row').forEach(rw => {
    const row = [];
    rw.querySelectorAll('c').forEach(c => {
      const col = (c.getAttribute('r') || '').replace(/\d/g, ''); let idx = 0; for (const ch of col) idx = idx * 26 + ch.charCodeAt(0) - 64;
      const t = c.getAttribute('t'), v = c.querySelector('v'); let val = '';
      if (t === 's') val = ss[+v.textContent]; else if (t === 'inlineStr') val = [...c.querySelectorAll('t')].map(x => x.textContent).join(''); else if (v) val = v.textContent;
      row[idx ? idx - 1 : row.length] = val;
    });
    rows.push(Array.from(row, x => x == null ? '' : x));
  });
  return rows;
}
/* ---------- นำเข้า Excel / CSV (ใบส่งของ และ ลูกค้า) ---------- */
let impRows = [], impAll = [], impHdr = 0, impKind = 'inv', impBuf = null, impSheet = '';
async function readTable(f) {
  const buf = await f.arrayBuffer(); let rows; impBuf = null; xlsxNames = [];
  if (/\.xls[xm]$/i.test(f.name)) { impBuf = buf; rows = await readXlsx(buf); }
  else if (/\.xls$/i.test(f.name)) throw new Error('ไฟล์ .xls รุ่นเก่าไม่รองรับ กรุณาบันทึกเป็น .xlsx หรือ CSV');
  else { let s = new TextDecoder('utf-8').decode(buf); if (s.includes('�')) s = new TextDecoder('windows-874').decode(buf); rows = parseCSV(s); }
  return rows.filter(r => r.some(x => String(x).trim() !== ''));
}
function detectHeader(rows) {
  let best = 0, bc = -1;
  rows.slice(0, 10).forEach((r, i) => { const c = r.filter(x => String(x).trim() !== '' && isNaN(Number(String(x).replace(/,/g, '')))).length; if (c > bc) { bc = c; best = i; } });
  return best;
}
async function impOpen(inp, kind) {
  const f = inp.files[0]; inp.value = ''; if (!f) return;
  try {
    impAll = await readTable(f); if (impAll.length < 2) { alert('ไม่พบข้อมูล (ต้องมีแถวหัวตารางและข้อมูลอย่างน้อย 1 แถว)'); return; }
    impKind = kind; impSheet = xlsxNames[0] || '';
    const want = xlsxNames.find(n => (kind === 'cust' ? /ข้อมูลลูกค้า|customer/i : /รายงาน|invoice/i).test(n));
    if (want && want !== impSheet) { impSheet = want; impAll = (await readXlsx(impBuf, want)).filter(r => r.some(x => String(x).trim() !== '')); }
    impHdr = detectHeader(impAll); impShow();
  } catch (e) { alert('อ่านไฟล์ไม่สำเร็จ: ' + e.message); }
}
async function impSheetChange(name) {
  try { impSheet = name; impAll = (await readXlsx(impBuf, name)).filter(r => r.some(x => String(x).trim() !== '')); if (impAll.length < 2) { alert('ชีตนี้ไม่มีข้อมูล'); return; } impHdr = detectHeader(impAll); impShow(); } catch (e) { alert('อ่านชีตไม่สำเร็จ: ' + e.message); }
}
const importFile = inp => impOpen(inp, 'inv'), custImportFile = inp => impOpen(inp, 'cust');
const IMP = [['code', 'รหัสลูกค้า', /รหัส|code/i], ['name', 'ชื่อลูกค้า', /ชื่อ|name|customer|ลูกค้า/i], ['no', 'เลขที่ใบส่งของ', /ใบส่งสินค้า|เลขที่|invoice|inv|เอกสาร|no/i], ['date', 'วันที่', /วันที่|date/i],
['amount', 'จำนวนเงิน', /จำนวนเงิน|ยอด|amount|total|มูลค่า/i], ['desc', 'รายการ/หมายเหตุ', /รายการ|หมายเหตุ|desc|note/i], ['due', 'วันครบกำหนด (ถ้ามี)', /ครบกำหนด|due/i], ['bill', 'ใบวางบิลเลขที่ (สร้างใบวางบิลให้อัตโนมัติ)', /ใบวางบิล|billing/i],
['disc', 'ส่วนลด (หักจากมูลค่า)', /ส่วนลด|discount/i], ['ref', 'เลขที่อ้างอิงเอกสาร / ใบสั่งงาน', /อ้างอิงเอกสาร|ใบสั่งงาน|job/i], ['cancel', 'สถานะยกเลิก (ค่า C = ข้าม)', /^A$|ยกเลิก|cancel/i], ['pay', 'สถานะชำระ (P = ชำระแล้ว)', /^B$|สถานะ|status/i]];
const CIMP = [['code', 'รหัสลูกค้า', /รหัส|code/i], ['name', 'ชื่อลูกค้า', /ชื่อ|name/i], ['addr', 'ที่อยู่', /ที่อยู่|addr/i], ['tax', 'เลขประจำตัวผู้เสียภาษี', /ภาษี(?!.*vat)|tax/i], ['branch', 'สำนักงานใหญ่ / สาขา', /สาขา|สำนักงานใหญ่|branch/i], ['tel', 'โทร', /โทร|tel|phone/i], ['credit', 'เครดิต (วัน)', /เครดิต|credit/i],
['vatType', 'ประเภท VAT (N / V / N+V)', /ประเภท/i], ['vfPct', '% Vat Free', /%\s*vat\s*free|vat\s*free/i], ['vfNote', 'หมายเหตุ % Vat Free', /หมายเหตุ/i], ['cash', 'ส่วนลดเงินสด 5%', /ส่วนลดเงินสด|cash/i],
['t1', 'ส่วนลดการค้า 1%', /ส่วนลดการค้า|trade/i], ['t2', 'ส่วนลดการค้า 2%', /ส่วนลดการค้า|trade/i], ['t3', 'ส่วนลดการค้า 3%', /ส่วนลดการค้า|trade/i], ['t35', 'ส่วนลดการค้า 3.5%', /ส่วนลดการค้า|trade/i], ['t4', 'ส่วนลดการค้า 4%', /ส่วนลดการค้า|trade/i],
['sched', 'กำหนดรับวางบิล', /กำหนดรับวางบิล/i], ['cond', 'เงื่อนไขการรับวางบิล', /เงื่อนไข/i], ['docs', 'เอกสารที่ใช้วางบิล', /เอกสาร/i], ['place', 'สถานที่วางบิล', /สถานที่/i]];
function impShow() {
  impRows = impAll.slice(impHdr); const cfg = impKind === 'inv' ? IMP : CIMP, hd = impRows[0].map(x => String(x).trim()), used = new Set();
  /* เลขที่เอกสารเต็ม (เช่น SV0001/100001) ในคอลัมน์ "เลขที่อ้างอิง" ให้ใช้เป็นเลขที่ใบส่งของก่อน */
  const fullNo = impKind === 'inv' ? hd.findIndex(h => /^เลขที่อ้างอิง$/.test(h)) : -1; if (fullNo >= 0) used.add(fullNo);
  const guess = cfg.map(f => { if (f[0] === 'no' && fullNo >= 0) return fullNo; const k = hd.findIndex((h, i) => !used.has(i) && f[2].test(h)); if (k >= 0) used.add(k); return k; });
  const opt = g => '<option value="-1">- ไม่ใช้ -</option>' + hd.map((h, i) => '<option value="' + i + '"' + (i === g ? ' selected' : '') + '>' + esc(h || 'คอลัมน์ ' + (i + 1)) + '</option>').join('');
  modal('<h2>นำเข้า' + (impKind === 'inv' ? 'ใบส่งของ' : 'ลูกค้า') + ' (' + (impRows.length - 1) + ' แถว)</h2><div class="bar">' + (impBuf && xlsxNames.length > 1 ? '<label>ชีต <select onchange="impSheetChange(this.value)">' + xlsxNames.map(n => '<option' + (n === impSheet ? ' selected' : '') + '>' + esc(n) + '</option>').join('') + '</select></label>' : '') + '<label>แถวหัวตารางอยู่แถวที่<input type="number" min="1" max="' + impAll.length + '" value="' + (impHdr + 1) + '" style="width:70px" onchange="impHdr=Math.max(0,(+this.value||1)-1);impShow()"></label><span class="note">(ระบบเดาให้อัตโนมัติ)</span></div>' +
    '<form id="f" onsubmit="return ' + (impKind === 'inv' ? 'impRun' : 'custImportRun') + '(event)"><div class="frm">' + cfg.map((f, k) => '<label>' + f[1] + '<select name="' + f[0] + '">' + opt(guess[k]) + '</select></label>').join('') +
    (impKind === 'inv' ? '<label>รายการที่ชำระแล้ว (สถานะ P)<select name="paid"><option value="skip">ข้าม ไม่นำเข้า (นำเข้าเฉพาะที่ยังไม่ชำระ)</option><option value="open">นำเข้าเป็นลูกหนี้ค้างชำระ</option><option value="receipt">นำเข้า + ออกใบเสร็จเงินสดตัดชำระให้ (วันที่รับเงิน = วันที่ใบส่งของ)</option></select></label><label>จำนวนเงินในไฟล์เป็น<select name="mode"><option value="none">ไม่มี VAT (ยอดก่อน VAT — VAT คำนวณตอนวางบิลตามเงื่อนไขลูกค้า)</option><option value="incl">ยอดรวม VAT แล้ว (แยก VAT 7% ออก)</option><option value="excl">มูลค่าก่อน VAT (บวก VAT 7%)</option></select></label>' : '') + '</div>' +
    '<p class="note">' + (impKind === 'inv' ? 'ลูกค้าที่ยังไม่มีในระบบจะถูกสร้างใหม่ · เลขที่ซ้ำจะถูกข้าม · รายการที่สถานะ C (ยกเลิก) จะถูกข้าม · แถวที่มีแต่เลขที่อ้างอิงต่อจากใบส่งของ จะถูกรวมเข้าใบส่งของใบนั้น · แถวสรุปท้ายรายงานถูกข้ามอัตโนมัติ · ปี พ.ศ. (รวมปี 2 หลัก เช่น 69) แปลงเป็น ค.ศ. อัตโนมัติ · ถ้าเลือกคอลัมน์ใบวางบิล ระบบจะรวมใบส่งของเป็นใบวางบิลให้' : 'รหัสที่มีอยู่แล้วจะถูกอัปเดต (เฉพาะช่องที่ไม่ว่าง) · ถ้าไม่มีคอลัมน์เครดิต ใช้ 30 วัน · คอลัมน์สาขา: "สำนักงานใหญ่" / 0 / 00000 = สำนักงานใหญ่, ตัวเลข เช่น 2 = สาขา 00002 · คอลัมน์ส่วนลด: ค่า 1 หรือตัวเลขมากกว่า 0 = มีสิทธิ์') + '</p>' +
    '<div class="scroll"><table><tr>' + hd.map(h => '<th>' + esc(h) + '</th>').join('') + '</tr>' + impRows.slice(1, 6).map(r => '<tr>' + hd.map((_, i) => '<td>' + esc(r[i]) + '</td>').join('') + '</tr>').join('') + '</table></div>' +
    '<div class="bar" style="margin-top:14px"><button>นำเข้า</button><button type="button" class="sec" onclick="closeModal()">ยกเลิก</button></div></form>', true);
}
function impDate(v) {
  v = String(v).trim(); let y, m, d, a;
  if (/^\d{5}(\.\d+)?$/.test(v)) {
    const s = new Date(Math.round((parseFloat(v) - 25569) * 864e5)).toISOString().slice(0, 10);
    /* วันที่จากระบบเดิมที่เก็บปีเป็น (พ.ศ. - 600) เช่น 1968 = พ.ศ. 2568 → แปลงเป็น ค.ศ. (+57) */
    return +s.slice(0, 4) < 1990 ? (+s.slice(0, 4) + 57) + s.slice(4) : s;
  }
  if ((a = v.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/))) { y = +a[1]; m = +a[2]; d = +a[3]; }
  else if ((a = v.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2,4})/))) { d = +a[1]; m = +a[2]; y = +a[3]; if (y < 100) y += y >= 50 ? 2500 : 2000; }
  else return null;
  if (y > 2400) y -= 543; if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  return y + '-' + p2(m) + '-' + p2(d);
}
function impRun(e) {
  e.preventDefault(); const f = formData('f'), col = k => +f[k], val = (r, k) => col(k) >= 0 ? String(r[col(k)] == null ? '' : r[col(k)]).trim() : '';
  if (col('code') < 0 && col('name') < 0) { alert('กรุณาเลือกคอลัมน์รหัสหรือชื่อลูกค้า'); return false; }
  if (col('date') < 0 || col('amount') < 0) { alert('กรุณาเลือกคอลัมน์วันที่และจำนวนเงิน'); return false; }
  let ok = 0, newC = 0, nb = 0, nCancel = 0, nPaid = 0, nSum = 0, nRc = 0; const skip = [], bills = {}, refs = new Map(), nos = new Set(db.invoices.map(i => i.no)); let last = null;
  const addRef = (i, s) => { if (!s) return; if (!refs.has(i)) refs.set(i, []); s.split(/[,;\n]\s*/).map(x => x.trim()).filter(Boolean).forEach(x => { const a = refs.get(i); if (!a.includes(x)) a.push(x); }); };
  impRows.slice(1).forEach((r, k) => {
    const ln = k + impHdr + 2, code = val(r, 'code'); let name = val(r, 'name'); const date = impDate(val(r, 'date')), amt = num(val(r, 'amount').replace(/,/g, '')) - num(val(r, 'disc').replace(/,/g, '')); let no = val(r, 'no');
    if (code && name.startsWith(code)) name = name.slice(code.length).replace(/^[\s\-:(]+/, '').replace(/[)\s]+$/, '');
    if (!date && !code && !name && !no) { if (last && val(r, 'ref')) addRef(last, val(r, 'ref')); else nSum++; return; } /* แถวต่อเลขที่อ้างอิง / แถวสรุปท้ายรายงาน */
    if (!date) { nSum++; return; }
    if (/^c$/i.test(val(r, 'cancel'))) { nCancel++; last = null; return; }
    const isPaid = /^p$/i.test(val(r, 'pay')); if (isPaid && f.paid === 'skip') { nPaid++; last = null; return; }
    if (!amt) { skip.push('แถว ' + ln + ': จำนวนเงินเป็น 0 หรือไม่ถูกต้อง'); last = null; return; }
    if (!code && !name) { skip.push('แถว ' + ln + ': ไม่มีลูกค้า'); last = null; return; }
    if (no && nos.has(no)) { skip.push('แถว ' + ln + ': เลขที่ ' + no + ' ซ้ำ'); last = null; return; }
    let c = db.customers.find(x => (code && x.code === code) || (!code && x.name === name));
    if (!c) { c = { id: uid(), code: code || 'C' + String(db.customers.length + 1).padStart(3, '0'), name: name || code, addr: '', tax: '', tel: '', credit: 30 }; db.customers.push(c); newC++; }
    if (!no) no = nextNo('inv', date);
    let base, vat; if (f.mode === 'incl') { base = num(amt / 1.07); vat = num(amt - base); } else if (f.mode === 'excl') { base = amt; vat = num(amt * 0.07); } else { base = amt; vat = 0; }
    const due = (col('due') >= 0 && impDate(val(r, 'due'))) || addDays(date, c.credit);
    const i = { id: uid(), no, date, custId: c.id, desc: val(r, 'desc'), base, vatRate: vat ? 7 : 0, vat, total: num(base + vat), creditDays: diffDays(due, date), due, revAcc: '4101', billingId: null, void: false };
    db.invoices.push(i); postInvoice(i); ok++; nos.add(no); last = i; addRef(i, val(r, 'ref'));
    if (isPaid && f.paid === 'receipt') { /* ใบเสร็จเงินสดตัดชำระเต็มจำนวน วันที่เดียวกับใบส่งของ */
      const rc = { id: uid(), no: nextNo('rc', date), date, custId: c.id, billingId: null, lines: [{ invId: i.id, amount: i.total }], method: 'cash', account: '', chqNo: '', chqDate: '', chqBank: '', chqBranch: '', wht: 0, disc: 0, diff: 0, diffNote: '', net: i.total, note: 'นำเข้าจากระบบเดิม (สถานะชำระแล้ว) ' + no, checker: '', void: false, depDate: '' };
      db.receipts.push(rc); postReceipt(rc); nRc++;
    }
    const bn = val(r, 'bill'); if (bn) (bills[c.id + '|' + bn] = bills[c.id + '|' + bn] || { custId: c.id, no: bn, ids: [] }).ids.push(i.id);
  });
  refs.forEach((a, i) => { i.ref = a.join(', '); if (!i.desc) i.desc = i.ref; });
  Object.values(bills).forEach(g => {
    if (db.billings.some(b => b.no === g.no)) return;
    const L = g.ids.map(inv), date = L.reduce((m, i) => i.date > m ? i.date : m, '0000'), b = { id: uid(), no: g.no, date, custId: g.custId, dueDate: addDays(date, cust(g.custId).credit), note: '', invIds: g.ids, total: num(L.reduce((s, i) => s + i.total, 0)), void: false };
    db.billings.push(b); g.ids.forEach(id => inv(id).billingId = b.id); nb++;
  });
  save(); closeModal(); render();
  alert('นำเข้าสำเร็จ ' + ok + ' ใบ (สร้างลูกค้าใหม่ ' + newC + ' ราย' + (nb ? ', สร้างใบวางบิล ' + nb + ' ใบ' : '') + ')' + (nRc ? '\nออกใบเสร็จเงินสดตัดชำระ ' + nRc + ' ใบ' : '') + (nCancel || nPaid || nSum ? '\nข้ามอัตโนมัติ: ยกเลิก ' + nCancel + ' ใบ, ชำระแล้ว ' + nPaid + ' ใบ, แถวสรุป/ว่าง ' + nSum + ' แถว' : '') + (skip.length ? '\nข้าม ' + skip.length + ' แถว:\n' + skip.slice(0, 15).join('\n') + (skip.length > 15 ? '\n...' : '') : ''));
  return false;
}
function custImportRun(e) {
  e.preventDefault(); const f = formData('f'), v = (r, k) => +f[k] >= 0 ? String(r[+f[k]] == null ? '' : r[+f[k]]).trim() : '';
  if (+f.code < 0 && +f.name < 0) { alert('กรุณาเลือกคอลัมน์รหัสหรือชื่อลูกค้า'); return false; }
  const flag = s => s !== '' && (/^(y|yes|true|✓|x)$/i.test(s) || parseFloat(s) > 0);
  let add = 0, upd = 0, skip = 0, fixedTax = 0;
  impRows.slice(1).forEach(r => {
    const code = v(r, 'code'), name = v(r, 'name'); if (!code && !name) { skip++; return; }
    const data = {}, set = (k, val) => { if (val !== '' && val !== undefined) data[k] = val; };
    ['addr', 'tax', 'tel', 'vfNote', 'sched', 'cond', 'docs', 'place'].forEach(k => set(k, v(r, k)));
    if (data.tax) { /* Excel มักแปลงเลขผู้เสียภาษีเป็น 1.055E+11 หรือตัดเลข 0 นำหน้า → ซ่อมให้เป็น 13 หลัก */
      let t = data.tax.replace(/[\s'-]/g, '');
      if (/^\d(\.\d+)?e\+?\d+$/i.test(t)) { t = String(Math.round(Number(t))); fixedTax++; }
      if (/^\d{12}$/.test(t)) t = '0' + t; data.tax = t;
    }
    if (+f.branch >= 0) { /* "สำนักงานใหญ่" / HQ / 0 / 00000 → สำนักงานใหญ่ · ตัวเลข เช่น 2 → สาขา 00002 · "สาขา 00002" คงเดิม */
      const b = v(r, 'branch'), n = b.replace(/^\s*(สาขา(ที่)?|branch)\s*/i, '').trim();
      if (b) data.branch = /^(สำนักงานใหญ่|สนญ\.?|hq|head\s*office|main)$/i.test(b) || /^0+$/.test(n) ? 'สำนักงานใหญ่' : /^\d{1,5}$/.test(n) ? 'สาขา ' + n.padStart(5, '0') : b;
    }
    if (+f.vatType >= 0) { const t = v(r, 'vatType').toUpperCase().replace(/\s/g, ''); if (['N', 'V', 'N+V'].includes(t)) data.vatType = t; }
    if (+f.vfPct >= 0) { let n = parseFloat(v(r, 'vfPct')); if (!isNaN(n)) data.vfPct = n > 1 ? n / 100 : n; }
    ['cash', 't1', 't2', 't3', 't35', 't4'].forEach(k => { if (+f[k] >= 0) data[k] = flag(v(r, k)); });
    const cr = v(r, 'credit'); if (cr !== '') data.credit = parseInt(cr) || 0;
    let c = db.customers.find(x => (code && x.code === code) || (!code && x.name === name));
    if (c) { if (name) c.name = name; Object.assign(c, data); upd++; }
    else { db.customers.push(Object.assign({ id: uid(), code: code || 'C' + String(db.customers.length + 1).padStart(3, '0'), name: name || code, credit: 30 }, data)); add++; }
  });
  save(); closeModal(); render(); alert('เพิ่มลูกค้า ' + add + ' ราย, อัปเดต ' + upd + ' ราย' + (skip ? ', ข้าม ' + skip + ' แถว (ไม่มีรหัส/ชื่อ)' : '') + (fixedTax ? '\n⚠ พบเลขผู้เสียภาษี ' + fixedTax + ' รายการที่ Excel แปลงเป็นรูปแบบ 1.055E+11 — ระบบแปลงกลับให้แล้ว แต่ตัวเลขท้ายอาจคลาดเคลื่อน ควรตรวจสอบ (ในไฟล์ให้ตั้งคอลัมน์เป็นข้อความก่อนกรอก)' : '')); return false;
}
function custTemplate() {
  /* คอลัมน์ตามไฟล์ customer-import-template.csv (12 คอลัมน์) — ถ้าต้องการ % Vat Free / ส่วนลด เพิ่มคอลัมน์เองได้ ระบบจับคู่ให้ */
  download('customer-import-template.csv', ['รหัสลูกค้า,ชื่อลูกค้า,ที่อยู่,เลขประจำตัวผู้เสียภาษี,สำนักงานใหญ่/สาขา,โทร,เครดิต (วัน),ประเภท vat,กำหนดรับวางบิล,เงื่อนไขการรับวางบิล,เอกสารที่ใช้วางบิล,สถานที่วางบิล',
    'T006,บริษัท ตัวอย่าง จำกัด,123 ถ.สุขุมวิท กรุงเทพฯ,0105500000000,สำนักงานใหญ่,02-000-0000,30,V,ทุกวันที่ 1-5 ของเดือนถัดไป,,ใบวางบิล+ใบส่งของต้นฉบับ+ใบกำกับภาษี,ตามที่อยู่ในใบวางบิล'].join('\r\n'));
}
function impTemplate() {
  /* รูปแบบตามรายงาน "ใบส่งของ/ใบแจ้งหนี้" จากระบบเดิม: แถวที่มีเฉพาะเลขที่อ้างอิง = ต่อจากใบส่งของแถวบน */
  download('invoice-import-template.csv', ['สถานะยกเลิก (C),สถานะชำระ (1=ยังไม่ชำระ P=ชำระแล้ว),วันที่,เลขที่,รหัสลูกค้า,ชื่อลูกค้า,มูลค่าก่อนหักส่วนลด,ส่วนลด,ครบกำหนด,เลขที่อ้างอิง,เลขที่อ้างอิงเอกสาร,ใบวางบิล,รายการ',
    ',1,02/11/2569,100001,T001,ลูกค้าตัวอย่าง ก,"1,000.00",0.00,02/12/2569,SV0001/100001,900000001,,งานย้อม',
    ',,,,,,,,,,900000001R,,',
    ',1,03/11/2569,100002,T002,ลูกค้าตัวอย่าง ข,"2,000.00",0.00,03/12/2569,SV0001/100002,900000002,,',
    'C,1,04/11/2569,100003,T003,ลูกค้าตัวอย่าง ค,"3,000.00",0.00,04/11/2569,SV0001/100003,900000003,,(ตัวอย่างรายการยกเลิก — จะถูกข้าม)',
    ',P,05/11/2569,100004,T003,ลูกค้าตัวอย่าง ค,"4,000.00",0.00,05/11/2569,SV0001/100004,900000004,,(ตัวอย่างรายการชำระแล้ว — เลือกข้ามหรือนำเข้าได้)'].join('\r\n'));
}

render();
