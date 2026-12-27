#!/usr/bin/env python3
"""Shared PDF document model, plus finding and truly removing private information.

Uses PyMuPDF (import name: fitz). Commands:

  pdf_doc.py model   IN.pdf OUT.json             Pages, lines, words with positions, form fields, metadata.
  pdf_doc.py find    IN.pdf EXTRA.json OUT.json  Finds private information. EXTRA.json holds text found by the
                                                 AI and the user's own terms: {"ai": [{"group","text"}], "terms": [..]}
  pdf_doc.py redact  IN.pdf PLAN.json OUT.pdf    Removes the chosen items for real and checks the result.

The model is the start of the shared format for later tools (accessible document editor, form filler):
every page has its size, its lines of text with word positions, and its form fields.
Progress lines start with PROGRESS, errors with WRAPPER_ERROR, so the Node side can read them.
"""
import json
import re
import sys

try:
    import fitz  # PyMuPDF
except ImportError:
    print("WRAPPER_ERROR: PyMuPDF is not installed.", flush=True)
    sys.exit(3)


def say(msg):
    print(msg, flush=True)


def fail(msg):
    say(f"WRAPPER_ERROR: {msg}")
    sys.exit(2)


# ---------------------------------------------------------------- the document model

def page_model(page):
    """Lines of text with the words in them, in reading order, plus form fields."""
    words = page.get_text("words", sort=True)  # x0, y0, x1, y1, text, block, line, word
    lines = []
    current_key = None
    for w in words:
        key = (w[5], w[6])
        if key != current_key:
            lines.append({"words": []})
            current_key = key
        lines[-1]["words"].append({"text": w[4], "rect": [round(v, 2) for v in w[:4]]})
    fields = []
    for wd in page.widgets() or []:
        fields.append({
            "name": wd.field_name or "",
            "label": wd.field_label or "",
            "type": wd.field_type_string,
            "value": wd.field_value if isinstance(wd.field_value, str) else str(wd.field_value or ""),
            "rect": [round(v, 2) for v in wd.rect],
            "xref": wd.xref,
        })
    for ln in lines:
        ln["text"] = " ".join(w["text"] for w in ln["words"])
    return {
        "boxes": drawn_boxes(page),
        "number": page.number + 1,
        "width": round(page.rect.width, 2),
        "height": round(page.rect.height, 2),
        "lines": lines,
        "fields": fields,
        "images": len(page.get_images(full=False)),
    }


def drawn_boxes(page, limit=4000):
    """Rectangles drawn on the page, such as the boxes on a T4 slip. Very small, very large
    and duplicate rectangles are left out."""
    out = []
    seen = set()
    pw, ph = page.rect.width, page.rect.height
    try:
        drawings = page.get_drawings()
    except Exception:  # noqa: BLE001
        return out
    for d in drawings:
        rects = []
        items = d.get("items", [])
        for it in items:
            if it[0] == "re":
                rects.append(fitz.Rect(it[1]))
            elif it[0] == "qu":
                rects.append(fitz.Quad(it[1]).rect)
        # Boxes drawn as separate lines: use the outline of the drawing.
        if not rects and len(items) >= 3 and all(it[0] == "l" for it in items):
            rects.append(fitz.Rect(d["rect"]))
        for r in rects:
            if r.width < 10 or r.height < 7 or r.width > pw * 0.97 or r.height > ph * 0.9:
                continue
            key = tuple(round(v) for v in r)
            if key in seen:
                continue
            seen.add(key)
            out.append([round(v, 2) for v in r])
            if len(out) >= limit:
                return out
    return out


def doc_model(doc):
    return {
        "format": "cli-wrappers-doc/1",
        "pages": [page_model(p) for p in doc],
        "metadata": {k: v for k, v in (doc.metadata or {}).items() if v},
        "is_form": bool(doc.is_form_pdf),
    }


# ---------------------------------------------------------------- finding private information

def luhn_ok(digits):
    total = 0
    for i, ch in enumerate(reversed(digits)):
        d = int(ch)
        if i % 2 == 1:
            d *= 2
            if d > 9:
                d -= 9
        total += d
    return total % 10 == 0


MONTHS = r"(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|janv(?:ier)?|f[ée]vr(?:ier)?|mars|avr(?:il)?|mai|juin|juil(?:let)?|ao[uû]t|d[ée]c(?:embre)?)\.?"
DATE_RE = re.compile(
    r"\b(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}"
    r"|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}"
    rf"|{MONTHS}\s+\d{{1,2}},?\s+\d{{4}}"
    rf"|\d{{1,2}}\s+{MONTHS},?\s+\d{{4}})\b", re.I)
