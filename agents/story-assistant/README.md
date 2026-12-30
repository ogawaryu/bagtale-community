# Story assistant

Prompts, examples and settings for the story assistant: it writes a slide's text, in the voice of
an RPG dialog box, from the story's trip (the three answers it started from), the slide's title, place, two answers
about that point (the experience, what makes it special) and the slide before it,
suggests a story's title from three answers about the trip, and an adventurer's page title and
description from their stories.
Test and save new versions through the admin API (`/internal/assistants`):
each save is a version in the database, in use from the next request, no
restart needed. This folder (`ASSISTANT_DIR`) is the repository's default: the backend seeds version 1
from it and follows it until someone saves one. `eval/cases.json` holds the eval's
cases (`label`, `step`, `input`, one step each).

## Files

- `config.json`: `temperature`, `timeoutMs` (per model call), `slide.maxTokens` and `title.maxTokens`.
- `slide/system.md`: the instruction (system prompt).
- `slide/schema.json`: JSON schema of the answer; llama.cpp only lets the model write answers that
  fit it. `required` must list `text`, at most 300 characters (a slide's limit).
- `slide/examples/*.json`: few-shot examples, sent in file-name order, each
  `{ "input": { "trip"?: { "destination", "highlight", "special" }, "title", "place"?, "answers": { "experience", "special" }, "previous"? },
"output": { "text" } }`. Every answer is a string (up to 120 characters) and at least one must
  be nonblank.

- `title/system.md`, `title/schema.json` (must require a `title` string of at most 80 characters)
  and `title/examples/*.json`, each `{ "input": { "answers": { "destination", "highlight",
  "special" } }, "output": { "title" } }`, with at least one nonblank answer.

- `profile/system.md`, `profile/schema.json` (must require `title`, at most 60 characters, and
  `bio`, at most 300) and `profile/examples/*.json`, each `{ "input": { "name", "stories": [{
  "title", "destination"?, "highlight"?, "special"? }] }, "output": { "title", "bio" } }`: an
  adventurer's page, from the stories they made (the backend gathers them).

Keep the examples few and short: on a CPU every prompt token costs time.
