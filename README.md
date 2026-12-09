# Presentation Skills — Course Site

A small course site for English Presentation Skills, Weeks 11–16: the delivery
checklist, the academic presentations guide, and the final report guide.

**Course home:** <https://qiangmia.github.io/presenskills/>

**Weeks 11–12 checklist:** <https://qiangmia.github.io/presenskills/week11.html>

**Weeks 13–14 academic presentations:** <https://qiangmia.github.io/presenskills/delivering-academic-presentation.html>

**Weeks 15–16 final report guide:** <https://qiangmia.github.io/presenskills/final-report-guide.html>

**Live audience room:** <https://qiangmia.github.io/presenskills/live.html>

## What it is

Eighteen observable presentation criteria across five domains:

1. Vocal & pacing (4)
2. Connection & interaction (3)
3. Visual design (3)
4. Narrative arc & SCQA (5)
5. Presence & Q&A (3)

Thirteen of the eighteen are marked as the core. The core includes the full
narrative arc; the full audit adds time balance, signal/contrast, gestures, and
Q&A refinements.

The narrative domain uses the course's **Hook → Bridge → Climax → Resolution →
Takeaway** arc, with **SCQA** as the micro-order inside it. The checklist asks
whether the five moves are audible, not whether a particular framework label was
mentioned.

## How to use it

- **Rehearse** — tick only what you can actually do in one run. The core 13 is the first-pass set; the full 18 adds refinements.
- **Audit** — hand the page to a listener; rate each criterion from 1 to 5, and add one specific note.
- **Compare** — read the score and notes, then choose one target for the next take.

The page works in Dual, Rehearsal, and Audience views, saves progress in the
browser, and prints as a compact A4 handout (`Print / PDF` button).

## Live audience room

The **Open live dashboard** button on the checklist opens `live.html`.

### Teacher sign-in

The dashboard, the draw, and the exports are for the teacher account.
`live.html` asks for the teacher email and password, and Firebase keeps the
session in the browser.

- Teacher email: `qiangmia@gmail.com` (see `TEACHER_EMAIL` in `live-core.js`).
- Students only need the rating link or the QR code; `rate.html` stays
  anonymous.
- The rules in the Firebase console decide who can create rooms. With the
  rules below applied, a student's anonymous account cannot create, close,
  edit, or delete a room.
- **Lock dashboard** is in the top bar. It signs out, so the next visitor to
  `live.html` on that browser sees the sign-in card.
- The **Draw order** and **Groups** links stay hidden until the teacher signs
  in, so a student's own device shows only the sign-in card.
- The dashboard locks itself after **15 quiet minutes**, so an unattended
  browser does not stay open for the next person.
- On a shared classroom computer, lock the dashboard after class. The draw
  lives in that browser's local storage; a student's own device never has it.

### One room per group

The 13 group rooms are **created once** and stay for the course. The draw only
changes their order.

1. **Set up group rooms** once: one closed room per group, `G01 · Group 1` to
   `G13 · Group 13`. The codes are kept on the teacher's device.
2. Draw the order. The slots reference the standing rooms; redrawing never
   creates new rooms.
3. Press **Enter** beside the group. The room opens itself for that group and
   the QR is live; there is no separate **Open room** step. Project the QR.
   Students rate from 1 to 5: **1** needs work, **3** solid, **5** exemplary.
4. While the room is open, the projected page shows the QR and participation
   only. **Class average**, **Peer score**, the domain strip, and the results
   stay hidden, so the room cannot be influenced by a running score. Press
   **Show results** to look on your own screen, or wait for the close.
5. Rate the group as the teacher from your phone: scan the same QR, open
   **Teacher sign-in**, and sign in once with the course account. The phone
   remembers it; every later room opens in **Teacher rating** mode. The teacher
   mark is stored separately from the peer ratings and can still be saved after
   the room closes.
6. Close the room when the group is done. The export downloads, the results
   appear, and the rating page becomes read-only for students. The results head
   shows **Teacher /50**, **Peers /10**, and **Delivery /60**.

**Test room** in the draw opens a rehearsal room that is not part of the order.
Use it to check the QR, the roster, and the submit flow before class.

If the draw opens on a browser that has no room registry (a new browser, or
storage was cleared), it finds the existing `G01` to `G13` rooms by their
titles and links the draw to them. It does not create a second set.

### Extra rooms

**Remove extra rooms** appears on the draw page only when the project holds
rooms that are not part of the standing set. It removes those leftovers and
keeps:

- the 13 group rooms,
- their ratings,
- the **Test room**,
- the draw, and
- the room open in this tab.

The button disappears once nothing is left to remove. It asks you to type
`REMOVE` first, and it refuses to act when this browser has no room registry.

Deleting a room also tries to delete its rating documents. If the published
rules do not allow the teacher to delete a rater document, the room is still
removed but the old rating files remain in Firestore. Publish the rater-delete
rule below for a complete cleanup.

A full wipe of the project is a Firebase console task: open Firestore, delete
the `rooms` collection, then press **Set up group rooms** on the draw page.

### Student door

