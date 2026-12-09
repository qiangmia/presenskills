/* ==========================================================================
   LIVE AUDIENCE — phone rating page
   One group per room. Ratings and one note save automatically.
   ========================================================================== */

import {
  DOMAINS, ALL_ITEMS, MAX_RATINGS, RATING_LABELS, ARC_STRIP_HTML, ensureAuth, getRoom,
  watchRoom, loadMyRatings, saveRatings, probeNoteSupport, normalizeRoomCode, isValidRoomCode,
  normalizeScore, normalizeGroupNo, splitGroupTitle, rateUrl
} from "./live-core.js";
import { defaultPool } from "./course-groups.js";

const $ = (selector, root = document) => (root || document).querySelector(selector);
const $$ = (selector, root = document) => Array.from((root || document).querySelectorAll(selector));

const POOL = defaultPool();
const GROUP_KEY = "eps-my-group";

const state = {
  user: null,
  code: "",
  room: null,
  ratings: {},
  initials: "",
  groupNo: "",
  note: "",
  noteSupported: false,
  closed: false,
  submitted: false,
  nextChain: [],
  qr: null,
  saving: false,
  pending: false,
  saveTimer: null,
  unsubRoom: null
};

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

function storageKey() {
  return "eps-live-rating-" + state.code;
}

function readLocal() {
  try {
    const raw = localStorage.getItem(storageKey());
    if (!raw) return { initials: "", ratings: {}, note: "" };
    const parsed = JSON.parse(raw);
    return {
      initials: typeof parsed.initials === "string" ? parsed.initials : "",
      ratings: parsed.ratings && typeof parsed.ratings === "object" ? parsed.ratings : {},
      note: typeof parsed.note === "string" ? parsed.note : ""
    };
  } catch (error) {
    return { initials: "", ratings: {}, note: "" };
  }
}

function writeLocal() {
  try {
    localStorage.setItem(storageKey(), JSON.stringify({
      initials: state.initials,
      ratings: state.ratings,
      note: state.note
    }));
  } catch (error) { /* ignore */ }
}

function normalizeRatings(source) {
  const clean = {};
  ALL_ITEMS.forEach(item => {
    const score = normalizeScore(source && source[item.id]);
    if (score !== null) clean[item.id] = score;
  });
  return clean;
}

function setSaveState(text, isError) {
  const element = $("#saveState");
  element.textContent = text || "";
  element.classList.toggle("is-error", !!isError);
}

function ratedCount() {
  return ALL_ITEMS.filter(item => normalizeScore(state.ratings[item.id]) !== null).length;
}

function poolGroup(groupNo) {
  const digits = String(groupNo || "").match(/\d+/);
  if (!digits) return null;
  return POOL.find(group => group.no === Number(digits[0])) || null;
}

/* The group a student belongs to is asked once and kept on this phone. */
function savedGroup() {
  try { return normalizeGroupNo(localStorage.getItem(GROUP_KEY)); } catch (error) { return ""; }
}

function rememberGroup(groupNo) {
  try { localStorage.setItem(GROUP_KEY, groupNo); } catch (error) { /* ignore */ }
}

function renderIdentityOptions() {
  const select = $("#identityGroup");
  if (!select || select.dataset.ready === "1") return;

  const groups = POOL.slice()
    .sort((a, b) => a.no - b.no)
    .map(group => {
      const code = "G" + String(group.no).padStart(2, "0");
      const label = group.leader ? code + " · " + group.leader : code + " · Group " + group.no;
      return '<option value="' + code + '">' + escapeHTML(label) + "</option>";
    })
    .join("");

  select.innerHTML = '<option value="" disabled selected>Choose your group…</option>' + groups;
  select.dataset.ready = "1";
}

function openIdentity() {
  renderIdentityOptions();
  const select = $("#identityGroup");
  if (select) select.value = state.groupNo || "";
  showView("identify");
  window.scrollTo({ top: 0, behavior: "smooth" });
  if (select) select.focus();
}

function renderIdentityChip() {
  const chip = $("#identityChip");
  if (!chip) return;
  chip.hidden = !state.groupNo;
  chip.disabled = state.closed;
  if (state.groupNo) chip.innerHTML = "Rating as <b>" + state.groupNo + "</b> · change";
}

