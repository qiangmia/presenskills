/* ==========================================================================
   LIVE AUDIENCE — presenter dashboard
   One room per group. Export on close. Draw the order. Groups overview.
   ========================================================================== */

import {
  DOMAINS, ALL_ITEMS, ARC_STRIP_HTML, createRoom, getRoom, watchRoom,
  watchRaters, getRaters, listRooms, closeRoom, reopenRoom, deleteRoomDeep,
  updateRoomTitle,
  aggregateRaters, criterionAverage, domainSummary, rateUrl, normalizeRoomCode, isValidRoomCode,
  normalizeGroupNo, isTeacherGroup,
  formatDate, formatScore, parseGroupNo, splitGroupTitle, fileSlug, watchAuth, isTeacher,
  signInTeacher, signOutTeacher, TEACHER_EMAIL
} from "./live-core.js";

import { GROUPING_TEXT, parsePool, defaultPool, shuffle, groupCode } from "./course-groups.js";

const HOST_KEY = "eps-live-host-room";
const DRAW_KEY = "eps-draw-order";
const POOL_KEY = "eps-pool-text";
const SESSION_KEY = "eps-session-filter";
const GROUP_ROOMS_KEY = "eps-group-rooms";
const TEST_ROOM_KEY = "eps-test-room";

const $ = (selector, root = document) => (root || document).querySelector(selector);
const $$ = (selector, root = document) => Array.from((root || document).querySelectorAll(selector));

const state = {
  user: null,
  authUid: undefined,
  view: "",
  pendingCode: "",
  enterIntent: false,
  code: "",
  room: null,
  raters: [],
  agg: aggregateRaters([]),
  isHost: false,
  unsubRoom: null,
  unsubRaters: null,
  pollTimer: null,
  combinedTimer: null,
  combinedLoading: false,
  qr: null,
  session: "",
  groupRows: [],
  extraRooms: [],
  reveal: false
};

const exportedKeys = new Set();

function escapeHTML(value) {
  return String(value == null ? "" : value).replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[character]));
}

function showView(name) {
  $$("[data-view]").forEach(view => {
    view.hidden = view.dataset.view !== name;
  });
}

/* ---------- local storage helpers ---------- */
function readStore(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (error) {
    return fallback;
  }
}

function writeStore(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) { /* ignore */ }
}

function savedRoom() {
  try { return localStorage.getItem(HOST_KEY) || ""; } catch (error) { return ""; }
}

function rememberRoom(code) {
  try { localStorage.setItem(HOST_KEY, code); } catch (error) { /* ignore */ }
}

function forgetRoom() {
  try { localStorage.removeItem(HOST_KEY); } catch (error) { /* ignore */ }
}

function savedSession() {
  try { return localStorage.getItem(SESSION_KEY) || ""; } catch (error) { return ""; }
}

function rememberSession(value) {
  try { localStorage.setItem(SESSION_KEY, value); } catch (error) { /* ignore */ }
}

/* ---------- pool and draw ---------- */
function poolText() {
  try {
    return localStorage.getItem(POOL_KEY) || GROUPING_TEXT;
  } catch (error) {
    return GROUPING_TEXT;
  }
}

function currentPool() {
  const groups = parsePool(poolText());
  return groups.length ? groups : defaultPool();
}

/* One draw per session, so Week 15 and Week 16 keep their own order. */
function drawsStore() {
  const store = readStore(DRAW_KEY, {});
  return store && typeof store === "object" ? store : {};
}

function drawState(session) {
  return drawsStore()[session] || null;
}

function setDrawState(session, value) {
  const store = drawsStore();
  if (value) store[session] = value;
  else delete store[session];
  writeStore(DRAW_KEY, store);
}

/* Groups already drawn in another session wait for their own week. */
function drawnGroupNos(exceptSession) {
  const store = drawsStore();
  const taken = new Set();
  Object.keys(store).forEach(key => {
    if (key === exceptSession) return;
    (store[key].slots || []).forEach(slot => taken.add(slot.groupNo));
  });
  return taken;
}

function slotForGroup(groupNo) {
  const store = drawsStore();
  const keys = Object.keys(store);
  for (const key of keys) {
    const slot = (store[key].slots || []).find(entry => entry.groupNo === groupNo);
    if (slot) return { ...slot, session: store[key].session || key };
  }
  return null;
}

/* Every drawn group, from every session. */
function slotMap() {
  const map = {};
  const store = drawsStore();
  Object.keys(store).forEach(key => {
    (store[key].slots || []).forEach(slot => {
      map[slot.groupNo] = { ...slot, session: store[key].session || key };
    });
  });
  return map;
}

/* ---------- the 13 standing group rooms ---------- */
/* One room per group for the whole course. The draw only orders them. */
function groupRooms() {
  const raw = readStore(GROUP_ROOMS_KEY, {});
  const map = {};
  Object.keys(raw || {}).forEach(key => {
    const value = raw[key];
    if (typeof value === "string") {
      map[key] = { code: value, title: "" };
    } else if (value && value.code) {
      map[key] = { code: value.code, title: value.title || "" };
    }
  });
  return map;
}

function saveGroupRooms(map) {
  writeStore(GROUP_ROOMS_KEY, map);
}

function groupRoomFor(groupNo) {
  return groupRooms()[groupNo] || null;
}

function testRoomCode() {
  try { return localStorage.getItem(TEST_ROOM_KEY) || ""; } catch (error) { return ""; }
}

function rememberTestRoom(code) {
  try { localStorage.setItem(TEST_ROOM_KEY, code); } catch (error) { /* ignore */ }
}

function buildDraw(session, count) {
  const taken = drawnGroupNos(session);
  const pool = currentPool();
  const remaining = pool.filter(group => !taken.has(groupCode(group.no)));
  const source = remaining.length ? remaining : pool;
  const size = Math.max(1, Math.min(source.length, count));
  const rooms = groupRooms();

  const slots = shuffle(source).slice(0, size).map((group, index) => {
    const code = groupCode(group.no);
    const room = rooms[code];
    return {
      slot: index + 1,
      session,
      poolNo: group.no,
      groupNo: code,
      leader: group.leader,
      size: group.size,
      members: group.members,
      title: (room && room.title) || code + " · Group " + group.no,
      roomCode: (room && room.code) || ""
    };
  });

  const state = {
    drawnAt: new Date().toISOString(),
    session,
    slots
  };
  setDrawState(session, state);
  return state;
}

function drawText() {
  const draw = drawState(currentDrawSession());
  if (!draw) return "";

  const lines = [
    "FINAL REPORT — PRESENTATION ORDER · " + draw.session,
    "Drawn: " + new Date(draw.drawnAt).toLocaleString("en-GB"),
    ""
  ];

  draw.slots.forEach(slot => {
    lines.push(
      String(slot.slot).padStart(2, "0") + " · " + slot.session + " · " + slot.groupNo +
      " · Group " + slot.poolNo + " · Leader " + slot.leader +
      (slot.roomCode ? " · Room " + slot.roomCode : "")
    );
  });

  return lines.join("\n");
}

