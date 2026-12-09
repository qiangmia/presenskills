/* ==========================================================================
   LIVE AUDIENCE — shared Firebase + checklist data
   Used by live.html (presenter dashboard) and rate.html (audience phone)

   Data model (Firestore rules allow exactly these fields):
     rooms/{roomCode}            hostUid, open, title, createdAt, updatedAt
     rooms/{roomCode}/raters/{uid} initials, ratings, updatedAt

   The room title carries the group identity, because a room has one title
   field: "W15-G01 · Campus cup waste · Persuade".
   ========================================================================== */

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth, onAuthStateChanged, signInAnonymously, signInWithEmailAndPassword, signOut
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  getFirestore, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, onSnapshot, collection, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

/* Firebase web API keys are public identifiers, not server secrets.
   This key is restricted to the project's GitHub Pages and localhost origins,
   and to the Firebase APIs used here. Access to data is enforced by Firestore
   security rules. See README.md for the security model. */
const firebaseConfig = {
  apiKey: "AIzaSyA7QbQvZOxe4H8VIXl6_viXjsNXhV6-_dw",
  authDomain: "presenskills.firebaseapp.com",
  projectId: "presenskills",
  storageBucket: "presenskills.firebasestorage.app",
  messagingSenderId: "958453984504",
  appId: "1:958453984504:web:eda8282508aef26b72df0d"
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

/* The dashboard, the draw, and the exports belong to the teacher account.
   Students keep the anonymous session and only rate. */
export const TEACHER_EMAIL = "qiangmia@gmail.com";

export function isTeacher(user) {
  return !!user && String(user.email || "").toLowerCase() === TEACHER_EMAIL;
}

/* ---------- checklist model ---------- */
export const DOMAINS = [
  {
    id: "vocal", no: "01", label: "Vocal & pacing",
    items: [
      { id: "vocal-1", title: "Back-row audibility & volume projection", cue: "Can you hear every word at the back?" },
      { id: "vocal-2", title: "End-of-sentence clarity", cue: "Do the last words land, or trail off?" },
      { id: "vocal-3", title: "Pacing, pauses & vocal variety", cue: "Steady pace, clean pauses, varied pitch." },
      { id: "vocal-4", title: "Time balance across sections", cue: "Sections fit the limit; the close is not rushed." }
    ]
  },
  {
    id: "connection", no: "02", label: "Connection & interaction",
    items: [
      { id: "conn-1", title: "Sustained eye contact: one thought, one look", cue: "Holds one listener for a full sentence." },
      { id: "conn-2", title: "Direct audience interaction", cue: "Invites a response, question, or show of hands." },
      { id: "conn-3", title: "Warmth & real-time calibration", cue: "Expressions match the message; reads the room." }
    ]
  },
  {
    id: "visual", no: "03", label: "Visual design",
    items: [
      { id: "visual-1", title: "Order — hierarchy & whitespace", cue: "One clear first read; space, not paragraph walls." },
      { id: "visual-2", title: "Structure — grid & balance", cue: "Consistent margins, alignment, and balance." },
      { id: "visual-3", title: "Signal — color, contrast & legibility", cue: "Strong contrast and readable type from the back." }
    ]
  },
  {
    id: "narrative", no: "04", label: "Narrative arc & SCQA", arc: true,
    items: [
      { id: "narrative-1", title: "Hook", cue: "A concrete moment, question, or statistic; no agenda." },
      { id: "narrative-2", title: "Bridge & stakes", cue: "Minimum context and why-now; connects to the body." },
      { id: "narrative-3", title: "Climax / turn", cue: "The decisive evidence or insight; the argument turns." },
      { id: "narrative-4", title: "Resolution", cue: "The tension is answered; no new topic." },
      { id: "narrative-5", title: "Takeaway & call to action", cue: "One sentence: what to think or do next." }
    ]
  },
  {
    id: "presence", no: "05", label: "Presence & Q&A",
    items: [
      { id: "presence-1", title: "Face the audience & grounded stance", cue: "Faces the room; touch–turn–talk; no slide-reading." },
      { id: "presence-2", title: "Purposeful gestures, no podium leaning", cue: "Gestures support the point; no podium lean." },
      { id: "presence-3", title: "PREP Q&A defense under pressure", cue: "Pauses, answers Point-first, stays under 45s." }
    ]
  }
];

export const ALL_ITEMS = DOMAINS.flatMap(domain =>
  domain.items.map(item => ({ ...item, domain: domain.id, domainLabel: domain.label }))
);

export const ARC_STRIP_HTML = '<div class="arc-strip" aria-label="Narrative arc"><b>The arc</b><span>Hook</span><i>→</i><span>Bridge</span><i>→</i><span>Climax</span><i>→</i><span>Resolution</span><i>→</i><span>Takeaway</span></div>';

export const MAX_RATINGS = ALL_ITEMS.length;
export const RATING_VALUES = [1, 2, 3, 4, 5];
export const RATING_LABELS = {
  1: "Needs work",
  2: "Developing",
  3: "Solid",
  4: "Strong",
  5: "Exemplary"
};

const LEGACY_RATING_MAP = { strong: 5, solid: 3, fix: 1 };

export function normalizeScore(value) {
  if (typeof value === "string" && value in LEGACY_RATING_MAP) {
    return LEGACY_RATING_MAP[value];
  }
  const score = Number(value);
  return Number.isInteger(score) && score >= 1 && score <= 5 ? score : null;
}

export function formatScore(value) {
  return value == null ? "—" : value.toFixed(1);
}

export function itemById(id) {
  return ALL_ITEMS.find(item => item.id === id) || null;
}

/* ---------- group helpers ---------- */

/* "G06 · Cup waste · Persuade" -> { groupNo: "G06", label: "Cup waste · Persuade" } */
export function splitGroupTitle(title) {
  const text = String(title || "").trim();
  if (!text) return { groupNo: "", label: "" };

  const parts = text.split(/\s*[·•]\s*/);
  const first = parts[0].trim();
  const match = first.match(/^(?:G|GROUP)\s*[-_ ]?\s*(\d{1,3})$/i);

  if (match && parts.length > 1) {
    return { groupNo: "G" + String(Number(match[1])).padStart(2, "0"), label: parts.slice(1).join(" · ").trim() };
  }
  return { groupNo: "", label: text };
}

/* "G7", "group 07", "G07", "G00" -> "G07"/"G00". Anything else -> "". */
export function normalizeGroupNo(value) {
  const match = String(value || "").trim().match(/^(?:G|GROUP)\s*[-_ ]?\s*(\d{1,3})$/i);
  if (!match) return "";
  const no = Number(match[1]);
  return no >= 0 && no <= 99 ? "G" + String(no).padStart(2, "0") : "";
}

/* The teacher's own rating is stored as G00, away from the peer groups. */
export const TEACHER_GROUP = "G00";

export function isTeacherGroup(value) {
  return normalizeGroupNo(value) === TEACHER_GROUP;
}

/* "G06" -> { week: 0, no: 6 }. Sorting uses the group number. */
export function parseGroupNo(value) {
  const text = String(value || "").trim().toUpperCase();
  if (!text) return { week: 0, no: 0, sort: 999999 };

  const groupMatch = text.match(/G(?:ROUP)?\s*[-_ ]?\s*(\d{1,3})/);
  const trailing = text.match(/(\d{1,3})\s*$/);

  const no = groupMatch ? Number(groupMatch[1]) : (trailing ? Number(trailing[1]) : 0);

  return { week: 0, no, sort: no };
}

/* Filename stem for an export: "G06 · Cup waste · Persuade" -> "G06_cup-waste-persuade" */
export function fileSlug(room) {
  const title = String((room && room.title) || "").trim();
  const { groupNo, label } = splitGroupTitle(title);
  const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  const stem = groupNo.replace(/[^A-Za-z0-9_-]+/g, "") || "group";
  return slug ? stem + "_" + slug : stem;
}

export function medianOf(values) {
  const list = values.filter(value => typeof value === "number" && Number.isFinite(value)).sort((a, b) => a - b);
  if (!list.length) return null;
  const middle = Math.floor(list.length / 2);
  return list.length % 2 ? list[middle] : (list[middle - 1] + list[middle]) / 2;
}

/* ---------- auth ---------- */
let authPromise = null;

export function ensureAuth() {
  if (authPromise) return authPromise;

  authPromise = new Promise((resolve, reject) => {
    let settled = false;
    let signingIn = false;

    const unsubscribe = onAuthStateChanged(auth, user => {
      if (user) {
        if (settled) return;
        settled = true;
        unsubscribe();
        resolve(user);
        return;
      }
      if (signingIn) return;
      signingIn = true;
      signInAnonymously(auth).catch(error => {
        if (settled) return;
        settled = true;
        unsubscribe();
        reject(error);
      });
    }, error => {
      if (settled) return;
      settled = true;
      unsubscribe();
      reject(error);
    });
  });

  authPromise.catch(() => { authPromise = null; });
  return authPromise;
}

/* ---------- teacher session ---------- */

export function watchAuth(callback) {
  return onAuthStateChanged(auth, callback, () => callback(null));
}

export async function signInTeacher(email, password) {
  const credential = await signInWithEmailAndPassword(auth, String(email || "").trim(), String(password || ""));
  return credential.user;
}

export async function signOutTeacher() {
  await signOut(auth);
}

/* ---------- room helpers ---------- */
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function newRoomCode() {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, byte => CODE_ALPHABET[byte % CODE_ALPHABET.length]).join("");
}