BIRTH_RE = re.compile(r"(birth|\bdob\b|\bborn\b|naissance|\bd\.o\.b)", re.I)
SIN_RE = re.compile(r"(?<![\d\w])(\d{3})[ \-]?(\d{3})[ \-]?(\d{3})(?![\d\w])")
SIN_WORD_RE = re.compile(r"(\bsin\b|social insurance|\bnas\b|assurance sociale)", re.I)
CARD_RE = re.compile(r"(?<!\d)(?:\d[ \-]?){12,18}\d(?!\d)")
BANK_RE = re.compile(r"(?<!\d)\d{5}[ \-]\d{3}[ \-]\d{5,12}(?!\d)")
NUMBER_WORD = r"(?:\s*(?:id|number|no\.?|num(?:ber)?|n°|numéro)\b\.?\s*[:#]?|\s*[:#])\s*"
ACCOUNT_RE = re.compile(
    r"\b(?:account|acct|a/c|compte|transit|institution|routing)\b(?:" + NUMBER_WORD + r"|[ \t]+)"
    r"([A-Z]{0,3}\d[\d \-]{3,22}\d)", re.I)
# The word before must be followed by "number", "no.", "#" or a colon. Without that, amounts on a
# tax return ("Federal tax 40427 ...") look like ID numbers.
ID_RE = re.compile(
    r"\b(?:(?:policy|member|client|customer|reference|ref\.?|identification|licen[cs]e|health(?: care)?|passport|"
    r"business|employee|payroll|certificate|contract|claim|file|case|card|plan|tax)" + NUMBER_WORD +
    r"|(?:phn|uli|bn|passport)[ \t]+)([A-Z0-9][A-Z0-9\-]*(?: [A-Z0-9\-]*\d[A-Z0-9\-]*){0,5})", re.I)
PHONE_RE = re.compile(r"(?<![\d])(?:\+?1[ .\-]?)?\(?\d{3}\)?[ .\-]?\d{3}[ .\-]\d{4}(?![\d])")
EMAIL_RE = re.compile(r"[\w.+\-]+@[\w\-]+(?:\.[\w\-]+)+")
POSTAL_RE = re.compile(r"\b[ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z][ \-]?\d[ABCEGHJ-NPRSTV-Z]\d\b", re.I)
# Street names must start with a capital (or be a number, as in "104 Avenue"), and stay on one line,
# so that "10 to 14 and place the total" is not an address.
STREET_RE = re.compile(
    r"\b\d{1,6}[A-Z]?(?:[ \-]\d{1,5})?[ ]+(?:(?-i:[A-Z0-9])[\w'.]*[ ]+){0,4}(?-i:(?=[A-Z]))"
    r"(?:street|st|avenue|ave|road|rd|drive|dr|boulevard|blvd|crescent|cres|court|ct|way|lane|ln|place|pl|trail|trl|"
    r"close|cl|circle|cir|terrace|terr|gate|park|parkway|pkwy|highway|hwy|square|sq|landing|link|wynd|bay|green|grove|rise|view|"
    r"rue|chemin|route)\b\.?(?:[ ]+(?:NW|NE|SW|SE|N|S|E|W)\b)?(?:,?[ ]*(?:unit|suite|apt|#)[ ]*\w+)?", re.I)
MONEY_NEAR = re.compile(r"[$€£]\s*$")

# Group id -> (heading shown to the user, short label put in the black box, ticked by default)
GROUPS = {
    "sin": ("Social insurance numbers", "SIN removed", True),
    "card": ("Card numbers", "card number removed", True),
    "bank": ("Bank and account numbers", "account removed", True),
    "id": ("ID and reference numbers", "ID removed", True),
    "name": ("Names", "name removed", True),
    "address": ("Addresses and postal codes", "address removed", True),
    "birth": ("Dates of birth", "birth date removed", True),
    "phone": ("Phone numbers", "phone removed", True),
    "email": ("Email addresses", "email removed", True),
    "term": ("Your own words to find", "removed", True),
    "date": ("Other dates (not ticked, because most are not private)", "date removed", False),
}
ORDER = list(GROUPS)


