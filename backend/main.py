
import json
import logging
import os
from typing import Literal

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from google import genai
from google.genai import types
from pydantic import BaseModel, Field

load_dotenv()

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("taren-ai")

APP_NAME = "Taren AI"
APP_VERSION = "3.0.0"

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-2.5-flash").strip()

SYSTEM_INSTRUCTION = """
Eres Taren AI, un asistente de inteligencia artificial útil,
amable, claro y preciso.

Responde en el idioma que utilice el usuario.
Explica los temas difíciles de forma sencilla cuando sea necesario.
Cuando escribas código, entrega código completo y funcional siempre
que sea posible, e indica claramente qué archivo debe contenerlo.
No inventes resultados, fuentes, acciones ni capacidades.
Si no sabes algo, dilo con honestidad.
Utiliza Markdown cuando ayude a organizar la respuesta.
"""


app = FastAPI(
    title=APP_NAME,
    version=APP_VERSION,
    description="Backend oficial de Taren AI."
)


# Permitir que el frontend se comunique con el backend.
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
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)


class ChatMessage(BaseModel):
    role: Literal["user", "assistant", "model"]
    text: str = Field(min_length=1, max_length=30000)


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=30000)
    history: list[ChatMessage] = Field(default_factory=list)


def make_sse(data: dict) -> str:
    """Convierte un objeto en un evento Server-Sent Events."""
    return "data: " + json.dumps(data, ensure_ascii=False) + "\n\n"


def build_contents(request: ChatRequest):
    """Prepara el historial para la API de Gemini."""

    history = request.history[-30:]

    # El frontend actual también envía el último mensaje en history.
    # Lo quitamos para evitar que Gemini reciba el mismo mensaje dos veces.
    if history and (
        history[-1].role == "user"
        and history[-1].text.strip() == request.message.strip()
    ):
        history = history[:-1]

    contents = []

    for item in history:
        text = item.text.strip()

        if not text:
            continue

        role = "model" if item.role in ("assistant", "model") else "user"

        # Gemini espera que los turnos alternen entre user y model.
        if contents and contents[-1]["role"] == role:
            contents[-1]["parts"][0]["text"] += "\n\n" + text
        else:
            contents.append({
                "role": role,
                "parts": [{"text": text}]
            })

    # El mensaje actual siempre se agrega al final.
    current_message = request.message.strip()

    if contents and contents[-1]["role"] == "user":
        contents[-1]["parts"][0]["text"] += "\n\n" + current_message
    else:
        contents.append({
            "role": "user",
            "parts": [{"text": current_message}]
        })

    return contents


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
        "api_key_configured": bool(GEMINI_API_KEY)
    }


@app.post("/api/chat/stream")
async def chat_stream(request: ChatRequest):
    if not GEMINI_API_KEY:
        raise HTTPException(
            status_code=503,
            detail="Falta configurar GEMINI_API_KEY en las variables de entorno del servidor."
        )

    contents = build_contents(request)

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
            response_stream = client.models.generate_content_stream(
                model=GEMINI_MODEL,
                contents=contents,
                config=types.GenerateContentConfig(
                    system_instruction=SYSTEM_INSTRUCTION,
                    temperature=0.7,
                    max_output_tokens=8192,
                ),
            )

            received_text = False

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
                "error": "Ocurrió un error al generar la respuesta. Revisa la configuración de Gemini e inténtalo nuevamente."
            })

        finally:
            try:
                client.close()
            except Exception:
                pass

    return StreamingResponse(
        generate(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