function renderSelfNote() {
  const note = $("#selfNote");
  if (!note) return;
  const { groupNo } = splitGroupTitle((state.room && state.room.title) || "");
  const own = !!groupNo && groupNo === state.groupNo;
  note.hidden = !own;
  note.textContent = own
    ? "This is your own group (" + groupNo + "). Your rating is kept on record, but it is not counted in the peer average."
    : "";
}

function submittedKey() {
  return "eps-submitted-" + state.code;
}

/* ---------- rendering ---------- */
function renderRateList() {
  const html = DOMAINS.map(domain => {
    const items = domain.items.map(item => {
      const buttons = [1, 2, 3, 4, 5].map(score => (
        '<button class="rate-btn" type="button" data-id="' + item.id + '" data-score="' + score + '"' +
          ' aria-pressed="' + (state.ratings[item.id] === score ? "true" : "false") + '"' +
          ' aria-label="' + score + " — " + RATING_LABELS[score] + '"' +
          ' title="' + score + " — " + RATING_LABELS[score] + '"' +
          (state.closed ? " disabled" : "") + ">" +
          score +
        "</button>"
      )).join("");

      return (
        '<article class="rate-item" data-id="' + item.id + '">' +
          '<div class="rate-copy">' +
            "<h3>" + escapeHTML(item.title) + "</h3>" +
            "<p>" + escapeHTML(item.cue) + "</p>" +
          "</div>" +
          '<div class="rate-buttons" role="group" aria-label="Rate ' + escapeHTML(item.title) + '">' +
            buttons +
          "</div>" +
        "</article>"
      );
    }).join("");

    return (
      '<section class="rate-domain" data-domain="' + domain.id + '">' +
        '<header>' +
          '<span class="no">' + domain.no + "</span>" +
          "<h2>" + escapeHTML(domain.label) + "</h2>" +
          "<small>0 / " + domain.items.length + "</small>" +
        "</header>" +
        (domain.arc ? ARC_STRIP_HTML : "") +
        '<div class="items">' + items + "</div>" +
      "</section>"
    );
  }).join("");

  $("#rateList").innerHTML = html;
}

function renderProgress() {
  const rated = ratedCount();
  const percent = Math.round(rated / MAX_RATINGS * 100);

  $("#ratedLabel").textContent = rated + " / " + MAX_RATINGS + " rated";
  $("#ratedBar").style.width = percent + "%";
  $("#ratedPct").textContent = percent + "%";
  $("#doneNote").hidden = rated < MAX_RATINGS || state.closed;

  $$(".rate-domain").forEach(section => {
    const domain = DOMAINS.find(entry => entry.id === section.dataset.domain);
    if (!domain) return;
    const count = domain.items.filter(item => normalizeScore(state.ratings[item.id]) !== null).length;
    const label = section.querySelector("small");
    if (label) label.textContent = count + " / " + domain.items.length;
  });

  updateSubmit();
}

function updateSubmit() {
  const rated = ratedCount();
  const complete = rated >= MAX_RATINGS;
  const button = $("#submitBtn");

  $("#submitCount").textContent = rated + " / " + MAX_RATINGS + " rated";
  $("#submitBar").hidden = state.submitted;

  if (state.closed) {
    button.disabled = true;
    button.textContent = "Room closed";
    return;
  }

  if (state.submitted) {
    button.disabled = true;
    button.textContent = "Submitted";
    return;
  }

  button.disabled = !complete;
  button.textContent = complete ? "Submit rating" : "Rate all 18 to submit";
}

function renderNote() {
  const input = $("#noteInput");
  input.value = state.note;
  $("#noteCount").textContent = state.note.length + " / 240";
  input.disabled = state.closed || !state.noteSupported;
  $("#noteField").hidden = !state.noteSupported;
}

function renderGroupBanner() {
  const room = state.room || {};
  const { groupNo, label } = splitGroupTitle(room.title);
  const name = groupNo || label || "Delivery & Peer-review";

  $("#groupBannerTitle").textContent = name;
  $("#groupBannerCode").textContent = state.code;
  $("#roomTitleText").textContent = label || room.title || "Delivery & Peer-review";
  document.title = "Rate — " + name;
  renderRoster(groupNo);
  renderIdentityChip();
  renderSelfNote();
}

