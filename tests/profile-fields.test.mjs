// How form questions are matched to a profile. The person is made up.
// Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { matchAll, matchQuestion, shapeValue, splitAcrossBoxes, dateFormatFor, todayGroups, otherPerson, questionId, keyForAnswer, checkDetails, detailsToRedact, profileValue } from '../lib/profile-fields.js';
import { findDateFormat, writeDate } from '../public/form-dates.js';

const prof = {
  fields: {
    firstName: 'Pat', middleName: 'Quinn', lastName: 'Example', preferredName: 'Patty', dob: '1990-04-12', birthCity: 'Calgary', birthCountry: 'Canada', sin: '046 454 286',
    healthCard: '12345-6789', gender: 'Male', maritalStatus: 'Single', phone: '780-555-0100', workPhone: '780-555-0111', email: 'pat@example.com',
    unit: '5', street: '12 Elm St NW', city: 'Edmonton', province: 'Alberta', postal: 'T5J 0N3', country: 'Canada',
    spouseFirstName: 'Sam', spouseLastName: 'Sample', spouseDob: '1991-05-13', employer: 'Acme', occupation: 'Baker', employerAddress: '1 Work Rd', employerCity: 'Leduc', employerPhone: '780-555-0122',
    bankName: 'Test Bank', institution: '001', transit: '12345', account: '7654321', emergencyName: 'Robin Friend', emergencyRelation: 'Friend', emergencyPhone: '780-555-0133',
  },
  dependants: [{ firstName: 'Kit', lastName: 'Kidd', dob: '2015-06-07', relationship: 'Child' }, { firstName: 'Lee', lastName: 'Kidd' }],
  custom: [{ label: 'ID', value: '777' }, { label: 'Student ID', value: '1234567' }],
};
const q = (label, o = {}) => ({ id: label, label, kind: 'text', context: '', section: '', maxlen: 0, page: 1, rect: [0, 0, 100, 10], ...o });
const answer = (label, o) => { const f = q(label, o); const m = matchQuestion(f, prof); return m ? shapeValue(f, m, prof) : null; };

const FILLED = {
  'Name': 'Pat Quinn Example', 'Printed Name of Registrant': 'Pat Quinn Example', 'Print name': 'Pat Quinn Example', 'Name (please print)': 'Pat Quinn Example',
  'Name of applicant': 'Pat Quinn Example', "Applicant's name": 'Pat Quinn Example', 'Participant name': 'Pat Quinn Example', 'Legal name': 'Pat Quinn Example', 'Full legal name': 'Pat Quinn Example',
  'Your name': 'Pat Quinn Example', 'Name of Registrant (1 of 2)': 'Pat Quinn Example', 'Name of DATS Registrant (1 of 2)': 'Pat Quinn Example', 'NAME OF APPLICANT': 'Pat Quinn Example', 'What is your name?': 'Pat Quinn Example',
  'First name': 'Pat', 'Given name(s)': 'Pat', 'Legal first name': 'Pat', 'Last name': 'Example', 'Surname': 'Example', 'Family name': 'Example', 'Middle name': 'Quinn', 'Preferred name': 'Patty',
  'First name and initial': 'Pat Q', 'First and last name': 'Pat Example', 'Last name, first name': 'Example, Pat', 'Last, First, Middle Initial (name)': 'Example, Pat Q',
  'Address': '12 Elm St NW', 'Street address': '12 Elm St NW', 'Home address': '12 Elm St NW', 'Address line 1': '12 Elm St NW', 'Unit': '5', 'Apartment number': '5', 'Address line 2': '5',
  'Mailing address (street, city, postal code)': '5-12 Elm St NW, Edmonton T5J 0N3', 'City, Province': 'Edmonton, Alberta', 'City': 'Edmonton', 'City or town': 'Edmonton', 'City/Town': 'Edmonton',
  'Province': 'Alberta', 'Province/Territory': 'Alberta', 'Province or state': 'Alberta', 'Postal code': 'T5J 0N3', 'Postal': 'T5J 0N3', 'Country': 'Canada', 'Email address': 'pat@example.com', 'E-mail': 'pat@example.com',
  'Phone': '780-555-0100', 'Home phone': '780-555-0100', 'Phone number': '780-555-0100', 'Telephone no.': '780-555-0100', 'Cell': '780-555-0100', 'Cell phone number': '780-555-0100', 'Daytime phone': '780-555-0100', 'Work phone': '780-555-0111', 'Business telephone': '780-555-0111',
  'Date of birth (DD/MM/YYYY)': '12/04/1990', 'Birthdate': '1990-04-12', 'Birth date (MMM DD, YYYY)': 'APR 12, 1990'.replace('APR', 'Apr'), 'Date of birth (year/month/day)': '1990/04/12',
  'City of birth': 'Calgary', 'Country of birth': 'Canada', 'Place of birth': 'Calgary, Canada', 'Sex': 'Male', 'Gender': 'Male', 'Marital status': 'Single', 'SIN': '046 454 286', 'Social insurance number (SIN)': '046 454 286', 'Personal health number': '12345-6789', 'Alberta health care number': '12345-6789',
  'Institution number': '001', 'Transit number': '12345', 'Account number': '7654321', 'Name of financial institution': 'Test Bank', 'Bank name': 'Test Bank', 'Occupation': 'Baker', 'Job title': 'Baker', 'Employer': 'Acme', "Employer's name": 'Acme', 'Employer address': '1 Work Rd', 'Company name': 'Acme',
  "Spouse's first name": 'Sam', 'Spouse name': 'Sam Sample', "Spouse's date of birth": '1991-05-13', 'Emergency contact name': 'Robin Friend', 'Emergency contact phone number': '780-555-0133',
  'Child 1 first name': 'Kit', 'Name of child 2': 'Lee Kidd', 'ID number': '777', 'Student ID number': '1234567',
};
for (const [label, want] of Object.entries(FILLED)) test(`fills "${label}"`, () => assert.equal(answer(label), want));