def page_text_index(page):
    """Builds the page text (lines joined with newlines) and a map from characters to words."""
    words = page.get_text("words", sort=True)
    text_parts = []
    spans = []  # (start, end, rect)
    pos = 0
    prev_key = None
    for w in words:
        key = (w[5], w[6])
        if prev_key is not None:
            sep = " " if key == prev_key else "\n"
            text_parts.append(sep)
            pos += 1
        start = pos
        text_parts.append(w[4])
        pos += len(w[4])
        spans.append((start, pos, fitz.Rect(w[:4])))
        prev_key = key
    # Form field values count as text too (fillable tax forms keep their answers here).
    # Most fields already show up in the words above; only add the ones that do not.
    shown = norm(" ".join(text_parts))
    for wd in page.widgets() or []:
        val = wd.field_value
        if isinstance(val, str) and val.strip() and wd.field_type_string in ("Text", "ComboBox", "ListBox") and norm(val) not in shown:
            text_parts.append("\n")
            pos += 1
            start = pos
            text_parts.append(val)
            pos += len(val)
            spans.append((start, pos, fitz.Rect(wd.rect)))
    return "".join(text_parts), spans


def rects_for(page, spans, start, end, matched):
    """Exact boxes for a piece of text: search inside the words it covers, else use the word boxes."""
    covered = [r for (s, e, r) in spans if s < end and e > start]
    if not covered:
        return []
    area = fitz.Rect(covered[0])
    for r in covered[1:]:
        area |= r
    area = area + (-2, -2, 2, 2)
    found = []
    for piece in [p for p in matched.split("\n") if p.strip()]:
        hits = page.search_for(piece.strip(), clip=area)
        found.extend(hits)
    if found:
        return [fitz.Rect(r) for r in found]
    # Group word boxes per line.
    lines = []
    for r in covered:
        for ln in lines:
            if abs(ln.y0 - r.y0) < 2 and abs(ln.y1 - r.y1) < 2:
                ln.include_rect(r)
                break
        else:
            lines.append(fitz.Rect(r))
    return lines


def norm(s):
    return re.sub(r"\s+", " ", s).strip()


def norm_key(group, s):
    s = norm(s).lower()
    if group in ("sin", "card", "bank", "phone"):
        return re.sub(r"\D", "", s)
    return s


def flexible_pattern(text):
    """Regex that finds text even if spaces or line breaks differ."""
    parts = [re.escape(p) for p in re.split(r"\s+", text.strip()) if p]
    return re.compile(r"(?<![\w])" + r"[\s,]+".join(parts) + r"(?![\w])", re.I)


FIELD_SIN_RE = re.compile(r"(?<![a-z])(sin|nas)(?![a-z])|social.?insurance", re.I)


def digit_chains(page):
    """Numbers printed with each digit, or small groups of digits, in their own box.
    Gives (digits, rects, text just before) for each row of such boxes."""
    fields = [(fitz.Rect(wd.rect), wd.field_value.strip()) for wd in page.widgets() or []
              if isinstance(wd.field_value, str) and re.fullmatch(r"\d{1,4}", wd.field_value.strip())]
    words = [(r, t) for r, t in ((fitz.Rect(w[:4]), w[4]) for w in page.get_text("words"))
             if not any(f.contains((r.tl + r.br) / 2) for f, _ in fields)]
    words += fields
    small = sorted([w for w in words if re.fullmatch(r"\d{1,4}", w[1])], key=lambda w: w[0].x0)
    chains = []
    for r, t in small:
        for c in chains:
            last = c[-1][0]
            if abs((last.y0 + last.y1) - (r.y0 + r.y1)) < 5 and -2 < r.x0 - last.x1 < 26:
                c.append((r, t))
                break
        else:
            chains.append([(r, t)])
    for c in chains:
        if len(c) < 3:
            continue
        first = c[0][0]
        near = [w for w in words if w[0].x1 <= first.x0 + 2 and abs((w[0].y0 + w[0].y1) - (first.y0 + first.y1)) < 12]
        near += [w for w in words if first.y0 - 30 < w[0].y1 <= first.y0 + 2 and w[0].x1 > first.x0 - 40 and w[0].x0 < c[-1][0].x1 + 40]
        yield [t for _, t in c], [r for r, _ in c], norm(" ".join(t for _, t in near))


def on_screen(page, r):
    """Text positions ignore the page's rotation, but pictures of the page do not."""
    return (fitz.Rect(r) * page.rotation_matrix).normalize() & page.rect


def is_visible(page, rects):
    """False if nothing can be seen at any of these places: hidden or white text, or text off the page."""
    for r in rects:
        clip = on_screen(page, r)
        if clip.is_empty:
            continue
        pix = page.get_pixmap(matrix=fitz.Matrix(2, 2), clip=clip, colorspace=fitz.csGRAY)
        if pix.samples and max(pix.samples) - min(pix.samples) > 40:
            return True
    return False


