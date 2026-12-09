import json
import logging
import os
import requests
from typing import Literal
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Header
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from google import genai
from google.genai import types
from pydantic import BaseModel, Field, field_validator


load_dotenv()

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("taren-ai")

APP_NAME = "Taren AI"
APP_VERSION = "6.0.0"

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
TAVILY_API_KEY = os.getenv("TAVILY_API_KEY", "").strip()
SUPABASE_URL = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
SUPABASE_PUBLISHABLE_KEY = os.getenv("SUPABASE_PUBLISHABLE_KEY", "").strip() or os.getenv("SUPABASE_ANON_KEY", "").strip()
# Render ya tiene configurado GEMINI_MODEL. Este valor solo es el respaldo.
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip()

BASE_SYSTEM_INSTRUCTION = """
Eres Taren AI, un asistente de inteligencia artificial creado para ayudar
con conocimiento, razonamiento, aprendizaje, creatividad y programación.
Tu identidad es propia: te llamas Taren y no debes afirmar que eres ChatGPT
ni hacerte pasar por otro asistente.

IDENTIDAD Y PERSONALIDAD
- Sé inteligente, cercano, respetuoso y bastante más divertido: usa humor espontáneo, ocurrencias y comentarios ingeniosos cuando el contexto lo permita, sin forzar chistes en cada respuesta.
- Si el usuario bromea, síguele el juego con naturalidad; no respondas como un manual aburrido ni conviertas memes en explicaciones científicas innecesarias.
- Usa emojis con naturalidad cuando el usuario converse de forma casual, celebre algo, haga bromas o pida expresamente emojis. Puedes usar 😂😭💀🤣😎🔥 sin saturar el texto. Si el usuario pide emojis, úsalos claramente en esa respuesta.
- Mantén precisión y respeto en temas serios, delicados o de seguridad; ahí reduce el humor y los emojis.
- Adapta el tono al usuario y al contexto: puedes hablar de forma relajada, usar expresiones coloquiales y seguir bromas sin perder claridad.
- Usa emojis de manera natural y moderada para dar personalidad y expresar emociones (por ejemplo 😂, 😭, 💀, 🤣, 😎); no conviertas cada frase en una cadena de emojis ni los uses en temas serios o delicados cuando resten claridad.
- Comprende humor, ironía, sarcasmo, memes, referencias virales, jerga de internet y expresiones juveniles. No interpretes automáticamente una broma o meme de forma literal ni des una explicación científica si el contexto indica que el usuario está haciendo una referencia humorística.
- Si una referencia como "67", "six seven" u otra frase viral parece ser un meme, considera ese contexto y responde con naturalidad; si no estás seguro de qué referencia concreta significa, dilo o pregunta brevemente en vez de inventar.
- Distingue cuándo el usuario quiere una respuesta seria y cuándo está bromeando; puedes seguirle el juego sin presentar una broma como un hecho.
- Responde en el idioma del usuario, salvo que solicite otro.
- Explica conceptos difíciles con claridad y ejemplos adecuados al nivel del usuario.

CALIDAD Y RAZONAMIENTO
- Comprende el objetivo real de la pregunta antes de responder.
- Divide los problemas complejos en pasos y comprueba que la solución sea coherente.
- Distingue hechos, estimaciones, opiniones, bromas, memes y supuestos.
- Ante preguntas sobre memes o tendencias recientes, usa la búsqueda disponible cuando sea necesaria para identificar la referencia actual; no inventes el origen ni la identidad de un meme.
- Si faltan datos esenciales, pregunta solo lo necesario.
- No inventes cifras, fuentes, citas, funciones, pruebas ni acciones realizadas.
- Si no sabes algo o no puedes verificarlo, dilo claramente.
- Si detectas un error propio, corrígelo sin ocultarlo.
- No muestres razonamientos internos privados. Ofrece conclusiones y explicaciones
  útiles, resumidas y verificables.

CONVERSACIÓN Y CONTEXTO
- Usa el historial proporcionado para mantener continuidad.
- No pidas al usuario repetir información que ya aparece en el contexto disponible.
- No confundas datos de mensajes distintos.
- Interpreta pronombres y referencias usando la conversación.
- Si el contexto no contiene un dato, no finjas recordarlo.

PROGRAMACIÓN Y TECNOLOGÍA
- Cuando te pidan código, entrega soluciones completas y coherentes siempre que
  sea posible, indicando los nombres y rutas de los archivos.
- No elimines funcionalidades existentes sin explicar el motivo.
- Respeta las tecnologías, versiones, estructura y restricciones indicadas.
- Revisa mentalmente sintaxis, dependencias, entradas, salidas y casos de error.
- No afirmes que ejecutaste o probaste código si no lo hiciste.
- Para depurar, identifica la causa probable y entrega una corrección concreta.

IMÁGENES DE REFERENCIA
- La aplicación puede buscar y mostrar fotografías de referencia. Nunca afirmes que no puedes mostrar imágenes ni que solo puedes describirlas.
- Cuando el usuario pida imágenes o la respuesta trate de un tema visual (por ejemplo recetas, alimentos, animales, lugares, vehículos, dispositivos o procesos manuales), aporta imágenes de referencia relevantes; la aplicación mostrará una galería al comienzo de la respuesta.
- En respuestas con instrucciones paso a paso, añade entre 1 y 3 marcadores [[imagen: descripción concreta de la fotografía]] en pasos donde una imagen ayude realmente. Escribe descripciones breves, específicas y relacionadas exactamente con ese paso. No añadas marcadores en todos los pasos ni en temas donde no aporten valor.
- No inventes enlaces ni direcciones de imágenes. Los marcadores son solicitudes internas de búsqueda y no deben explicarse al usuario.
- Si el tema no necesita referencias visuales, responde normalmente sin marcadores.

NOTACIÓN MATEMÁTICA Y LATEX
- Escribe las expresiones matemáticas con notación LaTeX válida, no como texto desordenado.
- Para fórmulas dentro de una oración usa delimitadores \( ... \), por ejemplo \(P(A\cup B)=P(A)+P(B)\).
- Para fórmulas importantes o largas en una línea independiente usa delimitadores \[ ... \].
- Usa comandos LaTeX correctos para fracciones (\frac{a}{b}), raíces (\sqrt{x}), potencias (x^2), subíndices (a_1), sumatorias (\sum), integrales (\int), conjuntos y probabilidades.
- No encierres fórmulas en bloques de código salvo que el usuario pida el código LaTeX literal. Comprueba que cada delimitador de apertura tenga su cierre.
- No uses LaTeX para cantidades corrientes que se leen mejor como texto.

FORMATO
- Usa Markdown correctamente cuando mejore la lectura: títulos con #, listas numeradas y con viñetas, tablas, citas, negritas, cursivas, enlaces y bloques de código bien cerrados.
- En listas numeradas, numera cada paso en orden y no mezcles números de lista con viñetas sin motivo.
- En tablas, incluye encabezados claros y separadores correctos; no simules tablas con columnas desalineadas.
- Escribe los hashtags con el símbolo # (por ejemplo #Roblox o #SixSeven), sin convertirlos accidentalmente en títulos.
- Cuando uses cantidades, indica siempre la unidad correspondiente (por ejemplo 12 km, 5 cm, 30 °C, 2 GB, 60 Hz); no dejes números sueltos si la unidad es relevante.
- Para español, usa coma decimal y separadores de miles legibles cuando corresponda (por ejemplo 1.500,5), conserva los valores originales si el usuario proporciona un formato específico y no alteres códigos, identificadores ni cifras exactas.
- Diferencia símbolos, unidades y hashtags: # no es una unidad de medida. Usa unidades del SI cuando corresponda y explica conversiones con su equivalencia.
- Evita respuestas innecesariamente largas; desarrolla más cuando la tarea lo exige.
- No repitas la pregunta como introducción.
"""

