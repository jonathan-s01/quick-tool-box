# Handoff

## Current goal
A Redactor that can be trusted, and form filling that does not guess wrong.

## Done
- Redactor: visible boxes over form fields, hidden copies, XFA data and attachments removed, stricter final check, "Also look for my saved details".
- Form filler: new matching, remembered answers, dependants, printed blanks beside real fields, answers that do not fit are reported.
- Profile: warnings for mistyped details, drawn signature.
- Tried in the app with a made-up person: the DATS waiver and a sample fillable form.

- AI: best local model by default, double checks for forms and the Redactor. Tested with qwen4 and qwen3-vl 4B on made-up data.
- Another profile can sign one spot (witness). Use today's date buttons that follow the form's format.

## In progress
- Committed on the branch redactor-forms-profile, not pushed.

## Next steps
- Try the Redactor on the T1 return that showed the problem.
- Merge, push, then update the home server.

## Open questions
- Not tested: drawing a signature with VoiceOver on an iPhone, and the double checks from the home server to the Mac.

## Files touched
- helpers/pdf_doc.py, helpers/form_tool.py, tools/redact.js, lib/profile-fields.js, lib/forms.js, lib/jobs.js, lib/ollama.js, public/form-dates.js, server.js, public/forms.js, public/style.css, scripts/check.mjs, tests/, README.md, AGENTS.md, package.json, docs/
