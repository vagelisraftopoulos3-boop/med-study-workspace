# Module `cards` («Κάρτες»)

Flashcards made from the slides of his lectures, reviewed in the app with spaced boxes, and exported for Anki. The code is `tools/app/modules/cards.js`; its scenarios are `module-harness/scenarios/cards-*.js`. It is offered at `home`, `course` and `lecture`, and has a `summary` hook: the line on its card says what waits today («5 κάρτες για σήμερα», «Καμία κάρτα για σήμερα»); at home it goes through `ctx.text.cardLine`, so it names the course when the cards are of one course («Καρδιολογία: 5 κάρτες για σήμερα») and counts the courses when they are of several («7 κάρτες για σήμερα · σε 2 μαθήματα»).

## Files it writes

Both are in `my/courses/<course>/practice/cards/`. Nothing else is written, except a file in Downloads when he presses «Αρχείο για το Anki» (through `ctx.download`).

### `deck.json`, format `study-cards/1`

Every card of the course, and when each is due again. Written only through `ctx.data.updateJson`: the file is read again at the moment of each change, and an entry in `cards` that this version does not understand is left as it is. Changes to the file are made one after the other, never two at once (a rating, an edit and a job saving its cards each wait their turn), so that no change is undone by another that read the file a moment earlier. A file that is missing is an empty deck. A file that cannot be read, is not JSON, or does not have `format: "study-cards/1"` and a `cards` list is never written: the view shows the line and offers nothing that would change it.

```json
{
  "format": "study-cards/1",
  "course": "kardiologia",
  "updated": "2026-12-28",
  "cards": [
    {
      "id": "c-20261227-02-002-1",
      "lecture": "02-therapeia-kardiakis-aneparkeias",
      "slides": [2],
      "front": "Ποια μέτρα περιλαμβάνει η αντιμετώπιση της οξείας καρδιακής ανεπάρκειας;",
      "back": "Καθιστή θέση, οξυγόνο, διουρητικά, οπιοειδή, νιτρώδη (αγγειοδιασταλτικά), ινότροπα.",
      "origin": "ai",
      "made": "2026-12-27",
      "box": 2,
      "due": "2026-12-30",
      "seen": 1,
      "last": "2026-12-27",
      "lastOutcome": "right"
    },
    {
      "id": "c-20261227-02-010-1",
      "lecture": "02-therapeia-kardiakis-aneparkeias",
      "slides": [10],
      "front": "Ποια δίαιτα συστήνεται στη φροντίδα στο σπίτι (self management);",
      "back": "Δίαιτα πτωχή σε αλάτι.",
      "outside": "συνήθως συστήνεται και περιορισμός υγρών.",
      "origin": "ai",
      "made": "2026-12-27",
      "edited": "2026-12-28",
      "box": 1,
      "due": "2026-12-28",
      "seen": 0,
      "last": null,
      "wrong": { "reason": "Η διαφάνεια γράφει και άσκηση", "when": "2026-12-28" }
    }
  ],
  "removed": [
    { "lecture": "02-therapeia-kardiakis-aneparkeias", "front": "Τι σημαίνει CRT;", "when": "2026-12-28" }
  ]
}
```

