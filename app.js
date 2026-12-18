// ============================================================
// 옹기종기 v7 - 디자인/인터랙션 중심 프로토타입 (공유·초대 제한 안내 제거, 친구에게 공유 직전 과정까지 완벽 시뮬레이션)
// ============================================================
const app = document.querySelector('#app');
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));
const money = n => Number(Math.round(n || 0)).toLocaleString('ko-KR') + '원';

const ANIMALS = [
  { key: 'chick', label: '병아리', emoji: '🐥' },
  { key: 'bear', label: '곰', emoji: '🐻' },
  { key: 'rabbit', label: '토끼', emoji: '🐰' },
  { key: 'dog', label: '강아지', emoji: '🐶' },
  { key: 'cat', label: '고양이', emoji: '🐱' }
];

let uid = localStorage.getItem('ongiProtoUser') || 'proto-owner';
localStorage.setItem('ongiProtoUser', uid);

let rooms = JSON.parse(localStorage.getItem('ongiProtoRooms') || '{}');
let currentUser = JSON.parse(localStorage.getItem('ongiProtoAuth') || 'null');
let r = null;
let page = 'home';
let filterTab = 'all';

function save() {
  localStorage.setItem('ongiProtoRooms', JSON.stringify(rooms));
}

function normalizeRoom(room) {
  if (!room.token) room.token = 'ongi-' + Math.random().toString(36).slice(2, 10);
  if (!Array.isArray(room.people)) room.people = [];
  if (!Array.isArray(room.slots)) room.slots = [];
  if (!Array.isArray(room.attendees)) room.attendees = [];
  if (!Array.isArray(room.rounds)) room.rounds = [];
  if (!Array.isArray(room.editors)) room.editors = [];
  if (!Array.isArray(room.notices)) room.notices = [];
  if (!room.paidMap || typeof room.paidMap !== 'object') room.paidMap = {};
  if (!room.updatedAt) room.updatedAt = new Date().toISOString();
  return room;
}

function seedDemoIfEmpty() {
  if (Object.keys(rooms).length > 0) return;
  const demoId = 'demo-yearend';
  const u2 = 'demo-jiyoung', u3 = 'demo-hyunwoo', u4 = 'demo-seoyeon';
  rooms[demoId] = normalizeRoom({
    id: demoId,
    token: 'demo2026',
    name: '연말 친구들 모임 (예시)',
    owner: uid,
    count: 4,
    people: [
      { id: uid, name: '민수(방장)', avatar: 'bear', slots: ['2026-12-26 18:00', '2026-12-27 14:00'], responded: true },
      { id: u2, name: '지영', avatar: 'cat', slots: ['2026-12-26 18:00'], responded: true },
      { id: u3, name: '현우', avatar: 'dog', slots: ['2026-12-26 18:00', '2026-12-27 14:00'], responded: true },
      { id: u4, name: '서연', avatar: 'rabbit', slots: ['2026-12-26 18:00'], responded: true }
    ],
    slots: ['2026-12-26 18:00', '2026-12-27 14:00'],
    confirmed: '2026-12-26 18:00',
    attendees: [uid, u2, u3, u4],
    rounds: [
      { title: '1차 고깃집', members: [uid, u2, u3, u4], expenses: [{ name: '삼겹살 & 음료', amount: 120000, payer: uid, members: [uid, u2, u3, u4] }] },
      { title: '2차 카페', members: [uid, u2, u4], expenses: [{ name: '커피 & 케이크', amount: 30000, payer: u2, members: [uid, u2, u4] }] }
    ],
    editors: [u2],
    notices: [{ id: 1, text: '강남역 10번 출구 앞 17:50 집결', done: false }],
    paidMap: {},
    done: false
  });
  save();
}

