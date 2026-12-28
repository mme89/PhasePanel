"""Generate Modbus electrical float catalogs from official Janitza address lists.

Supports both Janitza Modbus address list PDFs (UMG 605-PRO, UMG 509-PRO,
UMG 512-PRO, UMG 508, UMG 96RM-E) and official Janitza XLSX workbooks
(UMG 96-PA FW3, UMG 96-PQ-L FW 3.57).

Only read-only (RD) 32-bit float measurement registers are extracted.

Usage:
  python3 scripts/generate-modbus-catalogs.py <source-dir> <output-dir>
"""

import io
import re
import sys
import zipfile
import zlib
import xml.etree.ElementTree as ET
from pathlib import Path

KNOWN_UNITS = {
    'V', 'A', 'W', 'VA', 'VAr', 'var', 'Wh', 'VAh', 'VArh', 'varh',
    'Hz', '%', '°', '°C', 's', 'ms', 'mA', 'kW', 'kVA', 'kvar', 'kWh',
    'Ohm', 'Ω',
}

DESIGNATION_RE = re.compile(r'^(_[A-Za-z0-9_]+(?:\[\d+\])?)$')


def extract_pdf_rows(pdf_path: Path) -> list[list[str]]:
    data = pdf_path.read_bytes()
    streams = re.findall(rb'stream\r?\n(.*?)\r?\nendstream', data, re.S)
    lines: list[str] = []
    for raw in streams:
        try:
            dec = zlib.decompress(raw).decode('latin1', errors='ignore')
        except Exception:
            continue
        if 'BT' not in dec:
            continue
        # Remove ZWNJ ligature-breaking spans (e.g. "f" + ZWNJ + "loat").
        dec = re.sub(
            r'/Span<</ActualText<FEFF200C>>>\s*BDC\s*\(\s*\)\s*Tj\s*EMC',
            '',
            dec,
        )
        # Convert tab spans into literal tab separators.
        dec = re.sub(
            r'/Span<</ActualText<FEFF0009>>>\s*BDC\s*\(\s*\)\s*Tj\s*EMC',
            '(\t)Tj',
            dec,
        )
        for bt in re.findall(r'BT(.*?)ET', dec, re.S):
            cur: list[str] = []
            for tok in re.finditer(
                r'\[(.*?)\]TJ|\((.*?)\)Tj'
                r'|(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+T[dD]'
                r'|(?:[-.\d]+\s+){4}(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+Tm'
                r'|T\*',
                bt,
                re.S,
            ):
                if tok.group(1) is not None:
                    txt = ''.join(re.findall(r'\((.*?)\)', tok.group(1), re.S))
                elif tok.group(2) is not None:
                    txt = tok.group(2)
                elif tok.group(4) is not None:
                    if abs(float(tok.group(4))) > 0.2 and cur:
                        lines.append(''.join(cur).strip())
                        cur = []
                    continue
                else:
                    if cur:
                        lines.append(''.join(cur).strip())
                        cur = []
                    continue
                txt = (
                    txt.replace(r'\036', 'fl')
                    .replace(r'\035', 'fi')
                    .replace(r'\260', '°')
                    .replace(r'\(', '(')
                    .replace(r'\)', ')')
                    .replace(r'\\', '\\')
                )
                cur.append(txt)
            if cur:
                lines.append(''.join(cur).strip())
    rows: list[list[str]] = []
    for line in lines:
        if not line:
            continue
        parts = [p.strip() for p in line.split('\t') if p.strip()]
        if parts:
            rows.append(parts)
    return rows


def normalize_unit(raw: str) -> str:
    unit = raw.strip()
    if unit in ('-', '—', 'none', 'n/a'):
        return ''
    if unit == 'var':
        return 'VAr'
    if unit == 'varh':
        return 'VArh'
    return unit if unit in KNOWN_UNITS else ''