| field | meaning |
|---|---|
| `format`, `course`, `updated` | the format line, the course slug, the day of the last change (`YYYY-MM-DD`, his local time) |
| `id` | `c-<day made, 8 digits>-<lecture number>-<first slide, 3 digits>-<k>`; lowercase Latin letters, digits and hyphens; unique in the file and stable (results refer to it) |
| `lecture` | the lecture's slug |
| `slides` | the slide numbers the answer comes from: at least one, ascending. Shown as «σ. 14» buttons that open the slide |
| `front` | the question, one line of plain text |
| `back` | the answer, plain text (line breaks allowed), only what the slide says. If it ever holds one of the app's labels for additions («Εκτός του υλικού σου:», «↳ Επεξήγηση:», «Μόνο AI, μη επιβεβαιωμένο:»), whatever follows the label is shown as an addition, apart from the answer, in the list, in a review and in the Anki file |
| `outside` | optional: anything Claude added that the slide does not say. Shown only under «Εκτός του υλικού σου:» |
| `origin` | `ai`: written by Claude from his slides and checked in code |
| `made` | the day it was made |
| `edited` | optional: the day he last changed its text. The card then says «Τη διόρθωσες εσύ» |
| `box` | 1 to 5: the spaced box it is in |
| `due` | the day it is next due. Due today means `due <= ctx.today()` |
| `seen` | how many times he has rated it |
| `last`, `lastOutcome` | the day of the last rating (or `null`) and what it was: `wrong`, `partly`, `right` |
| `wrong` | optional: `{ reason, when }`, his own mark «Αυτή η κάρτα είναι λάθος». While it is there the card is in the list but not in reviews, not counted as due and not in the Anki file. Saving an edit of the card, or «Δεν είναι λάθος τελικά», removes it. Anything else under `wrong` (another shape) also keeps the card out of reviews; it is shown as marked, without a reason |
| `removed` (of the deck) | optional: `[{ lecture, front, when }]`, the questions of cards he deleted (the last 300). Deleting a card cannot be undone; its question is kept here so that Claude is told not to make it again and, if it comes back anyway, it is dropped |

A card is used only when `id`, `lecture`, `slides`, `front`, `back`, `box` and `due` are all valid; other entries are ignored on reading and kept on writing. Optional fields of another type than the one described (a date that is not a date, an `outside` that is not text) are left out of what is shown, never a reason to stop drawing the view.

**The boxes.** A new card is in box 1 and due on the day it was made. Box 1 to 5 come back after 1, 3, 7, 14 and 30 days.

| he says | outcome | box | due |
|---|---|---|---|
| «Το ήξερα» | `right` | one up (5 at most) | today + the days of the new box |
| «Δύσκολα» | `partly` | the same | today + half the days of its box, rounded down, at least 1 |
| «Δεν το ήξερα» | `wrong` | 1 | tomorrow; and the card is shown once more at the end of the same review (that second look changes nothing and is not recorded) |

A card looked at before its day (through «Δες τες όλες τώρα») is treated differently, so that going through the whole deck before an exam does not push every card a box up and far away: «Το ήξερα» records the look (`seen`, `last`, `lastOutcome`, and an item in the results) and leaves `box` and `due` as they were; «Δύσκολα» keeps the box and can only bring the day nearer; «Δεν το ήξερα» acts as always. The line under the buttons says which of these applies.

The current day comes only from `ctx.now()` / `ctx.today()`. If the view stays open past midnight, what is due is worked out again when the window is looked at again (the `focus` and `visibilitychange` events; never a timer).

### `results.json`, the shared format `study-results/1`

One session for each review in which he rated at least one card, `kind: "review"`. It is created with `ctx.shared.addSession` at the first rating and gets one more item at each later rating (so a review that is cut short by closing the app is still recorded). `lecture` is the lecture's slug when every card of the review is from one lecture, otherwise `null`. Each item is `{ ref: <card id>, lecture, slides, outcome: right | partly | wrong, judged: "self" }`.

```json
{
  "format": "study-results/1",
  "module": "cards",
  "course": "kardiologia",
  "sessions": [
    {
      "id": "s-2026-12-27-10-00-1",
      "module": "cards",
      "when": "2026-12-27T10:00",
      "lecture": "02-therapeia-kardiakis-aneparkeias",
      "kind": "review",
      "items": [
        { "ref": "c-20261227-02-002-1", "lecture": "02-therapeia-kardiakis-aneparkeias", "slides": [2], "outcome": "right", "judged": "self" },
        { "ref": "c-20261227-02-003-1", "lecture": "02-therapeia-kardiakis-aneparkeias", "slides": [3], "outcome": "wrong", "judged": "self" }
      ]
    }
  ]
}
```

### The file for Anki (Downloads, not a data file)

