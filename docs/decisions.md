# Decisions

Newest first. Where the day a decision was made is not known, the date is when it was first recorded in this repository.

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
