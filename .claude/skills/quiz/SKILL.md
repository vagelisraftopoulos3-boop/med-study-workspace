---
name: quiz
description: Make practice questions or a questionnaire in Greek from his own material, only when he asks (κουίζ, ερωτηματολόγιο, ερωτήσεις εξάσκησης). Use for "κάνε μου κουίζ στη διάλεξη 7", "φτιάξε ερωτηματολόγιο για την καρδιολογία", "ρώτα με".
argument-hint: "[μάθημα ή διάλεξη] [πόσες ερωτήσεις] [ζωντανά ή σε αρχείο]"
---

# Quiz

Only on request. Never suggest a quiz yourself, and keep no scores, streaks or statistics. Arguments, if any: $ARGUMENTS

## Before you start

- Scope: the lecture, lectures or course he names. If he names none, use the lecture you were last working on together and say so in your reply. Use only material that has a digest. Say which lectures are left out because they have not been read.
- Kind of question: follow the exam format in `course.md` (ανάπτυξης, πολλαπλής επιλογής, σύντομης απάντησης). If it is not recorded, ask once and record it.
- Number: what he asks for; otherwise 10.
- If `learnings.md` has entries under «Με δυσκόλεψε» inside the scope, make sure they are covered.

## Good questions

- Every question is answerable from his slides or worked chapters, and its answer carries the slide link. Do not test facts that are not in his material. Put slide links in the answers, not in the questions, except when the question is about reading a figure («Τι δείχνει το διάγραμμα της σ. 17;»).
- Ask for understanding and use, not for the wording of a slide: mechanisms, differences between look-alike conditions, criteria, what to do next. Include figures and tables («Τι δείχνει το διάγραμμα της σ. 17;»).
- Multiple choice: one correct answer, four options, distractors that are real confusions from the same lecture, no "όλα τα παραπάνω".
- An answer states what the slides say, with its link. If the "why" is not on the slides, you may add it as a separate line starting «Εκτός του υλικού σου:»; never write it as if the slides said it.

## Two ways to do it

**Ζωντανά** (the default when he says «ρώτα με»): one question at a time in the chat. He answers; you say what was right, add what was missing, give the slide link, and move on. If he is stuck, give one hint before the answer. Be a study partner, not an examiner: no grades.

**Σε αρχείο** (when he asks for a questionnaire or wants to print): write `my/courses/<course>/practice/quiz-YYYY-MM-DD-<slug>.md` (the lecture's or the course's slug) with a title line, all questions, then a horizontal rule and the answers with slide links, so he can answer without seeing them. Give him the link.

## Afterwards

If something clearly gave him trouble, ask in one line whether to add it to «Με δυσκόλεψε» in `learnings.md`. Do not add it without asking.
