// ===== โหมดผลงาน + เข้าสู่ระบบผู้ปกครองด้วยรหัสเข้าถึง 6 หลัก =====
// - ไม่กรอกรหัส  = โหมดผลงาน: ใครเปิดลิงก์ก็ดูตัวอย่างการสอนได้ (โชว์ชื่อเล่น, ซ่อนชื่อจริงและแชททั้งหมด)
// - กรอกรหัสแล้ว = โหมดผู้ปกครอง: เห็นเฉพาะนักเรียนที่รหัสตรง และคุยกับคุณครูได้ (แชททั่วไป + รายบทเรียน)
const CODES_KEY = 'parentAccessCodes';
const MAX_CODES = 10;
let parentCodes = [];
let publicListenersStarted = false;

function loadSavedCodes() {
  try {
    const v = JSON.parse(localStorage.getItem(CODES_KEY) || '[]');
    return Array.isArray(v) ? v.filter(c => /^\d{6}$/.test(c)).slice(0, MAX_CODES) : [];
  } catch (e) { return []; }
}
function saveCodes() {
  try { localStorage.setItem(CODES_KEY, JSON.stringify(parentCodes)); } catch (e) {}
}

function showLoginGate(message) {
  document.getElementById('accessCodeInput').value = '';
  document.getElementById('loginError').textContent = message || '';
  document.getElementById('loginSub').textContent = parentCodes.length > 0
    ? 'กรอกรหัสเข้าถึง 6 หลักของนักเรียนอีกคนที่ต้องการเพิ่ม'
    : 'ผู้ปกครองกรอกรหัสเข้าถึง 6 หลักที่ได้รับจากคุณครู เพื่อดูความคืบหน้าและพูดคุยกับคุณครู';
  document.getElementById('loginGate').classList.add('show');
  setTimeout(() => document.getElementById('accessCodeInput').focus(), 50);
}
function hideLoginGate() { document.getElementById('loginGate').classList.remove('show'); }

async function submitAccessCode() {
  const input = document.getElementById('accessCodeInput');
  const errEl = document.getElementById('loginError');
  const btn = document.getElementById('loginBtn');
  const code = input.value.trim();
  errEl.textContent = '';
  if (!/^\d{6}$/.test(code)) { errEl.textContent = 'กรุณากรอกรหัส 6 หลัก (ตัวเลขเท่านั้น)'; return; }
  if (parentCodes.includes(code)) { errEl.textContent = 'รหัสนี้ถูกเพิ่มไว้แล้ว'; return; }
  if (parentCodes.length >= MAX_CODES) { errEl.textContent = `เพิ่มได้สูงสุด ${MAX_CODES} รหัส`; return; }

  btn.disabled = true; btn.textContent = 'กำลังตรวจสอบ...';
  try {
    const snap = await db.collection('students').where('parent_access_code', '==', code).limit(1).get();
    if (snap.empty) {
      errEl.textContent = 'ไม่พบรหัสนี้ กรุณาตรวจสอบกับคุณครูอีกครั้ง';
    } else {
      parentCodes.push(code);
      saveCodes();
      hideLoginGate();
      startParentApp();
    }
  } catch (err) {
    errEl.textContent = 'เชื่อมต่อไม่สำเร็จ กรุณาลองใหม่อีกครั้ง';
  }
  btn.disabled = false; btn.textContent = 'เข้าสู่ระบบ';
}

// ปิดการดึงข้อมูลของหน้ารายละเอียดนักเรียน (แผนการเรียน/แชท) แล้วกลับหน้าแรก — ใช้ตอนสลับโหมด
function resetDetailState() {
  if (typeof unsubTopics === 'function') unsubTopics();
  if (typeof unsubSessions === 'function') unsubSessions();
  if (typeof unsubComments === 'function') unsubComments();
  currentStudentId = null;
  switchView('dashboardView', document.getElementById('menu-dashboard'));
}

// เริ่ม/รีเฟรชการดึงข้อมูลตามโหมดปัจจุบัน (มีรหัส = ผู้ปกครอง, ไม่มี = โหมดผลงาน)
function startParentApp() {
  document.body.classList.toggle('portfolio-mode', parentCodes.length === 0);
  resetDetailState();
  if (!publicListenersStarted) {   // แบนเนอร์และคอร์สโปรโมทเป็นข้อมูลสาธารณะ เริ่มครั้งเดียว
    publicListenersStarted = true;
    initBannerListener();
    initPromoListener();
  }
  initStudentsListener(parentCodes);
}

// ถูกเรียกทุกครั้งที่รายชื่อนักเรียนอัปเดต: ตัดรหัสที่ใช้ไม่ได้แล้วออก (เช่น คุณครูเปลี่ยนรหัสหรือลบนักเรียน)
function onParentStudentsLoaded(students) {
  if (parentCodes.length === 0) return;   // โหมดผลงานไม่ต้องตรวจรหัส
  const valid = new Set(students.map(s => String(s.parent_access_code)));
  const kept = parentCodes.filter(c => valid.has(c));
  if (kept.length === parentCodes.length) return;
  parentCodes = kept;
  saveCodes();
  if (parentCodes.length === 0) {
    startParentApp();   // กลับโหมดผลงาน
    showLoginGate('รหัสที่บันทึกไว้ใช้ไม่ได้แล้ว กรุณากรอกรหัสใหม่');
  }
}

function logoutParent() {
  if (!confirm('ออกจากระบบผู้ปกครอง? จะกลับไปที่โหมดผลงาน และต้องกรอกรหัสใหม่เมื่อต้องการดูแชท')) return;
  parentCodes = [];
  try { localStorage.removeItem(CODES_KEY); } catch (e) {}
  startParentApp();
}

function initParentAuth() {
  parentCodes = loadSavedCodes();
  startParentApp();
}