/* Leader and members for this group, from the course pool. */
function renderRoster(groupNo) {
  const element = $("#groupRoster");
  const group = poolGroup(groupNo);

  if (!group || !group.members.length) {
    element.hidden = true;
    element.textContent = "";
    return;
  }

  const leaderName = group.leader;
  const others = group.members
    .filter(member => member.name && member.name !== leaderName)
    .map(member => member.name);

  element.innerHTML =
    (leaderName ? "<b>Leader</b> " + escapeHTML(leaderName) : "") +
    (others.length ? (leaderName ? " · " : "") + "<b>Members</b> " + others.map(escapeHTML).join(" · ") : "");
  element.hidden = false;
}

function renderSubmitted() {
  const panel = $("#submittedPanel");
  panel.hidden = !state.submitted;
  if (!state.submitted) return;

  const { groupNo, label } = splitGroupTitle((state.room && state.room.title) || "");
  $("#submittedGroup").textContent = [groupNo, label].filter(Boolean).join(" · ") || "This group";

  const next = state.nextChain[0];
  const button = $("#nextGroupBtn");

  if (!next) {
    button.hidden = true;
    $("#submittedCopy").textContent = "Thank you. Your ratings are saved. Wait for the next group.";
    return;
  }

  button.hidden = false;
  button.href = rateUrl(next, state.nextChain.slice(1));
  button.textContent = "Next group →";
  $("#submittedCopy").textContent = "Thank you. Your ratings are saved.";

  getRoom(next).then(room => {
    const info = splitGroupTitle(room && room.title);
    if (info.groupNo) button.textContent = "Next: " + info.groupNo + " →";
  }).catch(() => { /* the plain label stays */ });
}

function updateButtons(id) {
  $$(".rate-btn").forEach(button => {
    if (button.dataset.id !== id) return;
    button.setAttribute("aria-pressed", state.ratings[id] === normalizeScore(button.dataset.score) ? "true" : "false");
  });
}

function updateClosed() {
  $("#closedNote").hidden = !state.closed;
  $$(".rate-btn").forEach(button => {
    button.disabled = state.closed;
  });
  $("#initialsInput").disabled = state.closed;
  $("#noteInput").disabled = state.closed;
  if (state.closed) {
    $("#doneNote").hidden = true;
    setSaveState("Room closed", true);
  }
  renderIdentityChip();
  updateSubmit();
}

/* ---------- saving ---------- */
function scheduleSave(delay) {
  if (state.closed) return;
  writeLocal();
  if (state.saveTimer) window.clearTimeout(state.saveTimer);
  setSaveState("Saving…");
  state.saveTimer = window.setTimeout(saveNow, typeof delay === "number" ? delay : 350);
}

async function saveNow() {
  if (state.closed) return;
  if (state.saving) {
    state.pending = true;
    return;
  }

  state.saving = true;
  const ratings = { ...state.ratings };
  const initials = state.initials;
  const groupNo = state.groupNo;
  const note = state.note;

  setSaveState("Saving…");
  try {
    await saveRatings(state.code, initials, ratings, note, {
      withNote: state.noteSupported,
      groupNo
    });
    writeLocal();
    setSaveState("Saved");
  } catch (error) {
    if (error.code === "permission-denied") {
      state.closed = true;
      updateClosed();
      setSaveState("Room closed — last change not saved", true);
    } else {
      setSaveState("Not saved — check connection", true);
    }
  } finally {
    state.saving = false;
    if (state.pending && !state.closed) {
      state.pending = false;
      saveNow();
    }
  }
}

/* ---------- submit ---------- */
async function flushSave() {
  if (state.saveTimer) {
    window.clearTimeout(state.saveTimer);
    state.saveTimer = null;
  }

  let guard = 0;
  while (state.saving && guard < 60) {
    await new Promise(resolve => window.setTimeout(resolve, 50));
    guard += 1;
  }

  await saveNow();
}

async function submitRatings() {
  if (state.closed || state.submitted || ratedCount() < MAX_RATINGS) return;

  const button = $("#submitBtn");
  button.disabled = true;
  button.textContent = "Saving…";

  try {
    await flushSave();
    state.submitted = true;
    try { localStorage.setItem(submittedKey(), "1"); } catch (error) { /* ignore */ }
    renderSubmitted();
    updateSubmit();
    window.scrollTo({ top: 0, behavior: "smooth" });
  } catch (error) {
    setSaveState("Not saved — check connection", true);
    updateSubmit();
  }
}

/* ---------- presence ---------- */
let presenceTimer = null;
let presenceBusy = false;

/* A quiet write marks this page as open; the dashboard counts documents
   touched in the last 90 seconds. */