def name_forms(text):
    """Other ways the same name is often printed: "Jane Smith" as "Smith, Jane"."""
    if "," in text:
        last, _, first = text.partition(",")
        first, last = first.split(), last.split()
    else:
        parts = text.split()
        first, last = parts[:-1], parts[-1:]
    if not first or not last or len(first) + len(last) > 5:
        return []
    f, l = " ".join(first), " ".join(last)
    forms = [f"{f} {l}", f"{l}, {f}"]
    if len(first) > 1:
        forms += [f"{first[0]} {l}", f"{l}, {first[0]}"]
    return [x for x in forms if norm(x).lower() != norm(text).lower()]


def spaced_pattern(chars):
    """Regex that finds a number however it is spaced: 780-555-0100, (780) 555 0100 and so on."""
    return re.compile(r"(?<!\w)\(?" + r"[\s\-().]{0,2}".join(map(re.escape, chars)) + r"(?!\w)", re.I)


def find(doc, extra):
    items = {}  # (group, key) -> item

    def already(page, rects):
        """True if something found before is at the same place."""
        return any(o["page"] == page.number + 1 and any(abs(fitz.Rect(q) & r) > 0.5 * min(abs(fitz.Rect(q)), abs(r)) for q in o["rects"] for r in rects)
                   for it in items.values() for o in it["occurrences"])

    def add(group, text, page, rects, context):
        text = norm(text)
        if not text or not rects:
            return
        key = (group, norm_key(group, text))
        item = items.get(key)
        if item is None:
            item = items[key] = {"group": group, "text": text, "context": context, "occurrences": []}
        item["occurrences"].append({"page": page.number + 1, "rects": [[round(v, 2) for v in r] for r in rects],
                                    "visible": is_visible(page, rects)})

    ai = [a for a in extra.get("ai", []) if isinstance(a, dict) and a.get("text", "").strip()]
    terms = [t for t in extra.get("terms", []) if isinstance(t, str) and t.strip()]

    listed = {(a.get("group"), norm(a["text"]).lower()) for a in ai}
    for a in [a for a in ai if a.get("group") == "name"]:
        for form in name_forms(norm(a["text"])):
            if ("name", form.lower()) not in listed:
                listed.add(("name", form.lower()))
                ai.append({"group": "name", "text": form})

    unread = []  # pages that are mostly a picture, with almost no text to search
    ranges = {}  # page number -> character ranges already reported
    for page in doc:
        say(f"PROGRESS {page.number + 1} {doc.page_count}")
        text, spans = page_text_index(page)
        if len(text.split()) < 15 and any(abs(fitz.Rect(i["bbox"]) & page.rect) > abs(page.rect) * 0.4 for i in page.get_image_info()):
            unread.append(page.number + 1)
        used = ranges[page.number] = []  # so one number is not listed twice

        def free(s, e):
            return all(e <= a or s >= b for a, b in used)

        def context_of(s, e):
            a = max(0, s - 40)
            b = min(len(text), e + 40)
            return norm(text[a:b])

        def take(group, s, e):
            matched = text[s:e]
            used.append((s, e))
            add(group, matched, page, rects_for(page, spans, s, e, matched), context_of(s, e))

        for wd in page.widgets() or []:
            val = wd.field_value
            if isinstance(val, str) and re.fullmatch(r"\d{3}[ \-]?\d{3}[ \-]?\d{3}", val.strip()) \
                    and FIELD_SIN_RE.search(f"{wd.field_name or ''} {wd.field_label or ''}"):
                hit = next((m for m in SIN_RE.finditer(text) if m.group() == val.strip() and free(m.start(), m.end())
                            and any(s <= m.start() < e and fitz.Rect(wd.rect).intersects(r) for s, e, r in spans)), None)
                if hit:
                    take("sin", hit.start(), hit.end())
        for m in EMAIL_RE.finditer(text):
            take("email", m.start(), m.end())
        for m in BANK_RE.finditer(text):
            if free(m.start(), m.end()):
                take("bank", m.start(), m.end())
        for m in CARD_RE.finditer(text):
            digits = re.sub(r"\D", "", m.group())
            if 13 <= len(digits) <= 19 and luhn_ok(digits) and free(m.start(), m.end()):
                take("card", m.start(), m.end())
        for m in SIN_RE.finditer(text):
            if not free(m.start(), m.end()):
                continue
            digits = "".join(m.groups())
            before = text[max(0, m.start() - 60):m.start()]
            if MONEY_NEAR.search(before):
                continue
            # The label only counts for the first number after it, not for every number nearby.
            label = None
            for label in SIN_WORD_RE.finditer(before):
                pass
            labelled = label is not None and not SIN_RE.search(before[label.end():])
            if labelled or (luhn_ok(digits) and digits[0] not in "08" and (" " in m.group() or "-" in m.group() or labelled)):
                take("sin", m.start(), m.end())
            elif luhn_ok(digits) and digits[0] not in "08":
                take("id", m.start(), m.end())  # 9 digits that pass the SIN check but are not labelled
        for m in ACCOUNT_RE.finditer(text):
            s, e = m.start(1), m.end(1)
            if len(re.sub(r"\D", "", m.group(1))) >= 5 and free(s, e):
                take("bank", s, e)
        for m in PHONE_RE.finditer(text):
            if free(m.start(), m.end()):
                take("phone", m.start(), m.end())
        for m in ID_RE.finditer(text):
            s, e = m.start(1), m.end(1)
            val = m.group(1).strip()
            if len(re.sub(r"\D", "", val)) >= 5 and not re.fullmatch(r"(19|20)\d\d", val) and free(s, e):
                take("id", s, s + len(m.group(1).rstrip()))
        for parts, rects, before in digit_chains(page):
            digits = "".join(parts)
            if len(digits) != 9 or not (luhn_ok(digits) or SIN_WORD_RE.search(before)):
                continue
            # Three separate amounts can also add up to 9 digits, so they need the label.
            if len(set(map(len, parts))) != 1 or not (SIN_WORD_RE.search(before) or len(parts) == 9):
                continue
            if already(page, rects):
                continue
            add("sin", f"{digits[:3]} {digits[3:6]} {digits[6:]}", page, rects, f"{before} {digits}")
        # Text the AI found (names, addresses, birth dates), and your own words. Search the whole page.
        for entry in ai + [{"group": "term", "text": t} for t in terms]:
            group = entry.get("group") if entry.get("group") in GROUPS else "name"
            for line in [l for l in str(entry["text"]).split("\n") if l.strip()]:
                if len(line.strip()) < 2:
                    continue
                chars = re.sub(r"[\s\-().]", "", line)
                pattern = flexible_pattern(line)
                if group in ("sin", "bank", "id", "phone") and len(chars) >= 5 and any(c.isdigit() for c in chars):
                    pattern = spaced_pattern(chars)  # a saved number can be printed with other spaces or dashes
                for m in pattern.finditer(text):
                    if group != "term" and not free(m.start(), m.end()):
                        continue
                    take(group, m.start(), m.end())

        for m in DATE_RE.finditer(text):
            if not free(m.start(), m.end()):
                continue
            # A birth date is the first date after a word like "birth" on the same line.
            line_start = text.rfind("\n", 0, m.start()) + 1
            before = text[line_start:m.start()]
            kw = None
            for kw in BIRTH_RE.finditer(before):
                pass
            is_birth = kw is not None and not DATE_RE.search(before[kw.end():])
            take("birth" if is_birth else "date", m.start(), m.end())
        for m in STREET_RE.finditer(text):
            if free(m.start(), m.end()):
                take("address", m.start(), m.end())
        for m in POSTAL_RE.finditer(text):
            if free(m.start(), m.end()):
                take("address", m.start(), m.end())

    # A number found once with its label is private everywhere, also where it has no label.
    known = [(i["group"], i["text"]) for i in items.values() if i["group"] in ("sin", "card", "bank", "id", "phone")]
    for page in doc:
        text, spans = page_text_index(page)
        used = ranges[page.number]
        for group, value in known:
            chars = re.sub(r"[\s\-().]", "", value)
            if len(chars) < 6:
                continue
            for m in spaced_pattern(chars).finditer(text):
                s, e = m.span()
                if all(e <= a or s >= b for a, b in used):
                    used.append((s, e))
                    rects = rects_for(page, spans, s, e, m.group())
                    if already(page, rects):
                        continue
                    add(group, value, page, rects, norm(text[max(0, s - 40):e + 40]))

    # Shape the result for the page: one entry per distinct piece of text, grouped.
    out_groups = []
    counter = 0
    for g in ORDER:
        group_items = [i for i in items.values() if i["group"] == g]
        if not group_items:
            continue
        group_items.sort(key=lambda i: (i["occurrences"][0]["page"], i["occurrences"][0]["rects"][0][1]))
        heading, label, checked = GROUPS[g]
        entries = []
        for it in group_items:
            counter += 1
            pages = sorted({o["page"] for o in it["occurrences"]})
            entries.append({
                "id": f"i{counter}",
                "text": it["text"],
                "count": len(it["occurrences"]),
                "hidden": sum(1 for o in it["occurrences"] if not o["visible"]),
                "pages": pages,
                "context": it["context"],
                # Part of an address with no number in it ("Alberta") is on most forms, so it is not ticked.
                "checked": checked and not (g == "address" and not re.search(r"\d", it["text"])),
                "label": label,
                "occurrences": it["occurrences"],
            })
        out_groups.append({"id": g, "name": heading, "items": entries})
    return {"groups": out_groups, "pages": doc.page_count, "unread": unread}


