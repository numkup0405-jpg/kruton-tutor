// ===== พูดคุยกับคุณครู: แชททั่วไป + แชทแยกรายบทเรียน (ใช้ session_id ผูกข้อความกับบทเรียน) =====
// ข้อความเก่าที่ไม่มี session_id จะอยู่ในแชททั่วไปเหมือนเดิม
let unsubComments = null;
let allComments = [];
let openSessionChats = new Set();   // บทเรียนที่เปิดกล่องแชทอยู่

function chatMessagesHtml(list) {
  let lastDay = '';
  return list.map(c => {
    const secs = c.createdAt?.seconds;
    let sep = '';
    if (secs) {
      const day = chatDayLabel(secs);
      if (day !== lastDay) { lastDay = day; sep = `<div class="chat-date">${day}</div>`; }
    }
    const time = secs ? chatTimeLabel(secs) : '';
    return sep + `<div class="chat-msg ${c.sender_role === 'tutor' ? 'tutor' : 'parent'}">
      <div class="chat-name">${escapeHtml(c.sender_name)}</div>
      <div>${escapeHtml(c.message)}</div>
      ${time ? `<div class="chat-time">${time}</div>` : ''}
    </div>`;
  }).join('');
}

function loadChat() {
  if (isPortfolioMode()) { allComments = []; return; }   // โหมดผลงานไม่ดึงแชทเลย
  unsubComments = db.collection('comments').where('student_id', '==', currentStudentId).onSnapshot(snapshot => {
    allComments = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
    allComments.sort((a, b) => (a.createdAt?.seconds || 0) - (b.createdAt?.seconds || 0));
    renderChat(allComments.filter(c => !c.session_id));
    renderAllSessionChats();

    // ข้อความทั่วไปมาร์คว่าอ่านแล้วทันที / ข้อความรายบทเรียนมาร์คเมื่อเปิดกล่องแชทของบทนั้น
    allComments.forEach(c => {
      if (c.sender_role === 'tutor' && c.readByParent === false && (!c.session_id || openSessionChats.has(c.session_id))) {
        db.collection('comments').doc(c.id).update({ readByParent: true });
      }
    });
  });
}

function renderChat(comments) {
  const box = document.getElementById('tutorChatBox');
  if (comments.length === 0) { box.innerHTML = '<div class="empty-state" style="padding:12px 0;">ยังไม่มีข้อความ</div>'; return; }
  box.innerHTML = chatMessagesHtml(comments);
  box.scrollTop = box.scrollHeight;
}

async function sendParentComment() {
  const input = document.getElementById('tutorMsgInput');
  const msg = input.value.trim();
  if (!msg || !currentStudentId || isPortfolioMode()) return;
  await db.collection('comments').add({
    student_id: currentStudentId, sender_role: 'parent', sender_name: 'ผู้ปกครอง',
    message: msg,
    readByParent: true,
    readByTutor: false,
    createdAt: firebase.firestore.FieldValue.serverTimestamp()
  });
  input.value = '';
}

// ----- แชทรายบทเรียน -----
function sessionComments(sessionId) { return allComments.filter(c => c.session_id === sessionId); }

// HTML กล่องแชทของบทเรียนหนึ่ง (ถูกเรียกจาก renderTopicList ใน parent-topics.js)
function sessionChatHtml(s) {
  const id = s.session_id;
  const open = openSessionChats.has(id);
  return `<div class="sess-chat-wrap">
    <button class="sess-chat-btn" onclick="toggleSessionChat('${id}')">💬 คุยเรื่องบทนี้กับคุณครู <span class="sess-chat-badge" id="sessBadge-${id}" style="display:none;"></span></button>
    <div class="sess-chat${open ? ' open' : ''}" id="sessChat-${id}">
      <div class="chat-box sess-chat-box" id="sessChatBox-${id}"></div>
      <div class="sess-chat-input">
        <input type="text" id="sessChatInput-${id}" class="select-st" placeholder="เช่น ลูกยังไม่เข้าใจตรงไหน / อยากให้เพิ่มโจทย์เรื่องนี้..." onkeypress="if(event.key==='Enter') sendSessionComment('${id}', '${s.topic_id}')">
        <button class="btn btn-primary" onclick="sendSessionComment('${id}', '${s.topic_id}')">ส่ง</button>
      </div>
    </div>
  </div>`;
}

function renderSessionChat(sessionId) {
  const box = document.getElementById('sessChatBox-' + sessionId);
  if (!box) return;
  const list = sessionComments(sessionId);
  box.innerHTML = list.length ? chatMessagesHtml(list) : '<div class="empty-state" style="padding:8px 0; font-size:0.85rem;">ยังไม่มีข้อความในบทเรียนนี้ พิมพ์ถึงคุณครูได้เลย</div>';
  box.scrollTop = box.scrollHeight;
}

function updateSessionBadge(sessionId) {
  const el = document.getElementById('sessBadge-' + sessionId);
  if (!el) return;
  const list = sessionComments(sessionId);
  const unread = list.filter(c => c.sender_role === 'tutor' && c.readByParent === false).length;
  el.textContent = unread ? `ใหม่ ${unread}` : String(list.length);
  el.className = 'sess-chat-badge' + (unread ? ' unread' : '');
  el.style.display = list.length ? 'inline-block' : 'none';
}

function updateTopicBadges() {
  currentTopics.forEach(t => {
    const el = document.getElementById('topicBadge-' + t.topic_id);
    if (!el) return;
    const ids = new Set(currentSessions.filter(s => s.topic_id === t.topic_id).map(s => s.session_id));
    const unread = allComments.filter(c => c.session_id && ids.has(c.session_id) && c.sender_role === 'tutor' && c.readByParent === false).length;
    el.textContent = unread ? `💬 ใหม่ ${unread}` : '';
    el.style.display = unread ? 'inline-block' : 'none';
  });
}

function renderAllSessionChats() {
  currentSessions.forEach(s => { renderSessionChat(s.session_id); updateSessionBadge(s.session_id); });
  updateTopicBadges();
}

function markSessionRead(sessionId) {
  sessionComments(sessionId).forEach(c => {
    if (c.sender_role === 'tutor' && c.readByParent === false) db.collection('comments').doc(c.id).update({ readByParent: true });
  });
}

function toggleSessionChat(sessionId) {
  const panel = document.getElementById('sessChat-' + sessionId);
  if (!panel) return;
  const open = panel.classList.toggle('open');
  if (open) { openSessionChats.add(sessionId); renderSessionChat(sessionId); markSessionRead(sessionId); }
  else openSessionChats.delete(sessionId);
}

async function sendSessionComment(sessionId, topicId) {
  const input = document.getElementById('sessChatInput-' + sessionId);
  if (!input) return;
  const msg = input.value.trim();
  if (!msg || !currentStudentId || isPortfolioMode()) return;
  await db.collection('comments').add({
    student_id: currentStudentId, session_id: sessionId, topic_id: topicId || null,
    sender_role: 'parent', sender_name: 'ผู้ปกครอง',
    message: msg,
    readByParent: true,
    readByTutor: false,
    createdAt: firebase.firestore.FieldValue.serverTimestamp()
  });
  input.value = '';
}
