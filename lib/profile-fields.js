// What a profile holds, and how form questions are matched to it.
// Matching only uses the wording of the question, never your answers, and runs on this server.
//
// How matching works: the wording of a profile item is taken out of the question, together with filler
// such as "your" and "please print". If other words are left over ("State your reason" is not about a
// state), the question is something else and stays empty. An empty box is better than a wrong answer.

import { findDateFormat, writeDate, sameDatePart } from '../public/form-dates.js';

// whose: who the item is about. A question about your spouse only matches spouse items, and so on.
// match: wording of the question. The longest wording that fits wins.
const NAME_FIRST = [/\b(first|given|christian) names?\b/, /\bpr[ée]noms?\b/];
const NAME_LAST = [/\b(last|family) names?\b/, /\bsurnames?\b/, /\bnom de famille\b/];
const NAME_FULL = [/\bfull (legal )?names?\b/, /\blegal names?\b/, /\bnames? in full\b/, /\bnames?\b/, /^nom$/, /\bnom complet\b/];
const BIRTH_DATE = [/\bdate of birth\b/, /\bbirth ?dates?\b/, /\bbirth ?day\b/, /\bd\.?o\.?b\b\.?/, /\bdate de naissance\b/];
const SIN = [/\bsocial insurance (number|no)\b/, /\bsocial insurance\b/, /\bs\.?i\.?n\b\.?/, /\bnas\b/, /\bnum[ée]ro d'assurance sociale\b/, /\bassurance sociale\b/];
const PHONE = [/\b(tele)?phone\b/, /\btel\b/, /\b(home|cell|cellular|mobile|primary|main|day ?time|evening) ?((tele)?phone|number)?\b(?! address)/, /\bt[ée]l[ée]phone\b/];
const STREET = [/\bstreet address\b/, /\b(mailing|home|residential|civic|current|permanent|postal) address\b/, /\baddress( line)? 1\b/, /\baddress\b/, /\bstreet( name)?\b/, /\badresse( postale)?\b/];
const CITY = [/\bcity\b/, /\btown\b/, /\bmunicipality\b/, /\bville\b/];
const PROVINCE = [/\bprovince\b/, /\bprov\b\.?/, /\bstate\b/, /\bterritory\b/];
const POSTAL = [/\bpostal code\b/, /\bpostal\b/, /\bzip( code)?\b/, /\bcode postal\b/];

export const PROFILE_FIELDS = [
  { group: 'Name', items: [
    { id: 'firstName', label: 'First (given) name', match: NAME_FIRST },
    { id: 'middleName', label: 'Middle name', match: [/\bmiddle names?\b/, /\bsecond name\b/] },
    { id: 'lastName', label: 'Last name (surname)', match: NAME_LAST },
    { id: 'fullName', label: 'Full name', match: NAME_FULL },
    { id: 'preferredName', label: 'Preferred name', match: [/\b(preferred|chosen) (first )?name\b/, /\bname you go by\b/, /\bnick ?name\b/] },
    { id: 'otherNames', label: 'Other or previous names', type: 'textarea', match: [/\b(other|previous|former|maiden|birth) (last )?(names?|surnames?)\b/, /\bother names? used\b/] },
  ] },
  { group: 'Birth and identity', items: [
    { id: 'dob', label: 'Date of birth', type: 'date', match: BIRTH_DATE },
    { id: 'birthPlace', label: 'Place of birth', match: [/\bplace of birth\b/, /\bbirth ?place\b/, /\blieu de naissance\b/] },
    { id: 'birthCity', label: 'City of birth', match: [/\b(city|town) of birth\b/, /\bbirth city\b/] },
    { id: 'birthCountry', label: 'Country of birth', match: [/\bcountry of birth\b/, /\bbirth country\b/, /\bpays de naissance\b/] },
    { id: 'sin', label: 'Social insurance number', match: SIN },
    { id: 'healthCard', label: 'Health care number', match: [/\b(personal |provincial |alberta )?health (care |card |insurance )?(number|no|card)\b/, /\bhealth care\b/, /\bahcip\b/, /\bphn\b/, /\buli\b/] },
    { id: 'gender', label: 'Gender', match: [/\bgender( identity)?\b/, /\bsex\b/, /\bsexe\b/] },
    { id: 'maritalStatus', label: 'Marital status', match: [/\bmarital status\b/, /\b[ée]tat civil\b/] },
    { id: 'citizenship', label: 'Citizenship', match: [/\bcitizenship\b/, /\bcountry of citizenship\b/, /\bnationality\b/, /\bcitoyennet[ée]\b/] },
    { id: 'language', label: 'Preferred language', match: [/\bpreferred language\b/, /\blanguage of (correspondence|preference)\b/, /\blanguage preference\b/] },
  ] },
  { group: 'Contact', items: [
    { id: 'phone', label: 'Phone number', match: PHONE },
    { id: 'workPhone', label: 'Work phone number', match: [/\b(work|business|office) (tele)?phone\b/, /\b(tele)?phone (at )?work\b/] },
    { id: 'email', label: 'Email address', match: [/\be-?mail( address)?\b/, /\bcourriel\b/] },
  ] },
  { group: 'Address', items: [
    { id: 'unit', label: 'Apartment or unit', match: [/\b(apt|apartment|unit|suite)\b\.?/, /\baddress( line)? 2\b/] },
    { id: 'street', label: 'Street address', match: STREET },
    { id: 'city', label: 'City or town', match: CITY },
    { id: 'province', label: 'Province', match: PROVINCE },
    { id: 'postal', label: 'Postal code', match: POSTAL },
    { id: 'country', label: 'Country', match: [/\bcountry( of residence)?\b/, /\bpays\b/] },
    { id: 'pastAddresses', label: 'Past addresses, with dates', type: 'textarea', match: [/\b(previous|past|former) address(es)?\b/] },
  ] },
  { group: 'Spouse or partner', whose: 'spouse', items: [
    { id: 'spouseFirstName', label: 'Spouse first name', match: NAME_FIRST },
    { id: 'spouseLastName', label: 'Spouse last name', match: NAME_LAST },
    { id: 'spouseFullName', label: 'Spouse full name', match: NAME_FULL },
    { id: 'spouseDob', label: 'Spouse date of birth', type: 'date', match: BIRTH_DATE },
    { id: 'spouseSin', label: 'Spouse social insurance number', match: SIN },
    { id: 'spousePhone', label: 'Spouse phone number', match: PHONE },
  ] },
  { group: 'Work', whose: 'employer', items: [
    { id: 'employer', label: 'Employer name', match: [/\b(employer|company)( name)?\b/, /\bnames?\b/, /\bemployeur\b/] },
    { id: 'occupation', label: 'Job title or occupation', whose: 'self', match: [/\boccupation\b/, /\bjob title\b/, /\bposition\b/, /\bprofession\b/] },
    { id: 'employerAddress', label: 'Employer street address', match: STREET },
    { id: 'employerCity', label: 'Employer city', match: CITY },
    { id: 'employerProvince', label: 'Employer province', match: PROVINCE },
    { id: 'employerPostal', label: 'Employer postal code', match: POSTAL },
    { id: 'employerPhone', label: 'Employer phone', match: PHONE },
  ] },
  { group: 'Banking, for direct deposit', items: [
    { id: 'bankName', label: 'Bank or credit union name', match: [/\b(bank|financial institution|credit union)( name)?\b/, /\bnames? of (your )?(bank|financial institution|credit union)\b/] },
    { id: 'institution', label: 'Institution number (3 digits)', match: [/\binstitution (no|number)\b/, /\binstitution\b/] },
    { id: 'transit', label: 'Transit (branch) number (5 digits)', match: [/\b(branch )?transit( no| number)?\b/, /\bbranch (no|number)\b/] },
    { id: 'account', label: 'Account number', match: [/\b(bank )?account (no|number)\b/, /\bnum[ée]ro de compte\b/] },
  ] },
  { group: 'Emergency contact', whose: 'emergency', items: [
    { id: 'emergencyName', label: 'Emergency contact name', match: NAME_FULL },
    { id: 'emergencyRelation', label: 'Relationship to you', match: [/\brelationship\b/, /\brelation\b/] },
    { id: 'emergencyPhone', label: 'Emergency contact phone', match: PHONE },
  ] },
];

/** What is kept for each dependant. Keys look like dep:0:firstName. */
export const DEPENDANT_FIELDS = [
  { id: 'firstName', label: 'First name', match: NAME_FIRST },
  { id: 'lastName', label: 'Last name', match: NAME_LAST },
  { id: 'fullName', label: 'Full name', derived: true, match: NAME_FULL },
  { id: 'dob', label: 'Date of birth', type: 'date', match: BIRTH_DATE },
  { id: 'relationship', label: 'Relationship to you', match: [/\brelationship\b/, /\brelation\b/] },
  { id: 'sin', label: 'Social insurance number', match: SIN },
];
export const MAX_DEPENDANTS = 12;

export const ALL_FIELDS = PROFILE_FIELDS.flatMap((g) => g.items.map((i) => ({ ...i, group: g.group, whose: i.whose || g.whose || 'self' })));
export const FIELD_BY_ID = Object.fromEntries(ALL_FIELDS.map((f) => [f.id, f]));

const low = (s) => String(s || '').toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, ' ').trim();
const same = (s) => low(s).normalize('NFD').replace(/[^a-z0-9]/g, '');