function toast(msg) {
  const el = $('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 2400);
}

function updateHeaderUI() {
  const authBtn = $('authHeaderBtn');
  if (authBtn) {
    authBtn.textContent = currentUser?.email ? currentUser.email.split('@')[0] + '님' : '간편 로그인';
  }
  const outBox = $('authLoggedOutBox');
  const inBox = $('authLoggedInBox');
  const emailEl = $('authUserEmail');
  if (outBox && inBox) {
    outBox.style.display = currentUser ? 'none' : 'block';
    inBox.style.display = currentUser ? 'block' : 'none';
    if (emailEl) emailEl.textContent = currentUser?.email || '';
  }
}

function openAuthModal() { updateHeaderUI(); $('authModal')?.classList.add('open'); }
function closeAuthModal() { $('authModal')?.classList.remove('open'); }

function signInDemo(provider) {
  currentUser = { email: `${provider}@ongi-demo.kr` };
  localStorage.setItem('ongiProtoAuth', JSON.stringify(currentUser));
  updateHeaderUI(); closeAuthModal(); render();
  toast(`${provider === 'kakao' ? '카카오' : 'Google'} 간편 로그인(데모)이 완료되었습니다.`);
}

function signInEmailDemo() {
  const email = $('authEmailInput').value.trim();
  if (!email) return toast('이메일 주소를 입력하세요.');
  currentUser = { email };
  localStorage.setItem('ongiProtoAuth', JSON.stringify(currentUser));
  updateHeaderUI(); closeAuthModal(); render();
  toast('이메일 간편 로그인(데모)이 완료되었습니다.');
}

function signOutDemo() {
  currentUser = null;
  localStorage.removeItem('ongiProtoAuth');
  updateHeaderUI(); closeAuthModal(); render();
  toast('로그아웃되었습니다.');
}

function getRoomProgress(room) {
  const votedCount = room.people.filter(p => p.responded || (p.slots && p.slots.length)).length;
  const totalExpenses = room.rounds.reduce((sum, rd) => sum + (rd.expenses || []).reduce((s, e) => s + Number(e.amount || 0), 0), 0);
  let step = 1;
  if (room.done) step = 4;
  else if (room.rounds.length > 0 || room.confirmed) step = 3;
  else if (room.slots.length > 0 || votedCount > 0) step = 2;

  const statusText = room.done ? '정산 완료' : room.rounds.length ? '정산 진행 중' : room.confirmed ? '일정 확정됨' : '일정 조율 중';
  const badgeClass = room.done ? 'badge-mint' : room.confirmed ? 'badge-blue' : 'badge-yellow';
  return { step, statusText, badgeClass, votedCount, totalExpenses };
}

function formatTimeAgo(iso) {
  if (!iso) return '방금 전';
  const diffSec = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (diffSec < 60) return '방금 전';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}분 전`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}시간 전`;
  return `${Math.floor(diffSec / 86400)}일 전`;
}

