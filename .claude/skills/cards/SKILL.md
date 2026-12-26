---
name: cards
description: Make flashcards in Greek from a lecture for the Anki app, only when he asks (κάρτες, flashcards, Anki). Use for "φτιάξε κάρτες για τη διάλεξη 7", "κάρτες anki".
argument-hint: "[μάθημα] [διάλεξη]"
---

# Flashcards

Only on request. Arguments, if any: $ARGUMENTS

1. Find the lecture; it needs a complete `digest.md`.
2. Choose the **5 to 10** facts from it that are most worth remembering for months: definitions, criteria, classifications, key numbers, first-line treatments. Prefer points he starred. More cards is worse, not better: every card is a review he has to do again and again. If he asks for more, make more.
3. Write each card:
   - one fact per card; a short classification he has to recite (up to five items) counts as one fact, a longer list is split or left out;
   - the front is a question that has one clear answer; no yes/no questions; no «τι γνωρίζεις για…»;
   - the back is short, with the Latin or English term in parentheses if `my/preferences.md` asks for it;
   - the source is the lecture and slide, e.g. «Καρδιολογία Δ07 σ. 21».
4. Show him the cards in the chat as a numbered list and ask which to keep or change. Cards he has not looked at do not go in the file.
5. Write the approved cards to `my/courses/<course>/practice/cards-<nn-slug>.tsv` in the format from `docs/formats.md`: tab-separated, UTF-8, three columns, no header row. Use tabs, not semicolons: in Greek the question mark is «;» and would break the file. Then open the file again and check that every line has exactly two tab characters and no straight double quotes.
6. Tell him how to import, in Greek, in three short steps: in Anki choose File → Import (Αρχείο → Εισαγωγή if his Anki is in Greek), pick the file, check that the separator is Tab and the three fields map to Front, Back and a Source field (or leave Source unmapped). Give him a link to the file and say in plain words where it is: inside his study folder, under the course, in «practice». If he does not have Anki, say it is free for computers at apps.ankiweb.net and stop there; do not install it for him unless he asks.