function drawCsvText() {
  const draw = drawState(currentDrawSession());
  if (!draw) return "";

  const header = ["Session", "Slot", "Group code", "Pool group", "Leader", "Members", "Student numbers", "Room code", "Audience link"];
  const rows = [header];

  draw.slots.forEach(slot => {
    rows.push([
      slot.session, slot.slot, slot.groupNo, slot.poolNo, slot.leader, slot.size,
      slot.members.map(member => member.id + " " + member.name).join(" | "),
      slot.roomCode || "",
      slot.roomCode ? rateUrl(slot.roomCode) : ""
    ]);
  });

  return rows.map(row => row.map(value => {
    const text = String(value == null ? "" : value);
    return /[",\n\r]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
  }).join(",")).join("\r\n");
}

/* ---------- boot ---------- */
async function boot() {
  showView("loading");

  const params = new URLSearchParams(window.location.search);
  state.view = (params.get("view") || "").trim().toLowerCase();
  state.pendingCode = normalizeRoomCode(params.get("room") || "");
  state.enterIntent = params.get("enter") === "1";

  watchAuth(user => {
    const uid = user ? user.uid : null;
    if (uid === state.authUid) return;
    state.authUid = uid;
    state.user = user;
    const teacher = isTeacher(user);
    $("#signOutLink").hidden = !teacher;
    $("#drawLink").hidden = !teacher;
    $("#groupsLink").hidden = !teacher;

    if (!teacher) {
      stopRoom();
      stopIdle();
      showGate();
      return;
    }

    resetIdle();
    route();
  });
}

/* The teacher session unlocks the dashboard. The first stop is the draw. */
function route() {
  if (state.view === "groups") {
    state.session = savedSession();
    $("#eventSession").value = state.session;
    openGroups();
    return;
  }

  if (state.view === "draw") {
    $("#drawSession").value = savedSession() || "Week 15";
    openDraw();
    return;
  }

  const code = state.pendingCode;

  if (!code) {
    openDraw();
    return;
  }

  if (!isValidRoomCode(code)) {
    openDraw();
    return;
  }

  if (state.enterIntent) {
    openRoomForPresentation(code).then(room => {
      if (!room) openDraw();
    }).catch(showError);
    return;
  }

  getRoom(code).then(room => {
    if (room) openRoom(code, room);
    else openDraw();
  }).catch(showError);
}

/* Entering a room from the draw starts that group: the room opens itself, so
   the QR code is live without a second click. */
async function openRoomForPresentation(code) {
  let room = await getRoom(code);
  if (!room) return null;

  if (room.open === false && state.user && room.hostUid === state.user.uid) {
    try {
      await reopenRoom(code);
      room = (await getRoom(code)) || Object.assign({}, room, { open: true });
    } catch (error) {
      /* Leave it closed; the Open room button is still on the page. */
    }
  }

  openRoom(code, room);
  return room;
}

function showGate() {
  $("#teacherEmail").value = TEACHER_EMAIL;
  stopCombined();
  showView("gate");
}

/* The dashboard locks itself after a quiet quarter hour, so an unattended
   browser does not stay signed in for the next person. */
const IDLE_MS = 15 * 60 * 1000;
let idleTimer = null;

function resetIdle() {
  if (idleTimer) window.clearTimeout(idleTimer);
  if (!isTeacher(state.user)) return;
  idleTimer = window.setTimeout(() => {
    signOutTeacher().catch(() => { /* the gate still shows */ });
  }, IDLE_MS);
}

function stopIdle() {
  if (idleTimer) {
    window.clearTimeout(idleTimer);
    idleTimer = null;
  }
}

["pointerdown", "keydown", "touchstart"].forEach(name => {
  document.addEventListener(name, resetIdle, { passive: true });
});

function stopRoom() {
  if (state.unsubRoom) { state.unsubRoom(); state.unsubRoom = null; }
  if (state.unsubRaters) { state.unsubRaters(); state.unsubRaters = null; }
  if (state.pollTimer) { window.clearInterval(state.pollTimer); state.pollTimer = null; }
}

/* ---------- single group room ---------- */
function openRoom(code, room) {
  stopRoom();
  stopCombined();
  const exportStatus = $("#exportStatus");
  if (exportStatus) {
    exportStatus.hidden = true;
    exportStatus.textContent = "";
  }
  state.code = code;
  state.pendingCode = code;
  state.room = room;
  state.isHost = !!state.user && room.hostUid === state.user.uid;
  state.raters = [];
  state.agg = aggregateFor([], room);
  state.reveal = false;

  if (state.isHost) rememberRoom(code);

  try {
    history.replaceState(null, "", "?room=" + encodeURIComponent(code));
  } catch (error) { /* ignore */ }

  const { groupNo } = splitGroupTitle(room.title);
  const slot = slotForGroup(groupNo);
  if (slot) {
    state.session = slot.session;
    rememberSession(state.session);
    $("#eventSession").value = state.session;
  }

  renderRoom();
  renderStats();
  renderResults();
  showView("room");
  subscribe(code);
}

/* The group presenting in a room comes from its title, "G07 · ...". */
function roomGroupNo(room) {
  return splitGroupTitle((room || state.room || {}).title || "").groupNo;
}

/* Only the signed-in teacher's own record can carry the teacher mark. */
function teacherUid() {
  return state.user && isTeacher(state.user) ? state.user.uid : "";
}

function isTeacherRater(rater) {
  const uid = teacherUid();
  return isTeacherGroup(rater.groupNo) && (!uid || rater.id === uid);
}

function aggregateFor(raters, room) {
  return aggregateRaters(raters, roomGroupNo(room), teacherUid());
}

function subscribe(code) {
  if (state.unsubRoom) state.unsubRoom();
  if (state.unsubRaters) state.unsubRaters();

  state.unsubRoom = watchRoom(code, room => {
    if (!room) {
      showError(new Error("This room no longer exists."));
      return;
    }
    const previous = state.room;
    state.room = room;
    state.isHost = !!state.user && room.hostUid === state.user.uid;
    /* Reopening a room starts with the scores hidden again. */
    if (room.open !== false && previous && previous.open === false) state.reveal = false;
    renderStatus();
    renderRoomTitle();

    if (room.open === false && previous && previous.open !== false) {
      exportRoom(code, room);
    }
  }, error => {
    $("#liveStamp").textContent = "Live updates paused — " + error.message;
  });

  state.unsubRaters = watchRaters(code, raters => {
    state.raters = raters;
    state.agg = aggregateFor(raters);
    renderStats();
    renderResults();
  }, error => {
    $("#liveStamp").textContent = "Could not read ratings — " + error.message;
  });

  startPolling(code);
}

/* The live channel keeps the dashboard fresh; this short poll catches a
   dropped stream on a classroom network. */
function startPolling(code) {
  if (state.pollTimer) window.clearInterval(state.pollTimer);
  state.pollTimer = window.setInterval(async () => {
    if (state.code !== code) return;
    try {
      const raters = await getRaters(code);
      if (raters.length === state.raters.length) return;
      state.raters = raters;
      state.agg = aggregateFor(raters);
      renderStats();
      renderResults();
    } catch (error) { /* the live channel covers this */ }
  }, 8000);
}

/* ---------- room rendering ---------- */
function renderRoom() {
  renderRoomTitle();
  renderStatus();

  const chain = nextChainFor(state.code);
  const url = rateUrl(state.code, chain);
  $("#rateLink").href = url;
  $("#qrCode").textContent = state.code;
  renderQR(url);
}

/* The slot after this group in its session, if any. */
function nextSlotFor(groupNo) {
  const current = slotForGroup(groupNo);
  if (!current) return null;
  const draw = drawState(current.session);
  if (!draw) return null;

  return draw.slots
    .filter(entry => entry.slot > current.slot)
    .sort((a, b) => a.slot - b.slot)[0] || null;
}

function renderRoomTitle() {
  const room = state.room || {};
  const { groupNo, label } = splitGroupTitle(room.title);
  const title = label || room.title || "Delivery & Peer-review";

  $("#roomTitleDisplay").textContent = title;
  document.title = title + " — Live Audience";

  const groupBadge = $("#roomGroupBadge");
  if (groupNo) {
    groupBadge.textContent = groupNo;
    groupBadge.hidden = false;
  } else {
    groupBadge.hidden = true;
  }

  renderRoster(groupNo);

  const slot = slotForGroup(groupNo);
  const slotBadge = $("#roomSlotBadge");
  if (slot) {
    slotBadge.textContent = "Slot " + slot.slot + " · " + slot.session;
    slotBadge.hidden = false;
  } else {
    slotBadge.hidden = true;
  }

  $("#groupsLink").href = "live.html?view=groups";
  $("#drawLink").href = "live.html?view=draw";
}

/* Leader and members from the draw, under the group title. */
function renderRoster(groupNo) {
  const element = $("#roomRoster");
  const slot = slotForGroup(groupNo);
  const members = slot && Array.isArray(slot.members) ? slot.members : [];

  if (!members.length) {
    element.hidden = true;
    element.textContent = "";
    return;
  }

  const leaderName = slot.leader || (members.find(member => member.leader) || {}).name || "";
  const others = members
    .filter(member => member.name && member.name !== leaderName)
    .map(member => member.name);

  element.innerHTML =
    (leaderName ? "<b>Leader</b> " + escapeHTML(leaderName) : "") +
    (others.length ? (leaderName ? " · " : "") + "<b>Members</b> " + others.map(escapeHTML).join(" · ") : "");
  element.hidden = false;
}

function renderStatus() {
  const open = !!(state.room && state.room.open !== false);
  const statusLine = $("#roomStatusLine");

  $("#roomCodeText").textContent = state.code;
  $("#roomStatusText").textContent = open ? "Open" : "Closed";
  statusLine.classList.toggle("is-closed", !open);

  const closeButton = $("#closeRoomBtn");
  closeButton.disabled = !state.isHost || !open;
  closeButton.textContent = open ? "Close room" : "Room closed";

  const reopenButton = $("#reopenRoomBtn");
  reopenButton.hidden = open;
  reopenButton.disabled = !state.isHost;

  applyResultsVisibility();
}

function renderQR(url) {
  const box = $("#qrBox");
  if (typeof QRCode === "undefined") {
    box.innerHTML = '<span class="qr-fallback">QR code unavailable.<br>Use the audience link.</span>';
    return;
  }

  if (!state.qr) {
    box.innerHTML = "";
    state.qr = new QRCode(box, {
      text: url,
      width: 178,
      height: 178,
      correctLevel: QRCode.CorrectLevel.M
    });
  } else {
    state.qr.makeCode(url);
  }

  box.title = url;
  const image = box.querySelector("img");
  if (image) image.alt = "QR code for the audience rating page, room " + state.code;
}

/* Scores stay off the projected page while a room is open. The teacher can
   reveal them deliberately; closing the room reveals them automatically. */
function resultsAreHidden() {
  return !!(state.room && state.room.open !== false) && !state.reveal;
}

function applyResultsVisibility() {
  const hide = resultsAreHidden();
  ["statAverageBox", "statMedianBox", "domainSummary", "resultsSection"].forEach(id => {
    const element = document.getElementById(id);
    if (element) element.hidden = hide;
  });

  const peerNote = $("#peerNote");
  if (peerNote) peerNote.hidden = hide || !state.agg.selfCount;

  const open = !!(state.room && state.room.open !== false);
  const lock = $("#resultsLock");
  if (lock) {
    lock.hidden = !open;
    lock.classList.toggle("is-warning", open && state.reveal);
    lock.textContent = state.reveal
      ? "Results are visible on this screen. Press Hide results before projecting."
      : "Scores stay hidden while this room is open, so the room cannot be influenced. Close the room, or press Show results to look now.";
  }

  const toggle = $("#toggleResultsBtn");
  if (toggle) {
    toggle.hidden = !open;
    toggle.textContent = state.reveal ? "Hide results" : "Show results";
  }
}

function renderGrade() {
  const agg = state.agg;

  $("#gradeTeacher").textContent = formatScore(agg.teacherPoints);
  $("#gradeTeacherSub").textContent = agg.teacherScore === null
    ? "not rated"
    : formatScore(agg.teacherScore) + " / 5 · of 50";

  $("#gradePeers").textContent = formatScore(agg.peerPoints);
  $("#gradePeersSub").textContent = agg.peerScore === null
    ? "no ratings"
    : formatScore(agg.peerScore) + " / 5 · of 10";

  $("#gradeTotal").textContent = formatScore(agg.combinedPoints);
  $("#gradeTotalSub").textContent = agg.combinedPoints === null ? "needs both" : "of 60";
}

function renderStats() {
  const agg = state.agg;
  const summaries = domainSummary(agg);

  $("#statRaters").textContent = agg.raterCount;
  $("#statCompleted").textContent = agg.completed;

  /* Presence: a rater document is touched when a page opens and every 45s. */
  const now = Date.now();
  const onPage = state.raters.filter(rater => {
    const stamp = rater.updatedAt && rater.updatedAt.toMillis ? rater.updatedAt.toMillis() : 0;
    return stamp && now - stamp < 90 * 1000;
  }).length;
  $("#statOnPage").textContent = onPage;

  $("#statAverage").textContent = formatScore(agg.average);
  $("#statMedian").textContent = formatScore(agg.peerScore);
  $("#statRatings").textContent = agg.totalRatings;

  /* Peer score is the 10% slice: the /5 median converted to its ten points. */
  const medianSub = $("#statMedianSub");
  if (medianSub) {
    medianSub.textContent = agg.peerScore === null
      ? "median of raters"
      : "median · " + formatScore(agg.peerPoints) + " / 10";
  }

  const peerNote = $("#peerNote");
  if (peerNote) {
    const own = roomGroupNo();
    peerNote.textContent = agg.selfCount
      ? agg.selfCount + (agg.selfCount === 1 ? " rating" : " ratings") + " from " + (own || "the presenting group") +
        " set aside — kept on record, not counted in the peer score."
      : "";
  }

  $("#statRatingsSub").textContent = "of " + (agg.raterCount * ALL_ITEMS.length) + " possible";
  $("#statNotes").textContent = agg.raters.filter(rater => (rater.note || "").trim()).length;

  $("#waitingNote").hidden = agg.raterCount > 0;

  const stamp = $("#liveStamp");
  stamp.classList.toggle("is-live", agg.raterCount > 0);
  stamp.textContent = agg.raterCount
    ? "Live · " + agg.raterCount + (agg.raterCount === 1 ? " rater" : " raters") + " · updated " + formatDate(new Date())
    : "Waiting for the first rating…";

  $("#domainSummary").innerHTML = summaries.map(domain => (
    '<div class="domain-card">' +
      '<span>' + domain.no + " · " + escapeHTML(domain.label) + "</span>" +
      "<b>" + formatScore(domain.average) + "</b>" +
      "<small>" + (domain.total ? domain.total + " ratings · out of 5" : "No ratings yet") + "</small>" +
    "</div>"
  )).join("");

  renderGrade();
  applyResultsVisibility();
}

function renderResults() {
  const agg = state.agg;
  const summaries = domainSummary(agg);

  const html = DOMAINS.map(domain => {
    const summary = summaries.find(entry => entry.id === domain.id);
    const rows = domain.items.map(item => {
      const cell = agg.byCriterion[item.id];
      const average = criterionAverage(cell);
      const widths = [1, 2, 3, 4, 5].map(score => (
        cell.total ? (cell[score] / cell.total * 100) : 0
      ));

      return (
        '<div class="result-row">' +
          '<div class="result-copy">' +
            "<h4>" + escapeHTML(item.title) + "</h4>" +
            "<p>" + escapeHTML(item.cue) + "</p>" +
          "</div>" +
          '<div class="result-bars">' +
            '<div class="bar-track" aria-hidden="true">' +
              [1, 2, 3, 4, 5].map(score => (
                '<i class="s-' + score + '" style="width:' + widths[score - 1].toFixed(1) + '%"></i>'
              )).join("") +
            "</div>" +
            '<div class="bar-counts">' +
              [1, 2, 3, 4, 5].map(score => (
                '<span class="c-' + score + '">' + score + ":<b>" + cell[score] + "</b></span>"
              )).join("") +
            "</div>" +
          "</div>" +
          '<div class="result-avg' + (average === null ? " is-empty" : "") + '">' +
            "<b>" + formatScore(average) + "</b><span>avg /5</span>" +
          "</div>" +
        "</div>"
      );
    }).join("");

    return (
      '<section class="result-domain">' +
        "<header><h3>" + domain.no + " · " + escapeHTML(domain.label) + "</h3>" +
          "<span>" + (summary.average === null ? "No ratings" : formatScore(summary.average) + " avg") + "</span>" +
        "</header>" +
        (domain.arc ? ARC_STRIP_HTML : "") +
        '<div class="rows">' + rows + "</div>" +
      "</section>"
    );
  }).join("");

  $("#resultsList").innerHTML = html;
}

/* ---------- helpers ---------- */
/* The rooms that come after this one in the draw, so a rated page can offer the next group. */
function nextChainFor(code) {
  const { groupNo } = splitGroupTitle((state.room && state.room.title) || "");
  const slot = slotForGroup(groupNo);
  if (!slot) return [];

  const draw = drawState(slot.session);
  if (!draw) return [];

  const rooms = groupRooms();
  return draw.slots
    .filter(entry => entry.slot > slot.slot)
    .sort((a, b) => a.slot - b.slot)
    .map(entry => (rooms[entry.groupNo] && rooms[entry.groupNo].code) || "")
    .filter(Boolean);
}

async function copyText(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const helper = document.createElement("textarea");
  helper.value = text;
  helper.style.position = "fixed";
  helper.style.opacity = "0";
  document.body.appendChild(helper);
  helper.select();
  document.execCommand("copy");
  helper.remove();
}

function flashButton(button, message) {
  const original = button.dataset.originalLabel || button.textContent;
  button.dataset.originalLabel = original;
  button.textContent = message;
  window.setTimeout(() => { button.textContent = original; }, 1800);
}

function csvCell(value) {
  const text = String(value == null ? "" : value);
  return /[",\n\r]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
}

function csvRows(rows) {
  return rows.map(row => row.map(csvCell).join(",")).join("\r\n");
}

function download(filename, text) {
  const blob = new Blob([text], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ---------- exports ---------- */
function summaryText() {
  const agg = state.agg;
  const { groupNo, label } = splitGroupTitle(state.room && state.room.title ? state.room.title : "");
  const lines = [
    "DELIVERY & PEER-REVIEW — LIVE AUDIENCE",
    "Group: " + (groupNo || "—") + (label ? " · " + label : ""),
    "Room: " + state.code,
    "Raters: " + agg.raterCount + " · Completed: " + agg.completed +
      " · Class average: " + (agg.average === null ? "—" : formatScore(agg.average) + " / 5"),
    "Teacher mark: " + (agg.teacherScore === null
      ? "—"
      : formatScore(agg.teacherScore) + " / 5 = " + formatScore(agg.teacherPoints) + " / 50") +
      (agg.teacherScore !== null && !agg.teacherComplete ? " (partial)" : ""),
    "Peers: " + (agg.peerScore === null
      ? "—"
      : formatScore(agg.peerScore) + " / 5 = " + formatScore(agg.peerPoints) + " / 10") +
      " · Delivery total: " + (agg.combinedPoints === null ? "—" : formatScore(agg.combinedPoints) + " / 60"),
    agg.selfCount
      ? "Own-group ratings set aside: " + agg.selfCount + " (kept on record, not counted)"
      : "",
    ""
  ];

  DOMAINS.forEach(domain => {
    lines.push(domain.no + " · " + domain.label);
    domain.items.forEach(item => {
      const cell = agg.byCriterion[item.id];
      const average = criterionAverage(cell);
      lines.push(
        "  " + item.title + " — 1:" + cell[1] + " · 2:" + cell[2] + " · 3:" + cell[3] +
        " · 4:" + cell[4] + " · 5:" + cell[5] + " · avg " + formatScore(average) + " / 5"
      );
    });
    lines.push("");
  });

  return lines.join("\n").trim();
}

function summaryCsvText(agg, room, code) {
  const rows = [["Room", "Group", "Session", "Domain", "Criterion", "1", "2", "3", "4", "5", "Average /5"]];
  const { groupNo, label } = splitGroupTitle((room && room.title) || "");
  DOMAINS.forEach(domain => {
    domain.items.forEach(item => {
      const cell = agg.byCriterion[item.id];
      const average = criterionAverage(cell);
      rows.push([
        code, groupNo, label || "Delivery & Peer-review", domain.label, item.title,
        cell[1], cell[2], cell[3], cell[4], cell[5],
        average === null ? "" : formatScore(average)
      ]);
    });
  });

  return csvRows(rows);
}

function ratersCsvText(agg, room, code) {
  const header = [
    "Room", "Group", "Session", "Rater ID", "Initials", "Rater group", "Role", "Own group",
    "Rated", "Complete", "Mean",
    "Note", ...ALL_ITEMS.map(item => item.id), "Total"
  ];
  const { groupNo, label } = splitGroupTitle((room && room.title) || "");
  const rows = [header];

  agg.raters.forEach(rater => {
    const scores = ALL_ITEMS.map(item => {
      const value = rater.scores && rater.scores[item.id];
      return value === undefined || value === null ? "" : value;
    });
    rows.push([
      code, groupNo, label || "Delivery & Peer-review", rater.id, rater.initials,
      rater.groupNo || "", rater.teacher ? "Teacher" : "Peer", rater.self ? "yes" : "",
      rater.rated, rater.complete ? "yes" : "no", rater.mean.toFixed(2),
      rater.note || "", ...scores, rater.points
    ]);
  });

  return csvRows(rows);
}

function raterRowsWithScores(raters, room) {
  const agg = aggregateFor(raters, room);
  agg.raters = agg.raters.map(entry => {
    const source = raters.find(rater => rater.id === entry.id) || {};
    return { ...entry, scores: source.ratings || {} };
  });
  return agg;
}

async function exportRoom(code, room, options = {}) {
  const updated = room && room.updatedAt && room.updatedAt.toMillis ? room.updatedAt.toMillis() : "open";
  const key = code + "|" + updated;
  if (exportedKeys.has(key)) return false;
  exportedKeys.add(key);

  let raters = options.raters;
  if (!raters) {
    try {
      raters = await getRaters(code);
    } catch (error) {
      raters = [];
    }
  }

  const agg = raterRowsWithScores(raters, room);
  const slug = fileSlug(room);
  download(slug + "_raters.csv", ratersCsvText(agg, room, code));
  download(slug + "_summary.csv", summaryCsvText(agg, room, code));

  const status = $("#exportStatus");
  if (status) {
    status.hidden = false;
    status.textContent = "Export ready · " + slug + "_raters.csv and " + slug + "_summary.csv downloaded.";
  }
  return true;
}

/* ---------- groups view ---------- */
function openGroups() {
  stopRoom();
  stopCombined();
  showView("groups");
  $("#groupsLink").href = "live.html?view=groups";
  $("#drawLink").href = "live.html?view=draw";
  try {
    history.replaceState(null, "", "?view=groups");
  } catch (error) { /* ignore */ }
  loadGroups();
}

async function loadGroups() {
  const rows = $("#eventRows");
  rows.innerHTML = '<tr><td colspan="10">Loading groups…</td></tr>';
  const note = $("#eventNote");
  note.textContent = "";

  let rooms = [];
  try {
    rooms = await listRooms();
  } catch (error) {
    note.textContent = "The group list is unavailable on this connection.";
  }

  /* The groups view shows the teacher's own rooms. */
  rooms = rooms.filter(room => room.hostUid === state.user.uid);

  const session = ($("#eventSession").value || "").trim();
  state.session = session;
  rememberSession(session);

  const slotByGroup = slotMap();

  const withGroups = rooms
    .map(room => {
      const { groupNo, label } = splitGroupTitle(room.title);
      return { room, groupNo, label };
    })
    .filter(entry => {
      if (!entry.groupNo) return false;
      if (!session) return true;
      const slot = slotByGroup[entry.groupNo];
      return slot ? slot.session === session : true;
    })
    .sort((a, b) => {
      const left = parseGroupNo(a.groupNo);
      const right = parseGroupNo(b.groupNo);
      if (left.sort !== right.sort) return left.sort - right.sort;
      return a.label.localeCompare(b.label);
    });

  const enriched = [];
  for (const entry of withGroups) {
    let agg = aggregateRaters([]);
    try {
      agg = raterRowsWithScores(await getRaters(entry.room.code), entry.room);
    } catch (error) { /* keep empty aggregate */ }
    enriched.push({ ...entry, agg });
  }

  state.groupRows = enriched;
  renderGroupRows();

  note.textContent = enriched.length
    ? enriched.length + " group rooms" + (session ? " in " + session : "") + ". Each room exports separately."
    : "No group rooms" + (session ? " in " + session : "") + " yet.";
}

function renderGroupRows() {
  const rows = $("#eventRows");
  if (!state.groupRows.length) {
    rows.innerHTML = '<tr><td colspan="10">No groups yet.</td></tr>';
    return;
  }

  const slotByGroup = slotMap();

  rows.innerHTML = state.groupRows.map(entry => {
    const room = entry.room;
    const agg = entry.agg;
    const slot = slotByGroup[entry.groupNo];
    const status = room.open === false ? "Closed" : "Open";
    const statusClass = room.open === false ? "st-closed" : "st-open";

    return (
      "<tr>" +
        '<td data-label="Slot">' + (slot ? "Slot " + slot.slot + "<br><small>" + escapeHTML(slot.session) + "</small>" : "—") + "</td>" +
        '<td data-label="Group"><b>' + escapeHTML(entry.groupNo) + "</b></td>" +
        '<td data-label="Label">' + escapeHTML(entry.label) + "</td>" +
        '<td data-label="Status"><span class="status-chip ' + statusClass + '">' + status + "</span></td>" +
        '<td data-label="Raters">' + agg.raterCount +
          (agg.selfCount ? "<br><small>" + agg.selfCount + " own-group</small>" : "") + "</td>" +
        '<td data-label="Done">' + agg.completed + "</td>" +
        '<td data-label="Mean">' + formatScore(agg.average) + "</td>" +
        '<td data-label="Peer score">' + formatScore(agg.peerScore) +
          (agg.peerScore === null ? "" : "<br><small>" + formatScore(agg.peerPoints) + " / 10</small>") + "</td>" +
        '<td data-label="Delivery">' + (agg.combinedPoints === null ? "—" :
          formatScore(agg.combinedPoints) + "<br><small>of 60</small>") + "</td>" +
        '<td class="row-actions" data-label="Export">' +
          '<a class="btn ghost" href="live.html?room=' + encodeURIComponent(room.code) + '">Open</a>' +
          '<button class="btn ghost" type="button" data-export="' + escapeHTML(room.code) + '">CSV</button>' +
          '<button class="btn ghost danger" type="button" data-delete="' + escapeHTML(room.code) + '">Delete</button>' +
        "</td>" +
      "</tr>"
    );
  }).join("");
}

function groupsCsvText() {
  const header = [
    "Slot", "Session", "Group", "Room", "Label", "Status", "Raters", "Own-group set aside",
    "Completed", "Mean", "Peer score", "Peer points /10", "Teacher score /5", "Teacher points /50",
    "Delivery /60",
    ...DOMAINS.map(domain => domain.label)
  ];
  const rows = [header];

  const slotByGroup = slotMap();

  state.groupRows.forEach(entry => {
    const room = entry.room;
    const agg = entry.agg;
    const slot = slotByGroup[entry.groupNo];
    const domains = domainSummary(agg);

    rows.push([
      slot ? slot.slot : "", slot ? slot.session : "",
      entry.groupNo, room.code, entry.label,
      room.open === false ? "Closed" : "Open",
      agg.raterCount, agg.selfCount, agg.completed,
      agg.average === null ? "" : formatScore(agg.average),
      agg.peerScore === null ? "" : formatScore(agg.peerScore),
      agg.peerPoints === null ? "" : formatScore(agg.peerPoints),
      agg.teacherScore === null ? "" : formatScore(agg.teacherScore),
      agg.teacherPoints === null ? "" : formatScore(agg.teacherPoints),
      agg.combinedPoints === null ? "" : formatScore(agg.combinedPoints),
      ...domains.map(domain => domain.average === null ? "" : formatScore(domain.average))
    ]);
  });

  return csvRows(rows);
}

async function exportGroupRow(code) {
  const entry = state.groupRows.find(item => item.room.code === code);
  if (!entry) return;
  let raters = [];
  try {
    raters = await getRaters(code);
  } catch (error) { /* keep empty */ }
  const agg = raterRowsWithScores(raters, entry.room);
  const slug = fileSlug(entry.room);
  download(slug + "_raters.csv", ratersCsvText(agg, entry.room, code));
  download(slug + "_summary.csv", summaryCsvText(agg, entry.room, code));
}

/* ---------- draw view ---------- */
function openDraw() {
  stopRoom();
  stopCombined();
  showView("draw");
  $("#groupsLink").href = "live.html?view=groups";
  $("#drawLink").href = "live.html?view=draw";
  $("#drawSession").value = savedSession() || "Week 15";
  try {
    history.replaceState(null, "", "?view=draw");
  } catch (error) { /* ignore */ }
  renderDraw();
  loadCombined();
  refreshExtraRooms();
  verifyGroupRooms();
}

function currentDrawSession() {
  const select = $("#drawSession");
  const value = select ? select.value : "";
  return value || "Week 15";
}

/* How many groups this session takes: seven in Week 15, the rest in Week 16. */
function suggestedCount(session) {
  const draw = drawState(session);
  if (draw) return draw.slots.length;

  const taken = drawnGroupNos(session);
  const pool = currentPool();
  const remaining = pool.filter(group => !taken.has(groupCode(group.no))).length;
  const target = session === "Week 15" ? 7 : Math.max(1, pool.length - 7);

  return Math.max(1, Math.min(target, remaining || pool.length, 13));
}

function peopleCell(slot) {
  const members = Array.isArray(slot.members) ? slot.members : [];
  if (!members.length) return "—";

  const leaderName = slot.leader || (members.find(member => member.leader) || {}).name || "";
  const others = members
    .filter(member => member.name && member.name !== leaderName)
    .map(member => member.name);

  return (
    (leaderName ? "<b>Leader</b> " + escapeHTML(leaderName) : "") +
    (others.length ? "<br><span>" + others.map(escapeHTML).join(" · ") + "</span>" : "")
  );
}

function renderDraw() {
  const session = currentDrawSession();
  const draw = drawState(session);
  const pool = currentPool();
  const rooms = groupRooms();
  const rows = $("#drawRows");
  const setup = $("#setupRoomsBtn");

  const missing = pool.filter(group => !rooms[groupCode(group.no)]).length;
  setup.disabled = missing === 0;
  setup.textContent = missing ? "Set up " + missing + " rooms" : "All 13 rooms ready";

  $("#poolSummary").textContent = pool.length + " groups · " +
    pool.reduce((sum, group) => sum + group.size, 0) + " students";
  $("#poolText").value = poolText();
  $("#drawCount").value = suggestedCount(session);

  if (!draw) {
    rows.innerHTML = '<tr><td colspan="5">No draw yet for ' + session +
      (missing ? ". Set up the group rooms, then draw the order." : ". Press Draw the order when you are ready.") +
      "</td></tr>";
    $("#drawStatus").textContent = missing
      ? "Set up the 13 group rooms once, then the draw only changes their order."
      : "All 13 rooms are ready. Draw the order for " + session + ".";
    return;
  }

  $("#drawStatus").textContent = "Drawn " + new Date(draw.drawnAt).toLocaleString("en-GB") +
    " · " + draw.slots.length + " groups for " + session +
    (missing ? " · " + missing + " rooms still to set up" : " · rooms ready");

  rows.innerHTML = draw.slots.map((slot, index) => {
    const room = rooms[slot.groupNo];
    return (
      "<tr>" +
        '<td data-label="Slot"><b>' + slot.slot + "</b></td>" +
        '<td data-label="Group"><b>' + escapeHTML(slot.groupNo) + "</b><br><small>Group " + slot.poolNo + "</small></td>" +
        '<td class="draw-people" data-label="Leader &amp; members">' + peopleCell(slot) + "</td>" +
        '<td data-label="Room title"><input class="draw-title" type="text" maxlength="80" data-slot="' + index + '" value="' + escapeHTML((room && room.title) || slot.title) + '"></td>' +
        '<td data-label="Room">' + (
          room
            ? '<div class="room-cell"><a class="btn ghost" href="live.html?room=' + encodeURIComponent(room.code) + '&enter=1">Enter</a><small>' + escapeHTML(room.code) + "</small></div>"
            : '<span class="room-missing">Not set up</span>'
        ) + "</td>" +
      "</tr>"
    );
  }).join("");
}

/* Point every draw slot at its standing room. */
function relinkDraws(rooms) {
  Object.keys(drawsStore()).forEach(session => {
    const draw = drawState(session);
    if (!draw) return;
    draw.slots.forEach(slot => {
      const room = rooms[slot.groupNo];
      if (room) {
        slot.roomCode = room.code;
        slot.title = room.title || slot.title;
      } else {
        slot.roomCode = "";
      }
    });
    setDrawState(session, draw);
  });
}

/* A reset or a new browser can leave the registry empty while the 13 standing
   rooms still exist. Match them by their group title instead of creating
   duplicates. */
async function adoptGroupRooms() {
  if (!state.user) return false;

  const rooms = groupRooms();
  const pool = currentPool();
  const missing = pool.filter(group => !rooms[groupCode(group.no)]);
  if (!missing.length) return false;

  let all = [];
  try {
    all = await listRooms();
  } catch (error) {
    return false;
  }

  const byGroup = {};
  all
    .filter(room => !room.hostUid || room.hostUid === state.user.uid)
    .forEach(room => {
      const { groupNo } = splitGroupTitle(room.title || "");
      if (!groupNo || byGroup[groupNo]) return;
      byGroup[groupNo] = room;
    });

  let adopted = false;
  missing.forEach(group => {
    const code = groupCode(group.no);
    const room = byGroup[code];
    if (!room) return;
    rooms[code] = { code: room.code, title: room.title || code + " · Group " + group.no };
    adopted = true;
  });

  if (!adopted) return false;

  saveGroupRooms(rooms);
  relinkDraws(rooms);
  return true;
}

/* One room per group for the whole course, created once. */
async function setupGroupRooms() {
  await adoptGroupRooms();

  const pool = currentPool();
  const rooms = groupRooms();
  const button = $("#setupRoomsBtn");
  button.disabled = true;
  let made = 0;
  let failure = "";

  for (const group of pool) {
    const groupNo = groupCode(group.no);
    const existing = rooms[groupNo];

    if (existing) {
      let room = null;
      try { room = await getRoom(existing.code); } catch (error) { /* keep on a network error */ }
      if (room) continue;
      delete rooms[groupNo];
    }

    button.textContent = "Setting up " + (made + 1) + " of " + pool.length + "…";
    try {
      const title = groupNo + " · Group " + group.no;
      const code = await createRoom(title, { open: false });
      rooms[groupNo] = { code, title };
      saveGroupRooms(rooms);
      made += 1;
    } catch (error) {
      failure = "Stopped at " + groupNo + " — " + (error.message || error.code);
      break;
    }
  }

  /* The standing rooms keep their codes across every redraw. */
  relinkDraws(rooms);

  saveGroupRooms(rooms);
  renderDraw();
  loadCombined();
  refreshExtraRooms();
  if (failure) $("#drawStatus").textContent = failure;
}

/* A rehearsal room for trying the flow, not part of the order. */
async function openTestRoom() {
  const button = $("#testRoomBtn");
  button.disabled = true;

  try {
    const code = testRoomCode();
    let room = code ? await getRoom(code) : null;

    if (!room) {
      const fresh = await createRoom("TEST · Rehearsal", { open: true });
      rememberTestRoom(fresh);
      room = await getRoom(fresh);
    }

    openRoom(room.code, room);
  } catch (error) {
    $("#drawStatus").textContent = error.message || "Could not create the test room.";
  } finally {
    button.disabled = false;
  }
}

/* Drop rooms that were deleted from Firestore, so setup can rebuild them. */
async function verifyGroupRooms() {
  const adopted = await adoptGroupRooms();
  const rooms = groupRooms();
  const keys = Object.keys(rooms);
  if (!keys.length) return;

  let changed = false;
  for (const key of keys) {
    try {
      const room = await getRoom(rooms[key].code);
      if (!room) {
        delete rooms[key];
        changed = true;
      }
    } catch (error) { /* offline: keep the entry */ }
  }

  if (!changed && !adopted) return;

  saveGroupRooms(rooms);
  relinkDraws(rooms);
  renderDraw();
  loadCombined();
  refreshExtraRooms();
}

/* ---------- extra rooms ---------- */
/* Everything the dashboard relies on: the 13 standing rooms, the rehearsal
   room, the room in this tab, and any room named in a draw. */
function roomRegistryCodes() {
  const keep = new Set();
  Object.values(groupRooms()).forEach(entry => {
    if (entry && entry.code) keep.add(entry.code);
  });

  const test = testRoomCode();
  if (test) keep.add(test);

  const current = savedRoom();
  if (current) keep.add(current);

  const store = drawsStore();
  Object.keys(store).forEach(key => {
    (store[key].slots || []).forEach(slot => {
      if (slot.roomCode) keep.add(slot.roomCode);
    });
  });

  return keep;
}

function extraRoomsFrom(rooms) {
  const keep = roomRegistryCodes();
  return rooms.filter(room => {
    if (!room.code || keep.has(room.code)) return false;
    /* Only rooms this teacher owns. */
    return !room.hostUid || room.hostUid === state.user.uid;
  });
}

function renderExtraButton() {
  const button = $("#removeExtraBtn");
  if (!button) return;
  const count = state.extraRooms.length;
  button.hidden = count === 0;
  button.textContent = count === 1 ? "Remove 1 extra room" : "Remove " + count + " extra rooms";
}

/* Keep one rehearsal room even when the browser lost its local key. */
function adoptTestRoom(rooms) {
  if (testRoomCode()) return;
  const test = rooms.find(room => /^TEST\b/i.test(room.title || ""));
  if (test) rememberTestRoom(test.code);
}

/* The button only appears when the project holds rooms outside the registry,
   so it disappears once the dashboard is clean. */
async function refreshExtraRooms() {
  const button = $("#removeExtraBtn");
  if (!button) return;

  if (!Object.keys(groupRooms()).length) {
    state.extraRooms = [];
    renderExtraButton();
    return;
  }

  let rooms = [];
  try {
    rooms = await listRooms();
  } catch (error) {
    state.extraRooms = [];
    renderExtraButton();
    return;
  }

  adoptTestRoom(rooms);
  state.extraRooms = extraRoomsFrom(rooms);
  renderExtraButton();
}

/* Remove rooms that are not part of the standing set. The 13 group rooms,
   their ratings, the test room, the draw, and this tab's room are kept. */
async function removeExtraRooms() {
  const button = $("#removeExtraBtn");
  const status = $("#drawStatus");

  await refreshExtraRooms();
  const extra = state.extraRooms;

  if (!extra.length) {
    status.textContent = "No extra rooms — the group rooms are the only ones left.";
    return;
  }

  const names = extra.slice(0, 6).map(room => "· " + (room.title || "Untitled") + " (" + room.code + ")");
  if (extra.length > names.length) names.push("· …");

  const answer = window.prompt(
    "Remove " + extra.length + " extra room" + (extra.length === 1 ? "" : "s") + "?\n\n" +
    names.join("\n") + "\n\n" +
    "The 13 group rooms, their ratings, the test room, and the draw are kept.\n\n" +
    "Type REMOVE to continue.",
    ""
  );
  if (!answer || answer.trim().toUpperCase() !== "REMOVE") return;

  button.disabled = true;
  button.textContent = "Removing…";

  let removed = 0;
  let blocked = 0;
  const failed = [];

  try {
    for (const room of extra) {
      status.textContent = "Removing room " + (removed + failed.length + 1) + " of " + extra.length + "…";
      try {
        const result = await deleteRoomDeep(room.code);
        blocked += result.blocked;
        removed += 1;
      } catch (error) {
        failed.push(room.code);
      }
    }

    await refreshExtraRooms();
    status.textContent = "Removed " + removed + " extra room" + (removed === 1 ? "" : "s") + "." +
      (blocked ? " " + blocked + " rating files need the rater-delete rule." : "") +
      (failed.length ? " Not removed: " + failed.join(", ") : "");
  } catch (error) {
    status.textContent = "Could not remove the extra rooms — " + (error.message || error.code);
  } finally {
    button.disabled = false;
    renderExtraButton();
  }
}

/* ---------- combined results ---------- */
function stopCombined() {
  if (state.combinedTimer) {
    window.clearInterval(state.combinedTimer);
    state.combinedTimer = null;
  }
}

function startCombined() {
  stopCombined();
  state.combinedTimer = window.setInterval(() => {
    const view = $('[data-view="draw"]');
    if (!view || view.hidden) {
      stopCombined();
      return;
    }
    loadCombined();
  }, 10000);
}

function combinedStat(label, value, note) {
  return '<div class="stat"><span>' + escapeHTML(label) + "</span><b>" +
    escapeHTML(value) + "</b><small>" + escapeHTML(note) + "</small></div>";
}

/* One pooled reading across every created room of the session. */
async function loadCombined() {
  if (state.combinedLoading) return;
  state.combinedLoading = true;

  const session = currentDrawSession();
  const draw = drawState(session);
  const stats = $("#combinedStats");
  const domains = $("#combinedDomains");
  const rows = $("#combinedRows");
  const note = $("#combinedNote");
  const stamp = $("#combinedStamp");

  try {
    if (!draw) {
      stats.innerHTML = "";
      domains.innerHTML = "";
      rows.innerHTML = '<tr><td colspan="9">Draw the order first.</td></tr>';
      note.textContent = "Combined results appear once the draw has rooms.";
      stamp.textContent = "";
      return;
    }

    const rooms = groupRooms();
    const created = draw.slots
      .map(slot => ({ slot, room: rooms[slot.groupNo] }))
      .filter(entry => entry.room);

    if (!created.length) {
      stats.innerHTML = "";
      domains.innerHTML = "";
      rows.innerHTML = '<tr><td colspan="9">The group rooms are not set up yet.</td></tr>';
      note.textContent = "Set up the 13 group rooms once; the draw only changes the order.";
      stamp.textContent = "";
      return;
    }

    const entries = [];
    const pooled = [];

    for (const entry of created) {
      const code = entry.room.code;
      const groupNo = entry.slot.groupNo;
      let room = null;
      let raters = [];
      try {
        room = await getRoom(code);
        raters = await getRaters(code);
      } catch (error) { /* an unreadable room still lists */ }
      /* The pooled reading leaves out each group's own ratings and the
         teacher's 50%, the same way the room view does. */
      pooled.push(...raters.filter(rater =>
        !isTeacherRater(rater) && normalizeGroupNo(rater.groupNo) !== groupNo
      ));
      entries.push({ slot: entry.slot, code, room, agg: aggregateRaters(raters, groupNo, teacherUid()) });
    }

    const poolAgg = aggregateRaters(pooled, "", teacherUid());
    const summaries = domainSummary(poolAgg);

    stats.innerHTML = [
      combinedStat("Groups", String(created.length), "rooms in " + session),
      combinedStat("Ratings in", String(poolAgg.totalRatings), "across groups"),
      combinedStat("Average", formatScore(poolAgg.average), "out of 5"),
      combinedStat("Peer score", formatScore(poolAgg.peerScore),
        poolAgg.peerScore === null ? "median of audience" : "median · " + formatScore(poolAgg.peerPoints) + " / 10")
    ].join("");

    domains.innerHTML = summaries.map(domain => (
      '<div class="domain-card">' +
        "<span>" + domain.no + " · " + escapeHTML(domain.label) + "</span>" +
        "<b>" + formatScore(domain.average) + "</b>" +
        "<small>" + (domain.total ? domain.total + " ratings · out of 5" : "No ratings yet") + "</small>" +
      "</div>"
    )).join("");

    rows.innerHTML = entries.map(entry => {
      const room = entry.room || {};
      const agg = entry.agg;
      const open = room.open !== false;
      return (
        "<tr>" +
          '<td data-label="Slot">' + entry.slot.slot + "</td>" +
          '<td data-label="Group"><b>' + escapeHTML(entry.slot.groupNo) + "</b></td>" +
          '<td data-label="Status"><span class="status-chip ' + (open ? "st-open" : "st-closed") + '">' + (open ? "Open" : "Closed") + "</span></td>" +
          '<td data-label="Raters">' + agg.raterCount +
            (agg.selfCount ? "<br><small>" + agg.selfCount + " own-group</small>" : "") + "</td>" +
          '<td data-label="Done">' + agg.completed + "</td>" +
          '<td data-label="Mean">' + formatScore(agg.average) + "</td>" +
          '<td data-label="Peer score">' + formatScore(agg.peerScore) +
            (agg.peerScore === null ? "" : "<br><small>" + formatScore(agg.peerPoints) + " / 10</small>") + "</td>" +
          '<td data-label="Delivery">' + (agg.combinedPoints === null ? "—" :
            formatScore(agg.combinedPoints) + "<br><small>of 60</small>") + "</td>" +
          '<td data-label="Room"><a class="btn ghost" href="live.html?room=' + encodeURIComponent(entry.code) + '">Enter</a></td>' +
        "</tr>"
      );
    }).join("");

    const rated = entries.filter(entry => entry.agg.raterCount > 0).length;
    note.textContent = rated + " of " + created.length + " groups have ratings. " +
      "The pooled average sets aside each group's own ratings.";
    stamp.textContent = "Updated " + new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false });
    startCombined();
  } finally {
    state.combinedLoading = false;
  }
}

/* ---------- errors ---------- */
function showError(error) {
  showView("error");
  $("#errorMessage").textContent = error && error.message
    ? error.message
    : "Check the room link and try again.";
  $("#errorDetail").textContent = error && error.code ? "Code: " + error.code : "";
}

/* ---------- bind ---------- */
$("#copyLinkBtn").addEventListener("click", async event => {
  const button = event.currentTarget;
  try {
    await copyText(rateUrl(state.code, nextChainFor(state.code)));
    flashButton(button, "Copied");
  } catch (error) {
    flashButton(button, "Copy failed");
  }
});

$("#openRateBtn").addEventListener("click", () => {
  window.open(rateUrl(state.code, nextChainFor(state.code)), "_blank", "noopener");
});

/* The teacher marks from the same rating page, signed in; the page records
   the result as the teacher's 50%, not a peer rating. */
$("#teacherRateBtn").addEventListener("click", () => {
  if (!state.code) return;
  window.open(rateUrl(state.code, nextChainFor(state.code)), "_blank", "noopener");
});

$("#toggleResultsBtn").addEventListener("click", () => {
  state.reveal = !state.reveal;
  applyResultsVisibility();
});

$("#closeRoomBtn").addEventListener("click", async event => {
  const button = event.currentTarget;
  if (!state.isHost) return;
  if (!window.confirm("Close this room? Ratings stop, the group export downloads, and students can still review their answers.")) return;

  button.disabled = true;
  try {
    await closeRoom(state.code);
    const fresh = await getRoom(state.code);
    if (fresh) await exportRoom(state.code, fresh);
    const status = $("#exportStatus");
    if (status) {
      status.hidden = false;
      status.textContent = "Room closed. The export files are in your downloads folder.";
    }
  } catch (error) {
    $("#liveStamp").textContent = "Could not close the room — " + error.message;
    button.disabled = false;
  }
});

$("#reopenRoomBtn").addEventListener("click", async () => {
  if (!state.isHost) return;
  try {
    await reopenRoom(state.code);
  } catch (error) {
    $("#liveStamp").textContent = "Could not reopen the room — " + error.message;
  }
});

$("#newRoomBtn").addEventListener("click", async () => {
  const { groupNo } = splitGroupTitle((state.room && state.room.title) || "");
  const next = nextSlotFor(groupNo);

  if (!next) {
    $("#liveStamp").textContent = "This is the last group in the drawn order.";
    return;
  }

  const room = groupRooms()[next.groupNo];
  if (!room) {
    $("#liveStamp").textContent = "Set up the group rooms first.";
    return;
  }

  try {
    if (state.code && state.room && state.room.open !== false && state.isHost) {
      await closeRoom(state.code);
      const closed = await getRoom(state.code);
      if (closed) await exportRoom(state.code, closed);
    }

    const opened = await openRoomForPresentation(room.code);
    if (!opened) $("#liveStamp").textContent = "That room is missing. Set up the group rooms again.";
  } catch (error) {
    $("#liveStamp").textContent = "Could not move to the next group — " + (error.message || error.code);
  }
});

$("#copyResultsBtn").addEventListener("click", async event => {
  const button = event.currentTarget;
  try {
    await copyText(summaryText());
    flashButton(button, "Copied");
  } catch (error) {
    flashButton(button, "Copy failed");
  }
});

$("#summaryBtn").addEventListener("click", () => {
  const slug = fileSlug(state.room);
  download(slug + "_summary.csv", summaryCsvText(state.agg, state.room, state.code));
});

$("#ratersBtn").addEventListener("click", () => {
  const slug = fileSlug(state.room);
  download(slug + "_raters.csv", ratersCsvText(raterRowsWithScores(state.raters, state.room), state.room, state.code));
});

/* groups view */
$("#eventForm").addEventListener("submit", event => {
  event.preventDefault();
  loadGroups();
});

$("#eventRefreshBtn").addEventListener("click", () => loadGroups());

$("#eventExportBtn").addEventListener("click", () => {
  download("live-groups-" + (state.session || "all").toLowerCase().replace(/\s+/g, "-") + ".csv", groupsCsvText());
});

$("#eventDrawBtn").addEventListener("click", () => openDraw());

$("#eventRows").addEventListener("click", event => {
  const button = event.target.closest("button[data-export]");
  if (!button) return;
  exportGroupRow(button.dataset.export);
});

/* draw view */
$("#drawBtn").addEventListener("click", () => {
  const session = currentDrawSession();
  const existing = drawState(session);
  if (existing && !window.confirm("Draw again for " + session + "? The rooms you already made stay in place.")) return;
  buildDraw(session, Number($("#drawCount").value) || suggestedCount(session));
  renderDraw();
});

$("#drawSession").addEventListener("change", () => {
  renderDraw();
  loadCombined();
});

$("#setupRoomsBtn").addEventListener("click", () => setupGroupRooms());

$("#testRoomBtn").addEventListener("click", () => openTestRoom());

$("#removeExtraBtn").addEventListener("click", () => removeExtraRooms());

$("#combinedRefresh").addEventListener("click", () => loadCombined());

$("#drawResetBtn").addEventListener("click", () => {
  const session = currentDrawSession();
  if (!window.confirm("Clear the " + session + " draw? The rooms stay in place.")) return;
  setDrawState(session, null);
  renderDraw();
});

$("#drawCopyBtn").addEventListener("click", async event => {
  const button = event.currentTarget;
  try {
    await copyText(drawText());
    flashButton(button, "Copied");
  } catch (error) {
    flashButton(button, "Copy failed");
  }
});

$("#drawCsvBtn").addEventListener("click", () => {
  const session = currentDrawSession();
  download("presentation-order-" + session.toLowerCase().replace(/\s+/g, "-") + ".csv", drawCsvText());
});

$("#drawRows").addEventListener("change", async event => {
  const input = event.target.closest(".draw-title");
  if (!input) return;
  const session = currentDrawSession();
  const draw = drawState(session);
  if (!draw) return;
  const slot = draw.slots[Number(input.dataset.slot)];
  if (!slot) return;

  /* The group prefix is what tells the rating page which group is presenting,
     so an edited title keeps it. */
  const typed = input.value.trim() || slot.title;
  const { label } = splitGroupTitle(typed);
  const rest = normalizeGroupNo(label) === slot.groupNo ? "" : label;
  const title = slot.groupNo + " · " + (rest || "Group " + Number(slot.groupNo.slice(1)));
  input.value = title;
  slot.title = title;
  setDrawState(session, draw);

  const rooms = groupRooms();
  const room = rooms[slot.groupNo];
  if (!room) return;

  room.title = title;
  saveGroupRooms(rooms);
  try {
    await updateRoomTitle(room.code, title);
  } catch (error) {
    $("#drawStatus").textContent = "The title is saved locally; the room did not update.";
  }
});

$("#poolApplyBtn").addEventListener("click", () => {
  const text = $("#poolText").value.trim();
  if (!text) return;
  try {
    localStorage.setItem(POOL_KEY, text);
  } catch (error) { /* ignore */ }
  renderDraw();
});

/* ---------- teacher session ---------- */
function authMessage(error) {
  const code = error && error.code ? error.code : "";
  if (code === "auth/invalid-credential" || code === "auth/wrong-password" || code === "auth/user-not-found") {
    return "Email or password does not match. Try again.";
  }
  if (code === "auth/invalid-email") return "Enter a valid email address.";
  if (code === "auth/too-many-requests") return "Too many attempts. Wait a moment and try again.";
  if (code === "auth/operation-not-allowed") return "Email sign-in is not enabled for this project yet.";
  if (code === "auth/permission-denied-on-the-service" || code === "auth/unauthorized-domain") {
    return "This page address is not allowed for sign-in. Open the hosted page at qiangmia.github.io/presenskills/live.html, or run the local server on port 8944.";
  }
  return (error && error.message) || "Could not sign in. Try again.";
}

$("#signInForm").addEventListener("submit", async event => {
  event.preventDefault();
  const button = $("#signInBtn");
  const note = $("#signInNote");
  button.disabled = true;
  button.textContent = "Signing in…";
  note.classList.remove("is-error");
  note.textContent = "Checking the teacher account…";

  try {
    await signInTeacher($("#teacherEmail").value, $("#teacherPassword").value);
    $("#teacherPassword").value = "";
    note.textContent = "Signed in.";
  } catch (error) {
    note.classList.add("is-error");
    note.textContent = authMessage(error);
  } finally {
    button.disabled = false;
    button.textContent = "Sign in →";
  }
});

$("#signOutLink").addEventListener("click", async event => {
  event.preventDefault();
  try {
    await signOutTeacher();
  } catch (error) {
    showError(error);
  }
});

$("#deleteRoomBtn").addEventListener("click", async () => {
  if (!window.confirm("Delete this room and its ratings? This cannot be undone.")) return;

  try {
    const code = state.code;
    await deleteRoomDeep(code);

    const rooms = groupRooms();
    Object.keys(rooms).forEach(key => {
      if (rooms[key].code === code) delete rooms[key];
    });
    saveGroupRooms(rooms);

    const store = drawsStore();
    Object.keys(store).forEach(key => {
      (store[key].slots || []).forEach(slot => {
        if (slot.roomCode === code) slot.roomCode = "";
      });
      setDrawState(key, store[key]);
    });

    forgetRoom();
    stopRoom();
    state.code = "";
    state.room = null;
    state.pendingCode = "";
    openDraw();
  } catch (error) {
    $("#liveStamp").textContent = "Could not delete the room — " + (error.message || error.code);
  }
});

$("#eventRows").addEventListener("click", async event => {
  const button = event.target.closest("button[data-delete]");
  if (!button) return;

  const code = button.dataset.delete;
  if (!window.confirm("Delete room " + code + " and its ratings? This cannot be undone.")) return;

  button.disabled = true;
  try {
    await deleteRoomDeep(code);
    await loadGroups();
  } catch (error) {
    $("#eventNote").textContent = "Could not delete the room — " + (error.message || error.code);
    button.disabled = false;
  }
});

$("#retryBtn").addEventListener("click", () => window.location.reload());

boot();