// ---------- UI Helpers ----------
function avatarHtml(key) {
  const found = ANIMALS.find(a => a.key === key) || ANIMALS[0];
  return `<span class="avatar"><img src="assets/${found.key}.webp" alt="${found.label}" onerror="this.parentElement.textContent='${found.emoji}'" style="width:100%;height:100%;border-radius:50%;object-fit:cover;"></span>`;
}
function pickerHtml(selected = 'chick') {
  return `<fieldset><legend>프로필 캐릭터 선택</legend><div class="picker">${ANIMALS.map(a =>
    `<label><input type="radio" name="avatar" value="${a.key}" ${a.key === selected ? 'checked' : ''}><span class="pick-img"><img src="assets/${a.key}.webp" alt="${a.label}" onerror="this.parentElement.textContent='${a.emoji}'"></span><span>${a.label}</span></label>`
  ).join('')}</div></fieldset>`;
}
function chosenAvatar() { return document.querySelector('[name=avatar]:checked')?.value || 'chick'; }
function btn(text, onclick, variant = 'primary', extra = '') {
  const cls = variant === 'primary' ? '' : variant;
  return `<button class="${cls} ${extra}" onclick="${onclick}">${text}</button>`;
}
function personName(id) { return esc(r?.people.find(p => p.id === id)?.name || '알 수 없음'); }
function isAdmin() { return Boolean(r && r.owner === uid); }
function isEditor() { return Boolean(r && (isAdmin() || r.editors.includes(uid))); }
function previewInviteUrl() {
  const base = location.href.split(/[?#]/)[0];
  return `${base}?room=${encodeURIComponent(r.id)}&token=${encodeURIComponent(r.token)}`;
}
async function copyText(text, msg = '복사 완료!') {
  try { await navigator.clipboard.writeText(text); toast(msg); }
  catch { prompt('아래 내용을 복사하세요', text); }
}
function go(p) { page = p; render(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
function smartPage(room) { return room.done ? 'result' : room.rounds.length ? 'settle' : room.confirmed ? 'status' : 'schedule'; }

// ---------- Actions ----------
function openRoom(id, p) {
  const room = rooms[id];
  if (!room) return;
  r = normalizeRoom(room);
  go(p || smartPage(r));
}

function createRoom() {
  const name = $('name').value.trim();
  const nick = $('nick').value.trim();
  const count = Number($('count').value);
  if (!name || !nick || !Number.isInteger(count) || count < 1) return toast('모임 이름, 내 닉네임, 예상 인원을 확인하세요.');

  const id = 'room-' + Math.random().toString(36).slice(2, 8);
  r = normalizeRoom({
    id,
    token: 'ongi-' + Math.random().toString(36).slice(2, 10),
    name, owner: uid, count,
    people: [{ id: uid, name: nick, avatar: chosenAvatar(), slots: [], responded: false }],
    slots: [], confirmed: null, attendees: [], rounds: [], editors: [], notices: [], paidMap: {}, done: false
  });
  rooms[r.id] = r;
  save();
  toast('모임이 생성되고 초대 링크가 준비되었습니다!');
  go('share');
}

function createDemoRoom() {
  const id = 'demo-' + Math.random().toString(36).slice(2, 7);
  const u2 = 'demo-jiyoung', u3 = 'demo-hyunwoo', u4 = 'demo-seoyeon';
  r = normalizeRoom({
    id,
    token: 'demo-' + Math.random().toString(36).slice(2, 7),
    name: '연말 친구들 모임 (예시)', owner: uid, count: 4,
    people: [
      { id: uid, name: '민수(방장)', avatar: 'bear', slots: ['2026-12-26 18:00', '2026-12-27 14:00'], responded: true },
      { id: u2, name: '지영', avatar: 'cat', slots: ['2026-12-26 18:00'], responded: true },
      { id: u3, name: '현우', avatar: 'dog', slots: ['2026-12-26 18:00', '2026-12-27 14:00'], responded: true },
      { id: u4, name: '서연', avatar: 'rabbit', slots: ['2026-12-26 18:00'], responded: true }
    ],
    slots: ['2026-12-26 18:00', '2026-12-27 14:00'],
    confirmed: '2026-12-26 18:00', attendees: [uid, u2, u3, u4],
    rounds: [
      { title: '1차 고깃집', members: [uid, u2, u3, u4], expenses: [{ name: '삼겹살 & 음료', amount: 120000, payer: uid, members: [uid, u2, u3, u4] }] },
      { title: '2차 카페', members: [uid, u2, u4], expenses: [{ name: '커피 & 케이크', amount: 30000, payer: u2, members: [uid, u2, u4] }] }
    ],
    editors: [u2], notices: [{ id: 1, text: '강남역 10번 출구 앞 17:50 집결', done: false }], paidMap: {}, done: false
  });
  rooms[r.id] = r; save();
  toast('예시 모임이 추가되었습니다.');
  go('home');
}

function editRoomName() {
  const next = prompt('새 모임 이름을 입력하세요.', r.name);
  if (!next || !next.trim()) return;
  r.name = next.trim(); r.updatedAt = new Date().toISOString(); save(); render();
  toast('모임 이름이 수정되었습니다.');
}

function deleteRoom(id) {
  const target = rooms[id];
  if (!target || !confirm(`"${target.name}" 모임을 삭제할까요?`)) return;
  delete rooms[id]; save();
  if (r && r.id === id) r = null;
  toast('모임이 삭제되었습니다.'); go('home');
}

// 친구 입장 화면 시뮬레이션 (프로토타입 이해용)
function previewJoinFlow() {
  if (!r) {
    const first = Object.values(rooms)[0];
    if (first) r = normalizeRoom(first);
    else return createDemoRoom();
  }
  go('join');
}

function joinNow() {
  const nick = $('nick').value.trim();
  if (!nick) return toast('닉네임을 입력하세요.');
  const newId = 'guest-' + Math.random().toString(36).slice(2, 6);
  if (r.people.length >= r.count) r.count = r.people.length + 1;
  r.people.push({ id: newId, name: nick, avatar: chosenAvatar(), slots: [], responded: false });
  r.updatedAt = new Date().toISOString();
  save();
  toast(`${nick}님, 모임에 참여하는 화면이 시뮬레이션되었습니다!`);
  go('status');
}

function renewToken() {
  r.token = 'ongi-' + Math.random().toString(36).slice(2, 10);
  r.updatedAt = new Date().toISOString();
  save(); render();
  toast('새 초대 링크가 발급되었습니다. (프로토타입 데모)');
}

function showQR() {
  const el = $('qr');
  if (!el) return;
  el.innerHTML = '';
  const url = previewInviteUrl();
  if (typeof QRCode !== 'undefined') {
    try {
      new QRCode(el, {
        text: url, width: 200, height: 200,
        colorDark: '#2D0000', colorLight: '#FFFDF4',
        correctLevel: QRCode.CorrectLevel.M
      });
      const caption = document.createElement('div');
      caption.className = 'muted';
      caption.style.marginTop = '8px';
      caption.style.textAlign = 'center';
      caption.textContent = 'QR 코드 미리보기 (실제 전송 없이 화면 구성만 확인합니다)';
      el.appendChild(caption);
      return;
    } catch {}
  }
  el.innerHTML = '<div class="muted">QR 코드 미리보기</div>';
}

// ---------- Schedule / Notice / Settlement ----------
function addSlot() {
  const d = $('date').value, t = $('time').value;
  if (!d || !t) return toast('날짜와 시간을 선택하세요.');
  const s = `${d} ${t}`;
  if (!r.slots.includes(s)) { r.slots.push(s); r.slots.sort(); }
  r.updatedAt = new Date().toISOString(); save(); render();
}
function removeSlot(i) {
  const target = r.slots[i]; r.slots.splice(i, 1);
  r.people.forEach(p => { p.slots = p.slots.filter(s => s !== target); });
  r.updatedAt = new Date().toISOString(); save(); render();
}
function respondSlots() {
  const me = r.people.find(p => p.id === uid) || r.people[0];
  if (!me) return;
  me.responded = true; me.slots = [...document.querySelectorAll('.availability:checked')].map(x => x.value);
  r.updatedAt = new Date().toISOString(); save(); render(); toast('내 가능 일정이 저장되었습니다!');
}
function confirmSlot(i) {
  r.confirmed = r.slots[i];
  r.attendees = r.people.filter(p => p.slots.includes(r.confirmed)).map(p => p.id);
  if (!r.attendees.length) r.attendees = r.people.map(p => p.id);
  r.updatedAt = new Date().toISOString(); save(); toast('최종 일정이 확정되었습니다!'); go('status');
}
function reopenSchedule() {
  r.confirmed = null; r.updatedAt = new Date().toISOString(); save(); go('schedule');
}
function toggleAttendee(id, on) {
  if (on) { if (!r.attendees.includes(id)) r.attendees.push(id); }
  else r.attendees = r.attendees.filter(x => x !== id);
  r.updatedAt = new Date().toISOString(); save(); render();
}
function addNotice() {
  const text = $('noticeInput').value.trim(); if (!text) return;
  r.notices.push({ id: Date.now(), text, done: false }); $('noticeInput').value = '';
  r.updatedAt = new Date().toISOString(); save(); render();
}
function toggleNotice(id) {
  const item = r.notices.find(n => n.id === id); if (item) item.done = !item.done;
  r.updatedAt = new Date().toISOString(); save(); render();
}
function removeNotice(id) {
  r.notices = r.notices.filter(n => n.id !== id); r.updatedAt = new Date().toISOString(); save(); render();
}
function setEditor(id, on) {
  r.editors = r.editors.filter(x => x !== id); if (on) r.editors.push(id);
  r.updatedAt = new Date().toISOString(); save(); render();
}
function addRound() {
  if (r.rounds.length >= 10) return;
  r.rounds.push({ title: `${r.rounds.length + 1}차`, members: r.attendees.length ? [...r.attendees] : r.people.map(p => p.id), expenses: [] });
  r.done = false; r.updatedAt = new Date().toISOString(); save(); render();
}
function removeRound(i) {
  if (!confirm(`${i + 1}차 정산 내역을 삭제할까요?`)) return;
  r.rounds.splice(i, 1); r.done = false; r.updatedAt = new Date().toISOString(); save(); render();
}
function toggleRoundMember(i, id, on) {
  const round = r.rounds[i];
  if (on) { if (!round.members.includes(id)) round.members.push(id); }
  else {
    if (round.expenses.some(e => e.members.includes(id))) { toast('먼저 해당 지출의 부담 대상을 수정하세요.'); return render(); }
    round.members = round.members.filter(x => x !== id);
  }
  r.done = false; r.updatedAt = new Date().toISOString(); save(); render();
}
function addExpense(i) {
  const round = r.rounds[i], name = $('item' + i).value.trim(), amount = Number($('amount' + i).value), payer = $('payer' + i).value;
  const members = [...document.querySelectorAll(`.cost${i}:checked`)].map(x => x.value);
  if (!name || !Number.isSafeInteger(amount) || amount <= 0 || !payer || !members.length) return toast('항목, 금액, 결제자, 부담 대상을 확인하세요.');
  round.expenses.push({ name, amount, payer, members });
  r.done = false; r.updatedAt = new Date().toISOString(); save(); render();
}
function removeExpense(i, j) {
  r.rounds[i].expenses.splice(j, 1); r.done = false; r.updatedAt = new Date().toISOString(); save(); render();
}

function calculate() {
  const paid = {}, owed = {}, balance = {}; let total = 0;
  r.people.forEach(p => { paid[p.id] = 0; owed[p.id] = 0; balance[p.id] = 0; });
  r.rounds.forEach(a => a.expenses.forEach(e => {
    total += e.amount; paid[e.payer] = (paid[e.payer] || 0) + e.amount;
    const q = Math.floor(e.amount / e.members.length), rem = e.amount % e.members.length;
    [...e.members].sort().forEach((id, idx) => { owed[id] = (owed[id] || 0) + q + (idx < rem ? 1 : 0); });
  }));
  const debtors = [], creditors = [];
  r.people.forEach(p => {
    const diff = (paid[p.id] || 0) - (owed[p.id] || 0); balance[p.id] = diff;
    if (diff < 0) debtors.push({ id: p.id, amount: -diff });
    else if (diff > 0) creditors.push({ id: p.id, amount: diff });
  });
  debtors.sort((a, b) => b.amount - a.amount); creditors.sort((a, b) => b.amount - a.amount);
  const transfers = []; let i = 0, j = 0;
  while (i < debtors.length && j < creditors.length) {
    const amt = Math.min(debtors[i].amount, creditors[j].amount);
    if (amt > 0) transfers.push({ key: `${debtors[i].id}->${creditors[j].id}:${amt}`, from: debtors[i].id, to: creditors[j].id, amount: amt });
    debtors[i].amount -= amt; creditors[j].amount -= amt;
    if (debtors[i].amount === 0) i++; if (creditors[j].amount === 0) j++;
  }
  return { paid, owed, balance, total, transfers };
}
function togglePaid(key) { r.paidMap[key] = !r.paidMap[key]; save(); render(); }
function finishRoom() {
  if (!r.rounds.some(a => a.expenses.length)) return toast('지출을 1건 이상 등록하세요.');
  r.done = true; r.updatedAt = new Date().toISOString(); save(); render(); toast('정산 완료 처리되었습니다!');
}

// ---------- Render ----------
function render() {
  let h = '';
  if (page === 'home') {
    const myRooms = Object.values(rooms).sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0));
    const filtered = myRooms.filter(a => filterTab === 'active' ? !a.done : filterTab === 'done' ? a.done : true);

    h = `
      <section class="hero">
        <div class="hero-art">${ANIMALS.map(a => `<div class="art-badge"><img src="assets/${a.key}.webp" alt="${a.label}" onerror="this.parentElement.textContent='${a.emoji}'"></div>`).join('')}</div>
        <span class="hero-tag">사람도 정보도 옹기종기</span>
        <h1>일정부터 정산까지,<br>옹기종기 여기서!</h1>
        <p class="intro">친구들과 약속을 잡는 순간부터 모임이 끝나는 순간까지, 비밀번호 없이 링크 하나로 한곳에서 해결하세요.</p>
        <div class="btn-group">
          ${btn('모임 만들기', "go('create')")}
          ${btn('모임 참여 화면 보기', 'previewJoinFlow()', 'secondary')}
          ${btn('예시 모임 추가', 'createDemoRoom()', 'ghost')}
        </div>
      </section>

      <section>
        <h2>서비스 이용 흐름 (프로토타입)</h2>
        <p class="muted" style="margin-bottom:10px;">모임 생성부터 참여 화면, 일정 조율, 정산 결과까지의 과정을 순서대로 체험할 수 있습니다.</p>
        <div class="flow-strip">
          <div class="flow-step">
            <span class="flow-step-num">STEP 1</span>
            <strong>방장 생성 & 링크 발급</strong>
            <div class="muted">모임 이름·내 닉네임·예상 인원을 입력하면 초대 링크 화면이 준비됩니다.</div>
          </div>
          <div class="flow-step">
            <span class="flow-step-num">STEP 2</span>
            <strong>닉네임·캐릭터 입장</strong>
            <div class="muted">비밀번호 없이 닉네임과 캐릭터만 고르고 바로 입장하는 흐름을 확인합니다.</div>
          </div>
          <div class="flow-step">
            <span class="flow-step-num">STEP 3</span>
            <strong>일정 투표 & 확정</strong>
            <div class="muted">후보 일정 투표로 최다 참석 가능일을 확인하고 최종 일정을 확정합니다.</div>
          </div>
          <div class="flow-step">
            <span class="flow-step-num">STEP 4</span>
            <strong>차수별 정산 & 송금</strong>
            <div class="muted">1·2차 지출을 입력하면 개인별 차액과 최소 송금 내역이 자동 계산됩니다.</div>
          </div>
        </div>
      </section>

      ${!currentUser ? `
        <div class="login-banner">
          <div>
            <strong>이전 모임 목록을 계속 저장해 두고 싶다면?</strong>
            <div class="muted">간편 로그인으로 내 모임 목록과 진행상황을 계정과 연동하는 화면을 확인해 보세요.</div>
          </div>
          ${btn('간편 로그인', 'openAuthModal()', 'primary', 'btn-sm')}
        </div>
      ` : ''}

      <section>
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:12px;">
          <div>
            <h2 style="margin:0;">내 모임 목록 & 진행상황</h2>
            <div class="muted"><span class="live-dot"></span>참여·투표·정산 상태가 목록에 바로 반영됩니다.</div>
          </div>
          <div class="btn-group" style="margin:0;">
            ${btn(`전체 (${myRooms.length})`, "filterTab='all';render()", filterTab === 'all' ? 'primary' : 'ghost', 'btn-sm')}
            ${btn('진행 중', "filterTab='active';render()", filterTab === 'active' ? 'primary' : 'ghost', 'btn-sm')}
            ${btn('종료됨', "filterTab='done';render()", filterTab === 'done' ? 'primary' : 'ghost', 'btn-sm')}
          </div>
        </div>

        ${filtered.length ? filtered.map(a => {
          const prog = getRoomProgress(a);
          const steps = ['1. 모집', '2. 일정 조율', '3. 정산 진행', '4. 완료'];
          return `
            <div class="room-list-card">
              <div class="room-card-top">
                <div>
                  <strong style="font-size:17px;">${esc(a.name)}</strong>
                  <span class="badge ${prog.badgeClass}" style="margin-left:6px;">${prog.statusText}</span>
                </div>
                <span class="muted">최근 업데이트: ${formatTimeAgo(a.updatedAt)}</span>
              </div>

              <div class="step-track">
                ${steps.map((label, idx) => {
                  const s = idx + 1;
                  const cls = s < prog.step ? 'done' : s === prog.step ? 'active' : '';
                  return `<div class="step-pill ${cls}">${label}</div>`;
                }).join('')}
              </div>

              <div class="room-metrics">
                <span>👥 참여 <strong>${a.people.length}/${a.count}명</strong></span>
                <span>📅 투표 <strong>${prog.votedCount}/${a.people.length}명</strong></span>
                <span>💰 총 지출 <strong>${money(prog.totalExpenses)}</strong></span>
                ${a.confirmed ? `<span>📌 확정 <strong>${esc(a.confirmed)}</strong></span>` : ''}
              </div>

              <div class="btn-group" style="margin:0;">
                ${btn('이어서 보기', `openRoom('${a.id}')`, 'secondary', 'btn-sm')}
                ${btn('일정', `openRoom('${a.id}','schedule')`, 'ghost', 'btn-sm')}
                ${btn('정산', `openRoom('${a.id}','settle')`, 'ghost', 'btn-sm')}
                ${btn('삭제', `deleteRoom('${a.id}')`, 'danger', 'btn-sm')}
              </div>
            </div>
          `;
        }).join('') : '<p class="muted">아직 저장된 모임이 없습니다. 새 모임을 만들거나 예시 모임을 추가해 보세요.</p>'}
      </section>

      <div class="features">
        <section><span class="feature-num">01</span><h2>일정 조율</h2><p class="muted">복수 날짜·시간 투표와 최다 참석 가능일 추천으로 빠르게 확정해요.</p></section>
        <section><span class="feature-num">02</span><h2>참석자 연동</h2><p class="muted">확정된 참석자 명단이 차수별 정산에 자동으로 연동돼요.</p></section>
        <section><span class="feature-num">03</span><h2>최소 송금 정산</h2><p class="muted">여러 결제자와 차수별 비용을 합산해 송금 횟수를 최소화해요.</p></section>
      </div>
    `;
  } else if (page === 'create') {
    h = `<section><h2>새 모임 만들기</h2>
      <p class="muted">모임 이름과 방장 닉네임, 예상 인원을 입력하면 초대 준비 화면으로 이동합니다.</p>
      <label class="field-label" for="name">모임 이름</label><input id="name" placeholder="예: 친구들과 연말 송년회">
      <div class="grid-2">
        <div><label class="field-label" for="nick">내 닉네임 (모임장)</label><input id="nick" placeholder="예: 민수"></div>
        <div><label class="field-label" for="count">예상 인원</label><input id="count" type="number" min="1" value="6"></div>
      </div>
      ${pickerHtml('bear')}
      <div class="btn-group">${btn('모임 생성 & 링크 화면 보기', 'createRoom()')}${btn('취소', "go('home')", 'ghost')}</div></section>`;
  } else if (page === 'join' && r) {
    h = `<section><h2>${esc(r.name)} 참여하기</h2><p class="muted">비밀번호 없이 닉네임과 캐릭터만 고르면 바로 참여됩니다. (${r.people.length}/${r.count}명)</p>
      <label class="field-label" for="nick">닉네임</label><input id="nick" placeholder="닉네임을 입력하세요">
      ${pickerHtml('chick')}
      <div class="btn-group">${btn('모임 참여 완료', 'joinNow()')}${btn('홈으로', "go('home')", 'ghost')}</div></section>`;
  } else if (page === 'share' && r) {
    h = `<section>
      <h2>모임 초대 링크 준비</h2>
      <p><strong>${esc(r.name)}</strong> · 현재 ${r.people.length}/${r.count}명 · 링크 생성 완료 단계</p>
      <progress max="${r.count}" value="${r.people.length}"></progress>
      <label class="field-label">생성된 초대 URL (화면 미리보기)</label>
      <input readonly value="${esc(previewInviteUrl())}">
      <div class="btn-group">
        ${btn('링크 복사', 'copyText(previewInviteUrl(), "초대 링크가 복사되었습니다.")')}
        ${btn('QR 코드 미리보기', 'showQR()', 'secondary')}
        ${btn('친구 입장 화면 체험하기', 'previewJoinFlow()', 'ghost')}
      </div>
      <div id="qr" style="flex-direction:column; align-items:center;"></div>
      <hr style="border:none;border-top:1.5px solid var(--line);margin:18px 0;">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
        <div>
          <strong>초대 링크 재발급</strong>
          <div class="muted">새 초대 URL로 갱신되는 흐름을 확인할 수 있습니다.</div>
        </div>
        ${btn('링크 재발급', 'renewToken()', 'danger', 'btn-sm')}
      </div>
      <div class="btn-group" style="margin-top:14px;">
        ${btn('모임 현황으로', "go('status')")}
      </div>
    </section>`;
  } else if (r) {
    const navTabs = [['status', '모임 현황'], ['schedule', '일정 조율'], ['settle', '차수별 정산'], ['result', '정산 결과']];
    h = `<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
      <h1 style="margin:0;">${esc(r.name)}</h1>
      <div class="btn-group" style="margin:0;">${btn('이름 수정', 'editRoomName()', 'ghost', 'btn-sm')}${btn('초대 준비 화면', "go('share')", 'secondary', 'btn-sm')}</div>
    </div>
    <nav class="room-nav">${navTabs.map(([id, label]) => btn(label, `go('${id}')`, page === id ? 'primary' : 'ghost')).join('')}</nav>`;

    if (page === 'status') {
      h += `<section><h2>모임 현황</h2><p>확정 일정: <strong>${esc(r.confirmed || '조율 중')}</strong></p>
        <div>${r.people.map(p => `<span class="person">${avatarHtml(p.avatar)}${esc(p.name)}${p.id === r.owner ? ' (방장)' : ''}</span>`).join('')}</div>
        <hr style="border:none;border-top:1.5px solid var(--line);margin:16px 0;">
        <h3>확정 참석자 (정산 자동 연동)</h3>
        <div>${r.people.map(p => `<label><input type="checkbox" ${r.attendees.includes(p.id) ? 'checked' : ''} onchange="toggleAttendee('${p.id}', this.checked)">${esc(p.name)}</label>`).join('')}</div>
        ${r.confirmed && !r.rounds.length ? `<div class="btn-group">${btn('일정 재조율하기', 'reopenSchedule()', 'ghost', 'btn-sm')}</div>` : ''}
      </section>
      <section><h2>공지 및 준비물 체크리스트</h2>
        <div class="inline-form" style="margin-bottom:12px;"><input id="noticeInput" placeholder="예: 18시 강남역 집결">${btn('추가', 'addNotice()', 'secondary')}</div>
        ${r.notices.length ? r.notices.map(n => `<div class="notice-row-item"><label class="${n.done ? 'done' : ''}"><input type="checkbox" ${n.done ? 'checked' : ''} onchange="toggleNotice(${n.id})"><span>${esc(n.text)}</span></label>${btn('삭제', `removeNotice(${n.id})`, 'danger', 'btn-sm')}</div>`).join('') : '<p class="muted">등록된 공지가 없습니다.</p>'}
      </section>`;
    }
    if (page === 'schedule') {
      const me = r.people.find(p => p.id === uid) || r.people[0];
      const counts = r.slots.map(s => r.people.filter(p => p.slots.includes(s)).length);
      const maxCount = counts.length ? Math.max(...counts) : 0;
      const bestSlots = maxCount > 0 ? r.slots.filter((_, i) => counts[i] === maxCount) : [];
      h += `<section><h2>일정 조율</h2>
        <p class="muted">참여 ${r.people.length}/${r.count}명 · 응답 ${r.people.filter(p => p.responded || p.slots.length).length}명</p>
        ${bestSlots.length ? `<div class="recommend-box"><strong>추천 일정:</strong> ${bestSlots.map(esc).join(', ')} (${maxCount}명 가능)</div>` : ''}
        ${!r.confirmed ? `<div class="grid-2" style="background:var(--yellow-cream);border:1.5px solid var(--line);padding:12px;border-radius:14px;margin-bottom:14px;">
          <div><label class="field-label" for="date">후보 날짜</label><input type="date" id="date"></div>
          <div><label class="field-label" for="time">후보 시간</label><input type="time" id="time" value="18:00"></div>
          <div style="grid-column:1/-1;">${btn('+ 후보 일정 추가', 'addSlot()', 'secondary', 'btn-sm')}</div></div>` : ''}
        ${r.slots.length ? r.slots.map((s, i) => {
          const voters = r.people.filter(p => p.slots.includes(s));
          const pct = r.people.length ? Math.round((voters.length / r.people.length) * 100) : 0;
          const isBest = maxCount > 0 && voters.length === maxCount;
          return `<div class="slot ${isBest ? 'best' : ''}"><div class="slot-header">
            <label style="font-weight:700;"><input class="availability" type="checkbox" value="${esc(s)}" ${me?.slots.includes(s) ? 'checked' : ''} ${r.confirmed ? 'disabled' : ''}>${esc(s)} ${isBest ? '<span class="badge badge-yellow">추천</span>' : ''} ${r.confirmed === s ? '<span class="badge badge-mint">확정</span>' : ''}</label>
            <div class="btn-group" style="margin:0;">${!r.confirmed ? btn('이 일정 확정', `confirmSlot(${i})`, 'primary', 'btn-sm') + btn('삭제', `removeSlot(${i})`, 'danger', 'btn-sm') : ''}</div>
          </div><div class="slot-bar"><div class="slot-bar-fill" style="width:${pct}%"></div></div>
          <div class="muted">${voters.length}명 가능: ${voters.map(p => esc(p.name)).join(', ') || '아직 없음'}</div></div>`;
        }).join('') : '<p class="muted">후보 일정을 추가해 주세요.</p>'}
        ${!r.confirmed && r.slots.length ? `<div class="btn-group">${btn('내 응답 저장하기', 'respondSlots()')}</div>` : ''}</section>`;
    }
    if (page === 'settle') {
      h += `<section><h2>차수별 정산</h2>
        ${!r.confirmed ? '<p class="muted">먼저 일정을 확정해 주세요.</p>' : btn(`+ 차수 추가 (${r.rounds.length}/10)`, 'addRound()')}
        ${r.people.length > 1 ? `<div style="margin-top:12px;padding:10px 12px;background:var(--yellow-cream);border:1.5px solid var(--line);border-radius:12px;"><strong style="font-size:13px;">지정 결제자 권한</strong><br>${r.people.filter(p => p.id !== uid).map(p => `<label><input type="checkbox" ${r.editors.includes(p.id) ? 'checked' : ''} onchange="setEditor('${p.id}', this.checked)">${esc(p.name)}</label>`).join('')}</div>` : ''}</section>`;
      r.rounds.forEach((round, i) => {
        h += `<section class="round-card"><div style="display:flex;justify-content:space-between;align-items:center;"><h2 style="margin:0;">${esc(round.title || `${i + 1}차`)}</h2>${btn('삭제', `removeRound(${i})`, 'danger', 'btn-sm')}</div>
          <p class="muted">참석자</p><div>${r.people.map(p => `<label><input type="checkbox" ${round.members.includes(p.id) ? 'checked' : ''} onchange="toggleRoundMember(${i}, '${p.id}', this.checked)">${esc(p.name)}</label>`).join('')}</div>
          <hr style="border:none;border-top:1.5px solid var(--line);margin:12px 0;">
          ${round.expenses.map((e, j) => `<div class="expense-row"><div><strong>${esc(e.name)}</strong> · ${money(e.amount)} · <span class="badge badge-blue">${personName(e.payer)} 결제</span><div class="muted">부담: ${e.members.map(personName).join(', ')}</div></div>${btn('삭제', `removeExpense(${i}, ${j})`, 'danger', 'btn-sm')}</div>`).join('') || '<p class="muted">등록된 지출이 없습니다.</p>'}
          <div style="background:var(--white);border:1.5px solid var(--line);padding:12px;border-radius:12px;margin-top:12px;"><div class="grid-2"><input id="item${i}" placeholder="지출 항목"><input id="amount${i}" type="number" min="1" placeholder="금액"></div><select id="payer${i}">${r.people.map(p => `<option value="${p.id}">${esc(p.name)} 결제</option>`).join('')}</select><div>${round.members.map(id => `<label><input class="cost${i}" type="checkbox" value="${id}" checked>${personName(id)}</label>`).join('')}</div><div class="btn-group">${btn('지출 등록', `addExpense(${i})`, 'secondary', 'btn-sm')}</div></div></section>`;
      });
      h += `<div class="btn-group">${btn('정산 결과 확인', "go('result')")}</div>`;
    }
    if (page === 'result') {
      const c = calculate();
      h += `<section><h2>전체 지출 ${money(c.total)}</h2>
        <table><thead><tr><th>이름</th><th>결제액</th><th>부담액</th><th>차액</th></tr></thead><tbody>
        ${r.people.map(p => { const d = c.balance[p.id]; return `<tr><td>${esc(p.name)}</td><td>${money(c.paid[p.id])}</td><td>${money(c.owed[p.id])}</td><td class="${d > 0 ? 'diff-plus' : d < 0 ? 'diff-minus' : ''}">${d > 0 ? '+' : ''}${money(d)}</td></tr>`; }).join('')}</tbody></table>
        <h3>최소 송금 안내</h3>
        ${c.transfers.map(t => `<div class="transfer-row"><span class="${r.paidMap[t.key] ? 'done' : ''}">${personName(t.from)} → ${personName(t.to)} <strong>${money(t.amount)}</strong></span>${btn(r.paidMap[t.key] ? '송금 완료' : '완료 체크', `togglePaid('${t.key}')`, r.paidMap[t.key] ? 'secondary' : 'ghost', 'btn-sm')}</div>`).join('') || '<p class="muted">추가 송금 없음</p>'}
        <div class="btn-group" style="margin-top:14px;">${!r.done ? btn('정산 완료 확정', 'finishRoom()') : ''}${btn('수정하기', "go('settle')", 'ghost')}</div></section>`;
    }
  }
  if (page !== 'home') h += `<div class="btn-group" style="margin-top:8px;">${btn('← 홈으로', "go('home')", 'ghost', 'btn-sm')}</div>`;
  app.innerHTML = h;
}

seedDemoIfEmpty();
updateHeaderUI();
render();
