"""Extracción segura y limitada de texto desde archivos adjuntos."""

import csv
import io
import json
from pathlib import Path

from docx import Document
from openpyxl import load_workbook
from pypdf import PdfReader

MAX_FILE_BYTES = 10 * 1024 * 1024
MAX_EXTRACTED_CHARS = 50000
SUPPORTED_EXTENSIONS = {".txt", ".md", ".csv", ".json", ".pdf", ".docx", ".xlsx"}


class FileAnalysisError(ValueError):
    """Error esperado al validar o extraer un archivo."""


def _decode_text(content: bytes) -> str:
    try:
        return content.decode("utf-8-sig")
    except UnicodeDecodeError:
        try:
            return content.decode("cp1252")
        except UnicodeDecodeError as error:
            raise FileAnalysisError("El archivo de texto no usa una codificación compatible.") from error


def _extract_csv(content: bytes) -> str:
    reader = csv.reader(io.StringIO(_decode_text(content)))
    return "\n".join(" | ".join(row) for row in reader)


def _extract_pdf(content: bytes) -> str:
    try:
        reader = PdfReader(io.BytesIO(content), strict=True)
        if reader.is_encrypted:
            raise FileAnalysisError("El PDF está protegido con contraseña.")
        if len(reader.pages) > 100:
            raise FileAnalysisError("El PDF supera el límite de 100 páginas.")
        return "\n\n".join(page.extract_text() or "" for page in reader.pages)
    except FileAnalysisError:
        raise
    except Exception as error:
        raise FileAnalysisError("El PDF está dañado o no se puede leer.") from error


def _extract_docx(content: bytes) -> str:
    try:
        document = Document(io.BytesIO(content))
        paragraphs = [p.text for p in document.paragraphs if p.text.strip()]
        for table in document.tables:
            for row in table.rows:
                paragraphs.append(" | ".join(cell.text for cell in row.cells))
        return "\n".join(paragraphs)
    except Exception as error:
        raise FileAnalysisError("El documento Word está dañado o no es compatible.") from error


def _extract_xlsx(content: bytes) -> str:
    try:
        workbook = load_workbook(io.BytesIO(content), read_only=True, data_only=True)
        output = []
        for sheet in workbook.worksheets[:20]:
            output.append(f"[Hoja: {sheet.title}]")
            for row in sheet.iter_rows(max_row=500, values_only=True):
                values = [str(value) if value is not None else "" for value in row]
                if any(values):
                    output.append(" | ".join(values))
        workbook.close()
        return "\n".join(output)
    except Exception as error:
        raise FileAnalysisError("La hoja de cálculo está dañada o no es compatible.") from error


def analyze_uploaded_file(filename: str, content: bytes) -> dict:
    extension = Path(filename).suffix.lower()
    if extension not in SUPPORTED_EXTENSIONS:
        allowed = ", ".join(sorted(SUPPORTED_EXTENSIONS))
        raise FileAnalysisError(f"Formato no compatible. Formatos admitidos: {allowed}.")
    if not content:
        raise FileAnalysisError("El archivo está vacío.")
    if len(content) > MAX_FILE_BYTES:
        raise FileAnalysisError("El archivo supera el límite de 10 MB.")

    if extension in {".txt", ".md"}:
        extracted = _decode_text(content)
    elif extension == ".csv":
        extracted = _extract_csv(content)
    elif extension == ".json":
        try:
            parsed = json.loads(_decode_text(content))
            extracted = json.dumps(parsed, ensure_ascii=False, indent=2)
        except (json.JSONDecodeError, UnicodeDecodeError) as error:
            raise FileAnalysisError("El archivo JSON no contiene JSON válido.") from error
    elif extension == ".pdf":
        extracted = _extract_pdf(content)
    elif extension == ".docx":
        extracted = _extract_docx(content)
    else:
        extracted = _extract_xlsx(content)

    extracted = extracted.strip()
    if not extracted:
        raise FileAnalysisError("No se encontró texto extraíble en el archivo. Si es un PDF escaneado, todavía no admite OCR.")

    truncated = len(extracted) > MAX_EXTRACTED_CHARS
    if truncated:
        extracted = extracted[:MAX_EXTRACTED_CHARS]

    return {
        "file_type": extension.lstrip("."),
        "extracted_text": extracted,
        "characters": len(extracted),
        "truncated": truncated,
    }
