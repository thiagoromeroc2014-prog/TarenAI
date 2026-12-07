
import json
from typing import Literal

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from services.ai_service import (
    generate_response,
    generate_response_stream
)

from services.memory_service import (
    init_db,
    add_memory,
    get_memories,
    delete_memory
)


app = FastAPI(
    title="Taren AI API",
    description="Backend oficial de Taren AI",
    version="2.0.0"
)

init_db()


# =================================
# CONFIGURACIÓN CORS
# =================================

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5500",
        "http://127.0.0.1:5500",
        "https://tarenai-frontend-15zon4v5t-taren-ai.vercel.app",
        "https://tarenai-frontend.vercel.app"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# =================================
# MODELOS
# =================================

class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    text: str = Field(max_length=20000)


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=20000)
    history: list[ChatMessage] = Field(default_factory=list)


class MemoryRequest(BaseModel):
    content: str = Field(min_length=1, max_length=2000)


# =================================
# INICIO Y ESTADO DEL SERVIDOR
# =================================

@app.get("/")
def home():
    return {
        "name": "Taren AI",
        "status": "online",
        "version": "2.0.0"
    }


@app.get("/api/health")
def health():
    return {
        "status": "healthy",
        "message": "Taren AI backend funcionando correctamente"
    }


# =================================
# MEMORIA GLOBAL
# =================================

@app.get("/api/memory")
def read_memories():
    return {
        "memories": get_memories()
    }


@app.post("/api/memory")
def create_memory(request: MemoryRequest):
    success = add_memory(request.content)

    if not success:
        raise HTTPException(
            status_code=400,
            detail="No se pudo guardar el recuerdo."
        )

    return {
        "success": True,
        "message": "Recuerdo guardado correctamente."
    }


@app.delete("/api/memory/{memory_id}")
def remove_memory(memory_id: int):
    success = delete_memory(memory_id)

    if not success:
        raise HTTPException(
            status_code=404,
            detail="No se encontró ese recuerdo."
        )

    return {
        "success": True,
        "message": "Recuerdo eliminado."
    }


# =================================
# PREPARAR HISTORIAL
# =================================

def prepare_history(request):
    return [
        item.model_dump()
        for item in request.history[-30:]
    ]


# =================================
# CHAT NORMAL
# =================================

@app.post("/api/chat")
def chat(request: ChatRequest):
    message = request.message.strip()

    if not message:
        raise HTTPException(
            status_code=400,
            detail="El mensaje está vacío."
        )

    try:
        response = generate_response(
            message,
            prepare_history(request)
        )

        return {
            "assistant": "Taren AI",
            "response": response
        }

    except Exception as error:
        print(
            f"[TAREN ERROR] {type(error).__name__}: {error}",
            flush=True
        )

        raise HTTPException(
            status_code=502,
            detail="Taren no pudo completar la respuesta."
        )


# =================================
# CHAT CON STREAMING
# =================================

@app.post("/api/chat/stream")
def chat_stream(request: ChatRequest):
    message = request.message.strip()

    if not message:
        raise HTTPException(
            status_code=400,
            detail="El mensaje está vacío."
        )

    history = prepare_history(request)

    def event_stream():
        try:
            for piece in generate_response_stream(message, history):
                event = json.dumps(
                    {"text": piece},
                    ensure_ascii=False
                )

                yield f"data: {event}\n\n"

            yield 'data: {"done": true}\n\n'

        except Exception as error:
            print(
                f"[TAREN STREAM ERROR] "
                f"{type(error).__name__}: {error}",
                flush=True
            )

            event = json.dumps(
                {
                    "error": "Error al generar la respuesta. "
                             "Revisa el terminal del backend."
                },
                ensure_ascii=False
            )

            yield f"data: {event}\n\n"

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no"
        }
    )