def parse_designation_pdf(pdf_path: Path) -> list[tuple[int, str, str]]:
    """Parse PDFs whose rows contain _DESIGNATION tokens (605-PRO, 509-PRO, 512-PRO, 508)."""
    by_addr: dict[int, tuple[str, str]] = {}
    for parts in extract_pdf_rows(pdf_path):
        if len(parts) < 3 or not re.match(r'^\d{1,5}$', parts[0]):
            continue
        if parts[1].lower() != 'float':
            continue
        addr = int(parts[0])
        if addr > 65534 or addr in by_addr:
            continue
        rest = parts[2:]
        # Skip writable configuration registers.
        if any('WR' in token.upper() for token in rest[:2]):
            continue
        # Drop explicit RD token if present.
        if rest and rest[0].upper() == 'RD':
            rest = rest[1:]
        if not rest:
            continue
        m = DESIGNATION_RE.match(rest[0])
        if not m:
            continue
        designation = m.group(1)
        unit = normalize_unit(rest[1]) if len(rest) > 1 else ''
        by_addr[addr] = (designation, unit)
    return [(addr, *by_addr[addr]) for addr in sorted(by_addr)]


def parse_umg96rme_pdf(pdf_path: Path) -> list[tuple[int, str, str]]:
    """Parse UMG 96RM-E PDF (columns: addr, float, RD, unit, description, [index])."""
    by_addr: dict[int, tuple[str, str]] = {}
    for parts in extract_pdf_rows(pdf_path):
        if len(parts) < 4 or not re.match(r'^\d{1,5}$', parts[0]):
            continue
        if parts[1].lower() != 'float':
            continue
        if parts[2].upper() != 'RD':
            continue
        addr = int(parts[0])
        if addr > 65534 or addr in by_addr:
            continue
        rest = parts[3:]
        unit = normalize_unit(rest[0])
        desc_parts = rest[1:] if (unit or rest[0] in ('-', '—')) else rest
        desc = ' '.join(p for p in desc_parts if not re.match(r'^\[\d+\]$', p)).strip()
        desc = re.sub(r'\s+', ' ', desc)
        if not desc or desc.lower() in ('reserved', 'free'):
            continue
        by_addr[addr] = (desc[:120], unit)
    return [(addr, *by_addr[addr]) for addr in sorted(by_addr)]