# ---------------------------------------------------------------- removing for real

def fit_label(rect, label):
    """Font size so the label fits in the box, or no label if the box is too small."""
    h = rect.height
    size = min(8.0, max(0.0, h * 0.7))
    if size < 4:
        return None, 0
    width = fitz.get_text_length(label, fontname="helv", fontsize=size)
    if width > rect.width - 1:
        size = size * (rect.width - 1) / width
        if size < 4:
            short = "removed"
            size = min(8.0, h * 0.7)
            if fitz.get_text_length(short, fontname="helv", fontsize=size) > rect.width - 1:
                return None, 0
            return short, size
    return label, size


TEXT_FIELDS = ("Text", "ComboBox", "ListBox")


def secret_in(value, secrets):
    """True if the value holds any of the removed texts, also when a number is spaced differently."""
    v = norm(value).lower()
    if not v:
        return False
    for s in secrets:
        n = norm(s).lower()
        if n and n in v:
            return True
        digits = re.sub(r"[\s\-().]", "", n)
        if len(digits) >= 7 and digits.isdigit() and digits in re.sub(r"[\s\-().]", "", v):
            return True
    return False


def same_place(field, box):
    """True if a box covers a good part of a form field, not just touches its edge."""
    both = fitz.Rect(field) & box
    return not both.is_empty and abs(both) > 0.3 * min(abs(fitz.Rect(field)), abs(box))