- **Join page:** <https://qiangmia.github.io/presenskills/rate.html>
- A student who opens it without a room sees a **six-character code entry**.
  The current group's code is on the projected screen.
- The projected QR is still the main route; the join page is the fallback for
  anyone who arrives late or cannot scan.
- **Invite a late joiner** on the rating page opens a QR for that group only.
  It leaves the rest of the order out of the shared link.

### Rooms start closed

Rooms are created **closed**, so a code cannot collect ratings before its group
presents. Entering a room from the draw opens it for that presentation; the
students' pages unlock on their own. **Next group** closes the current room and
opens the next one in the drawn order.

Opening a room directly from a link or the groups view leaves its state alone.
If a room was closed early, **Open room** brings it back, and **Close room**
ends rating and downloads the export.

This also protects the order: the next-group links carry the room codes, and a
room that is still closed cannot be rated early.

### Presence

The dashboard shows **On page**: the number of rating pages active in the last
90 seconds. Each page checks in when it opens and every 45 seconds, so the
count follows students joining and leaving. It is separate from **Raters**,
which counts students who have actually rated.

### Submit and move on

The rating page has a **Submit rating** bar at the bottom. It unlocks when all
18 criteria are rated. Submitting saves the ratings and shows a confirmation
with the group that comes next.

The QR for a room carries the rest of the drawn order in the link
(`rate.html?room=CODE&next=NEXT,NEXT2,...`), so **Next group** opens the next
room in line without anyone typing a code. The last group shows no next button.

Each group presents in its own room, so the ratings of one group never mix
with the next. The room code is the group key.

- The room **title carries the group identity**: `G06 · Campus cup waste · Persuade`.
  The first segment is the group code, the rest is the label.
- **Close the room after the Q&A.** A closed room is read-only, so late taps
  stay with the group they belong to.
- **Open room** brings a room back for corrections.
- **Next group** opens the next room in the drawn order and downloads the
  current room's export when it closes.
- **Delete room** removes the room and its ratings. The teacher-only rule
  allows it; the groups view has the same button on every row.
- The **groups view** lists only the rooms created by the signed-in teacher.

### Draw the presentation order

`live.html?view=draw` draws the order from the course pool at the start of each
session.

- The pool is the 13 groups in `grouping.txt`, embedded in `course-groups.js`.
  A custom list can be pasted in the same format.
- The draw is a crypto-backed shuffle: every group is equally likely.
- **Week 15** takes seven groups, **Week 16** takes the six that remain.
- Each slot shows the group, the leader and every member, the room title, and
  an **Enter** button with the room code.
- The room titles carry the group code and label; editing one updates that
  room's title.
- The order copies as text or downloads as a CSV with the full roster.
- The drawn order stays on the teacher's device and fills the next-group
  button in the room view.

### Groups view

`live.html?view=groups` lists every group room with its slot, status, rater
count, class average, peer score, and its own export. Filter by session, and
download one CSV for the whole set.

### Exports

Every room exports two files when it closes:

- `<group>_raters.csv` — one row per rater: initials, rated count, mean, and
  every criterion score. This is the file for the median peer score and for
  later analysis.
- `<group>_summary.csv` — criterion distributions and averages.

The groups view adds one CSV for the whole set, one row per group.

### Notes

The rate page shows a **one specific note** field when the room accepts notes.
The rules below allow a `note` field on rater documents, so the field appears
as soon as the rules are published. The page checks once when it joins the room.

### Group identity and the 10%

Delivery is 60% of the final report: 50% from the teacher and 10% from peers.
The live dashboard reports both sides, as a median out of 5 and as points:
the teacher's `/50` and the peers' `/10`. The room view adds them to a
**Delivery /60** total once both exist.

Before the first rating, the rate page asks **Which group are you in?** with the
`G01`–`G13` codes and their leader names. The answer is kept on that phone, so
later rooms go straight to the checklist, and the page shows a small
**Rating as G07 · change** chip. It is recorded with each rating, so every room
shows which groups took part. Changing the group rewrites the current room's
rating record; earlier rooms keep the group they were saved with.

The group presenting is on stage, so its own members do not rate that room in
practice. The page still guards against a stray self-rating (a phone left open,
or a rating made before walking up): if a student names the presenting group,
the rating stays on record but is left out of that room's peer score. The
dashboard shows how many were set aside, which is normally none. The rater CSV
carries **Rater group** and **Own group** columns; ratings saved before this
feature have no group and still count.

### Teacher rating from a phone

The teacher's 50 is entered on the rating page, not on the dashboard. On the
phone, scan the room QR once, open **Teacher sign-in** on the group question,
and sign in with the course account. The session stays on that phone, so every
later room opens in **Teacher rating** mode, with no group question. The mark
is stored as `G00` under the teacher's own account and is never counted in the
peer 10. It can still be saved or revised after the room closes, which is useful
for grading later. If you change it after the room closed, download the room's
CSVs again; the files from the close moment are a snapshot.

A rating made before signing in counts as a peer rating. Sign in first; the
sign-in link sits on the question page, before the checklist. If the same phone
is used by a student later, press **Sign out of teacher mode** on the rating
page, or use a private window.

### Results visibility

