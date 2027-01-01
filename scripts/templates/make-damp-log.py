"""Build the free damp and mould report log: an Excel workbook and a one-page A4 PDF.

Usage:  python3 scripts/templates/make-damp-log.py      (needs: pip install openpyxl reportlab)
Writes: src/assets/downloads/damp-mould-report-log.xlsx and .pdf
The files are only published once the post is live (src/pages/downloads/[file].ts).
"""
import os
from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation
from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas

REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
OUT = os.path.join(REPO, "src", "assets", "downloads")
YESNO = '"Yes,No"'

# (group, heading, width, kind, made-up example)
COLS = [
    ("Report", "Reference", 12, "text", "EXAMPLE-001"),
    ("Report", "Property", 24, "text", "Flat 2, 1 Example Street (made up)"),
    ("Report", "Room", 16, "text", "Back bedroom"),
    ("Report", "Date reported", 14, "date", "02/11/2026"),
    ("Report", "Time reported", 11, "text", "09:10"),
    ("Report", "How reported", 14, "text", "Email"),
    ("Report", "What the tenant described", 38, "text", "Black spots on the outside wall behind the bed. Wall feels wet after rain."),
    ("Photos", "Photos received?", 12, "yesno", "Yes"),
    ("Photos", "Where photos are stored", 26, "text", "Property folder > Repairs > EXAMPLE-001"),
    ("Priority", "Urgent?", 10, "yesno", "Yes"),
    ("Priority", "Why, or why not", 30, "text", "Tenant raised a health concern, so inspect within two days. No water near electrics."),
    ("Priority", "Health concern raised? (Yes or No only)", 16, "yesno", "Yes"),
    ("First reply", "First reply: date", 14, "date", "02/11/2026"),
    ("First reply", "First reply: time", 11, "text", "10:05"),
    ("Inspection", "Inspection booked for", 14, "date", "04/11/2026"),
    ("Inspection", "Inspection completed", 14, "date", "04/11/2026"),
    ("Inspection", "Likely cause", 32, "text", "Rain getting in through a cracked gutter joint. Cold wall may be adding condensation."),
    ("Inspection", "Who assessed it", 20, "text", "A. Surveyor (made up)"),
    ("Work", "Work agreed", 32, "text", "Replace gutter joint. Clean mould. Recheck wall once dry."),
    ("Work", "Contractor", 20, "text", "Example Roofing (made up)"),
    ("Work", "Target date", 14, "date", "11/11/2026"),
    ("Updates", "Tenant updated: dates", 24, "text", "2 Nov, 4 Nov, 10 Nov"),
    ("Finish", "Work completed", 14, "date", "10/11/2026"),
    ("Finish", "Follow-up check: date", 14, "date", "22/12/2026"),
    ("Finish", "Follow-up check: what was found", 30, "text", "Wall dry. No new mould. Tenant agrees it has gone."),
]
NOTES = [
    ("How to use this log", True),
    ("Use one row for each report. Add a new row if the problem comes back, and mention the first reference.", False),
    ("Fill in the date and time when things happen, not at the end of the week.", False),
    ("Write what the tenant said, not what you think the cause is. The cause has its own column, with the name of the person who assessed it.", False),
    ("If a tenant mentions a health concern, put Yes. Don't write down or ask for medical details. Don't wait for medical evidence before you act.", False),
    ("If someone is in danger, deal with that first and fill in the log afterwards.", False),
    ("Personal data", True),
    ("This log contains personal data. Limit who can open it, and follow your agency's own rules on how long to keep it.", False),
    ("What this log is not", True),
    ("It helps you keep a clear record. It does not make an agent or landlord compliant with any law, and it is not legal advice.", False),
    ("The Example sheet", True),
    ("Everything on the Example sheet is made up. Delete that sheet when you no longer need it.", False),
    ("Free from aifounderfiles.com. Change it to suit your office.", False),
]

INK, MANILA, SIGNAL = "0E1A2B", "E8DCC0", "C7431D"
thin = Side(style="thin", color="C9C2B2")
BOX = Border(left=thin, right=thin, top=thin, bottom=thin)


def sheet(ws, rows, example):
    ws["A1"] = "MADE-UP EXAMPLE: not a real property, person or job" if example else "Damp and mould report log"
    ws["A1"].font = Font(name="Arial", size=14, bold=True, color=SIGNAL if example else INK)
    ws["A2"] = "Contains personal data: limit access and follow your own retention rules. This log does not make you compliant with any law."
    ws["A2"].font = Font(name="Arial", size=10, italic=True)
    last = 4 + rows
    for i, (group, head, width, kind, ex) in enumerate(COLS, 1):
        col = get_column_letter(i)
        ws.column_dimensions[col].width = width
        g = ws.cell(3, i, group if i == 1 or COLS[i - 2][0] != group else None)
        g.font, g.fill = Font(name="Arial", size=10, bold=True, color="FFFFFF"), PatternFill("solid", fgColor=INK)
        h = ws.cell(4, i, head)
        h.font, h.fill, h.border = Font(name="Arial", size=10, bold=True), PatternFill("solid", fgColor=MANILA), BOX
        h.alignment = Alignment(wrap_text=True, vertical="top")
        for r in range(5, last + 1):
            c = ws.cell(r, i, None)
            c.font, c.border, c.alignment = Font(name="Arial", size=10), BOX, Alignment(wrap_text=True, vertical="top")
            if kind == "date":
                c.number_format = "dd/mm/yyyy"
            if example and r == 5:
                if kind == "date":
                    from datetime import datetime
                    c.value = datetime.strptime(ex, "%d/%m/%Y")
                else:
                    c.value = ex
        if kind == "yesno":
            dv = DataValidation(type="list", formula1=YESNO, allow_blank=True, showErrorMessage=True, errorTitle="Yes or No", error="Please choose Yes or No.")
            dv.add(f"{col}5:{col}{last}")
            ws.add_data_validation(dv)
    ws.row_dimensions[4].height = 44
    ws.freeze_panes = "B5"
    ws.page_setup.orientation, ws.page_setup.paperSize, ws.page_setup.fitToWidth, ws.page_setup.fitToHeight = "landscape", 8, 1, 0
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.print_title_rows = "3:4"