export function normalizeRoomCode(value) {
  return String(value || "").toUpperCase().replace(/[^A-Z2-9]/g, "").slice(0, 6);
}

export function isValidRoomCode(value) {
  return /^[A-HJ-NP-Z2-9]{6}$/.test(value);
}

/* The QR carries the rest of the order, so a submitted page can offer the next group. */
export function rateUrl(code, next = []) {
  const url = new URL("rate.html", window.location.href);
  url.searchParams.set("room", code);

  const chain = (Array.isArray(next) ? next : String(next || "").split(","))
    .map(normalizeRoomCode)
    .filter(isValidRoomCode);

  if (chain.length) url.searchParams.set("next", chain.join(","));
  return url.href;
}

/* The room title carries the group identity, because the rules allow a fixed
   field set on room documents. Draw-created rooms start closed, so a code
   cannot collect ratings before that group presents. */
export async function createRoom(title, options = {}) {
  const user = await ensureAuth();
  const cleanTitle = String(title || "").trim().slice(0, 80);

  for (let attempt = 0; attempt < 6; attempt += 1) {
    const code = newRoomCode();
    const ref = doc(db, "rooms", code);
    const existing = await getDoc(ref);
    if (existing.exists()) continue;

    try {
      await setDoc(ref, {
        hostUid: user.uid,
        open: options.open !== false,
        title: cleanTitle,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      return code;
    } catch (error) {
      if (error.code === "permission-denied") {
        const existingAfter = await getDoc(ref);
        if (!existingAfter.exists()) {
          const denied = new Error("This area is for the teacher. Sign in with the teacher account to create a room.");
          denied.code = "teacher-required";
          throw denied;
        }
        continue;
      }
      throw error;
    }
  }

  throw new Error("Could not create a room code. Please try again.");
}

export async function getRoom(code) {
  const snap = await getDoc(doc(db, "rooms", code));
  return snap.exists() ? { code, ...snap.data() } : null;
}

/* The teacher rule allows any update; a title change keeps the room label current. */
export async function updateRoomTitle(code, title) {
  await ensureAuth();
  await updateDoc(doc(db, "rooms", code), {
    title: String(title || "").trim().slice(0, 80),
    updatedAt: serverTimestamp()
  });
}

export function watchRoom(code, callback, onError) {
  return onSnapshot(doc(db, "rooms", code), snap => {
    callback(snap.exists() ? { code, ...snap.data() } : null);
  }, onError);
}

export function watchRaters(code, callback, onError) {
  return onSnapshot(collection(db, "rooms", code, "raters"), snap => {
    const raters = snap.docs.map(entry => ({ id: entry.id, ...entry.data() }));
    const changes = snap.docChanges().map(change => ({ type: change.type, id: change.doc.id }));
    callback(raters, changes);
  }, onError);
}

export async function getRaters(code) {
  const snap = await getDocs(collection(db, "rooms", code, "raters"));
  return snap.docs.map(entry => ({ id: entry.id, ...entry.data() }));
}

/* Every room is readable, so the groups view can list the whole course set. */
export async function listRooms() {
  const snap = await getDocs(collection(db, "rooms"));
  return snap.docs.map(entry => ({ code: entry.id, ...entry.data() }));
}

export async function closeRoom(code) {
  await ensureAuth();
  await updateDoc(doc(db, "rooms", code), {
    open: false,
    updatedAt: serverTimestamp()
  });
}

export async function reopenRoom(code) {
  await ensureAuth();
  await updateDoc(doc(db, "rooms", code), {
    open: true,
    updatedAt: serverTimestamp()
  });
}

export async function deleteRoom(code) {
  await ensureAuth();
  await deleteDoc(doc(db, "rooms", code));
}

/* Remove the room and its rating documents. Deleting a room document does not
   delete its subcollection, so the raters go first. The current rules may not
   allow a teacher to delete rater documents; in that case the room is still
   removed and the caller is told how many rating files were left behind. */
export async function deleteRoomDeep(code) {
  await ensureAuth();

  let raters = [];
  try {
    raters = await getRaters(code);
  } catch (error) { /* unreadable raters do not block the room */ }

  let blocked = 0;
  for (const rater of raters) {
    try {
      await deleteDoc(doc(db, "rooms", code, "raters", rater.id));
    } catch (error) {
      blocked += 1;
    }
  }

  await deleteDoc(doc(db, "rooms", code));
  return { raters: raters.length, blocked };
}

export async function loadMyRatings(code) {
  const user = await ensureAuth();
  const snap = await getDoc(doc(db, "rooms", code, "raters", user.uid));
  if (!snap.exists()) return { initials: "", ratings: {}, note: "", groupNo: "" };
  const data = snap.data();
  return {
    initials: data.initials || "",
    ratings: data.ratings || {},
    note: data.note || "",
    groupNo: normalizeGroupNo(data.groupNo)
  };
}

/* Notes live beside the ratings. The current security rules accept the
   ratings fields only, so the note write can be refused; the caller keeps
   the ratings either way. */
export async function saveRatings(code, initials, ratings, note, options = {}) {
  const user = await ensureAuth();
  const cleanRatings = {};
  ALL_ITEMS.forEach(item => {
    const score = normalizeScore(ratings[item.id]);
    if (score !== null) cleanRatings[item.id] = score;
  });

  const payload = {
    initials: String(initials || "").trim().slice(0, 24),
    ratings: cleanRatings,
    updatedAt: serverTimestamp()
  };

  if (options.withNote) {
    payload.note = String(note || "").trim().slice(0, 240);
  }

  /* Only written once the student picks a group. An empty value would add a
     key the rules do not need, so it stays out. */
  const groupNo = normalizeGroupNo(options.groupNo);
  if (groupNo) payload.groupNo = groupNo;

  await setDoc(doc(db, "rooms", code, "raters", user.uid), payload);
  return user.uid;
}

/* One probe tells the page whether this room stores notes. It writes the
   student's current note back, so opening a room never replaces it. */
export async function probeNoteSupport(code, initials, ratings, options = {}) {
  try {
    await saveRatings(code, initials, ratings, options.note || "", { ...options, withNote: true });
    return true;
  } catch (error) {
    if (error.code === "permission-denied") return false;
    throw error;
  }
}

/* ---------- aggregation ---------- */
/* `groupNo` is the group presenting in this room. Students who name that same
   group keep their rating on record, but it is not part of the peer score.
   `teacherUid` limits the teacher mark to the signed-in teacher's own record. */
export function aggregateRaters(raters, groupNo, teacherUid) {
  const ownGroup = normalizeGroupNo(groupNo);
  const byCriterion = {};
  ALL_ITEMS.forEach(item => {
    byCriterion[item.id] = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, total: 0, points: 0 };
  });

  let completed = 0;
  let raterCount = 0;
  let selfCount = 0;
  let totalRatings = 0;
  let totalPoints = 0;
  let teacherComplete = false;
  const teacherMeans = [];
  const raterSummaries = [];

  raters.forEach(rater => {
    const ratings = rater.ratings || {};
    const raterGroup = normalizeGroupNo(rater.groupNo);
    const teacher = isTeacherGroup(raterGroup) && (!teacherUid || rater.id === teacherUid);
    const ratedIds = ALL_ITEMS
      .map(item => item.id)
      .filter(id => normalizeScore(ratings[id]) !== null);

    if (!ratedIds.length) return;

    const points = ratedIds.reduce((sum, id) => sum + normalizeScore(ratings[id]), 0);
    const mean = points / ratedIds.length;
    const complete = ratedIds.length === MAX_RATINGS;

    raterSummaries.push({
      id: rater.id,
      initials: rater.initials || "",
      groupNo: raterGroup,
      teacher,
      self: !teacher && !!ownGroup && raterGroup === ownGroup,
      note: rater.note || "",
      rated: ratedIds.length,
      complete,
      points,
      mean
    });

    /* The teacher mark is the 50%, never part of the peer median. */
    if (teacher) {
      teacherMeans.push(mean);
      if (complete) teacherComplete = true;
      return;
    }

    raterCount += 1;
    if (ownGroup && raterGroup === ownGroup) selfCount += 1;
    if (complete) completed += 1;

    ratedIds.forEach(id => {
      const score = normalizeScore(ratings[id]);
      const cell = byCriterion[id];
      cell[score] += 1;
      cell.total += 1;
      cell.points += score;
      totalRatings += 1;
      totalPoints += score;
    });
  });

  /* Peer score: the median of each rater's own mean, so one rater carries one voice.
     Own-group ratings are set aside, so a group cannot lift its own score. */
  const audience = raterSummaries.filter(entry => !entry.teacher && !entry.self);
  const peerScore = medianOf(audience.map(entry => entry.mean));
  const peerPoints = peerScore === null ? null : peerScore / 5 * 10;

  const teacherScore = medianOf(teacherMeans);
  const teacherPoints = teacherScore === null ? null : teacherScore / 5 * 50;
  const combinedPoints = peerPoints !== null && teacherPoints !== null
    ? peerPoints + teacherPoints
    : null;

  return {
    byCriterion,
    raterCount,
    completed,
    selfCount,
    totalRatings,
    totalPoints,
    average: totalRatings ? totalPoints / totalRatings : null,
    peerScore,
    peerPoints,
    teacherCount: teacherMeans.length,
    teacherScore,
    teacherPoints,
    teacherComplete,
    combinedPoints,
    raters: raterSummaries
  };
}

export function criterionAverage(cell) {
  if (!cell || !cell.total) return null;
  return cell.points / cell.total;
}

export function criterionMedian(cell) {
  if (!cell || !cell.total) return null;
  const scores = [];
  for (let score = 1; score <= 5; score += 1) {
    for (let i = 0; i < cell[score]; i += 1) scores.push(score);
  }
  return medianOf(scores);
}

export function domainSummary(agg) {
  return DOMAINS.map(domain => {
    let total = 0;
    let points = 0;
    domain.items.forEach(item => {
      const cell = agg.byCriterion[item.id];
      total += cell.total;
      points += cell.points;
    });
    return {
      id: domain.id,
      label: domain.label,
      no: domain.no,
      total,
      average: total ? points / total : null
    };
  });
}

export function formatDate(value) {
  if (!value) return "";
  const date = value.toDate ? value.toDate() : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false });
}
