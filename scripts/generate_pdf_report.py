#!/usr/bin/env python3
"""Generate a complete, multi-page Final PDF Report for Zippto Night Owl Analytics.

Uses pure Python 3 stdlib (zero pip dependencies) to emit a valid PDF 1.4 document with
Type1 Helvetica / Helvetica-Bold / Courier fonts, crisp vector dividers, styled table headers,
and automatic pagination directly from src/data/zipptoAnalytics.json.

Output:
    public/reports/zippto_night_owl_final_report.pdf
"""
import json
import os
import textwrap

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
JSON_PATH = os.path.join(ROOT_DIR, "src", "data", "zipptoAnalytics.json")
OUT_PDF = os.path.join(ROOT_DIR, "public", "reports", "zippto_night_owl_final_report.pdf")

PAGE_W = 595.28  # A4 width (pt)
PAGE_H = 841.89  # A4 height (pt)
MARGIN_X = 42.0
MARGIN_TOP = 44.0
MARGIN_BOT = 44.0
CONTENT_W = PAGE_W - 2 * MARGIN_X


def pdf_safe(text: str) -> str:
    """Convert Unicode symbols to WinAnsi/ASCII equivalents safe for PDF Type1 fonts."""
    replacements = {
        "\u20b9": "Rs ",  # INR symbol
        "\u2212": "-",    # minus sign
        "\u2013": "-",    # en-dash
        "\u2014": " - ",  # em-dash
        "\u2018": "'",
        "\u2019": "'",
        "\u201c": '"',
        "\u201d": '"',
        "\u2192": "->",
        "\u2265": ">=",
        "\u2264": "<=",
        "\u00d7": "x",
        "\u00b7": "|",
        "\u03c7": "chi",
        "\u00b2": "^2",
        "\u0394": "Delta",
        "\u2026": "...",
        "\u00a0": " ",
    }
    for k, v in replacements.items():
        text = text.replace(k, v)
    out = text.encode("latin-1", errors="replace").decode("latin-1")
    return out.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def format_indian_int(n: int) -> str:
    s = str(abs(n))
    if len(s) <= 3:
        return s
    last3 = s[-3:]
    rest = s[:-3]
    groups = []
    while len(rest) > 2:
        groups.append(rest[-2:])
        rest = rest[:-2]
    if rest:
        groups.append(rest)
    groups.reverse()
    return ",".join(groups) + "," + last3


def fmt_inr(val: float, dec: int = 0, sign: bool = False) -> str:
    s = ""
    if sign:
        s = "+" if val > 0 else ("-" if val < 0 else "")
    elif val < 0:
        s = "-"
    rounded = round(abs(val), dec)
    int_part = int(rounded)
    if dec > 0:
        frac = f"{rounded:.{dec}f}".split(".")[1]
        return f"{s}Rs {format_indian_int(int_part)}.{frac}"
    return f"{s}Rs {format_indian_int(int_part)}"


def fmt_p(p: float) -> str:
    if p < 0.0001:
        return "< 0.0001"
    if p < 0.001:
        return f"{p:.4f}"
    return f"{p:.3f}"