def workbook():
    wb = Workbook()
    wb.active.title = "Log"
    sheet(wb["Log"], 200, False)
    sheet(wb.create_sheet("Example (made up)"), 1, True)
    ws = wb.create_sheet("How to use")
    ws.column_dimensions["A"].width = 100
    for r, (text, bold) in enumerate(NOTES, 1):
        c = ws.cell(r, 1, text)
        c.font, c.alignment = Font(name="Arial", size=12 if bold else 11, bold=bold), Alignment(wrap_text=True, vertical="top")
    wb.save(os.path.join(OUT, "damp-mould-report-log.xlsx"))


def pdf():
    pdfmetrics.registerFont(TTFont("DISP", os.path.join(REPO, "src/assets/fonts/Archivo-Black-w85.ttf")))
    W, H = A4
    M = 13 * mm
    c = canvas.Canvas(os.path.join(OUT, "damp-mould-report-log.pdf"), pagesize=A4, invariant=1)
    c.setTitle("Damp and mould report log (one report per page)")
    c.setAuthor("AI Founder Files")
    ink, line = HexColor("#0E1A2B"), HexColor("#8A8F98")
    y = H - M - 6 * mm
    c.setFillColor(ink)
    c.setFont("DISP", 19)
    c.drawString(M, y, "DAMP AND MOULD REPORT LOG")
    c.setFont("Helvetica", 9)
    c.drawString(M, y - 5 * mm, "One page for each report. Fill in dates and times as things happen.")
    y -= 9 * mm
    full = W - 2 * M

    def head(t):
        nonlocal y
        c.setFillColor(ink)
        c.rect(M, y - 5.4 * mm, full, 5.4 * mm, stroke=0, fill=1)
        c.setFillColor(HexColor("#FFFFFF"))
        c.setFont("Helvetica-Bold", 9)
        c.drawString(M + 2 * mm, y - 3.9 * mm, t)
        y -= 5.4 * mm

    def row(h, *cells):
        """cells: (label, share of the width, Yes/No boxes?)"""
        nonlocal y
        x = M
        c.setStrokeColor(line)
        for label, share, yn in cells:
            w = full * share
            c.rect(x, y - h * mm, w, h * mm, stroke=1, fill=0)
            c.setFillColor(ink)
            c.setFont("Helvetica-Bold", 7.6)
            assert c.stringWidth(label, "Helvetica-Bold", 7.6) < w - 3 * mm, label
            c.drawString(x + 1.5 * mm, y - 3.4 * mm, label)
            if yn:
                c.setFont("Helvetica", 9)
                for k, t in enumerate(("Yes", "No")):
                    bx = x + (2 + 16 * k) * mm
                    c.rect(bx, y - 9.3 * mm, 3.4 * mm, 3.4 * mm)
                    c.drawString(bx + 4.8 * mm, y - 8.8 * mm, t)
            x += w
        y -= h * mm

    head("The report")
    row(11, ("Reference", .25, 0), ("Property", .5, 0), ("Room", .25, 0))
    row(11, ("Date reported", .25, 0), ("Time reported", .25, 0), ("How reported (phone, email, form, in person)", .5, 0))
    row(25, ("What the tenant described, in their words", 1, 0))
    row(11, ("Photos received?", .25, 1), ("Where the photos are stored", .75, 0))
    head("Priority and first reply")
    row(13, ("Urgent?", .25, 1), ("Why, or why not", .75, 0))
    row(11, ("Health concern raised?", .25, 1), ("First reply: date", .375, 0), ("First reply: time", .375, 0))
    c.setFont("Helvetica-Oblique", 8)
    c.drawString(M, y - 3.6 * mm, "Yes or No only. Don't ask for or write down medical details, and don't wait for medical evidence before you act.")
    y -= 5.5 * mm
    head("Inspection")
    row(11, ("Inspection booked for", .3, 0), ("Inspection completed", .3, 0), ("Who assessed it", .4, 0))
    row(20, ("Likely cause (there may be more than one)", 1, 0))
    head("Work")
    row(20, ("Work agreed", 1, 0))
    row(11, ("Contractor", .6, 0), ("Target date", .4, 0))
    head("Tenant updated")
    row(11, *[(f"Date {n}", .2, 0) for n in range(1, 6)])
    head("Finish")
    row(11, ("Work completed", .5, 0), ("Follow-up check: date", .5, 0))
    row(17, ("Follow-up check: what was found", 1, 0))
    c.setFont("Helvetica", 7.8)
    for t in ("Personal data: limit who can see this page and follow your agency's own retention rules.",
              "This page helps you keep a record. It does not make an agent or landlord compliant with any law, and it is not legal advice.",
              "Free from aifounderfiles.com"):
        y -= 4 * mm
        c.drawString(M, y, t)
    assert y > M, f"runs off the page: {y}"
    c.save()


os.makedirs(OUT, exist_ok=True)
workbook()
pdf()