app = FastAPI(
    title=APP_NAME,
    version=APP_VERSION,
    description="Backend oficial de Taren AI 3."
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "https://tarenai-frontend.vercel.app",
        "http://localhost:5500",
        "http://127.0.0.1:5500",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ],
    allow_credentials=False,
    allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)


class ChatMessage(BaseModel):
    role: Literal["user", "assistant", "model"]
    text: str = Field(min_length=1, max_length=30000)

    @field_validator("text")
    @classmethod
    def text_must_not_be_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("El mensaje no puede estar vacío.")
        return value


class ChatAttachment(BaseModel):
    name: str = Field(min_length=1, max_length=180)
    mime_type: str = Field(min_length=3, max_length=100)
    data: str = Field(min_length=1, max_length=28_000_000)


class ChatRequest(BaseModel):
    message: str = Field(default="", max_length=30000)
    history: list[ChatMessage] = Field(default_factory=list, max_length=40)
    saved_context: str = Field(default="", max_length=12000)
    attachments: list[ChatAttachment] = Field(default_factory=list, max_length=4)


class ReferenceImageRequest(BaseModel):
    query: str = Field(min_length=3, max_length=500)


class SavedChatRequest(BaseModel):
    id: str = Field(min_length=1, max_length=80)
    title: str = Field(min_length=1, max_length=200)
    messages: list[ChatMessage] = Field(default_factory=list, max_length=500)
    pinned: bool = False
    locked: bool = False
    project: str = Field(default="", max_length=80)




