# Plan: better form filling and remembered details

Status: done 2026-12-27, not committed yet.

## Problems found (tested 2026-12-27 with a made-up profile)
Wrong answers filled in:
- Your own item named "ID" fills any question with those letters in it: "Residence", "Provide details", "Evidence".
- "State your reason" gets your province. "City of birth" gets your home city. "Business unit" gets your apartment number.
- "Last name" in a "Child 1" section gets your last name. "Name" in an "Emergency contact" section gets your name.
- "Last name, first name" gets only the first name. "City, Province" gets only the city. "Mailing address (street, city, postal code)" gets only the street.
- "Work phone" gets your home phone.

Questions left empty that could be filled:
- "Printed name of registrant", "Print name", "Name (please print)", "Participant name", "Legal name".
- Province lists that use AB, country lists that use CAN, gender choices that use M and F.
- Dates that want a month name, such as "MMM DD, YYYY", get the wrong format.
- A two-letter province box gets "Alberta", which does not fit.

Missing:
- Forms with some real fields and some printed blanks: the printed blanks are ignored.
- Nothing is remembered about how you corrected a match, so the same mistake comes back.
- Dependants are one block of text, so they cannot fill "Child 1 first name".
- The Redactor does not use your saved details.
- A signature can only be added from a photo. It cannot be drawn on the page.

## Step 1: Matching that does not guess wrong
- Match whole words only, and score every possible match instead of taking the first one.
- Use the section heading for child, witness, doctor and emergency contact.
- Handle combined questions (last and first name, full address), short codes (AB, CAN, M), and month names.
- Add the missing wordings. Leave a question empty when unsure.
- Add tests with about 100 real question wordings, including ones that must stay empty.

## Step 2: Remembered details
- Add to the profile: work phone, preferred name, city of birth, employer city and postal code, and separate entries for each dependant (first name, last name, birth date, relationship).
- Remember corrections: when you change which detail answers a question, the same wording uses it next time. Kept encrypted in the profile, with a page to read and delete them.
- Check details when saving: SIN check digit, postal code, dates, and email. Give a warning, never a block.

## Step 3: Filling
- Find printed blanks on forms that also have real fields.
- Shrink or wrap long answers, and list any answer that does not fit.
- Fill today's date only next to a signature you ticked, as now.

## Step 4: Signature and Redactor
- Draw a signature on the page with a finger or mouse, as well as from a photo.
- When a profile is unlocked, the Redactor offers "Also look for my saved details" (off until you tick it).

## Not included
- Filling forms that are only XFA.
- Sending anything outside this computer or server.

## Checks for each step
- `npm run check` passes, with new tests using made-up people only.
- The DATS waiver and one fillable form are filled in the app and checked by picture.
