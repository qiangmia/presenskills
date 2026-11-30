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

1. Create a room and give it a session label.
2. Project or share the QR code / audience link.
3. Students open `rate.html?room=CODE` on their phones and rate each criterion
   from 1 to 5: **1** needs work, **3** solid, **5** exemplary. Initials are optional.
4. The dashboard updates live with rater count, completion, class average
   (out of 5), per-domain averages, and per-criterion 1–5 distributions across
   the five domains.
5. Close the room when the class is done. The results remain visible; the
   rating page becomes read-only.

Ratings are stored in Firestore, not in the presenter's browser. A student can
change an answer until the room is closed; the dashboard replaces the old rating
rather than counting it twice. Scores are numeric 1–5; legacy Strong / Solid /
Fix values are read as 5 / 3 / 1.

### Privacy and practical notes

- A room code is the only key. Anyone with the code can open the rating page.
- Students do not need an account. Firebase anonymous auth identifies a browser,
  not a person.
- Do not put sensitive information in the session label or initials.
- The host is tied to the browser that created the room. Create the room on the
  device you will use to run the dashboard.
- Old rooms are not deleted automatically; they are tiny. Closing a room is
  enough for classroom use.
- The free Firebase Spark plan is sufficient for normal class sizes.

### Backend

- Firebase project: `presenskills`
- Firestore database: `(default)`, `asia-east1`
- Anonymous sign-in: enabled
- Authorized domain: `qiangmia.github.io`
- The browser API key is restricted to `https://qiangmia.github.io/*`,
  `http://localhost:8944/*`, and `http://127.0.0.1:8944/*`, and to the Firebase
  APIs used by the app. It is a public client key, not a server secret.
- Firestore rules: rooms are readable/writable by authenticated users; only the
  room creator can close a room; each rater can write only their own ratings.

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
- `nav.js` — closes the mobile week menu on outside click or Escape
- `qrcode.min.js` — QR rendering ([qrcodejs](https://github.com/davidshimjs/qrcodejs), MIT)
- `delivery-deck-sync.pdf` — 4-page A4 print version of the checklist
- `final-report-guide.html` — Weeks 15–16 final report guide
- `final-report-guide.pdf` — 10-page A4 print version
- `delivering-academic-presentation.html` — Weeks 13–14 academic presentations guide
- `assets/` — Week 13 stage, Q&A, and QR images