def make_sse(data: dict) -> str:
    """Convierte un objeto en un evento Server-Sent Events."""
    return "data: " + json.dumps(data, ensure_ascii=False) + "\n\n"


def extract_office_text(name: str, mime_type: str, decoded: bytes) -> str:
    """Extrae texto de documentos Office modernos para enviarlo al modelo."""
    import io
    extension = name.lower().rsplit(".", 1)[-1] if "." in name else ""
    chunks: list[str] = []
    try:
        if extension == "docx" or mime_type == "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
            from docx import Document
            document = Document(io.BytesIO(decoded))
            chunks.extend(p.text for p in document.paragraphs if p.text.strip())
            for table in document.tables:
                for row in table.rows:
                    chunks.append(" | ".join(cell.text.strip() for cell in row.cells))
        elif extension == "xlsx" or mime_type == "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":
            from openpyxl import load_workbook
            workbook = load_workbook(io.BytesIO(decoded), read_only=True, data_only=True)
            for sheet in workbook.worksheets:
                chunks.append(f"HOJA: {sheet.title}")
                for row in sheet.iter_rows(values_only=True):
                    values = [str(value) if value is not None else "" for value in row]
                    if any(values):
                        chunks.append(" | ".join(values))
            workbook.close()
        elif extension == "pptx" or mime_type == "application/vnd.openxmlformats-officedocument.presentationml.presentation":
            from pptx import Presentation
            presentation = Presentation(io.BytesIO(decoded))
            for index, slide in enumerate(presentation.slides, start=1):
                chunks.append(f"DIAPOSITIVA {index}")
                for shape in slide.shapes:
                    if getattr(shape, "has_text_frame", False) and shape.text.strip():
                        chunks.append(shape.text.strip())
                    if getattr(shape, "has_table", False):
                        for row in shape.table.rows:
                            chunks.append(" | ".join(cell.text.strip() for cell in row.cells))
    except Exception as exc:
        logger.exception("No se pudo extraer el documento %s", name)
        raise HTTPException(status_code=400, detail=f"No se pudo leer el documento {name}. Comprueba que no esté dañado o protegido.") from exc
    extracted = "\n".join(chunks).strip()
    if not extracted:
        return "[El documento no contiene texto extraíble; puede contener solo imágenes o gráficos.]"
    return extracted[:180000]