def parse_xlsx_en(zip_path: Path, xlsx_name: str) -> list[tuple[int, str, str]]:
    """Parse English sheet from official Janitza Modbus XLSX inside zip."""
    with zipfile.ZipFile(zip_path) as outer:
        xbytes = outer.read(xlsx_name)
    ns = {'m': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
    by_addr: dict[int, tuple[str, str]] = {}
    with zipfile.ZipFile(io.BytesIO(xbytes)) as xz:
        wb = ET.fromstring(xz.read('xl/workbook.xml'))
        sheets = wb.findall('.//m:sheet', ns)
        en_index = 2
        for idx, sheet in enumerate(sheets, start=1):
            if '(EN)' in (sheet.attrib.get('name') or ''):
                en_index = idx
                break
        ss: list[str] = []
        if 'xl/sharedStrings.xml' in xz.namelist():
            sst = ET.fromstring(xz.read('xl/sharedStrings.xml'))
            for si in sst.findall('.//m:si', ns):
                ss.append(''.join(t.text or '' for t in si.findall('.//m:t', ns)))
        sheet_xml = ET.fromstring(xz.read(f'xl/worksheets/sheet{en_index}.xml'))
        for row in sheet_xml.findall('.//m:row', ns):
            vals: dict[str, str] = {}
            for cell in row.findall('m:c', ns):
                col = re.match(r'[A-Z]+', cell.attrib['r']).group(0)
                cell_type = cell.attrib.get('t')
                v = cell.find('m:v', ns)
                if v is None:
                    vals[col] = ''
                elif cell_type == 's':
                    vals[col] = ss[int(v.text)]
                else:
                    vals[col] = v.text or ''
            if vals.get('D', '').strip().lower() != 'float':
                continue
            access = vals.get('E', '').strip().upper()
            if access != 'RD':
                continue
            try:
                addr = int(float(vals.get('C', '').strip()))
            except ValueError:
                continue
            if addr < 0 or addr > 65534 or addr in by_addr:
                continue
            desc = re.sub(r'\s+', ' ', vals.get('F', '').strip())
            if not desc or desc.lower() in ('reserved', 'free'):
                continue
            unit = normalize_unit(vals.get('G', ''))
            by_addr[addr] = (desc[:120], unit)
    return [(addr, *by_addr[addr]) for addr in sorted(by_addr)]


def ts_escape(text: str) -> str:
    return text.replace('\\', '\\\\').replace("'", "\\'")


def write_rows_ts(
    output_path: Path,
    export_name: str,
    header_comment: str,
    rows: list[tuple[int, str, str]],
) -> None:
    lines = [
        f'// {header_comment}',
        '// Generated by scripts/generate-modbus-catalogs.py from the official Janitza Modbus address list.',
        '// Values are read on demand; discovery does not poll these registers.',
        f'export const {export_name}: readonly (readonly [number, string, string])[] = [',
    ]
    for addr, text, unit in rows:
        lines.append(f"  [{addr}, '{ts_escape(text)}', '{ts_escape(unit)}'],")
    lines.append('];')
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text('\n'.join(lines) + '\n')
    print(f'wrote {len(rows):4d} rows -> {output_path}')


def main() -> None:
    if len(sys.argv) != 3:
        raise SystemExit(
            'Usage: python3 scripts/generate-modbus-catalogs.py <source-dir> <output-dir>'
        )
    src = Path(sys.argv[1])
    out = Path(sys.argv[2])

    designation_models = [
        ('umg605pro.pdf', 'umg605ProRows.ts', 'umg605ProCatalogRows', 'UMG 605-PRO Modbus address list (Janitza).'),
        ('umg509pro.pdf', 'umg509ProRows.ts', 'umg509ProCatalogRows', 'UMG 509-PRO Modbus address list (Janitza).'),
        ('umg512pro.pdf', 'umg512ProRows.ts', 'umg512ProCatalogRows', 'UMG 512-PRO Modbus address list (Janitza).'),
        ('umg508.pdf', 'umg508Rows.ts', 'umg508CatalogRows', 'UMG 508 Modbus address list (Janitza).'),
    ]
    for filename, out_name, export_name, comment in designation_models:
        rows = parse_designation_pdf(src / filename)
        assert len(rows) > 1000, f'Unexpected row count for {filename}: {len(rows)}'
        write_rows_ts(out / out_name, export_name, comment, rows)

    rm_rows = parse_umg96rme_pdf(src / 'umg96rme.pdf')
    assert len(rm_rows) > 1000, f'Unexpected row count for umg96rme.pdf: {len(rm_rows)}'
    write_rows_ts(
        out / 'umg96RmERows.ts',
        'umg96RmECatalogRows',
        'UMG 96RM-E Modbus address list (Janitza).',
        rm_rows,
    )

    pa_rows = parse_xlsx_en(src / 'umg96pa-fw3.zip', '20611641a-umg96pa-mal-de-en.xlsx')
    assert len(pa_rows) > 1000, f'Unexpected row count for umg96pa: {len(pa_rows)}'
    write_rows_ts(
        out / 'umg96PaRows.ts',
        'umg96PaCatalogRows',
        'UMG 96-PA Modbus address list, firmware 3 (Janitza).',
        pa_rows,
    )

    pql_rows = parse_xlsx_en(src / 'umg96pql.zip', '20611621a-umg96pql-mal-357-de-en.xlsx')
    assert len(pql_rows) > 1000, f'Unexpected row count for umg96pql: {len(pql_rows)}'
    write_rows_ts(
        out / 'umg96PqLRows.ts',
        'umg96PqLCatalogRows',
        'UMG 96-PQ-L Modbus address list, firmware 3.57 (Janitza).',
        pql_rows,
    )


if __name__ == '__main__':
    main()
