"""Tests for the Redactor in helpers/pdf_doc.py. Every number and name here is made up;
046 454 286 is the usual sample number that passes the check digit."""
import contextlib
import io
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "helpers"))
import pdf_doc  # noqa: E402

fitz = pdf_doc.fitz
SIN = "046 454 286"
LABEL = "Social insurance number (SIN)"


def field(page, rect, name, value, **kw):
    w = fitz.Widget()
    w.field_type, w.field_name, w.rect, w.field_value = fitz.PDF_WIDGET_TYPE_TEXT, name, fitz.Rect(rect), value
    w.text_fontsize = 10
    for k, v in kw.items():
        setattr(w, k, v)
    page.add_widget(w)


def new_page(doc=None):
    doc = doc or fitz.open()
    return doc, doc.new_page()


class RedactTest(unittest.TestCase):
    def find(self, doc, **extra):
        with contextlib.redirect_stdout(io.StringIO()):
            found = pdf_doc.find(fitz.open("pdf", doc.tobytes()), {"ai": [], "terms": [], **extra})
        return {g["id"]: g["items"] for g in found["groups"]}, found

    def redact(self, doc, typed=(), **extra):
        """Finds and removes everything. Checks the result the way the tool does."""
        groups, _ = self.find(doc, **extra)
        src = fitz.open("pdf", doc.tobytes())
        plan = {"labels": True, "items": [i for g in groups.values() for i in g], "extra": list(typed)}
        with contextlib.redirect_stdout(io.StringIO()):
            secrets, result, drawn = pdf_doc.redact(src, plan)
        tmp = tempfile.NamedTemporaryFile(suffix=".pdf", delete=False)
        tmp.close()
        self.addCleanup(os.unlink, tmp.name)
        src.save(tmp.name, garbage=3, deflate=True, clean=True)
        self.assertEqual(pdf_doc.still_present(tmp.name, secrets), [])
        self.assertEqual(pdf_doc.unseen_boxes(tmp.name, drawn), [])
        return fitz.open(tmp.name), groups, result

    def text(self, doc, n=0):
        return " ".join(doc[n].get_text().split())

    def test_box_is_seen_over_a_coloured_form_field(self):
        doc, page = new_page()
        page.insert_text((50, 100), LABEL)
        field(page, (250, 85, 400, 105), "sin", SIN, fill_color=(.85, .9, 1))
        out, _, result = self.redact(doc)
        self.assertEqual(result["boxes"], 1)
        pix = out[0].get_pixmap(clip=(252, 87, 398, 103), colorspace=fitz.csGRAY)
        self.assertGreater(sum(v < 90 for v in pix.samples) / len(pix.samples), 0.5)

    def test_hidden_copies_are_counted_apart_and_removed(self):
        doc = fitz.open()
        for i in range(3):
            page = doc.new_page()
            page.insert_text((50, 100), LABEL)
            page.insert_text((250, 100), SIN, render_mode=0 if i == 0 else 3)
        out, groups, result = self.redact(doc)
        self.assertEqual((groups["sin"][0]["count"], groups["sin"][0]["hidden"]), (3, 2))
        self.assertEqual((result["boxes"], result["hidden"]), (1, 2))
        self.assertNotIn("454", self.text(out, 1))

    def test_lines_above_and_below_stay(self):
        doc, page = new_page()
        for i, t in enumerate(["Line above should stay", f"SIN: {SIN} and after", "Line below should stay"]):
            page.insert_text((50, 100 + i * 11), t)
        text = self.text(self.redact(doc)[0])
        for t in ("Line above should stay", "and after", "Line below should stay"):
            self.assertIn(t, text)

    def test_rotated_pages(self):
        for angle in (90, 180, 270):
            doc, page = new_page()
            page.insert_text((50, 100), f"SIN: {SIN} after")
            page.set_rotation(angle)
            out, _, result = self.redact(doc)
            self.assertEqual((result["boxes"], result["hidden"]), (1, 0), angle)
            for part in SIN.split():
                self.assertNotIn(part, self.text(out), angle)

    def test_number_split_over_boxes(self):
        doc, page = new_page()
        page.insert_text((50, 100), LABEL)
        for i, c in enumerate(SIN.replace(" ", "")):
            page.insert_text((250 + i * 14, 100), c)
        page.insert_text((50, 200), LABEL)
        for i, c in enumerate(SIN.split()):
            field(page, (250 + i * 50, 185, 290 + i * 50, 205), f"s{i}", c)
        out, groups, _ = self.redact(doc)
        self.assertEqual(groups["sin"][0]["count"], 2)
        self.assertEqual([w for w in out[0].get_text().split() if w.isdigit()], [])
        self.assertEqual(len(list(out[0].widgets())), 0)

    def test_shared_answer_and_xfa_data_are_removed(self):
        doc, page = new_page()
        page.insert_text((50, 40), LABEL)
        for i in range(2):
            field(page, (50, 50 + 40 * i, 200, 70 + 40 * i), "sin", "046454286")
        kids = [w.xref for w in page.widgets()]
        parent, xfa, cat = doc.get_new_xref(), doc.get_new_xref(), doc.pdf_catalog()
        doc.update_object(parent, "<</FT/Tx/T(sin)/V(046454286)/DV(046454286)/Kids[%d 0 R %d 0 R]>>" % tuple(kids))
        for x in kids:
            for key in ("V", "T", "FT"):
                doc.xref_set_key(x, key, "null")
            doc.xref_set_key(x, "Parent", f"{parent} 0 R")
        doc.update_object(xfa, "<<>>")
        doc.update_stream(xfa, b"<xfa><SIN>046454286</SIN></xfa>")
        doc.xref_set_key(cat, "AcroForm/Fields", f"[{parent} 0 R]")
        doc.xref_set_key(cat, "AcroForm/XFA", f"{xfa} 0 R")
        self.assertEqual(self.redact(doc)[2]["boxes"], 2)

    def test_the_final_check_looks_inside_the_file(self):
        doc, _ = new_page()
        x = doc.get_new_xref()
        doc.update_object(x, "<<>>")
        doc.update_stream(x, b"<SIN>046454286</SIN>")
        doc.xref_set_key(doc.pdf_catalog(), "Leftover", f"{x} 0 R")
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "x.pdf")
            doc.save(path)
            self.assertEqual(pdf_doc.still_present(path, [SIN]), [SIN])

    def test_tax_lines_are_not_ids_or_addresses(self):
        doc, page = new_page()
        for i, t in enumerate(["Federal tax 40427 12345 67", "Add lines 10 to 14 and place the total 23456 in this place",
                               "Claim 30000 15705 00", "Employee contributions 30800 3754 45", "Net income 23600 54321 00"]):
            page.insert_text((50, 60 + i * 20), t)
        self.assertEqual(self.find(doc)[0], {})

    def test_ids_accounts_and_addresses_are_found(self):
        doc, page = new_page()
        for i, t in enumerate(["Policy number: AB 1234567", "Account number 1234567", "Address 12 Elm Street NW",
                               "10123 104 Ave NW", "Client no. 55512345", "T5J 0N3"]):
            page.insert_text((50, 60 + i * 20), t)
        groups = {k: [i["text"] for i in v] for k, v in self.find(doc)[0].items()}
        self.assertEqual(groups["id"], ["AB 1234567", "55512345"])
        self.assertEqual(groups["bank"], ["1234567"])
        self.assertEqual(groups["address"], ["12 Elm Street NW", "10123 104 Ave NW", "T5J 0N3"])

    def test_names_in_other_orders_and_numbers_without_labels(self):
        doc, page = new_page()
        page.insert_text((50, 60), "Jane Q Smith")
        page.insert_text((50, 80), "SMITH, JANE")
        page.insert_text((50, 100), "Account number 1234567")
        page = doc.new_page()
        page.insert_text((50, 60), "Sent to 1234567")
        out, groups, _ = self.redact(doc, ai=[{"group": "name", "text": "Jane Q Smith"}])
        self.assertEqual(groups["bank"][0]["pages"], [1, 2])
        self.assertNotIn("SMITH", self.text(out))

    def test_saved_details_are_found_however_they_are_spaced(self):
        doc, page = new_page()
        page.insert_text((50, 60), "Reached at (780) 555.0100 about 12345 6789")
        saved = [{"group": "phone", "text": "780-555-0100"}, {"group": "id", "text": "12345-6789"}]
        groups, _ = self.find(doc, ai=saved)
        self.assertEqual({k: v[0]["count"] for k, v in groups.items()}, {"phone": 1, "id": 1})
        out, _, _ = self.redact(doc, ai=saved)
        self.assertEqual(self.text(out).split(" about")[0].replace("  ", " "), "Reached at")

    def test_typed_text_that_is_not_there_is_reported(self):
        doc, page = new_page()
        page.insert_text((50, 60), "Hello Ann, this is the Annual report")
        out, _, result = self.redact(doc, typed=["Ann", "Zebra"])
        self.assertEqual(result["missing"], ["Zebra"])
        self.assertIn("Annual report", self.text(out))

    def test_scan_is_blacked_out_and_picture_pages_are_reported(self):
        doc, page = new_page()
        page.insert_text((50, 100), f"SIN: {SIN}")
        pix = page.get_pixmap(dpi=100)
        scan, page = new_page()
        page.insert_image(page.rect, pixmap=pix)
        self.assertEqual(self.find(scan)[1]["unread"], [1])
        page.insert_text((50, 100), f"SIN: {SIN}", render_mode=3)
        out, _, result = self.redact(scan)
        self.assertEqual(result["boxes"], 1)
        image = fitz.Pixmap(out, out[0].get_images()[0][0])
        z = 100 / 72  # the digits themselves are gone from the picture, not only covered
        self.assertTrue(all(image.pixel(x, y)[0] > 200 for x in range(int(76 * z), int(134 * z)) for y in range(int(91 * z), int(101 * z))))


if __name__ == "__main__":
    unittest.main()