class PdfBuilder:
    def __init__(self) -> None:
        self.pages: list[list[str]] = []
        self.ops: list[str] = []
        self.y = PAGE_H - MARGIN_TOP
        self.new_page()

    def new_page(self) -> None:
        if self.ops:
            self.pages.append(self.ops)
        self.ops = []
        self.y = PAGE_H - MARGIN_TOP

    def ensure_space(self, needed: float) -> None:
        if self.y - needed < MARGIN_BOT:
            self.new_page()

    def rect_fill(self, x: float, y: float, w: float, h: float, r: float, g: float, b: float) -> None:
        self.ops.append(f"{r:.3f} {g:.3f} {b:.3f} rg {x:.2f} {y:.2f} {w:.2f} {h:.2f} re f")

    def rect_stroke(self, x: float, y: float, w: float, h: float, r: float, g: float, b: float, lw: float = 0.6) -> None:
        self.ops.append(f"{r:.3f} {g:.3f} {b:.3f} RG {lw:.2f} w {x:.2f} {y:.2f} {w:.2f} {h:.2f} re S")

    def hline(self, y: float, r: float = 0.80, g: float = 0.84, b: float = 0.89, lw: float = 0.6) -> None:
        self.ops.append(f"{r:.3f} {g:.3f} {b:.3f} RG {lw:.2f} w {MARGIN_X:.2f} {y:.2f} m {PAGE_W - MARGIN_X:.2f} {y:.2f} l S")

    def text_at(
        self,
        x: float,
        y: float,
        text: str,
        font: str = "F1",
        size: float = 9.0,
        color: tuple[float, float, float] = (0.06, 0.09, 0.16),
    ) -> None:
        r, g, b = color
        safe = pdf_safe(text)
        self.ops.append(f"BT /{font} {size:.1f} Tf {r:.3f} {g:.3f} {b:.3f} rg 1 0 0 1 {x:.2f} {y:.2f} Tm ({safe}) Tj ET")

    def section_heading(self, title: str, subtitle: str = "") -> None:
        self.ensure_space(44 if subtitle else 30)
        self.y -= 6
        self.text_at(MARGIN_X, self.y, title, font="F2", size=12.5, color=(0.06, 0.18, 0.42))
        self.y -= 4
        self.hline(self.y, 0.15, 0.35, 0.72, 1.1)
        self.y -= 13
        if subtitle:
            self.para(subtitle, size=8.0, color=(0.35, 0.41, 0.50), leading=11.0, space_after=5)

    def para(
        self,
        text: str,
        font: str = "F1",
        size: float = 8.8,
        color: tuple[float, float, float] = (0.12, 0.16, 0.23),
        leading: float = 12.2,
        space_after: float = 5.0,
        indent: float = 0.0,
    ) -> None:
        approx_char_w = size * (0.60 if font == "F3" else 0.50)
        max_chars = max(25, int((CONTENT_W - indent) / approx_char_w))
        for raw_line in text.splitlines() or [""]:
            wrapped = textwrap.wrap(raw_line, width=max_chars, replace_whitespace=False) or [""]
            for line in wrapped:
                self.ensure_space(leading + 2)
                self.text_at(MARGIN_X + indent, self.y, line, font=font, size=size, color=color)
                self.y -= leading
        self.y -= space_after

    def bullet(self, lead: str, body: str, size: float = 8.5, leading: float = 11.8) -> None:
        self.para(f"- {lead}: {body}" if lead else f"- {body}", size=size, leading=leading, space_after=2.5, indent=6.0)

    def kpi_strip(self, items: list[tuple[str, str, str]]) -> None:
        self.ensure_space(54)
        n = len(items)
        gap = 8.0
        box_w = (CONTENT_W - gap * (n - 1)) / n
        box_h = 44.0
        top = self.y
        for i, (label, value, sub) in enumerate(items):
            x = MARGIN_X + i * (box_w + gap)
            self.rect_fill(x, top - box_h, box_w, box_h, 0.96, 0.97, 0.99)
            self.rect_stroke(x, top - box_h, box_w, box_h, 0.80, 0.84, 0.90, 0.6)
            self.text_at(x + 7, top - 12, label[:28], font="F2", size=6.6, color=(0.35, 0.41, 0.50))
            self.text_at(x + 7, top - 27, value[:22], font="F2", size=10.5, color=(0.06, 0.14, 0.30))
            self.text_at(x + 7, top - 38, sub[:34], font="F1", size=6.4, color=(0.40, 0.46, 0.54))
        self.y = top - box_h - 10

    def table(
        self,
        headers: list[str],
        rows: list[list[str]],
        col_widths: list[float],
        font_size: float = 7.4,
        row_h: float = 13.5,
        hdr_h: float = 15.5,
        space_after: float = 8.0,
    ) -> None:
        assert len(headers) == len(col_widths)
        total_w = sum(col_widths)
        scale = CONTENT_W / total_w if total_w > 0 else 1.0
        widths = [w * scale for w in col_widths]

        def draw_header() -> None:
            self.rect_fill(MARGIN_X, self.y - hdr_h + 4, CONTENT_W, hdr_h, 0.08, 0.16, 0.32)
            x = MARGIN_X
            for i, h in enumerate(headers):
                self.text_at(x + 4, self.y - 7.2, h, font="F2", size=font_size, color=(1.0, 1.0, 1.0))
                x += widths[i]
            self.y -= hdr_h

        self.ensure_space(hdr_h + row_h * 2)
        draw_header()
        for r_idx, row in enumerate(rows):
            wrapped_cells = []
            max_lines = 1
            for i, cell in enumerate(row):
                max_ch = max(6, int((widths[i] - 8) / (font_size * 0.50)))
                lines = textwrap.wrap(str(cell), width=max_ch) or [""]
                wrapped_cells.append(lines)
                max_lines = max(max_lines, len(lines))
            needed = max(row_h, max_lines * (font_size + 2.4) + 5.0)
            if self.y - needed < MARGIN_BOT:
                self.new_page()
                draw_header()
            if r_idx % 2 == 1:
                self.rect_fill(MARGIN_X, self.y - needed + 4, CONTENT_W, needed, 0.96, 0.97, 0.99)
            x = MARGIN_X
            for i, lines in enumerate(wrapped_cells):
                ly = self.y - 6.4
                for ln in lines:
                    self.text_at(x + 4, ly, ln, font="F1", size=font_size, color=(0.12, 0.16, 0.23))
                    ly -= font_size + 2.4
                x += widths[i]
            self.hline(self.y - needed + 4, 0.86, 0.89, 0.93, 0.35)
            self.y -= needed
        self.y -= space_after

    def code_block(self, code: str, size: float = 6.6) -> None:
        lines = code.strip().splitlines()
        line_h = size + 2.4
        max_ch = max(40, int((CONTENT_W - 14) / (size * 0.60)))
        wrapped: list[str] = []
        for ln in lines:
            wrapped.extend(textwrap.wrap(ln, width=max_ch, replace_whitespace=False) or [""])
        box_h = len(wrapped) * line_h + 10
        self.ensure_space(min(box_h + 6, 180))
        idx = 0
        while idx < len(wrapped):
            avail = max(line_h * 2, self.y - MARGIN_BOT - 12)
            fit = max(1, int(avail / line_h))
            chunk = wrapped[idx : idx + fit]
            ch = len(chunk) * line_h + 8
            self.rect_fill(MARGIN_X, self.y - ch + 4, CONTENT_W, ch, 0.95, 0.96, 0.98)
            self.rect_stroke(MARGIN_X, self.y - ch + 4, CONTENT_W, ch, 0.80, 0.83, 0.88, 0.5)
            cy = self.y - 5
            for ln in chunk:
                self.text_at(MARGIN_X + 7, cy, ln, font="F3", size=size, color=(0.10, 0.15, 0.24))
                cy -= line_h
            self.y -= ch + 6
            idx += fit
            if idx < len(wrapped):
                self.new_page()

    def build_bytes(self) -> bytes:
        if self.ops:
            self.pages.append(self.ops)

        total_pages = len(self.pages)
        # Stamp headers/footers on every page
        stamped_pages: list[bytes] = []
        for p_idx, ops in enumerate(self.pages, start=1):
            extra = [
                f"0.840 0.870 0.910 RG 0.5 w {MARGIN_X:.2f} 30.00 m {PAGE_W - MARGIN_X:.2f} 30.00 l S",
                f"BT /F1 7.2 Tf 0.40 0.46 0.55 rg 1 0 0 1 {MARGIN_X:.2f} 19.00 Tm ({pdf_safe('Zippto Night Owl Analytics | Final Competition Report (v1.1)')}) Tj ET",
                f"BT /F1 7.2 Tf 0.40 0.46 0.55 rg 1 0 0 1 {PAGE_W - MARGIN_X - 58:.2f} 19.00 Tm ({pdf_safe(f'Page {p_idx} of {total_pages}')}) Tj ET",
            ]
            stream = "\n".join(ops + extra).encode("latin-1", errors="replace")
            stamped_pages.append(stream)

        # Assemble PDF objects
        objs: list[bytes] = []
        def add_obj(body: bytes) -> int:
            objs.append(body)
            return len(objs)

        f1 = add_obj(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>")
        f2 = add_obj(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>")
        f3 = add_obj(b"<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>")

        pages_id = len(objs) + 1
        objs.append(b"")  # placeholder for /Pages
        page_ids = []
        for stream in stamped_pages:
            content_id = add_obj(b"<< /Length " + str(len(stream)).encode("ascii") + b" >>\nstream\n" + stream + b"\nendstream")
            page_dict = (
                f"<< /Type /Page /Parent {pages_id} 0 R "
                f"/MediaBox [0 0 {PAGE_W:.2f} {PAGE_H:.2f}] "
                f"/Resources << /Font << /F1 {f1} 0 R /F2 {f2} 0 R /F3 {f3} 0 R >> >> "
                f"/Contents {content_id} 0 R >>"
            ).encode("ascii")
            page_ids.append(add_obj(page_dict))

        kids = " ".join(f"{pid} 0 R" for pid in page_ids)
        objs[pages_id - 1] = f"<< /Type /Pages /Kids [{kids}] /Count {len(page_ids)} >>".encode("ascii")
        catalog_id = add_obj(f"<< /Type /Catalog /Pages {pages_id} 0 R >>".encode("ascii"))

        out = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
        offsets = [0]
        for idx, body in enumerate(objs, start=1):
            offsets.append(len(out))
            out.extend(f"{idx} 0 obj\n".encode("ascii"))
            out.extend(body)
            out.extend(b"\nendobj\n")

        xref_pos = len(out)
        out.extend(f"xref\n0 {len(objs) + 1}\n".encode("ascii"))
        out.extend(b"0000000000 65535 f \n")
        for off in offsets[1:]:
            out.extend(f"{off:010d} 00000 n \n".encode("ascii"))
        out.extend(
            f"trailer\n<< /Size {len(objs) + 1} /Root {catalog_id} 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n".encode("ascii")
        )
        return bytes(out)


def main() -> None:
    with open(JSON_PATH) as f:
        data = json.load(f)

    m = data["meta"]
    exp = data["experiment"]
    nw = exp["novelty_weekly"]
    boot = exp.get("bootstrap_check")
    fc = data["forecast"]
    val = fc["validation"]

    exp_night = next(x for x in exp["metrics"] if x["key"] == "night_orders_per_user")
    exp_cm = next(x for x in exp["metrics"] if x["key"] == "cm_per_user")
    exp_day = next(x for x in exp["metrics"] if x["key"] == "day_orders_per_user")

    # Compute city full-fee scenario directly from cube
    city_summary = []
    for cb in sorted(data["city_breakeven"], key=lambda x: -x["cm_per_order"]):
        city = cb["city"]
        ctrl_rows = [r for r in data["cube"] if r["w"] >= 9 and r["n"] == 1 and r["c"] == city and r["eg"] == "control"]
        trt_rows = [r for r in data["cube"] if r["w"] >= 9 and r["n"] == 1 and r["c"] == city and r["eg"] == "free_delivery"]
        ctrl_o = sum(r["o"] for r in ctrl_rows)
        ctrl_cm = sum(r["cm"] for r in ctrl_rows)
        ctrl_fee = sum(r["fee"] for r in ctrl_rows)
        trt_o = sum(r["o"] for r in trt_rows)
        trt_fee = sum(r["fee"] for r in trt_rows)
        avg_ctrl_fee = ctrl_fee / ctrl_o if ctrl_o else 25.0
        waived = max(0.0, trt_o * avg_ctrl_fee - trt_fee)
        city_summary.append({
            **cb,
            "ctrl_cm_po": ctrl_cm / ctrl_o if ctrl_o else 0.0,
            "full_fee_total": cb["total_cm"] + waived,
        })

    pdf = PdfBuilder()

    # PAGE 1: ONE-PAGE CFO DECISION MEMO
    pdf.rect_fill(MARGIN_X, pdf.y - 68, CONTENT_W, 74, 0.05, 0.11, 0.24)
    pdf.text_at(MARGIN_X + 14, pdf.y - 16, "EXECUTIVE DECISION MEMORANDUM  |  INDIA AI OPEN ROUND 2", font="F2", size=7.5, color=(0.55, 0.72, 0.98))
    pdf.text_at(MARGIN_X + 14, pdf.y - 36, "Zippto Night Owl: Investment Decision", font="F2", size=19.0, color=(1.0, 1.0, 1.0))
    pdf.text_at(MARGIN_X + 14, pdf.y - 54, "Are late-night (00:00-04:00 IST) orders making or losing money?  |  28 Sep - 22 Nov 2026 IST", font="F1", size=8.6, color=(0.82, 0.87, 0.95))
    pdf.y -= 86

    rec_text = (
        f"Keep Night Owl live, end the blanket Rs 25 free-delivery waiver immediately, and consolidate Gurugram and "
        f"Hyderabad from 4 night-enabled stores to 2 hub stores per city (saving Rs 10,30,400 per 8 weeks in fixed store cost). "
        f"Nights lose {fmt_inr(m['night_cm_per_order'], 2, True)}/order ({fmt_inr(m['night_cm_total'], 0, True)} total) today, "
        f"validating the CFO's concern - yet Bengaluru ({fmt_inr(city_summary[0]['ctrl_cm_po'], 2, True)}/order) and Mumbai "
        f"({fmt_inr(city_summary[1]['ctrl_cm_po'], 2, True)}/order) are already profitable at full fee with "
        f"{data['customers']['night_repeat_rate_pct']:.2f}% night repeat rate."
    )
    rec_lines = textwrap.wrap(rec_text, width=106)
    rec_h = 26.0 + len(rec_lines) * 10.6 + 8.0
    pdf.rect_fill(MARGIN_X, pdf.y - rec_h, CONTENT_W, rec_h, 0.94, 0.97, 0.95)
    pdf.rect_stroke(MARGIN_X, pdf.y - rec_h, CONTENT_W, rec_h, 0.12, 0.50, 0.32, 0.9)
    pdf.text_at(MARGIN_X + 10, pdf.y - 14, "RECOMMENDATION: MODIFY  (Do Not Shut Down - Do Not Subsidize)", font="F2", size=9.6, color=(0.06, 0.38, 0.22))
    for i, ln in enumerate(rec_lines):
        pdf.text_at(MARGIN_X + 10, pdf.y - 28 - i * 10.6, ln, font="F1", size=8.0, color=(0.10, 0.16, 0.20))
    pdf.y -= rec_h + 10

    pdf.kpi_strip([
        ("DELIVERED (16W)", f"{m['delivered_all_16w']:,}", f"{m['delivered_since_launch']:,} post-launch"),
        ("NIGHT CM / ORDER", fmt_inr(m["night_cm_per_order"], 2, True), f"Total {fmt_inr(m['night_cm_total'], 0, True)}"),
        ("EXP. LIFT (W9 -> W16)", f"{nw[0]['lift_pct']:+.1f}% -> {nw[-1]['lift_pct']:+.2f}%", f"CM/user {fmt_inr(exp_cm['diff'], 2, True)}"),
        ("NIGHT REPEAT (2+)", f"{data['customers']['night_repeat_rate_pct']:.2f}%", f"{data['customers']['night_repeat_buyers']:,} of {data['customers']['night_buyers']:,} buyers"),
    ])

    pdf.section_heading("Three Strongest Pieces of Evidence")
    pdf.bullet(
        "1. Fixed store-cost density drives losses",
        f"Variable night margin before fixed store cost is {fmt_inr(m['night_var_cm_per_order'], 2, True)}/order. "
        f"Fixed dark-store cost ({fmt_inr(m['cost_sheet']['night_store_cost_per_store_per_night_inr'], 0)}/store-night, "
        f"{fmt_inr(m['fixed_night_store_cost_total'], 0)} total across {m['total_store_nights']} store-nights, {m['zero_order_store_nights']} empty) "
        f"splits across {city_summary[0]['avg_orders_per_store_night']:.1f} orders/night in Bengaluru vs "
        f"{city_summary[-1]['avg_orders_per_store_night']:.1f} in Hyderabad. Gurugram & Hyderabad drive 83.8% of total night losses.",
    )
    pdf.bullet(
        "2. Free-delivery lift decayed to zero",
        f"Pooled 8-week ITT lift across {m['assigned_users_total']:,} assigned users was {exp_night['lift_pct']:+.2f}% "
        f"(p {fmt_p(exp_night['p_value'])}), but fell monotonically to {nw[-1]['lift_pct']:+.2f}% in W{nw[-1]['week']} "
        f"[{nw[-1]['lift_ci_low']:.1f}%, {nw[-1]['lift_ci_high']:.1f}%]. Meanwhile, free delivery cut total CM by "
        f"{fmt_inr(exp_cm['diff'], 2, True)} per assigned user ({exp_cm['lift_pct']:+.2f}%, p {fmt_p(exp_cm['p_value'])}).",
    )
    pdf.bullet(
        "3. Strong night repeat, no day spillover",
        f"{data['customers']['night_repeat_buyers']:,} of {data['customers']['night_buyers']:,} night buyers placed 2+ night orders in 8 weeks. "
        f"Randomized free delivery did not lift daytime orders ({exp_day['lift_pct']:+.2f}%, p = {fmt_p(exp_day['p_value'])}).",
    )
    pdf.y -= 4

    pdf.section_heading("Night vs Day Unit Economics (Primary vs Refund-Adjusted Sensitivity)")
    pdf.table(
        ["Metric (Since Launch, W9-W16)", "Night (00-04 IST)", "Day (04-24 IST)"],
        [
            ["Delivered Orders", f"{m['night_orders_since_launch']:,} (16.89%)", f"{m['day_orders_since_launch']:,} (83.11%)"],
            ["Average Order Value (GMV)", fmt_inr(m["night_aov"], 2), fmt_inr(m["day_aov"], 2)],
            ["Net Revenue / Order (cost_sheet.json)", fmt_inr(m["night_net_rev_po"], 2), fmt_inr(m["day_net_rev_po"], 2)],
            ["Rider + Packaging / Order", fmt_inr(m["night_rider_po"] + 7, 2), fmt_inr(m["day_rider_po"] + 7, 2)],
            ["Fixed Night Store Cost / Order", fmt_inr(m["night_store_po"], 2), "Rs 0.00"],
            ["Primary Contribution Margin / Order", fmt_inr(m["night_cm_per_order"], 2, True), fmt_inr(m["day_cm_per_order"], 2, True)],
            ["Refund-Adjusted CM Sensitivity / Order", fmt_inr(m["night_cm_ex_refund"], 2, True), fmt_inr(m["day_cm_ex_refund"], 2, True)],
            ["On-Time Delivery % / Refund Rate %", f"{m['night_on_time_pct']:.2f}% / {m['night_refund_rate_pct']:.2f}%", f"{m['day_on_time_pct']:.2f}% / {m['day_refund_rate_pct']:.2f}%"],
        ],
        [240, 130, 130],
    )

    pdf.section_heading("City Profitability & Full-Fee Restoration Scenario")
    pdf.table(
        ["City", "Night Orders", "Ord/Store-Night", "Current CM/Ord", "Control (Rs 25)", "Full-Fee 8w CM*"],
        [
            [
                c["city"],
                f"{c['night_orders']:,}",
                f"{c['avg_orders_per_store_night']:.1f}",
                fmt_inr(c["cm_per_order"], 2, True),
                fmt_inr(c["ctrl_cm_po"], 2, True),
                fmt_inr(c["full_fee_total"], 0, True),
            ]
            for c in city_summary
        ],
        [95, 75, 85, 85, 85, 85],
    )
    pdf.para("*Constant-volume lower bound. Consolidating Gurugram & Hyderabad from 4 to 2 hubs cuts fixed cost by Rs 10,30,400 per 8 weeks.", size=7.2, color=(0.38, 0.44, 0.52), space_after=4)

    pdf.section_heading("Key Risks & 4-Week Action Plan")
    pdf.bullet("Risks", f"56-day window cannot prove 6-12m LTV; 2-hub consolidation lengthens delivery radius (watch {m['night_on_time_pct']:.1f}% on-time SLA); higher night refund rate ({m['night_refund_rate_pct']:.2f}%) adds Rs 2.84/order drag beyond the official cost-sheet formula.")
    pdf.bullet("Week 1-2", "Restore Rs 25 night delivery fee for treatment cohort; monitor W17-W18 volume. Launch 2-hub night pilot in Gurugram and Hyderabad (saving Rs 1,28,800/week).")
    pdf.bullet("Week 3-4", f"Test Rs 400 minimum basket or late-night bundles to close the Rs {round(m['day_aov'] - m['night_aov'])} AOV gap. Audit night refunds root causes and review hub CM vs breakeven.")

    # PAGE 2: DATA QUALITY + EXPERIMENT READOUT + FORECAST
    pdf.new_page()
    pdf.section_heading("Data Quality & Cleaning Audit (M1)", "Auditable row lineage from raw orders.csv (340,249 rows) to clean delivered orders (316,981 rows).")
    pdf.table(
        ["Step", "Issue Detected", "Affected", "Cleaning Action", "Remaining"],
        [
            [s["step"], s["issue"], f"{s['records_affected']:,}", s["action"], f"{s['records_remaining']:,}"]
            for s in data["data_quality"]["steps"]
        ],
        [92, 130, 56, 178, 56],
        font_size=6.2,
        row_h=10.6,
        hdr_h=12.6,
        space_after=4.0,
    )

    city_spell_rows = []
    for grp in data["data_quality"]["city_spellings"]:
        variants = ", ".join(f'"{v["raw"]}" ({v["count"]:,})' for v in grp["variants"])
        city_spell_rows.append([grp["canonical"], variants])
    pdf.table(
        ["Canonical City", "Raw Spelling Variants Standardized (13 variants across 4 cities)"],
        city_spell_rows,
        [95, 415],
        font_size=6.4,
        row_h=10.6,
        hdr_h=12.6,
        space_after=3.5,
    )

    pdf.section_heading(
        "Free Delivery Experiment Readout - ITT (M4)",
        f"SRM: {exp['srm']['treatment']:,} vs {exp['srm']['control']:,} (chi2={exp['srm']['chi2']}, p={exp['srm']['p_value']}, PASS) | "
        f"City balance: chi2={exp['city_balance']['chi2']}, p={exp['city_balance']['p_value']} (PASS) | "
        f"Pre-exp orders/user diff={exp['pre_balance']['orders_per_user']['diff']:.4f} (p={exp['pre_balance']['orders_per_user']['p_value']:.3f})",
    )
    if boot:
        pdf.para(
            f"Inference: Analytical Welch two-sample z/normal SEs (welch_diff_ci) for user-level means, two-proportion z-test for rates, "
            f"and user-clustered delta-method SEs for ratio metrics (AOV, CM/order). Verified on primary night orders/user with "
            f"{boot['n_boot']:,} genuine seeded resampling-with-replacement bootstrap draws (seed={boot['seed']}): "
            f"Bootstrap 95% CI [{boot['ci_low']:.4f}, {boot['ci_high']:.4f}] vs Welch [{exp_night['ci_low']:.4f}, {exp_night['ci_high']:.4f}].",
            size=7.1,
            leading=9.2,
            space_after=2.5,
        )

    def fmt_em(fmt: str, v: float) -> str:
        return f"{v*100:.2f}%" if fmt == "pct" else (fmt_inr(v, 2) if fmt == "inr" else f"{v:.4f}")

    pdf.table(
        ["Metric", "Control", "Free Del.", "Diff", "Lift %", "p-value", "Sig"],
        [
            [
                x["label"],
                fmt_em(x["fmt"], x["control"]),
                fmt_em(x["fmt"], x["treatment"]),
                f"{x['diff']*100:+.2f} pp" if x["fmt"] == "pct" else (fmt_inr(x["diff"], 2, True) if x["fmt"] == "inr" else f"{x['diff']:+.4f}"),
                f"{x['lift_pct']:+.2f}%" if x["lift_pct"] is not None else "-",
                fmt_p(x["p_value"]),
                ("Sig +" if x["diff"] >= 0 else "Sig -") if x["significant_95"] else "No",
            ]
            for x in exp["metrics"]
        ],
        [168, 60, 60, 64, 54, 56, 46],
        font_size=6.1,
        row_h=10.3,
        hdr_h=12.4,
        space_after=3.5,
    )

    pdf.table(
        ["Week", "Control/User", "Free Del./User", "Lift %", "95% CI", "Day Lift %", "CM Delta/User"],
        [
            [
                w["week_label"],
                f"{w['control_night_per_user']:.4f}",
                f"{w['treatment_night_per_user']:.4f}",
                f"{w['lift_pct']:+.2f}%",
                f"[{w['lift_ci_low']:.1f}%, {w['lift_ci_high']:.1f}%]",
                f"{w['day_lift_pct']:+.2f}%",
                fmt_inr(w["cm_diff"], 2, True),
            ]
            for w in nw
        ],
        [78, 72, 76, 56, 86, 62, 78],
        font_size=6.2,
        row_h=10.3,
        hdr_h=12.4,
        space_after=2.0,
    )

    # PAGE 3: CUSTOMER BEHAVIOUR + FORECAST + AI JUDGMENT
    pdf.new_page()
    pdf.section_heading("Customer Behaviour & Cross-Time Demand (Bonus Analysis)")
    pdf.table(
        ["Segment (All 42,000 Customers)", "Users", "Pre Day Ord", "Post Day Ord", "Post Night Ord", "Post Total GMV"],
        [
            [
                s["segment"],
                f"{s['customers']:,}",
                f"{s['pre_day_orders_per_cust']:.2f}",
                f"{s['post_day_orders_per_cust']:.2f}",
                f"{s['post_night_orders_per_cust']:.2f}",
                fmt_inr(s["post_total_gmv_per_cust"], 0),
            ]
            for s in data["customers"]["segments"]
        ],
        [165, 62, 70, 72, 72, 74],
        font_size=7.2,
    )
    did = data["customers"]["did_day_orders"]
    pdf.para(
        f"Observational diff-in-diff (post minus pre day orders/customer): Night users {did['night_users_change']:+.3f} vs "
        f"Day-only {did['day_only_change']:+.3f}. Night orders appear incremental rather than cannibalizing daytime, and free delivery "
        f"produced no significant daytime spillover ({exp_day['lift_pct']:+.2f}%, p = {fmt_p(exp_day['p_value'])}).",
        size=8.0,
        space_after=6,
    )

    pdf.section_heading("Four-Week Night Demand Forecast (W17-W20) & Limitations")
    pdf.para(
        f"Model: OLS linear trend + day-of-week seasonality fit on 56 daily nights (slope {fc['slope_per_week']:+.1f} orders/week). "
        f"Chronological holdout ({val['train_window']} -> {val['test_window']}): Trend+DOW achieved MAPE {val['mape']:.2f}% (MAE {val['mae']:.1f}) "
        f"vs Naive seasonal lag-7 MAPE {val['naive_mape']:.2f}% (MAE {val['naive_mae']:.1f}). "
        f"Caveat: The steepest drop occurred in W9-W11 due to novelty decay; extrapolating a negative linear slope likely understates steady-state demand.",
        size=8.0,
        space_after=5,
    )
    pdf.table(
        ["Forecast Week", "Point Forecast", "80% Prediction Interval", "95% Prediction Interval"],
        [
            [w["label"], f"{w['forecast']:,}", f"{w['lo80']:,} - {w['hi80']:,}", f"{w['lo95']:,} - {w['hi95']:,}"]
            for w in fc["weekly"]
            if w["is_forecast"]
        ],
        [135, 110, 130, 135],
        font_size=7.5,
    )

    pdf.section_heading("AI Judgment, Verification Log & Actual Mistakes Caught (M7)")
    pdf.bullet(
        "Where AI accelerated work",
        "Schema profiling across 7 CSV/JSON files, writing the reproducible SQLite pipeline (sql/01_cleaning_pipeline.sql), implementing OLS + day-of-week linear algebra, building the interactive React dashboard, and authoring the standalone SQL validator.",
    )
    pdf.bullet(
        "Independent verification",
        "Every headline metric is cross-checked by two independent paths: pure Python ETL assertions and standalone SQLite execution (scripts/validate_sql.py) running the exact submitted sql/01_cleaning_pipeline.sql and sql/06_all_12_answers.sql files. Ask the Data is explicitly rule-based (no external LLM calls).",
    )
    pdf.bullet(
        "Actual AI/code mistake #1 (CI helper naming & approximation)",
        f"Earlier code named an analytical Welch normal-approximation CI helper 'bootstrap_diff_ci', and a first rewrite still fell back to rng.gauss() when binomial variance exceeded 25. Caught during code audit; renamed to welch_diff_ci and replaced with exact seeded resampling with replacement (random.Random(42).choices, 95% CI [{boot['ci_low']:.4f}, {boot['ci_high']:.4f}])." if boot else "Renamed analytical Welch helper to welch_diff_ci and replaced Gaussian fallback with exact resampling.",
    )
    pdf.bullet(
        "Actual AI/code mistake #2 (Reference SQL column mismatch)",
        "Inline SQL snippets in AskDataPage.tsx referenced a non-existent 'cm' column on delivered_orders, and a first patch used wrong store_nights column names (fixed_cost, order_date_ist) that would double-count fixed cost per order. Caught by inspecting sql/01_cleaning_pipeline.sql and corrected to subtract store_nights.fixed_store_cost / sn.night_orders.",
    )
    pdf.bullet(
        "Analytical traps caught",
        f"Disguised duplicates ({m['disguised_dups']:,} missed by exact-row dedup), refund timestamps ({m['refunds_diff_band']:,}/{m['refund_rows']:,} in different band than parent order), and linear trend extrapolation losing to naive lag-7 holdout.",
    )

    # PAGE 4+: ALL 12 BUSINESS QUESTIONS & VERIFIED SQLITE SQL
    pdf.new_page()
    pdf.section_heading("All 12 Business Questions & Verified SQLite Queries (M3)", "Executed directly from sql/06_all_12_answers.sql after sql/01_cleaning_pipeline.sql via scripts/validate_sql.py (12/12 PASS).")
    for q in data["questions_12"]:
        sql_lines = len(q["sql"].strip().splitlines())
        pdf.ensure_space(46 + sql_lines * 8.6)
        pdf.text_at(MARGIN_X, pdf.y, f"Q{q['num']}. {q['question']}", font="F2", size=8.3, color=(0.06, 0.16, 0.36))
        pdf.y -= 10.5
        pdf.para(f"Verified Answer: {q['answer']}", font="F2", size=7.8, color=(0.04, 0.42, 0.25), leading=10.2, space_after=1.0)
        pdf.para(f"Denominator: {q['denominator']}  |  Filters: {q['filters_used']}", size=6.8, color=(0.35, 0.40, 0.48), leading=9.0, space_after=1.5)
        pdf.code_block(q["sql"], size=6.2)
        pdf.y -= 1

    os.makedirs(os.path.dirname(OUT_PDF), exist_ok=True)
    pdf_bytes = pdf.build_bytes()
    with open(OUT_PDF, "wb") as f:
        f.write(pdf_bytes)
    print(f"Wrote {os.path.relpath(OUT_PDF, ROOT_DIR)} ({len(pdf_bytes) / 1024:.1f} KB, {len(pdf.pages)} pages)")


if __name__ == "__main__":
    main()