def forget_field(doc, xref):
    """Empties a form field and the parent it shares its answer with (one answer shown in several places)."""
    for _ in range(10):
        for key in ("V", "DV", "RV"):
            if doc.xref_get_key(xref, key)[0] != "null":
                doc.xref_set_key(xref, key, "null")
        kind, parent = doc.xref_get_key(xref, "Parent")
        if kind != "xref":
            return
        xref = int(parent.split()[0])


def clean_hidden_data(doc, secrets):
    """Removes copies that are never shown on a page: XFA form data, attachments, bookmarks,
    screen reader descriptions and document details."""
    cat = doc.pdf_catalog()
    kind, val = doc.xref_get_key(cat, "AcroForm")
    owner, prefix = (int(val.split()[0]), "") if kind == "xref" else (cat, "AcroForm/")
    if kind in ("xref", "dict") and doc.xref_get_key(owner, prefix + "XFA")[0] != "null":
        doc.xref_set_key(owner, prefix + "XFA", "null")
    attachments = list(doc.embfile_names())
    for name in attachments:
        doc.embfile_del(name)
    toc = doc.get_toc(simple=True)
    if any(secret_in(t[1], secrets) for t in toc):
        doc.set_toc([[t[0], "Removed" if secret_in(t[1], secrets) else t[1], t[2]] for t in toc])
    for xref in range(1, doc.xref_length()):
        for key in ("ActualText", "Alt", "E", "TU", "V", "DV", "RV"):
            try:
                kind, val = doc.xref_get_key(xref, key)
            except Exception:  # noqa: BLE001
                break
            if kind == "string" and secret_in(val, secrets):
                doc.xref_set_key(xref, key, "null")
    meta = dict(doc.metadata or {})
    dirty = [k for k, v in meta.items() if isinstance(v, str) and secret_in(v, secrets)]
    if dirty:
        doc.set_metadata({k: ("" if k in dirty else v) for k, v in meta.items()})
    if dirty or secret_in(doc.get_xml_metadata() or "", secrets):
        doc.del_xml_metadata()
    return len(attachments)