Scores are hidden on the room page while the room is open: the projected screen
keeps the QR, the room code, and participation counts, but not averages, peer
score, domain strip, or results. **Show results** reveals them for the teacher's
own screen and shows an amber warning; **Hide results** puts them away. Closing
the room reveals everything and downloads the exports. The draw page's combined
results and the groups view are teacher-only and are not part of the projected
room page.

### Privacy and practical notes

- A room code is the only key. Anyone with the code can open the rating page.
- Students do not need an account. Firebase anonymous auth identifies a browser,
  not a person.
- Do not put sensitive information in the session label or initials.
- The host is tied to the browser that created the room. Create the room on the
  device you will use to run the dashboard.
- Each student should rate from their own device: a shared browser keeps one
  rater record.
- Old rooms are not deleted automatically. **Remove extra rooms** on the draw
  page clears leftovers without touching the 13 standing rooms.
- The free Firebase Spark plan is sufficient for normal class sizes.

### Backend

- Firebase project: `presenskills`
- Firestore database: `(default)`, `asia-east1`
- Anonymous sign-in: enabled
- Authorized domain: `qiangmia.github.io`
- The browser API key is restricted to `https://qiangmia.github.io/*`,
  `http://localhost:8944/*`, and `http://127.0.0.1:8944/*`, and to the Firebase
  APIs used by the app. It is a public client key, not a server secret.
- Firestore rules: rooms are readable by signed-in users; the teacher creates,
  closes, and deletes rooms; each rater writes only their own ratings.

### Firestore rules

Paste this in the Firebase console under **Firestore Database → Rules**, with
the teacher address already in `live-core.js` (`qiangmia@gmail.com`):

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    function signedIn() {
      return request.auth != null;
    }

    function teacher() {
      return signedIn()
        && request.auth.token.email == 'qiangmia@gmail.com';
    }

    match /rooms/{roomCode} {
      allow read: if signedIn();

      allow create: if teacher()
        && request.resource.data.keys()
        .hasOnly(['hostUid', 'open', 'title', 'createdAt', 'updatedAt']);

      allow update: if teacher()
        || (signedIn()
          && resource.data.hostUid == request.auth.uid
          && request.resource.data.diff(resource.data).affectedKeys()
          .hasOnly(['open', 'updatedAt']));

      allow delete: if teacher();

      match /raters/{raterId} {
        allow read: if signedIn();
        allow create, update: if signedIn()
          && raterId == request.auth.uid
          && request.resource.data.keys()
          .hasOnly(['initials', 'ratings', 'updatedAt', 'note', 'groupNo']);
        allow delete: if teacher();
      }
    }
  }
}
```

Before publishing the rules, enable **Authentication → Sign-in method →
Email/Password** and add the teacher account under **Authentication → Users**.

The allowed fields stay fixed, so the app keeps its group data in the fields
that exist:

| Document | Fields |
|---|---|
| `rooms/{roomCode}` | `hostUid`, `open`, `title`, `createdAt`, `updatedAt` |
| `rooms/{roomCode}/raters/{uid}` | `initials`, `ratings`, `updatedAt`, `note`, `groupNo` |

A room title is fixed at creation, so the group code travels inside the title.
The `note` field is what switches the one specific note on. `groupNo` is the
student's declared group (`G01`–`G13`); it is written once with the first save.

## Weeks 15–16 final report guide

`final-report-guide.html` is the final report guide for Weeks 15–16: topic
choice, the one-page brief, script, deck design, rehearsal, delivery, teamwork,
and assessment. It covers the presentation logistics (10-minute presentation
plus 5-minute Q&A, seven groups drawn at the start of each week).

The page links back to the checklist and the live room. `final-report-guide.pdf`
is the 10-page A4 print version.

## Weeks 13–14 academic presentations guide

`delivering-academic-presentation.html` is the Weeks 13–14 guide to academic
presentations. It covers the distinction between general and academic talks, the
four shifts in audience and evidence, the IMRaD arc, six structural moves, the
Q&A defense, the Claim-and-Evidence Report, deliverables, and peer review.
Delivery guidance lives in the Weeks 11–12 materials.

The page links back to the checklist and the Week 12 guide.

## Files

- `index.html` — course landing page with week navigation
- `week11.html` — Week 11–12 interactive checklist
- `live.html` — presenter live dashboard
- `rate.html` — phone rating page
- `live.css` — shared styles for the live pages
- `live-core.js` — Firebase setup, checklist model, room helpers
- `live.js` — dashboard logic
- `rate.js` — rating page logic
- `course-groups.js` — course pool and the draw
- `nav.js` — closes the mobile week menu on outside click or Escape
- `qrcode.min.js` — QR rendering ([qrcodejs](https://github.com/davidshimjs/qrcodejs), MIT)
- `delivery-deck-sync.pdf` — 4-page A4 print version of the checklist
- `final-report-guide.html` — Weeks 15–16 final report guide
- `final-report-guide.pdf` — 10-page A4 print version
- `delivering-academic-presentation.html` — Weeks 13–14 academic presentations guide
- `assets/` — Week 13 stage, Q&A, and QR images