/** Who a signature spot or question is for, such as "witness", when it is not you. Null for your own. */
export function otherPerson(field) {
  const text = wording(field);
  if (/\b(spouse|partner|husband|wife)\b/.test(text)) return 'spouse';
  return OTHER.exec(text)?.[0] || null;
}

/** Label and type of any key: a profile item, a combined answer, a dependant or one of your own items. */
export function keyInfo(key) {
  if (!key) return null;
  if (FIELD_BY_ID[key]) return FIELD_BY_ID[key];
  if (key.startsWith('dep:')) {
    const [, n, id] = key.split(':');
    const d = DEPENDANT_FIELDS.find((x) => x.id === id);
    return d ? { ...d, label: `Dependant ${Number(n) + 1}: ${d.label.toLowerCase()}` } : null;
  }
  if (key.startsWith('custom:')) return { label: /^\d+$/.test(key.slice(7)) ? 'one of your own items' : key.slice(7) };
  if (key.startsWith('combo:')) return { label: key.slice(6).split(',').map((k) => (k === 'initial' ? 'initial' : k === 'unitStreet' ? 'street address' : FIELD_BY_ID[k]?.label.replace(/ \(.*/, '').toLowerCase())).join(' and '), combo: true };
  return null;
}

/** True for keys whose answer can be saved back to the profile. */
export const canSave = (key) => Boolean(FIELD_BY_ID[key] || (/^dep:\d+:/.test(key || '') && !keyInfo(key)?.derived));

/** Value of a profile item, a combined answer, a dependant, or one of your own items. */
export function profileValue(profile, key) {
  if (!key) return '';
  const p = profile.fields || {};
  if (key.startsWith('custom:')) {
    const name = key.slice(7);
    const own = profile.custom || [];
    return (own.find((c) => low(c.label) === low(name)) || (/^\d+$/.test(name) ? own[Number(name)] : null))?.value || '';
  }
  if (key.startsWith('dep:')) {
    const [, n, id] = key.split(':');
    const d = profile.dependants?.[Number(n)];
    if (!d) return '';
    return id === 'fullName' ? [d.firstName, d.lastName].filter(Boolean).join(' ') : d[id] || '';
  }
  if (key.startsWith('combo:')) {
    const ids = key.slice(6).split(',');
    const got = ids.map((id) => {
      if (id === 'initial') return (p.middleName || '').slice(0, 1);
      if (id === 'unitStreet') return p.street ? (p.unit && !low(p.street).includes(low(p.unit) + '-') ? (/^\w{1,6}$/.test(p.unit) ? `${p.unit}-${p.street}` : `${p.unit}, ${p.street}`) : p.street) : '';
      return profileValue(profile, id);
    });
    // Half an address or half a name would look finished when it is not, so give nothing instead.
    if (got.some((v, i) => !v && ids[i] !== 'initial')) return '';
    if (ids[0] === 'firstName') return got.filter(Boolean).join(' ');
    // Province and postal code are written together: "Edmonton, Alberta T5J 0N3".
    return got.reduce((s, v, i) => (!v ? s : !s ? v : `${s}${ids[i] === 'postal' || ids[i] === 'initial' ? ' ' : ', '}${v}`), '');
  }
  if (p[key]) return p[key];
  if (key === 'fullName') return [p.firstName, p.middleName, p.lastName].filter(Boolean).join(' ');
  if (key === 'spouseFullName') return [p.spouseFirstName, p.spouseLastName].filter(Boolean).join(' ');
  if (key === 'birthPlace') return [p.birthCity, p.birthCountry].filter(Boolean).join(', ');
  return '';
}

// ---------------------------------------------------------------- matching

const FILLER = new Set(('a an and or of the in on at to for as by with is are was be been it this that these if any none '
  + 'your you yours my i me we our us his her their they please print printed printing type typed typewritten block letters capital capitals clearly write enter fill provide '
  + 'full complete current present legal home mailing residential permanent primary main own person persons individual individuals '
  + 'applicant applicants client clients registrant registrants participant participants claimant claimants patient patients member members employee employees student students '
  + 'customer customers tenant tenants taxpayer taxpayers volunteer volunteers passenger passengers holder resident residents subscriber cardholder signatory undersigned signer '
  + 'number numbers no num digit digits code required optional shown appears exactly id card government issued line box information info details contact '
  + 'yyyy yy mm mmm mmmm dd aaaa jj year month day include including area ext extension apt suite unit street '
  + 'spouse spouses partner partners husband wife conjoint common-law employer employers company emergency child children dependant dependants dependent dependents s '
  + 'de du la le les votre vos au et en').split(' '));

const OTHER = /\b(witness(es)?|guarantor|co-?applicant|parents?|mother|father|guardian|landlord|doctor|physician|dentist|practitioner|nurse|pharmac(y|ist)|representative|agent|preparer|signing officer|trustee|lawyer|notary|commissioner|interpreter|translator|referee|references?|supervisor|manager|teacher|school|roommate|beneficiary|executor|driver|next of kin|office use|staff use|for office|official use|internal use|vendor|contractor|insurer|insurance company|pet|vehicle)\b/;
const CHILD = /\b(child|children|dependant|dependent|dependants|dependents|son|daughter)\b/;
const SELF = /\b(your|my|applicant|client|registrant|participant|claimant|patient|member|employee|student|tenant|taxpayer|volunteer|passenger|undersigned)\b/;

function whoseOf(text) {
  if (/\b(spouse|partner|husband|wife|conjoint)\b/.test(text)) return 'spouse';
  if (/\bemergency\b/.test(text)) return 'emergency';
  if (CHILD.test(text)) return 'child';
  if (OTHER.test(text)) return 'other';
  if (/\b(employer|company|employeur)\b/.test(text)) return 'employer';
  return SELF.test(text) ? 'self' : null;
}

/** Who a question is about: its own words count first, then the words near it, then its section heading. */
function subject(label, context, section) {
  const first = whoseOf(label);
  const who = first || whoseOf(context) || whoseOf(section) || 'self';
  // A heading such as "Applicant and spouse" does not say which of the two a question is about.
  if (!first && who !== 'self' && who === whoseOf(section) && SELF.test(section) && !/\byour (spouse|partner|child|dependant|emergency|employer)/.test(section)) return { who: 'self' };
  if (who !== 'child') return { who };
  const n = [label, context, section].map((t) => /\b(?:child|dependant|dependent|son|daughter)(?:'s)?\s*(?:no\.?|number|#)?\s*(\d{1,2})\b/.exec(t)).find(Boolean);
  return n && Number(n[1]) >= 1 && Number(n[1]) <= MAX_DEPENDANTS ? { who, n: Number(n[1]) - 1 } : { who: 'other' };
}

/** The question's own wording, without "(1 of 2)" and with bracketed notes such as "(please print)" kept apart. */
function wording(field) {
  let label = String(field.label || '').replace(/\s*\(\d+ of \d+\)$/, '');
  // "Name of DATS Registrant": the short name of the organization says nothing about the question.
  if (/[a-z]/.test(label)) label = label.replace(/\b[A-Z]{2,6} (?=(?:Applicant|Client|Registrant|Participant|Member|Patient|Student|Employee|Customer|Passenger)s?\b)/gi, (m) => (m === m.toUpperCase() ? '' : m));
  return low(label).replace(/[*:_]+/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Words left in the question after taking out the matched part and filler. */
function leftOver(text, re) {
  return text.replace(re, ' ').replace(/'s\b/g, ' ').split(/[^\p{L}\p{N}'-]+/u).filter((w) => w && !FILLER.has(w) && !/^[\d-]+$/.test(w));
}

function bestOf(defs, text) {
  let best = null;
  for (const d of defs) {
    // "City or town" and "Province/Territory" use two wordings of the same item.
    const rest = (re) => leftOver(d.match.reduce((t, other) => t.replace(other, ' '), text.replace(re, ' ')), re);
    for (const re of d.match) {
      const m = re.exec(text);
      if (!m || rest(re).length) continue;
      if (!best || m[0].length > best.size) best = { def: d, size: m[0].length };
    }
  }
  return best?.def || null;
}

/** Questions that ask for several items at once, such as "Last name, first name". */
function combined(text) {
  const at = (res) => Math.min(...res.map((re) => { const m = re.exec(text); return m ? m.index : Infinity; }));
  const last = Math.min(at(NAME_LAST), at([/\blast\b/]));
  const first = Math.min(at(NAME_FIRST), at([/\bfirst\b/]));
  const initial = at([/\b(middle )?initials?\b/]);
  if (/\bname\b|\bsurname\b/.test(text)) {
    const rest = leftOver(text, /\b(last|first|given|family|middle|names?|surnames?|initials?)\b/g);
    if (!rest.length) {
      const tail = initial < Infinity ? ',initial' : '';
      if (last < Infinity && first < Infinity) return last < first ? `combo:lastName,firstName${tail}` : `combo:firstName${tail},lastName`;
      if (first < Infinity && tail) return 'combo:firstName,initial';
    }
  }
  const rest = leftOver(text, /\b(street|address|city|town|municipality|prov|province|territory|state|postal|zip|country|number|name)\b\.?/g);
  if (!rest.length) {
    const parts = [
      /\b(address|street)\b/.test(text) ? 'unitStreet' : '', at(CITY) < Infinity ? 'city' : '', at(PROVINCE) < Infinity ? 'province' : '',
      at(POSTAL) < Infinity && !/\bpostal address\b/.test(text) ? 'postal' : '', /\bcountry\b/.test(text) ? 'country' : '',
    ].filter(Boolean);
    // "Province/Territory" and "City or town" are one item each.
    if (parts.length > 1) return `combo:${parts.join(',')}`;
    if (/\b(full|complete)\b.*\baddress\b/.test(text)) return 'combo:unitStreet,city,province,postal';
  }
  return null;
}

/** How a question is remembered: its wording and who it is about. */
export function questionId(field) {
  const text = wording(field);
  const s = subject(text, low(field.context), low(field.section));
  return `${s.who}${s.n ?? ''}|${text}`.slice(0, 200);
}

/** The profile item for one question, or null. Sets field.blocked when the AI should not try it either. */
export function matchQuestion(field, profile) {
  field.blocked = false;
  if (field.kind === 'signature' || field.kind === 'checkbox') return null;
  const text = wording(field);
  if (!text) return null;
  const context = low(field.context);
  const section = low(field.section);

  // What you taught it comes first.
  const learned = profile.learned?.[questionId(field)];
  if (learned) {
    if (learned.key === 'none') { field.blocked = true; return null; }
    if (keyInfo(learned.key)) return { key: learned.key, learned: true };
  }

  const { who, n } = subject(text, context, section);
  // Your own items: the question has to contain the item's name as whole words.
  if (who === 'self') {
    let own = null;
    for (const c of profile.custom || []) {
      const name = low(c.label);
      if (!name || (own && low(own.label).length >= name.length)) continue;
      const re = new RegExp(`(?<![\\p{L}\\p{N}])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'u');
      if (re.test(text) && leftOver(text, re).length <= (name.length <= 4 ? 0 : 2) && !/\b(type|kind|expiry|expires?|issued?)\b/.test(text.replace(re, ''))) own = c;
    }
    if (own) return { key: `custom:${own.label}` };
  }
  if (who === 'other') { field.blocked = true; return null; }

  // Year, month and day boxes of a birth date.
  const bare = text.replace(/[()]/g, ' ').trim();
  const part = /^(year|yyyy|aaaa|ann[ée]e)( yyyy)?$/.test(bare) ? 'year' : /^(month|mm|mois)( mm)?$/.test(bare) ? 'month' : /^(day|dd|jj|jour)( dd)?$/.test(bare) ? 'day' : null;
  const birthKey = who === 'spouse' ? 'spouseDob' : who === 'child' ? `dep:${n}:dob` : who === 'self' ? 'dob' : null;
  if (part) return birthKey && /\bbirth\b|\bnaissance\b/.test(`${context} ${section}`) ? { key: birthKey, part } : null;

  // Whole questions ("Have you been in the country before?") are not a label for one item.
  if (/^(have|has|had|do|does|did|are|is|was|were|will|would|can|could|should|why|how|when|where|which|who|list|describe|explain|if|state (your|the|any))\b/.test(text)) return null;
  const plain = text.replace(/^(what is|what's) /, '').replace(/\?$/, '');
  if (/\b(number|amount|ages?) of\b/.test(plain) || /\byears? at\b/.test(plain)) return null;

  if (who === 'self') {
    const combo = combined(plain);
    if (combo) return { key: combo };
  }
  const defs = who === 'child' ? DEPENDANT_FIELDS : ALL_FIELDS.filter((f) => f.whose === who);
  // Bracketed notes are only needed when the rest does not match: "Cell (daytime)", "Name (please print)".
  const hit = bestOf(defs, plain) || bestOf(defs, plain.replace(/\([^)]*\)/g, ' ').trim());
  if (!hit) return null;
  return { key: who === 'child' ? `dep:${n}:${hit.id}` : hit.id };
}

/** Matches every question on a form. Looks at the whole form, so one "Address" line gets the full address. */
export function matchAll(fields, profile) {
  for (const f of fields) f.match = matchQuestion(f, profile);
  const has = (f, key) => fields.some((g) => g !== f && g.page === f.page && (g.match?.key || '').split(/[:,]/).includes(key));
  for (const f of fields) {
    if (f.match?.key !== 'street' || f.match.learned || /\bstreet\b|\bline\b|\b1\b/.test(wording(f))) {
      if (f.match?.key === 'street' && !f.match.learned && !has(f, 'unit')) f.match = { key: 'combo:unitStreet' };
      continue;
    }
    if (!has(f, 'city') && !has(f, 'postal')) f.match = { key: 'combo:unitStreet,city,province,postal' };
    else if (!has(f, 'unit')) f.match = { key: 'combo:unitStreet' };
  }
}

// ---------------------------------------------------------------- shaping answers

/** Shortens a format so the date fits a box that takes few characters: no separators, then a two-digit year. */
function fitFormat(fmt, maxlen) {
  const size = (f) => writeDate('2000-10-10', f).length;
  if (!maxlen || size(fmt) <= maxlen) return fmt;
  const tight = fmt.replace(/[^YMD]/g, '').replace(/M{3,4}/, 'MM');
  return size(tight) <= maxlen ? tight : tight.replace('YYYY', 'YY');
}

/** The date format one question asks for: { format, stated }. stated is false when the form does not say. */
export function dateFormatFor(field) {
  // The form's own rule for the box counts most, then the words of the question, then words near it,
  // then a format the form states once for all dates.
  const found = [field.dateHint, field.label, field.context, field.formDateHint].map(findDateFormat).find(Boolean);
  return { format: fitFormat(found || 'YYYY-MM-DD', field.maxlen), stated: Boolean(found) };
}

/** Format for a box that takes only the day, month or year; null if it is not such a box. */
export function datePartFormat(field) {
  const t = wording(field).replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim();
  const after = /^year, digits after the printed (\d+)$/.exec(t);
  if (after) return `Y:${after[1]}`;
  if (/^(year|yyyy|aaaa|ann[ée]e|yy)( (yyyy|yy))?$/.test(t)) return field.maxlen === 2 || /(^| )yy$/.test(t) ? 'YY' : 'YYYY';
  // "on the ___ day of ______" wants the month's name; a small box or "MM" wants its number.
  if (/^(month|mm|mmm|mois)( mmm?)?$/.test(t)) {
    if (/mmm/.test(t) || field.maxlen === 3) return 'MMM';
    return field.flat && t === 'month' && field.rect[2] - field.rect[0] > 60 ? 'MMMM' : 'MM';
  }
  if (/^(day|dd|jj|jour)( dd)?$/.test(t)) return field.flat && t === 'day' ? 'D' : 'DD';
  return null;
}

/**
 * Questions that can take today's date: [{ fields: [{ id, format }], stated }].
 * Day, month and year boxes next to each other are one group. Birth dates are left out.
 */
export function todayGroups(fields) {
  const out = [];
  let parts = null;
  for (const f of fields) {
    const birth = /\b(birth|birthdate|birthday|dob|naissance)\b|d\.o\.b/.test(low(`${f.label} ${f.context || ''} ${f.section || ''}`)) || f.match?.part || keyInfo(f.match?.key)?.type === 'date';
    const usable = ['text', 'select'].includes(f.kind) && !f.readonly && !birth;
    const part = usable ? datePartFormat(f) : null;
    if (part) {
      const p = part[0];
      const near = parts && parts.page === f.page && Math.abs(parts.y - f.rect[1]) < 30 && !parts.fields.some((x) => x.format[0] === p);
      if (!near) out.push(parts = { page: f.page, y: f.rect[1], stated: true, fields: [] });
      parts.fields.push({ id: f.id, format: part });
      continue;
    }
    if (!usable) continue;
    if (/\b(date|dated|today)\b/.test(low(f.label)) || findDateFormat(f.label) || (f.dateHint && findDateFormat(f.dateHint))) {
      const { format, stated } = dateFormatFor(f);
      out.push({ stated, fields: [{ id: f.id, format }] });
    }
  }
  // One lone box called "Day" is probably about something else, such as a day of the week.
  return out.filter((g) => g.fields.length > 1 || !/^(Y+|M+|D+)$/.test(g.fields[0].format)).map(({ fields: f, stated }) => ({ fields: f, stated }));
}

const PROVINCES = [
  ['AB', 'Alberta', 'Alta'], ['BC', 'British Columbia', 'Colombie-Britannique'], ['MB', 'Manitoba', 'Man'], ['NB', 'New Brunswick', 'Nouveau-Brunswick'],
  ['NL', 'Newfoundland and Labrador', 'Newfoundland', 'NF', 'Terre-Neuve-et-Labrador'], ['NS', 'Nova Scotia', 'Nouvelle-Écosse'], ['NT', 'Northwest Territories', 'NWT', 'Territoires du Nord-Ouest'],
  ['NU', 'Nunavut'], ['ON', 'Ontario', 'Ont'], ['PE', 'Prince Edward Island', 'PEI', 'Île-du-Prince-Édouard'], ['QC', 'Quebec', 'Québec', 'PQ'], ['SK', 'Saskatchewan', 'Sask'], ['YT', 'Yukon', 'YK'],
];
const SAME_AS = {
  province: PROVINCES,
  country: [['CA', 'Canada', 'CAN'], ['US', 'United States', 'USA', 'United States of America', 'États-Unis']],
  gender: [['M', 'Male', 'Man', 'Homme', 'Masculin'], ['F', 'Female', 'Woman', 'Femme', 'Féminin'], ['X', 'Non-binary', 'Nonbinary', 'Another gender', 'Other']],
  maritalStatus: [['Married', 'Marié'], ['Single', 'Never married', 'Célibataire'], ['Common-law', 'Living common-law', 'Common law', 'Conjoint de fait'], ['Divorced', 'Divorcé'], ['Separated', 'Séparé'], ['Widowed', 'Widow', 'Widower', 'Veuf']],
  language: [['EN', 'English', 'Anglais', 'E'], ['FR', 'French', 'Français', 'F']],
};
SAME_AS.employerProvince = PROVINCES;
SAME_AS.birthCountry = SAME_AS.country;
SAME_AS.citizenship = [['Canadian', 'Canada', 'CA', 'CAN', 'Canadian citizen']];

function otherForms(key, v) {
  const row = (SAME_AS[key] || []).find((r) => r.some((x) => same(x) === same(v)));
  return row ? [v, ...row] : [v];
}

function pick(options, textOf, forms) {
  for (const w of forms) {
    const hit = options.find((o) => same(textOf(o)) === same(w));
    if (hit !== undefined) return hit;
  }
  // "AB - Alberta" or "Alberta (AB)": the choice holds the answer as a whole word. Only if one does.
  for (const w of forms.filter((x) => x.length >= 2)) {
    const hits = options.filter((o) => ` ${low(textOf(o)).replace(/[^\p{L}\p{N}]+/gu, ' ')} `.includes(` ${low(w).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `));
    if (hits.length === 1) return hits[0];
  }
  return undefined;
}

/** Value to put in a question, shaped to fit the field. Sets field.tooLong when your answer does not fit. */
export function shapeValue(field, match, profile) {
  const def = keyInfo(match.key);
  let v = profileValue(profile, match.key);
  field.tooLong = false;
  if (!v) return '';
  const part = { year: 'YYYY', month: 'MM', day: 'DD' }[match.part];
  const format = part ? datePartFormat(field) || part : dateFormatFor(field).format;
  if (field.kind === 'select') return pick(field.options || [], (o) => o, def?.type === 'date' ? sameDatePart(format).map((f) => writeDate(v, f)) : otherForms(match.key, v)) ?? '';
  if (field.kind === 'radio') return pick(field.options || [], (o) => o.label, otherForms(match.key, v))?.value ?? '';
  if (def?.type === 'date') {
    v = writeDate(v, format);
  }
  if (!field.maxlen || v.length <= field.maxlen) return v;
  if (/^(sin|spouseSin|phone|workPhone|spousePhone|employerPhone|emergencyPhone|postal|employerPostal|institution|transit|account|healthCard|dep:\d+:sin)$/.test(match.key)) {
    v = v.replace(/[\s().-]/g, '');
    if (/hone$/.test(match.key)) v = v.replace(/^\+?1(?=\d{10}$)/, '');
  } else if (SAME_AS[match.key]) {
    v = otherForms(match.key, v).find((x) => x.length <= field.maxlen && x.length > 0) || v;
  }
  if (v.length <= field.maxlen) return v;
  field.tooLong = true; // splitAcrossBoxes may still share it out
  return v;
}

/**
 * Some forms split one answer over several boxes (a SIN in three boxes of 3).
 * When neighbouring fields on one row match the same item and are too short for it, share the value out.
 */
export function splitAcrossBoxes(fields, values) {
  const groups = new Map();
  for (const f of fields) {
    if (!f.match || f.match.part || !f.maxlen) continue;
    const k = `${f.match.key}|${f.page}|${Math.round(f.rect[1] / 4)}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(f);
  }
  for (const g of groups.values()) {
    if (g.length < 2) continue;
    g.sort((a, b) => a.rect[0] - b.rect[0]);
    let rest = String(values[g[0].id] || '').replace(/[\s().-]/g, '');
    if (rest.length > g.reduce((n, f) => n + f.maxlen, 0)) continue;
    for (const f of g) {
      values[f.id] = rest.slice(0, f.maxlen);
      rest = rest.slice(f.maxlen);
      f.tooLong = false;
    }
  }
}

// ---------------------------------------------------------------- learning and checking

/** The one profile item that holds exactly this answer, or null when none or several do. */
export function keyForAnswer(answer, profile) {
  const want = same(answer);
  if (want.length < 3) return null;
  const keys = [
    ...ALL_FIELDS.map((f) => f.id),
    ...(profile.dependants || []).flatMap((_, i) => DEPENDANT_FIELDS.map((d) => `dep:${i}:${d.id}`)),
    ...(profile.custom || []).map((c) => `custom:${c.label}`),
  ];
  const hits = keys.filter((k) => same(profileValue(profile, k)) === want);
  return hits.length === 1 ? hits[0] : null;
}

function luhn(digits) {
  return [...digits].reverse().reduce((t, c, i) => { const d = Number(c) * (i % 2 ? 2 : 1); return t + (d > 9 ? d - 9 : d); }, 0) % 10 === 0;
}

/** Things that look mistyped in a profile. These are warnings; the details are saved anyway. */
export function checkDetails(profile) {
  const out = [];
  const digits = (v) => String(v).replace(/[\s().+-]/g, '');
  const all = [
    ...ALL_FIELDS.map((f) => [f.id, f.type, f.label]),
    ...(profile.dependants || []).flatMap((_, i) => DEPENDANT_FIELDS.filter((d) => !d.derived).map((d) => [`dep:${i}:${d.id}`, d.type, keyInfo(`dep:${i}:${d.id}`).label])),
  ];
  for (const [key, type, label] of all) {
    const v = profileValue(profile, key);
    if (!v) continue;
    if (type === 'date') {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
      const d = m && new Date(`${v}T00:00:00Z`);
      if (!m || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v) out.push(`${label} should be a real date written as year-month-day, for example 1990-04-12.`);
      else if (d > new Date()) out.push(`${label} is in the future.`);
    } else if (/sin$/i.test(key) && !(/^\d{9}$/.test(digits(v)) && luhn(digits(v)))) out.push(`${label} does not look right. It should be 9 digits, and one may be mistyped.`);
    else if (/postal$/i.test(key) && !/^[A-Z]\d[A-Z] ?\d[A-Z]\d$/i.test(v) && !/^\d{5}(-\d{4})?$/.test(v)) out.push(`${label} should look like T5J 0N3.`);
    else if (key === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) out.push(`${label} should look like name@example.com.`);
    else if (/phone$/i.test(key) && !/^\d{10,15}(x\d+|ext\d+)?$/i.test(digits(v))) out.push(`${label} should have at least 10 digits, with the area code.`);
    else if (key === 'institution' && !/^\d{3}$/.test(digits(v))) out.push(`${label}: this should be 3 digits.`);
    else if (key === 'transit' && !/^\d{5}$/.test(digits(v))) out.push(`${label}: this should be 5 digits.`);
  }
  return out;
}

/** Saved details worth looking for in a document, for the Redactor: [{ group, text }]. */
export function detailsToRedact(profile) {
  const out = [];
  const add = (group, text) => {
    const t = String(text || '').trim();
    if (t.length >= 3 && !out.some((x) => x.text.toLowerCase() === t.toLowerCase())) out.push({ group, text: t });
  };
  const val = (k) => profileValue(profile, k);
  const deps = (profile.dependants || []).map((_, i) => `dep:${i}:`);
  for (const k of ['fullName', 'combo:firstName,lastName', 'combo:lastName,firstName', 'spouseFullName', 'emergencyName', ...deps.map((d) => `${d}fullName`),
    'lastName', 'spouseLastName', 'firstName', 'spouseFirstName', 'preferredName', ...deps.flatMap((d) => [`${d}firstName`, `${d}lastName`])]) add('name', val(k));
  for (const n of val('otherNames').split('\n')) add('name', n);
  for (const k of ['dob', 'spouseDob', ...deps.map((d) => `${d}dob`)]) {
    const iso = val(k);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) continue;
    for (const f of ['YYYY-MM-DD', 'YYYY/MM/DD', 'YYYY MM DD', 'YYYYMMDD', 'DD/MM/YYYY', 'MM/DD/YYYY', 'DD-MM-YYYY', 'MM-DD-YYYY', 'MMMM DD, YYYY', 'MMM DD, YYYY', 'DD MMMM YYYY', 'DD MMM YYYY']) {
      add('birth', writeDate(iso, f));
      add('birth', writeDate(iso, f).replace(/\b0(\d)(?=[, ])/, '$1'));
    }
  }
  for (const k of ['sin', 'spouseSin', ...deps.map((d) => `${d}sin`)]) add('sin', val(k));
  add('id', val('healthCard'));
  add('bank', val('account'));
  for (const k of ['phone', 'workPhone', 'spousePhone', 'emergencyPhone']) add('phone', val(k));
  add('email', val('email'));
  for (const k of ['combo:unitStreet', 'street', 'postal']) add('address', val(k));
  for (const l of val('pastAddresses').split('\n')) add('address', l);
  for (const c of profile.custom || []) if (c.value.length >= 5) add('id', c.value);
  return out;
}
