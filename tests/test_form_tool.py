"""Blank detection on a flat form. Run: python3 -m unittest discover tests (needs PyMuPDF)."""
import contextlib
import io
import json
import pathlib
import sys
import tempfile
import unittest

import fitz

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / "helpers"))
import form_tool  # noqa: E402

# A one-page waiver. Line spacing is tight, so each caption's box overlaps the blank above it.
LINES = [
    (72, 190, "I ____________________________________ understand and acknowledge that:"),
    (99, 203.5, "(Name of Registrant)"),
    (72, 460, "Transit Service, I, _______________________________________________"),
    (315, 473.5, "(Name of Registrant)"),
    (72, 595, "Signed at the City on the _______ day of ____________________, 202____ in the"),
    (72, 608.5, "presence of one witness."),
    (72, 649, "_" * 39),
    (323, 649, "_" * 39),
    (121, 662.5, "Signature of Registrant"),
    (379, 662.5, "Signature of Witness"),
    (72, 690, "_" * 39),
    (323, 690, "_" * 39),
    (110, 703.5, "Printed Name of Registrant"),
    (368, 703.5, "Printed Name of Witness"),
]


class FindBlanks(unittest.TestCase):
    def test_waiver_layout(self):
        doc = fitz.open()
        page = doc.new_page(width=612, height=792)
        for x, y, text in LINES:
            page.insert_text((x, y), text, fontname="tiro", fontsize=11)
        fields = form_tool.analyze(doc)["fields"]
        self.assertEqual(
            [(f["kind"], f["label"]) for f in fields],
            [
                ("text", "Name of Registrant (1 of 2)"),
                ("text", "Name of Registrant (2 of 2)"),
                ("text", "Day"),
                ("text", "Month"),
                ("text", "Year, digits after the printed 202"),
                ("signature", "Signature of Registrant"),
                ("signature", "Signature of Witness"),
                ("text", "Printed Name of Registrant"),
                ("text", "Printed Name of Witness"),
            ],
        )
        year = fields[4]["rect"]
        self.assertGreater(year[0], page.search_for("202")[0].x1 - 1, "the year blank starts after the printed 202")

    def test_drawn_lines(self):
        doc = fitz.open()
        page = doc.new_page(width=612, height=792)
        page.insert_text((72, 100), "Phone", fontsize=11)
        page.draw_line((110, 102), (300, 102))
        page.insert_text((150, 112), "(daytime)", fontsize=11)  # caption under the line
        page.insert_text((72, 200), "An underlined sentence", fontsize=11)
        page.draw_line((72, 202), (200, 202))
        self.assertEqual([f["label"] for f in form_tool.analyze(doc)["fields"]], ["Phone"])

    def test_printed_blanks_beside_real_fields(self):
        doc = fitz.open()
        page = doc.new_page(width=612, height=792)
        page.insert_text((72, 100), "Name", fontsize=11)
        page.draw_line((110, 102), (300, 102))  # this line has a real field on it
        field(page, (110, 86, 300, 102), "name")
        page.draw_line((72, 200), (540, 200))  # a line across the page
        page.insert_text((72, 230), "Income", fontsize=11)
        page.draw_line((130, 232), (250, 232))  # part of a table
        page.draw_line((72, 400), (280, 400))
        page.insert_text((72, 411), "Signature of applicant", fontsize=9)
        page.insert_text((320, 400), "Date: ______________", fontsize=11)
        a = form_tool.analyze(doc)
        self.assertEqual([(f["kind"], f["label"], bool(f.get("flat"))) for f in a["fields"]],
                         [("text", "Name", False), ("signature", "Signature of applicant", True), ("text", "Date", True)])
        self.assertFalse(a["flat"])
        self.assertEqual(a["fields"][1]["dateField"], a["fields"][2]["id"])

    def test_date_formats(self):
        doc = fitz.open()
        page = doc.new_page(width=612, height=792)
        page.insert_text((72, 100), "Date signed", fontsize=11)
        field(page, (150, 86, 250, 102), "a")
        page.insert_text((255, 100), "(DD/MM/YYYY)", fontsize=11)  # to the right of the box
        page.insert_text((72, 200), "Start date", fontsize=11)
        field(page, (150, 186, 250, 202), "b")
        box = next(w for w in page.widgets() if w.field_name == "b")
        doc.xref_set_key(box.xref, "AA", '<</F<</S/JavaScript/JS(AFDate_FormatEx\\("mmm d, yyyy"\\);)>>>>')
        page.insert_text((72, 300), "End date", fontsize=11)
        field(page, (150, 286, 250, 302), "c")
        hints = [(f["dateHint"], f.get("formDateHint")) for f in form_tool.analyze(doc)["fields"]]
        self.assertEqual(hints, [("DD/MM/YYYY", "DD/MM/YYYY"), ("mmm d, yyyy", "DD/MM/YYYY"), ("", "DD/MM/YYYY")])


