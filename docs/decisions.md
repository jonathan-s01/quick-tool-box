# Decisions

Newest first. Where the day a decision was made is not known, the date is when it was first recorded in this repository.

## 2026-12-27: Stop directions come from the path buses drive, then the city's 2020 list
- Reason: the old way took the first road in the stop's name as the road the stop is on, which is often wrong. Measured on the 4,750 stops where the city published a direction: old way 83% the same, path alone 96%, and 99.4% where the path is within about 25 degrees of a compass direction.
- Alternatives considered: names with more rules; the city's list alone (from 2020, and it has no stops added since).
- Source: owner's report; https://data.edmonton.ca/d/2waj-kcfd; bus-times/lib/direction.js.

## 2026-12-27: A plain stop number always means the Edmonton stop
- Reason: 290 numbers in the schedule are used by more than one town, and the last one loaded won, so 1001 opened a stop in Sherwood Park. Stops in other towns with a shared number go by their schedule id (S1001).
- Alternatives considered: leaving other towns out; always asking which stop.
- Source: the ETS schedule of this date; bus-times/lib/live.test.js.

## 2026-12-27: Saved files that cannot be read are never treated as empty
- Reason: the next save would have replaced the shopping list, saved menus or saved stops with nothing. A damaged file is renamed and kept.
- Alternatives considered: refusing to start.
- Source: lib/json-file.js, tests/shared.test.mjs.

## 2026-12-27: Use the biggest local model, and only let big models double check
- Reason: tested on made-up forms and letters. qwen4 (35 GB) had no wrong matches, found 22 of 22 private details and gave no false alarms, in about a second a page. A 4B model called 12 of 13 right answers wrong.
- Alternatives considered: the smallest model for everything (the old default); double checking with any model.
- Source: tests in this session; `bestModel` and `isCareful` in lib/ollama.js.

## 2026-12-27: Another person's signature is taken off when the form changes
- Reason: they agreed to the form as they saw it. Their profile is opened with their password for one signature only.
- Alternatives considered: keeping the signature; staying unlocked for both people.
- Source: owner's request for a witness box.

## 2026-12-27: Form questions stay empty when a match is unsure
- Reason: a wrong answer on a form is worse than an empty box, and is easy to miss with a screen reader.
- Alternatives considered: filling in the closest match.
- Source: docs/plans/forms-and-profile.md, approved by the owner; tests/profile-fields.test.mjs.

## 2026-12-27: The Redactor removes form fields, XFA data and attachments
- Reason: a form field is drawn on top of the page, so it covered the black box and the redaction could not be seen. XFA data and attached files can hold a full hidden copy of the answers.
- Alternatives considered: keeping the field and only emptying it.
- Source: owner's report about a T1 return; tests/test_redact.py.

## 2026-12-13: Bus times health check uses 127.0.0.1
- Reason: `localhost` resolved to `::1` in the container, where the app does not listen, so Docker reported a working app as unhealthy.
- Alternatives considered: none recorded.
- Source: commit 8edc799.

## 2026-11-06 (first recorded): No npm dependencies
- Reason: the no-install setup is a feature.
- Alternatives considered: none recorded.
- Source: AGENTS.md (added in 86e66e2, 2026-12-16); package.json has had none since the import.

## 2026-11-06 (first recorded): Everything runs locally
- Reason: user files and text are not sent to outside services.
- Alternatives considered: none recorded.
- Source: README.md, AGENTS.md.

## 2026-11-06 (first recorded): Programs run directly, never through a shell
- Reason: text typed into a form can never run as a command.
- Alternatives considered: none recorded.
- Source: README.md, "Privacy and safety".

## 2026-11-06 (first recorded): The Redactor deletes text
- Reason: covering text is not enough to redact it.
- Alternatives considered: covering text.
- Source: AGENTS.md.

## 2026-11-06 (first recorded): llama.cpp with llama-swap on the server instead of Ollama
- Reason: llama-swap is faster.
- Alternatives considered: Ollama.
- Source: README.md, change 1.11; reason from the owner, 2026-12-23.

## 2026-11-06 (first recorded): AGPL-3.0-or-later license
- Reason: not recorded.
- Alternatives considered: none recorded.
- Source: LICENSE, README.md change 1.13.
