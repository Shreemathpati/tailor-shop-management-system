from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.worksheet import Worksheet

HEADER_FILL = PatternFill(start_color="1B2430", end_color="1B2430", fill_type="solid")
HEADER_FONT = Font(color="FFFFFF", bold=True, size=11)
TITLE_FONT = Font(bold=True, size=14, color="1B2430")


def new_workbook() -> Workbook:
    wb = Workbook()
    wb.remove(wb.active)  # we always add explicitly named sheets
    return wb


def write_sheet(wb: Workbook, sheet_name: str, headers: list[str], rows: list[list],
                 currency_cols: set[int] | None = None, date_cols: set[int] | None = None) -> Worksheet:
    """
    Writes one formatted sheet: bold header row with dark fill, frozen header,
    autofilter enabled, auto-sized columns, and currency/date formatting on
    the given (0-indexed) column numbers. Sheet names are truncated to Excel's
    31-char limit.
    """
    ws = wb.create_sheet(title=sheet_name[:31])
    currency_cols = currency_cols or set()
    date_cols = date_cols or set()

    ws.append(headers)
    for col_idx, _ in enumerate(headers, start=1):
        cell = ws.cell(row=1, column=col_idx)
        cell.font = HEADER_FONT
        cell.fill = HEADER_FILL
        cell.alignment = Alignment(vertical="center")

    for row in rows:
        ws.append(row)

    # Freeze header row + enable filter dropdowns across the used range.
    ws.freeze_panes = "A2"
    last_col_letter = get_column_letter(len(headers))
    ws.auto_filter.ref = f"A1:{last_col_letter}{max(len(rows) + 1, 1)}"

    # Currency / date formatting on data rows.
    for row_idx in range(2, len(rows) + 2):
        for col_idx in currency_cols:
            ws.cell(row=row_idx, column=col_idx + 1).number_format = '#,##0.00'
        for col_idx in date_cols:
            ws.cell(row=row_idx, column=col_idx + 1).number_format = 'dd-mmm-yyyy'

    # Auto column width, based on header + content length (capped for sanity).
    for col_idx, header in enumerate(headers, start=1):
        max_len = len(str(header))
        for row in rows:
            val = row[col_idx - 1] if col_idx - 1 < len(row) else ""
            max_len = max(max_len, len(str(val)) if val is not None else 0)
        ws.column_dimensions[get_column_letter(col_idx)].width = min(max(max_len + 3, 10), 42)

    return ws


def write_summary_sheet(wb: Workbook, title: str, period_label: str, kv_pairs: list[tuple[str, str]]) -> Worksheet:
    """A lightweight cover sheet: report title, period, and key totals."""
    ws = wb.create_sheet(title="Summary")
    ws["A1"] = title
    ws["A1"].font = TITLE_FONT
    ws["A2"] = period_label
    ws["A2"].font = Font(italic=True, color="6B7280")

    row = 4
    for label, value in kv_pairs:
        ws.cell(row=row, column=1, value=label).font = Font(bold=True)
        ws.cell(row=row, column=2, value=value)
        row += 1

    ws.column_dimensions["A"].width = 28
    ws.column_dimensions["B"].width = 28

    # Move Summary to index 0 so it's the first tab the user sees when the
    # workbook opens, regardless of what order sheets were added in.
    wb._sheets.remove(ws)
    wb._sheets.insert(0, ws)
    return ws