async function announcePresence() {
  if (!state.code || state.closed || presenceBusy) return;
  if (state.saving || state.saveTimer) return;

  presenceBusy = true;
  try {
    await saveRatings(state.code, state.initials, state.ratings, state.note, {
      withNote: state.noteSupported,
      groupNo: state.groupNo
    });
  } catch (error) { /* presence is best effort */ }
  presenceBusy = false;
}

function startPresence() {
  stopPresence();
  announcePresence();
  presenceTimer = window.setInterval(() => {
    if (document.hidden) return;
    announcePresence();
  }, 45000);
}

function stopPresence() {
  if (presenceTimer) window.clearInterval(presenceTimer);
  presenceTimer = null;
}

document.addEventListener("visibilitychange", () => {
  if (!document.hidden) announcePresence();
});

/* ---------- invite QR ---------- */
let qrLib = null;

function loadQrLib() {
  if (window.QRCode) return Promise.resolve();
  if (qrLib) return qrLib;

  qrLib = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "qrcode.min.js";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("QR library did not load."));
    document.head.appendChild(script);
  });
  return qrLib;
}

/* This group only: the rest of the order stays out of a shared QR. */
function joinUrl() {
  const url = new URL(window.location.href);
  url.search = "?room=" + encodeURIComponent(state.code);
  return url.href;
}

async function toggleInvite() {
  const panel = $("#invitePanel");
  if (!panel.hidden) {
    panel.hidden = true;
    return;
  }

  panel.hidden = false;
  $("#inviteCode").textContent = state.code;

  try {
    await loadQrLib();
    const box = $("#inviteQr");
    if (state.qr) {
      state.qr.makeCode(joinUrl());
    } else {
      box.innerHTML = "";
      state.qr = new QRCode(box, {
        text: joinUrl(),
        width: 156,
        height: 156,
        correctLevel: QRCode.CorrectLevel.M
      });
    }
  } catch (error) {
    $("#inviteQr").innerHTML = '<span class="qr-fallback">QR unavailable. Room ' + escapeHTML(state.code) + "</span>";
  }
}

/* ---------- boot ---------- */
async function boot() {
  const params = new URLSearchParams(window.location.search);
  const code = normalizeRoomCode(params.get("room") || "");

  /* No room in the link: this is the student door, so offer the code entry. */
  if (!code) {
    showView("join");
    $("#joinCode").focus();
    return;
  }

  if (!isValidRoomCode(code)) {
    $("#joinCode").value = code;
    const note = $("#joinNote");
    note.textContent = "That code is not valid. Check the six characters and try again.";
    note.classList.add("is-error");
    showView("join");
    return;
  }

  showView("loading");

  try {
    state.code = code;
    $("#roomChip").textContent = code;
    $("#groupBannerCode").textContent = code;

    /* The QR carries the rest of the order, so submit can offer the next group. */
    state.nextChain = (new URLSearchParams(window.location.search).get("next") || "")
      .split(",")
      .map(part => normalizeRoomCode(part))
      .filter(isValidRoomCode);

    state.user = await ensureAuth();

    const room = await getRoom(code);
    if (!room) {
      throw new Error("That room was not found. Ask the presenter for the current link.");
    }

    state.room = room;
    state.closed = room.open === false;

    const local = readLocal();
    const remote = await loadMyRatings(code).catch(() => ({ initials: "", ratings: {}, note: "", groupNo: "" }));
    const localRatings = normalizeRatings(local.ratings);
    const remoteRatings = normalizeRatings(remote.ratings);
    const hasRemote = Object.keys(remoteRatings).length > 0;

    state.ratings = hasRemote ? remoteRatings : localRatings;
    state.initials = remote.initials || local.initials || "";
    state.groupNo = normalizeGroupNo(remote.groupNo) || savedGroup();
    state.note = remote.note || local.note || "";
    $("#initialsInput").value = state.initials;
    renderGroupBanner();

    renderRateList();
    renderProgress();
    updateClosed();

    state.submitted = ratedCount() >= MAX_RATINGS &&
      (() => { try { return localStorage.getItem(submittedKey()) === "1"; } catch (error) { return false; } })();
    renderSubmitted();
    updateSubmit();

    /* Ask once per phone, before the first rating. A closed room or a finished
       rating skips the question and stays readable. */
    if (!state.groupNo && !state.closed && !state.submitted) {
      openIdentity();
    } else {
      showView("rate");
    }

    /* The note field is a room-level capability: it appears when the room
       stores notes, and stays out of the way when it does not. */
    state.noteSupported = await probeNoteSupport(state.code, state.initials, state.ratings, {
      groupNo: state.groupNo,
      note: state.note
    }).catch(() => false);
    if (!state.noteSupported) state.note = "";
    renderNote();

    if (!state.closed) startPresence();

    if (!state.closed) {
      setSaveState(Object.keys(state.ratings).length ? "Saved" : "Ready");
    }

    if (state.noteSupported && !state.closed) {
      scheduleSave(0);
    } else if (!hasRemote && Object.keys(localRatings).length && !state.closed) {
      scheduleSave(0);
    }

    state.unsubRoom = watchRoom(code, current => {
      const wasClosed = state.closed;
      state.room = current;
      state.closed = !current || current.open === false;
      if (current) renderGroupBanner();
      updateClosed();

      if (state.closed) {
        stopPresence();
      } else if (wasClosed) {
        /* A room that opens later still needs the note check and presence. */
        probeNoteSupport(state.code, state.initials, state.ratings, {
          groupNo: state.groupNo,
          note: state.note
        })
          .then(supported => {
            state.noteSupported = supported;
            if (!supported) state.note = "";
            renderNote();
          })
          .catch(() => {});
        startPresence();

        /* Arrived before the room opened: ask for the group now. */
        if (!state.groupNo && !state.submitted) openIdentity();
      }
    }, () => {
      setSaveState("Live status unavailable", true);
    });
  } catch (error) {
    showError(error);
  }
}