def redact(doc, plan):
    labels_on = plan.get("labels", True)
    chosen = plan.get("items", [])
    extra = [t for t in plan.get("extra", []) if t.strip()]
    secrets = [c["text"] for c in chosen] + extra
    drawn = []  # (page number, rect) of every black box, to check afterwards that it can be seen
    hidden = 0
    missing = []

    per_page = {}
    for item in chosen:
        for occ in item["occurrences"]:
            for r in occ["rects"]:
                per_page.setdefault(occ["page"] - 1, []).append((fitz.Rect(r), item.get("label", "removed"), occ.get("visible", True)))
    for t in extra:
        count = 0
        for page in doc:
            text, spans = page_text_index(page)
            for m in flexible_pattern(t).finditer(text):
                rects = rects_for(page, spans, m.start(), m.end(), m.group())
                seen = is_visible(page, rects)
                per_page.setdefault(page.number, []).extend((r, "removed", seen) for r in rects)
                count += 1
        if not count:
            missing.append(t)

    shared = set()  # names of fields whose answer is removed: other places showing the same answer go too
    for page in doc:
        for wd in page.widgets() or []:
            if wd.field_type_string in TEXT_FIELDS and isinstance(wd.field_value, str) and wd.field_name:
                if secret_in(wd.field_value, secrets) or (wd.field_value.strip() and any(
                        same_place(wd.rect, r) for r, _, _ in per_page.get(page.number, []))):
                    shared.add(wd.field_name)

    for page in doc:
        say(f"PROGRESS {page.number + 1} {doc.page_count}")
        boxes = per_page.get(page.number, [])
        # Form fields are drawn on top of the page, so a black box under one cannot be seen.
        # The field is taken out, and the box goes where it was.
        for xref in [w.xref for w in page.widgets() or [] if w.field_type_string in TEXT_FIELDS and w.field_name in shared]:
            wd = page.load_widget(xref)
            field = fitz.Rect(wd.rect)
            over = [b for b in boxes if same_place(field, b[0])]
            seen = any(b[2] for b in over) if over else is_visible(page, [field])
            boxes = [b for b in boxes if b not in over] + [(field, over[0][1] if over else "removed", seen)]
            forget_field(doc, xref)
            page.delete_widget(wd)

        # First the text. A thin strip through the middle of the line is enough to delete it, and does
        # not take words from the lines just above and below.
        for r, _, _ in boxes:
            if r.width >= r.height * 0.8:
                mid, h = (r.y0 + r.y1) / 2, max(0.5, r.height * 0.1)
                strip = fitz.Rect(r.x0 + 0.3, mid - h, r.x1 - 0.3, mid + h)
            else:  # text running up or down the page, or one narrow digit
                mid, w = (r.x0 + r.x1) / 2, max(0.5, r.width * 0.1)
                strip = fitz.Rect(mid - w, r.y0 + 0.3, mid + w, r.y1 - 0.3)
            page.add_redact_annot(strip, fill=False, cross_out=False)
        if boxes:
            page.apply_redactions(images=fitz.PDF_REDACT_IMAGE_NONE, graphics=fitz.PDF_REDACT_LINE_ART_NONE,
                                  text=fitz.PDF_REDACT_TEXT_REMOVE)
            # If anything is still there, take out everything that touches the box.
            rest = [r for r, _, _ in boxes if any(r.contains((fitz.Point(w[0], w[1]) + fitz.Point(w[2], w[3])) / 2) for w in page.get_text("words"))]
            for r in rest:
                page.add_redact_annot(r, fill=False, cross_out=False)
            if rest:
                page.apply_redactions(images=fitz.PDF_REDACT_IMAGE_NONE, graphics=fitz.PDF_REDACT_LINE_ART_NONE,
                                      text=fitz.PDF_REDACT_TEXT_REMOVE)
        # Then the black boxes, which also black out the pixels of pictures (scans) under them.
        # Hidden text gets no box, because a box would cover something else.
        pictures = [fitz.Rect(i["bbox"]) for i in page.get_image_info()]
        shown = [b for b in boxes if b[2]]
        hidden += len(boxes) - len(shown)
        for r, label, _ in shown:
            if any(p.intersects(r) for p in pictures):
                r = r + (-2.5, -2, 2.5, 2)  # a little extra so scanned letters are fully covered
            elif r.width >= r.height * 0.8:
                r = fitz.Rect(r.x0 - 1, r.y0 + r.height * 0.1, r.x1 + 1, r.y1)
            text, size = fit_label(r, label) if labels_on else (None, 0)
            if text:
                page.add_redact_annot(r, text=text, fontname="helv", fontsize=size, align=fitz.TEXT_ALIGN_CENTER,
                                      fill=(0, 0, 0), text_color=(1, 1, 1), cross_out=False)
            else:
                page.add_redact_annot(r, fill=(0, 0, 0), cross_out=False)
            drawn.append((page.number, r))
        if shown:
            page.apply_redactions(images=fitz.PDF_REDACT_IMAGE_PIXELS, graphics=fitz.PDF_REDACT_LINE_ART_NONE,
                                  text=fitz.PDF_REDACT_TEXT_NONE)
        # Notes and comments that mention removed text are deleted.
        for annot in list(page.annots() or []):
            if secret_in((annot.info or {}).get("content", ""), secrets):
                page.delete_annot(annot)

    attachments = clean_hidden_data(doc, secrets) if secrets else 0
    return secrets, {"boxes": len(drawn), "hidden": hidden, "missing": missing, "attachments": attachments}, drawn