def field(page, rect, name, **kw):
    w = fitz.Widget()
    w.field_type, w.field_name, w.rect = fitz.PDF_WIDGET_TYPE_TEXT, name, fitz.Rect(rect)
    w.text_fontsize = 11
    for k, v in kw.items():
        setattr(w, k, v)
    page.add_widget(w)


class Fill(unittest.TestCase):
    def fill(self, doc, answers):
        with tempfile.TemporaryDirectory() as d:
            src, out = f"{d}/in.pdf", f"{d}/out.pdf"
            doc.save(src)
            items = []
            for f in form_tool.analyze(fitz.open(src))["fields"]:
                if f["label"] in answers:
                    items.append({**f, "value": answers[f["label"]]})
            self.assertEqual(len(items), len(answers))
            said = io.StringIO()
            with contextlib.redirect_stdout(said):
                form_tool.fill(src, {"fields": items}, out)
            result = json.loads(said.getvalue().split("RESULT ", 1)[1])
            report = form_tool.verify(src, out, {"fields": items, "touched": result["touched"]})
            filled = fitz.open("pdf", pathlib.Path(out).read_bytes())
            return filled, {p["label"] for p in result["doesNotFit"]}, report

    def form(self):
        doc = fitz.open()
        page = doc.new_page(width=612, height=792)
        page.insert_text((72, 100), "City", fontsize=11)
        field(page, (110, 86, 200, 102), "city")
        page.insert_text((72, 150), "Reason", fontsize=11)
        field(page, (130, 136, 330, 176), "reason", field_flags=4096)
        page.insert_text((72, 250), "Street ________________", fontsize=11)
        return doc

    def test_answers_that_fit(self):
        out, bad, report = self.fill(self.form(), {"City": "Edmonton", "Reason": "A short reason", "Street": "12 Elm St NW"})
        self.assertEqual(bad, set())
        self.assertTrue(report["ok"], report)
        self.assertIn("12 Elm St NW", out[0].get_text())

    def test_smaller_letters_make_it_fit(self):
        _, bad, report = self.fill(self.form(), {"City": "Saint-Louis-du-Ha! Ha!", "Street": "10123 Whitemud Drive NW"})
        self.assertEqual(bad, set())
        self.assertTrue(report["ok"], report)

    def test_answers_that_do_not_fit_are_reported(self):
        long = "a long answer that goes on and on " * 12
        _, bad, _ = self.fill(self.form(), {"City": long, "Reason": long, "Street": "\u0141ukasz street"})
        self.assertEqual(bad, {"City", "Reason", "Street"})

    def test_long_answer_in_an_empty_printed_box(self):
        doc = fitz.open()
        page = doc.new_page(width=612, height=792)
        page.insert_text((72, 90), "Comments", fontsize=11)
        page.draw_rect(fitz.Rect(72, 100, 372, 135))
        out, bad, report = self.fill(doc, {"Comments": "word " * 30 + "last"})
        self.assertEqual(bad, set())
        self.assertIn("last", out[0].get_text())
        self.assertTrue(report["ok"], report)


if __name__ == "__main__":
    unittest.main()