function showError(error) {
  showView("error");
  $("#errorMessage").textContent = error && error.message
    ? error.message
    : "Check the room link and try again.";
  $("#errorDetail").textContent = error && error.code ? "Code: " + error.code : "";
}

/* ---------- bind ---------- */
$("#rateList").addEventListener("click", event => {
  const button = event.target.closest(".rate-btn");
  if (!button || state.closed) return;

  const id = button.dataset.id;
  const score = normalizeScore(button.dataset.score);
  if (score === null) return;

  if (state.ratings[id] === score) {
    delete state.ratings[id];
  } else {
    state.ratings[id] = score;
  }

  updateButtons(id);
  renderProgress();
  scheduleSave();
});

$("#identityForm").addEventListener("submit", event => {
  event.preventDefault();
  const groupNo = normalizeGroupNo($("#identityGroup").value);
  if (!groupNo) return;

  state.groupNo = groupNo;
  rememberGroup(groupNo);
  renderGroupBanner();
  showView("rate");
  setSaveState("Saving…");
  if (!state.closed) scheduleSave(0);
  window.scrollTo({ top: 0, behavior: "smooth" });
});

$("#identityChip").addEventListener("click", () => {
  if (!state.closed) openIdentity();
});

$("#initialsInput").addEventListener("input", event => {
  if (!state.code) return;
  state.initials = event.target.value.slice(0, 24);
  if (!state.closed) scheduleSave(500);
});

$("#noteInput").addEventListener("input", event => {
  if (!state.code || !state.noteSupported) return;
  state.note = event.target.value.slice(0, 240);
  $("#noteCount").textContent = state.note.length + " / 240";
  if (!state.closed) scheduleSave(500);
});

$("#retryBtn").addEventListener("click", () => window.location.reload());

$("#joinCode").addEventListener("input", event => {
  event.target.value = event.target.value.toUpperCase().replace(/[^A-Z2-9]/g, "").slice(0, 6);
});

$("#joinForm").addEventListener("submit", event => {
  event.preventDefault();
  const note = $("#joinNote");
  const code = normalizeRoomCode($("#joinCode").value);

  if (!isValidRoomCode(code)) {
    note.textContent = "That code is not valid. Check the six characters and try again.";
    note.classList.add("is-error");
    return;
  }

  window.location.href = rateUrl(code);
});

$("#inviteBtn").addEventListener("click", () => toggleInvite());

$("#submitBtn").addEventListener("click", () => submitRatings());

$("#editRatingsBtn").addEventListener("click", () => {
  state.submitted = false;
  try { localStorage.removeItem(submittedKey()); } catch (error) { /* ignore */ }
  renderSubmitted();
  updateSubmit();
  const scale = $(".scale-key");
  if (scale) scale.scrollIntoView({ behavior: "smooth", block: "start" });
});

boot();