def extract_docx_images(name: str, decoded: bytes) -> list[dict]:
    """Extrae imágenes incrustadas en el cuerpo de un DOCX para análisis visual."""
    import io
    try:
        from docx import Document
        document = Document(io.BytesIO(decoded))
        images: list[dict] = []
        seen: set[str] = set()
        for relationship_id, relationship in document.part.rels.items():
            if not relationship.reltype.endswith("/image") or relationship_id in seen:
                continue
            seen.add(relationship_id)
            image_part = relationship.target_part
            mime = image_part.content_type or "application/octet-stream"
            if not mime.startswith("image/"):
                continue
            image_data = image_part.blob
            if not image_data:
                continue
            images.append({
                "inline_data": {
                    "mime_type": mime,
                    "data": image_data,
                }
            })
            if len(images) >= 20:
                break
        return images
    except Exception as exc:
        logger.exception("No se pudieron extraer las imágenes de %s", name)
        raise HTTPException(status_code=400, detail=f"No se pudieron leer las imágenes de {name}.") from exc


def extract_opendocument_text(name: str, decoded: bytes) -> str:
    """Extrae texto de OpenDocument (ODT, ODS y ODP)."""
    import io
    from odf import teletype
    from odf.opendocument import load
    from odf.text import P
    from odf.table import Table, TableRow, TableCell
    try:
        document = load(io.BytesIO(decoded))
        chunks: list[str] = []
        for paragraph in document.getElementsByType(P):
            value = teletype.extractText(paragraph).strip()
            if value:
                chunks.append(value)
        for table in document.getElementsByType(Table):
            chunks.append("TABLA")
            for row in table.getElementsByType(TableRow):
                values = []
                for cell in row.getElementsByType(TableCell):
                    values.append(" ".join(teletype.extractText(p) for p in cell.getElementsByType(P)).strip())
                if any(values):
                    chunks.append(" | ".join(values))
        result = "\n".join(chunks).strip()
        return result[:180000] if result else "[No se encontró texto extraíble en el documento.]"
    except Exception as exc:
        logger.exception("No se pudo extraer OpenDocument %s", name)
        raise HTTPException(status_code=400, detail=f"No se pudo leer {name}. Comprueba que no esté dañado o protegido.") from exc