def unseen_boxes(path, drawn):
    """Pages where a black box was made but cannot be seen in the finished file."""
    doc = fitz.open(path)
    pages = set()
    for number, r in drawn:
        pix = doc[number].get_pixmap(matrix=fitz.Matrix(2, 2), clip=on_screen(doc[number], r), colorspace=fitz.csGRAY)
        if not pix.samples or sum(1 for v in pix.samples if v < 90) < len(pix.samples) * 0.45:
            pages.add(number + 1)
    doc.close()
    return sorted(pages)


def raw_patterns(secret):
    """How a removed text could look inside the file's own data, as plain text or UTF-16."""
    n = norm(secret)
    digits = re.sub(r"[\s\-().]", "", n)
    out = []
    if digits.isdigit() and len(digits) >= 7:
        out.append(re.compile(rb"(?<![\d.])" + rb"[ \-]?".join(re.escape(c.encode()) for c in digits) + rb"(?![\d.])"))
        forms = {digits, n}
    elif len(n) >= 5:
        out.append(re.compile(rb"(?<!\w)" + re.escape(n.encode("utf-8")) + rb"(?!\w)", re.I))
        forms = {n}
    else:
        return []
    for f in forms:
        wide = f.encode("utf-16-be")
        out.append(re.compile(re.escape(wide)))
        out.append(re.compile(re.escape(wide.hex().encode()), re.I))
    return out


def still_present(path, secrets):
    """Opens the finished file again and looks for every removed item: in the text of the pages,
    in form answers, comments and details, and in all the data inside the file."""
    doc = fitz.open(path)
    pages = []
    others = [str(v) for v in (doc.metadata or {}).values() if v]
    for p in doc:
        pages.append(page_text_index(p)[0])
        others += [w.field_value for w in p.widgets() or [] if isinstance(w.field_value, str)]
        others += [(a.info or {}).get("content", "") for a in p.annots() or []]
    blobs = []
    for xref in range(1, doc.xref_length()):
        try:
            head = doc.xref_object(xref, compressed=True)
            if "/Subtype/Image" in head or "/FontFile" in head or "/FontDescriptor" in head:
                continue
            blobs.append(head.encode("utf-8", "replace"))
            if doc.xref_is_stream(xref) and "/Length1 " not in head:
                blobs.append(doc.xref_stream(xref) or b"")
        except Exception:  # noqa: BLE001
            continue
    left = []
    for s in secrets:
        if not norm(s):
            continue
        # On the pages, match whole words only: removing "Ann" does not have to remove "Annual".
        digits = re.sub(r"[\s\-().]", "", norm(s))
        pats = [flexible_pattern(s)]
        if len(digits) >= 7 and digits.isdigit():
            pats.append(re.compile(r"(?<!\d)" + r"[\s\-().]{0,2}".join(digits) + r"(?!\d)"))
        if any(p.search(t) for p in pats for t in pages + others) or any(p.search(b) for p in raw_patterns(s) for b in blobs):
            left.append(s)
    doc.close()
    return left


def main():
    if len(sys.argv) < 4:
        fail("Usage: pdf_doc.py model|find|redact ...")
    cmd = sys.argv[1]
    try:
        doc = fitz.open(sys.argv[2])
    except Exception as e:  # noqa: BLE001
        fail(f"This file could not be opened as a PDF. {e}")
    if doc.needs_pass:
        fail("This PDF is password protected. Remove the password and try again.")
    if cmd == "model":
        with open(sys.argv[3], "w", encoding="utf-8") as f:
            json.dump(doc_model(doc), f, ensure_ascii=False)
    elif cmd == "find":
        with open(sys.argv[3], encoding="utf-8") as f:
            extra = json.load(f)
        with open(sys.argv[4], "w", encoding="utf-8") as f:
            json.dump(find(doc, extra), f, ensure_ascii=False)
    elif cmd == "redact":
        with open(sys.argv[3], encoding="utf-8") as f:
            plan = json.load(f)
        out = sys.argv[4]
        secrets, result, drawn = redact(doc, plan)
        # garbage=3 throws away the old, now unused text so it cannot be recovered from the file.
        doc.save(out, garbage=3, deflate=True, clean=True)
        left = still_present(out, secrets)
        say("RESULT " + json.dumps({**result, "left": left, "unseen": unseen_boxes(out, drawn)}, ensure_ascii=False))
    else:
        fail(f"Unknown command {cmd}")


if __name__ == "__main__":
    main()