`kartes-<course>.tsv` from a course, `kartes-<course>-<lecture number>.tsv` from a lecture; UTF-8, one card a line, three columns with tabs between. The first three lines are Anki's own file headers (Anki 2.1.54 and later read them; older versions skip them as comments, and there he ticks «Allow HTML in fields» himself, which the line under the button tells him).

```
#separator:tab
#html:true
#tags column:3
Ποια μέτρα περιλαμβάνει η αντιμετώπιση της οξείας καρδιακής ανεπάρκειας;	Καθιστή θέση, οξυγόνο, διουρητικά, οπιοειδή, νιτρώδη (αγγειοδιασταλτικά), ινότροπα. (Καρδιολογία Δ02 σ. 2)	Καρδιολογία Καρδιολογία::Δ02_Θεραπεία_της_καρδιακής_ανεπάρκειας
```

The back ends with its source, `(<course title> Δ<nn> σ. <slides>)`: on the same line after a one-line answer, on a line of its own (`<br>`) under an answer of several lines, so that it is not read as part of the last item of a list. When the card has an addition, a new line `Εκτός του υλικού σου: <outside>` follows. The tags are the course title and `<course title>::Δ<nn>_<lecture title>` (spaces as `_`; Anki shows `::` as a tag inside a tag). The fields are HTML (`#html:true`) with every character of the card escaped (`&`, `<`, `>`, `"` and `#` as `&amp;`, `&lt;`, `&gt;`, `&quot;`, `&#35;`): nothing a card holds is read by Anki as markup, a quote cannot open a quoted field, and a question that starts with `#` is not taken for a comment line and dropped. A line break inside a card is `<br>`; a tab becomes a space. Cards marked as wrong are left out.

## What it reads

- `ctx.courses()`, `ctx.slides(course, lecture)`: the digest. Cards are made only from the slide's own words (`text`). The reader's description of a picture (`figure`) is never sent, and a slide that has a picture and no words of its own (its `text` is empty, a dash, or one remark of the reader in parentheses) is left out. So are titles, diagnostic images (`film`), slides that are `unreadable` (INTERFACE.md 4.2: the digest records that they could not be read), and slides he has marked «Εκτός ύλης». A slide whose digest entry carries only a remark is used, and the remark is sent under the slide's words as «Σημείωση ανάγνωσης (δεν είναι κείμενο της διαφάνειας): …», with a rule that no card is made from it. The view says how many were left out and why («1 που δεν διαβάστηκε καλά, …»), also when that leaves no slide at all.
- `ctx.glossary(course)`: the rows of his glossary whose term (English, Latin or Greek) stands in the slides of a request go with it (at most about 2 000 bytes), and Claude is told to write his Greek term with the slide's term in parentheses (the full language rule is under «Requests»). If the glossary cannot be read, cards are still made and one line says that its terms were not sent.
- `ctx.shared.marks(course)`: his `skip` marks leave slides out. His `sos` marks are preferred in new cards: a slide he marked weighs three times when the cards are shared among the lectures and among the requests of a lecture; Claude is told «Ο φοιτητής έχει σημειώσει ο ίδιος αυτές τις διαφάνειες: σ. … Φτιάξε πρώτα κάρτες από αυτές, όσο δίνουν καλή κάρτα, και μετά από τις υπόλοιπες.» (never the word SOS, never what the lecturer said); when more cards come back than were asked for, the ones on a marked slide are the ones kept. A card on a slide he marked carries the label «SOS · το σημείωσες εσύ» in the list and, with the answer, in the review. Notes of marks are not sent.
- `ctx.limits()`: a lecture whose slides do not fit in one request is sent in pieces, one request each; the number on screen is the number of pieces.

## Requests