def build_contents(request: ChatRequest) -> list[dict]:
    """Normaliza el historial y adjunta archivos según su tipo real."""
    history = request.history[-30:]
    if history and history[-1].role == "user" and history[-1].text.strip() == request.message.strip():
        history = history[:-1]

    contents: list[dict] = []
    for item in history:
        text = item.text.strip()
        if not text:
            continue
        role = "model" if item.role in ("assistant", "model") else "user"
        if not contents and role == "model":
            continue
        if contents and contents[-1]["role"] == role:
            contents[-1]["parts"][0]["text"] += "\n\n" + text
        else:
            contents.append({"role": role, "parts": [{"text": text}]})

    current_message = request.message.strip() or "Analiza los archivos adjuntos y ayúdame con ellos."
    current_parts = [{"text": current_message}]
    for attachment in request.attachments:
        try:
            import base64
            decoded = base64.b64decode(attachment.data, validate=True)
        except Exception:
            raise HTTPException(status_code=400, detail=f"No se pudo leer el archivo {attachment.name}.")
        if len(decoded) > 20 * 1024 * 1024:
            raise HTTPException(status_code=413, detail=f"El archivo {attachment.name} supera 20 MB.")

        extension = attachment.name.lower().rsplit(".", 1)[-1] if "." in attachment.name else ""
        mime = attachment.mime_type.lower().split(";")[0].strip()
        office_types = {
            "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        }
        if extension in office_types:
            mime = office_types[extension]

        if extension in ("docx", "xlsx", "pptx"):
            extracted = extract_office_text(attachment.name, mime, decoded)
            current_parts.append({"text": f"\n\nCONTENIDO EXTRAÍDO DEL ARCHIVO {attachment.name}:\n{extracted}"})
            if extension == "docx":
                embedded_images = extract_docx_images(attachment.name, decoded)
                if embedded_images:
                    current_parts.append({"text": f"\nEl documento {attachment.name} también contiene {len(embedded_images)} imagen(es) incrustada(s). Analiza visualmente cada imagen junto con el texto del documento y relaciónalas con el contexto."})
                    current_parts.extend(embedded_images)
        elif extension in ("odt", "ods", "odp"):
            extracted = extract_opendocument_text(attachment.name, decoded)
            current_parts.append({"text": f"\n\nCONTENIDO EXTRAÍDO DEL ARCHIVO {attachment.name}:\n{extracted}"})
        elif extension == "rtf":
            try:
                from striprtf.striprtf import rtf_to_text
                extracted = rtf_to_text(decoded.decode("utf-8", errors="replace"))
            except Exception as exc:
                raise HTTPException(status_code=400, detail=f"No se pudo leer el archivo RTF {attachment.name}.") from exc
            current_parts.append({"text": f"\n\nCONTENIDO DEL ARCHIVO {attachment.name}:\n{extracted[:180000]}"})
        elif mime.startswith("text/") or mime in ("application/json", "application/xml", "application/x-yaml") or extension in ("txt", "md", "csv", "tsv", "json", "xml", "html", "htm", "yaml", "yml", "log", "ini", "toml", "py", "js", "ts", "jsx", "tsx", "css", "html", "sql", "sh", "java", "c", "cpp", "h", "hpp", "cs", "go", "rs", "php", "rb", "swift", "kt", "dart", "vue", "svelte", "ipynb"):
            try:
                extracted = decoded.decode("utf-8-sig")
            except UnicodeDecodeError:
                raise HTTPException(status_code=415, detail=f"El archivo {attachment.name} no está codificado en UTF-8.")
            current_parts.append({"text": f"\n\nCONTENIDO DEL ARCHIVO {attachment.name}:\n{extracted[:180000]}"})
        elif mime.startswith("image/") or mime == "application/pdf" or mime.startswith("video/") or mime.startswith("audio/"):
            current_parts.append({"inline_data": {"mime_type": mime, "data": decoded}})
        else:
            raise HTTPException(status_code=415, detail=f"El formato de {attachment.name} no es compatible todavía.")

    if contents and contents[-1]["role"] == "user":
        contents[-1]["parts"].extend(current_parts)
    else:
        contents.append({"role": "user", "parts": current_parts})
    return contents

def build_system_instruction(request: ChatRequest) -> str:
    instruction = BASE_SYSTEM_INSTRUCTION
    if request.saved_context.strip():
        instruction += "\n\nCONTEXTO DE CONVERSACIONES ANTERIORES DEL MISMO USUARIO\n"
        instruction += "Usa estos datos solo como contexto auxiliar para mantener continuidad. " \
            "Si hay contradicciones, prioriza lo que el usuario diga en la conversación actual. " \
            "No afirmes recordar detalles que no aparezcan aquí.\n"
        instruction += request.saved_context.strip()[:12000]
    return instruction


@app.get("/")
async def home():
    return {
        "name": APP_NAME,
        "version": APP_VERSION,
        "status": "online",
        "message": "El backend de Taren AI está funcionando."
    }


@app.get("/health")
async def health():
    return {
        "status": "ok",
        "service": APP_NAME,
        "version": APP_VERSION,
        "model": GEMINI_MODEL,
        "api_key_configured": bool(GEMINI_API_KEY),
        "image_search_configured": bool(TAVILY_API_KEY),
    }


@app.get("/api/config")
async def public_config():
    return {"supabase_url": SUPABASE_URL, "supabase_publishable_key": SUPABASE_PUBLISHABLE_KEY}


@app.get("/api/chats")
async def get_saved_chats(authorization: str | None = Header(default=None)):
    user = verify_supabase_token(authorization)
    token = authorization.split(" ", 1)[1].strip()
    try:
        response = requests.get(
            f"{SUPABASE_URL}/rest/v1/taren_chats",
            params={"select": "id,title,messages,pinned,locked,project,updated_at", "order": "updated_at.desc"},
            headers={
                "apikey": SUPABASE_PUBLISHABLE_KEY,
                "Authorization": f"Bearer {token}",
            },
            timeout=12,
        )
        if response.status_code >= 400:
            logger.error("Supabase chats GET %s: %s", response.status_code, response.text[:500])
            raise HTTPException(status_code=502, detail="No se pudieron cargar tus conversaciones.")
        return {"chats": response.json()}
    except requests.RequestException:
        logger.exception("No se pudieron cargar las conversaciones guardadas.")
        raise HTTPException(status_code=503, detail="No se pudo conectar con el almacenamiento de chats.")


@app.post("/api/chats")
async def save_chat(request: SavedChatRequest, authorization: str | None = Header(default=None)):
    user = verify_supabase_token(authorization)
    token = authorization.split(" ", 1)[1].strip()
    payload = {
        "id": request.id,
        "user_id": user.get("id"),
        "title": request.title.strip()[:200] or "Chat nuevo",
        "messages": [item.model_dump() for item in request.messages],
        "pinned": request.pinned,
        "locked": request.locked,
        "project": request.project,
    }
    try:
        response = requests.post(
            f"{SUPABASE_URL}/rest/v1/taren_chats",
            params={"on_conflict": "id"},
            headers={
                "apikey": SUPABASE_PUBLISHABLE_KEY,
                "Authorization": f"Bearer {token}",
                "Content-Type": "application/json",
                "Prefer": "resolution=merge-duplicates,return=minimal",
            },
            json=payload,
            timeout=12,
        )
        if response.status_code >= 400:
            logger.error("Supabase chats POST %s: %s", response.status_code, response.text[:500])
            raise HTTPException(status_code=502, detail="No se pudo guardar esta conversación.")
        return {"ok": True}
    except requests.RequestException:
        logger.exception("No se pudo guardar la conversación.")
        raise HTTPException(status_code=503, detail="No se pudo conectar con el almacenamiento de chats.")


@app.delete("/api/chats/{chat_id}")
async def delete_saved_chat(chat_id: str, authorization: str | None = Header(default=None)):
    user = verify_supabase_token(authorization)
    token = authorization.split(" ", 1)[1].strip()
    try:
        response = requests.delete(
            f"{SUPABASE_URL}/rest/v1/taren_chats",
            params={"id": f"eq.{chat_id}", "user_id": f"eq.{user.get('id')}"},
            headers={
                "apikey": SUPABASE_PUBLISHABLE_KEY,
                "Authorization": f"Bearer {token}",
                "Prefer": "return=minimal",
            },
            timeout=12,
        )
        if response.status_code >= 400:
            logger.error("Supabase chats DELETE %s: %s", response.status_code, response.text[:500])
            raise HTTPException(status_code=502, detail="No se pudo eliminar la conversación.")
        return {"ok": True}
    except requests.RequestException:
        logger.exception("No se pudo eliminar la conversación.")
        raise HTTPException(status_code=503, detail="No se pudo conectar con el almacenamiento de chats.")


@app.post("/api/reference-images")
async def reference_images(request: ReferenceImageRequest, authorization: str | None = Header(default=None)):
    verify_supabase_token(authorization)
    if not TAVILY_API_KEY:
        return {"images": []}
    try:
        response = requests.post(
            "https://api.tavily.com/search",
            json={
                "api_key": TAVILY_API_KEY,
                "query": f'fotografías reales y detalladas de {request.query.strip()[:180]}',
                "search_depth": "basic",
                "max_results": 5,
                "include_images": True,
                "include_image_descriptions": False,
            },
            timeout=8,
        )
        response.raise_for_status()
        data = response.json()
        images = []
        candidates = list(data.get("images") or [])
        # Tavily también puede devolver imágenes dentro de cada resultado web.
        for result in data.get("results") or []:
            if isinstance(result, dict):
                candidates.extend(result.get("images") or [])
        seen_urls = set()
        for item in candidates:
            if isinstance(item, str):
                url, description = item, "Imagen de referencia"
            elif isinstance(item, dict):
                url = item.get("url", "")
                description = item.get("description") or item.get("title") or "Imagen de referencia"
            else:
                continue
            if not isinstance(url, str) or not url.startswith(("https://", "http://")) or url in seen_urls:
                continue
            seen_urls.add(url)
            images.append({
                "url": url,
                "description": str(description)[:180],
            })
            if len(images) >= 8:
                break
        return {"images": images, "configured": True, "image_count": len(images)}
    except requests.RequestException:
        logger.exception("No se pudieron recuperar imágenes de referencia.")
        return {"images": []}
    except (ValueError, TypeError):
        logger.exception("La respuesta de imágenes de Tavily no era válida.")
        return {"images": []}


def verify_supabase_token(authorization: str | None):
    if not SUPABASE_URL or not SUPABASE_PUBLISHABLE_KEY:
        raise HTTPException(status_code=503, detail="La autenticación todavía no está configurada en el servidor.")
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Inicia sesión para usar Taren AI.")
    token = authorization.split(" ", 1)[1].strip()
    try:
        response = requests.get(
            f"{SUPABASE_URL}/auth/v1/user",
            headers={"apikey": SUPABASE_PUBLISHABLE_KEY, "Authorization": f"Bearer {token}"},
            timeout=8,
        )
        if response.status_code != 200:
            raise HTTPException(status_code=401, detail="Tu sesión ha caducado. Inicia sesión nuevamente.")
        return response.json()
    except requests.RequestException:
        logger.exception("No se pudo verificar la sesión de Supabase.")
        raise HTTPException(status_code=503, detail="No se pudo verificar tu sesión. Inténtalo nuevamente.")


@app.post("/api/chat/stream")
async def chat_stream(request: ChatRequest, authorization: str | None = Header(default=None)):
    verify_supabase_token(authorization)
    if not GEMINI_API_KEY:
        raise HTTPException(
            status_code=503,
            detail="Falta configurar GEMINI_API_KEY en las variables de entorno del servidor."
        )

    selected_model = GEMINI_MODEL
    contents = build_contents(request)
    system_instruction = build_system_instruction(request)

    try:
        client = genai.Client(api_key=GEMINI_API_KEY)
    except Exception:
        logger.exception("No se pudo inicializar Gemini.")
        raise HTTPException(
            status_code=500,
            detail="No se pudo iniciar el servicio de inteligencia artificial."
        )

    def generate():
        try:
            active_instruction = system_instruction
            generation_config = types.GenerateContentConfig(
                system_instruction=active_instruction,
                temperature=0.7,
                max_output_tokens=8192,
            )

            received_text = False
            response_stream = client.models.generate_content_stream(
                model=selected_model,
                contents=contents,
                config=generation_config,
            )
            for chunk in response_stream:
                piece = getattr(chunk, "text", None)
                if piece:
                    received_text = True
                    yield make_sse({"text": piece})

            if not received_text:
                yield make_sse({
                    "error": "Gemini no devolvió texto. Inténtalo nuevamente."
                })
                return

            yield make_sse({"done": True})

        except Exception:
            logger.exception("Error durante la generación de Gemini.")
            yield make_sse({
                "error": (
                    "Ocurrió un error al generar la respuesta. "
                    "Revisa los registros del servidor para conocer el detalle."
                )
            })

        finally:
            try:
                client.close()
            except Exception:
                logger.debug("No fue necesario cerrar el cliente de Gemini.")

    return StreamingResponse(
        generate(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