const EMPTY = ['Residence', 'Provide details', 'Evidence', 'Identification type', 'State your reason', 'Statement', 'Business unit', 'Business name', 'File name', 'School name', 'Name of doctor',
  'Name of parent or guardian', 'Printed Name of Witness', 'Witness address', 'Position on the waiting list', 'Have you been in the country before?', 'Phone number of your doctor', 'Fax number', 'Age', "Today's date", 'Date',
  'Number of children', "Child's first name", 'Name of medication', 'City where the incident happened', 'Country visited', 'Landlord name', 'Name of event', 'Address of property', 'Years at address', 'Gender of pet', 'ID type', 'Comments', 'Total income',
  'Previous employer name and dates', 'Email address of supervisor', 'How many phones do you have?', 'Name of organization', 'Policy number', 'Day', 'Month', 'Vehicle registration province'];
for (const label of EMPTY) test(`leaves "${label}" empty`, () => assert.ok(!answer(label), String(answer(label))));

test('section headings say who a question is about', () => {
  assert.equal(answer('Last name', { section: 'Child 1' }), 'Kidd');
  assert.equal(answer('Name', { section: 'Emergency contact' }), 'Robin Friend');
  assert.equal(answer('First name', { section: 'Spouse information' }), 'Sam');
  assert.equal(answer('Name', { section: 'Witness' }), null);
  assert.equal(answer('Name', { section: 'For office use only' }), null);
  assert.equal(answer('City', { section: 'Employer information' }), 'Leduc');
  assert.equal(answer('First name', { section: 'Applicant and spouse' }), 'Pat');
  assert.equal(answer('Your phone', { section: 'Witness' }), '780-555-0100');
});

test('lists, choices and short boxes', () => {
  const list = (...options) => ({ kind: 'select', options });
  assert.equal(answer('Province', list('AB', 'BC', 'ON')), 'AB');
  assert.equal(answer('Province', list('AB - Alberta', 'BC - British Columbia')), 'AB - Alberta');
  assert.equal(answer('Province', list('Ontario')), '');
  assert.equal(answer('Country', list('CAN', 'USA')), 'CAN');
  const choice = (...labels) => ({ kind: 'radio', options: labels.map((label, i) => ({ value: String(i), label })) });
  assert.equal(answer('Gender', choice('F', 'M')), '1');
  assert.equal(answer('Gender', choice('Female', 'Male')), '1');
  assert.equal(answer('Marital status', choice('Married', 'Single')), '1');
  assert.equal(answer('Province', { maxlen: 2 }), 'AB');
  assert.equal(answer('SIN', { maxlen: 9 }), '046454286');
  assert.equal(answer('Phone', { maxlen: 10 }), '7805550100');
  const f = q('First name', { maxlen: 2 });
  shapeValue(f, matchQuestion(f, prof), prof);
  assert.equal(f.tooLong, true);
});

test('dates', () => {
  for (const [text, want] of [['(YYYY-MM-DD)', '1990-04-12'], ['yyyy / mm / dd', '1990 / 04 / 12'], ['d mmmm yyyy', '12 April 1990'], ['m/d/yy', '4/12/90'], ['mm/dd/yyyy (day first is wrong)', '04/12/1990'], ['DDMMYYYY', '12041990'], ['Y Y Y Y M M D D', '19900412'], ['MM/DD/YY', '04/12/90'], ['MMMM DD, YYYY', 'April 12, 1990'], ['JJ/MM/AAAA', '12/04/1990'], ['no format', '1990-04-12']]) {
    assert.equal(writeDate('1990-04-12', findDateFormat(text) || 'YYYY-MM-DD'), want, text);
  }
  assert.equal(answer('Day', { context: 'date of birth' }), '12');
});