One press of «Φτιάξε κάρτες» makes a bounded sequence of requests, never more than the line above the button said. He may ask for 1 to 40 cards. A request is asked for at most 12 cards: a lecture's slides are shared among as many requests as that takes (30 cards from one lecture are three requests of 10, each with a third of the slides; no slide is sent twice, so a lecture never takes more requests than it has usable slides, and only then may one request be asked for a few more than 12), and a lecture whose slides do not fit in one request is cut further. Short answers come sooner, are saved and listed as each one arrives, and an answer that is cut at the length limit loses only its own piece. While an answer is written the status line says which card it has reached («Γράφεται η κάρτα 3 από 10.»). Requests run one after the other.

**What Claude is asked for** (the rules of the request, in Greek in `request()`): one thing a card, where a list of the slide is one thing and goes whole into one card, also a long one (up to about twelve items), never cut into «ποια άλλα…» cards, and of a table one row or category; a question in Greek that stands without the slide in front of him (it names its subject and does not speak of «τη διαφάνεια» or «τον πίνακα»); an answer in Greek too, with only what the slide says, at most 800 characters: what the slide writes in English is rendered faithfully in Greek, a medical term is written in Greek with the slide's own term beside it in parentheses (the glossary's Greek first, otherwise the Greek term the slides themselves use or the established one), a term Claude knows no established Greek for stays as the slide writes it, abbreviations stay as written, and no other English words are left inside a phrase; slide numbers only from the ones sent; additions only in `outside`; no two cards for one thing; fewer cards when the slides do not give more; plain text, one item a line. The cards he has, and the ones he deleted, are named so that they are not made again: the list of the cards he has always gets 2 500 bytes and, where the request has room to spare, up to 12 000 (a question written by Claude is about 170 bytes, so 2 500 hold fourteen).

Each answer is checked in code before anything is saved: a card needs a non-empty front and back (at most 400 and 900 characters), slide numbers that are all among the slides sent in that request, a front that no other card of the course has (case, accents and punctuation ignored; checked again on the file at the moment of saving) and that he has not deleted; cards beyond the number asked for are dropped. A card whose answer is the answer of another card of the same lecture from the same slides (again without case, accents and punctuation, and only for answers of 20 characters or more) is the same card under another question and is dropped as «ίδια με άλλη κάρτα», whether the other card is in the file or earlier in the same answer; the same answer from other slides, or from a slide of another lecture, is not touched. Inside an answer, whatever follows «Εκτός του υλικού σου:», «↳ Επεξήγηση:» or «Μόνο AI, μη επιβεβαιωμένο:», and a sentence that says in other words that it is outside the material («εκτός υλικού»), is moved to `outside`; a card whose question carries such a label, or whose whole answer is an addition, is dropped. Markdown (`**`, list dashes, `#`) and slide numbers written into the text («(σ. 3)») are cleaned. What was dropped is said by reason. When fewer cards were made than he asked for he is told so («Έγινε 1 κάρτα από τις 10 που ζήτησες· οι διαφάνειες δεν έδωσαν περισσότερες.»); an answer with no cards at all is said as that, not as a failure. What passed is saved after each request, so «Διακοπή» or a failure keeps the earlier ones. Reviewing, editing and exporting make no request.

The list stays usable while a request runs. A correction he is typing in the list stays in its box, with the keyboard in it, when the list changes around it (a job starting, an answer arriving, another card saved).

## The first real answers (2026-12-27)

Two answers of a real model, to «12 κάρτες» from Δ01 «Καρδιακή ανεπάρκεια» of the trial course, are kept byte for byte in `module-harness/scenarios/cards-10-real-answers.js`. Both were bare JSON of twelve cards and passed the check whole; every slide number was real and supported its card, nothing was added from outside the slides, and no card was built on the ECG, the echo or the film slides. What they showed, and what changed:

| seen in the real answers | where the defect was | change |
|---|---|---|
| Answers left in English or in two languages at once («Diuretics — Reduce fluid volume», «Hypertension», «Καρδιακή ανεπάρκεια με Preserved or/ normal κλάσμα εξώθησης») | the prompt: rule 3 spoke only of terms and said to keep whatever is not in the glossary | rule 3 rewritten (Greek, the slide's term in parentheses) |
| No card from the lists of seven to twelve items (εκλυτικά αίτια, κλινική εικόνα, διάγνωση); a list of six cut into «ποια άλλα τρία μέτρα…» | the prompt: «(έως πέντε στοιχεία)» in rule 1 read as a limit | rule 1 rewritten |
| Questions about the slide («τι γράφει ο πίνακας…», «ποια γράφονται ως…») | the prompt: nothing said that the question is read without the slide | rule 2 extended |
| The second answer, written without being told of the first one's cards, repeated two of them in other words; the module kept both | the check: only an identical question counted as a repeat | the same answer from the same slides is a repeat |
| After 24 cards a third request named 14 to 16 of them and cut the rest | the module: 2 500 bytes were sized for short scripted questions | the list takes the room the request has to spare |
| In the Anki file the source stood beside the last item of a list («unclassified (Καρδιολογία Δ01 σ. 14)») | the module | the source has its own line under a list |

**Not known yet:** rules 1, 2 and 3 of the prompt as they are now have not been answered by a real model. And the second of the two answers was written for a request that named the capture's scripted cards, not the cards of the first real answer: how a real model treats the list of the cards he really has is covered only for that scripted list (it repeated none of the twelve).

## Για τον οδηγό του φοιτητή

**Κάρτες.** Από μια διάλεξη ή από ολόκληρο το μάθημα φτιάχνεις κάρτες ερώτησης–απάντησης: γράφεις πόσες θέλεις, βλέπεις πόσα αιτήματα θα γίνουν στο Claude και πατάς «Φτιάξε κάρτες». Γράφονται μόνο από τις διαφάνειές σου και καθεμία δείχνει τη διαφάνειά της («σ. 14»), που ανοίγει δίπλα με ένα πάτημα· ό,τι τυχόν πρόσθεσε το Claude φαίνεται χωριστά, ως «Εκτός του υλικού σου:». Αν ζητήσεις πολλές, γίνονται σε περισσότερα σύντομα αιτήματα και οι κάρτες εμφανίζονται στη λίστα όσο φτάνουν. Στην επανάληψη βλέπεις την ερώτηση, γυρίζεις την κάρτα και λες πώς πήγε: «Δεν το ήξερα», «Δύσκολα» ή «Το ήξερα». Όσες δεν ήξερες ξανάρχονται την επόμενη μέρα, όσες ήξερες όλο και πιο αραιά (σε 3, 7, 14 και 30 ημέρες). Όταν ανοίγεις τις «Κάρτες» βλέπεις πόσες έχεις για σήμερα σε κάθε μάθημα· τίποτα δεν σου το θυμίζει. Με το «Δες τες όλες τώρα» περνάς όλες τις κάρτες όποτε θέλεις· για όσες δεν ήταν ακόμη η μέρα τους, το «Το ήξερα» δεν αλλάζει το πότε θα ξανάρθουν. Κάθε κάρτα μπορείς να τη διορθώσεις, να τη σβήσεις (δεν αναιρείται, και η ίδια ερώτηση δεν ξαναφτιάχνεται) ή να τη σημειώσεις «Αυτή η κάρτα είναι λάθος» γράφοντας τον λόγο· τότε μένει στη λίστα αλλά βγαίνει από την επανάληψη. Αν έχεις σημειώσει διαφάνειες SOS, οι νέες κάρτες βγαίνουν πρώτα από αυτές και γράφουν «SOS · το σημείωσες εσύ»· από διαφάνεια που δεν διαβάστηκε καλά δεν βγαίνει κάρτα, και σου λέει πόσες έμειναν έξω. Αν το Claude ξαναγράψει με άλλα λόγια μια κάρτα που έχεις ήδη, δεν κρατιέται δεύτερη φορά. Με το «Αρχείο για το Anki» οι κάρτες σου αποθηκεύονται στις Λήψεις· στο Anki διαλέγεις Αρχείο → Εισαγωγή και το αρχείο αυτό.