test('the date format comes from the box itself first, then the words near it, then the whole form', () => {
  assert.equal(findDateFormat('Dad, my mom'), null);
  assert.deepEqual(dateFormatFor(q('Date', { dateHint: 'dd-mmm-yyyy', context: 'MM/DD/YYYY' })), { format: 'DD-MMM-YYYY', stated: true });
  assert.deepEqual(dateFormatFor(q('Date', { context: '(MM/DD/YYYY)', formDateHint: 'DD/MM/YYYY' })), { format: 'MM/DD/YYYY', stated: true });
  assert.equal(dateFormatFor(q('Date', { formDateHint: 'DD/MM/YYYY' })).format, 'DD/MM/YYYY');
  assert.deepEqual(dateFormatFor(q('Date')), { format: 'YYYY-MM-DD', stated: false });
  assert.equal(dateFormatFor(q('Date (DD/MM/YYYY)', { maxlen: 8 })).format, 'DDMMYYYY');
  assert.equal(dateFormatFor(q('Date', { maxlen: 6 })).format, 'YYMMDD');
});

test('today buttons', () => {
  const flat = (label, x, w) => q(label, { flat: true, rect: [x, 600, x + w, 612] });
  const waiver = [flat('Day', 250, 40), flat('Month', 330, 110), flat('Year, digits after the printed 202', 460, 25)];
  const [g] = todayGroups(waiver);
  assert.deepEqual(g.fields.map((f) => writeDate('2026-12-07', f.format)), ['7', 'December', '6']);
  assert.equal(todayGroups([q('Date signed'), q("Today's date (MM/DD/YYYY)"), q('Date of birth'), q('Day', { context: 'date of birth' }), q('Day', { page: 2 }), q('Update'), q('Candidate')]).length, 2);
  assert.deepEqual(todayGroups([q('DD'), q('MM'), q('YYYY')])[0].fields.map((f) => f.format), ['DD', 'MM', 'YYYY']);
});

test('who a signature is for', () => {
  assert.equal(otherPerson(q('Signature of Witness')), 'witness');
  assert.equal(otherPerson(q("Spouse's signature")), 'spouse');
  assert.equal(otherPerson(q('Signature of Registrant')), null);
});

test('one address line gets the full address, separate lines do not', () => {
  const one = [q('Name'), q('Address')];
  matchAll(one, prof);
  assert.equal(profileValue(prof, one[1].match.key), '5-12 Elm St NW, Edmonton, Alberta T5J 0N3');
  const many = [q('Address'), q('Unit'), q('City'), q('Postal code')];
  matchAll(many, prof);
  assert.equal(profileValue(prof, many[0].match.key), '12 Elm St NW');
});

test('a number split over boxes', () => {
  const boxes = [0, 1, 2].map((i) => q('SIN', { id: `s${i}`, maxlen: 3, rect: [i * 40, 0, i * 40 + 30, 10] }));
  matchAll(boxes, prof);
  const values = Object.fromEntries(boxes.map((f) => [f.id, shapeValue(f, f.match, prof)]));
  splitAcrossBoxes(boxes, values);
  assert.deepEqual(values, { s0: '046', s1: '454', s2: '286' });
  assert.ok(boxes.every((f) => !f.tooLong));
});

test('remembered corrections win, and stay with who the question is about', () => {
  const f = q('Contact number');
  const p = { ...prof, learned: { [questionId(f)]: { key: 'workPhone' }, [questionId(q('Phone'))]: { key: 'none' } } };
  assert.equal(matchQuestion(f, p).key, 'workPhone');
  const blocked = q('Phone');
  assert.equal(matchQuestion(blocked, p), null);
  assert.equal(blocked.blocked, true);
  assert.equal(matchQuestion(q('Phone', { section: 'Emergency contact' }), p).key, 'emergencyPhone');
});

test('an answer is only linked to a profile item when exactly one holds it', () => {
  assert.equal(keyForAnswer('(780) 555 0111', prof), 'workPhone');
  assert.equal(keyForAnswer('Kidd', prof), null);
  assert.equal(keyForAnswer('M', prof), null);
});

test('mistyped details give warnings', () => {
  assert.deepEqual(checkDetails(prof), []);
  assert.equal(checkDetails({ fields: { sin: '123 456 789', postal: 'T5J', dob: '1990-02-30', email: 'pat', phone: '555-0100', transit: '1' } }).length, 6);
});

test('details for the Redactor', () => {
  const got = detailsToRedact(prof).map((d) => d.text);
  for (const t of ['046 454 286', 'Pat Quinn Example', 'April 12, 1990', '12/04/1990', '12 Elm St NW', 'Kit Kidd', '1234567']) assert.ok(got.includes(t), t);
  for (const t of ['Edmonton', 'Alberta', 'Male', 'Single', '777']) assert.ok(!got.includes(t), t);
});
