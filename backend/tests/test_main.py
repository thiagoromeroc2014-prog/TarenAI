import asyncio
import unittest

from pydantic import ValidationError

from main import (
    APP_VERSION,
    ChatRequest,
    ChatMessage,
    build_contents,
    build_system_instruction,
    collect_grounding_sources,
    format_grounding_sources,
    capabilities,
    health,
)


class ChatRequestTests(unittest.TestCase):
    def test_old_frontend_payload_remains_valid(self):
        request = ChatRequest(
            message="Hola Taren",
            history=[
                ChatMessage(role="user", text="Hola Taren"),
            ],
        )
        self.assertEqual(request.message, "Hola Taren")
        self.assertEqual(request.personality, "balanced")
        self.assertEqual(request.response_style, "balanced")

    def test_blank_message_is_rejected(self):
        with self.assertRaises(ValidationError):
            ChatMessage(role="user", text="   ")

    def test_current_message_is_not_duplicated(self):
        request = ChatRequest(
            message="Mensaje actual",
            history=[
                ChatMessage(role="user", text="Mensaje actual"),
            ],
        )
        contents = build_contents(request)
        self.assertEqual(len(contents), 1)
        self.assertEqual(contents[0]["parts"][0]["text"], "Mensaje actual")

    def test_consecutive_roles_are_grouped(self):
        request = ChatRequest(
            message="Pregunta nueva",
            history=[
                ChatMessage(role="user", text="Primera parte"),
                ChatMessage(role="user", text="Segunda parte"),
                ChatMessage(role="assistant", text="Respuesta anterior"),
            ],
        )
        contents = build_contents(request)
        self.assertEqual([item["role"] for item in contents], ["user", "model", "user"])
        self.assertIn("Primera parte\n\nSegunda parte", contents[0]["parts"][0]["text"])
        self.assertEqual(contents[-1]["parts"][0]["text"], "Pregunta nueva")

    def test_advanced_reasoning_instruction_is_added(self):
        request = ChatRequest(message="Resuelve esto", reasoning="advanced")
        instruction = build_system_instruction(request)
        self.assertIn("MODO DE ANÁLISIS AVANZADO", instruction)

    def test_web_search_is_opt_in(self):
        default_request = ChatRequest(message="Hola")
        search_request = ChatRequest(message="Busca noticias actuales", web_search=True)
        self.assertFalse(default_request.web_search)
        self.assertTrue(search_request.web_search)

    def test_custom_instructions_are_included(self):
        request = ChatRequest(
            message="Hola",
            custom_instructions="Explica con ejemplos sencillos.",
        )
        instruction = build_system_instruction(request)
        self.assertIn("Explica con ejemplos sencillos.", instruction)


class WebSearchGroundingTests(unittest.TestCase):
    def test_grounding_sources_are_collected_from_metadata(self):
        response = {
            "candidates": [{
                "grounding_metadata": {
                    "grounding_chunks": [{
                        "web": {
                            "uri": "https://example.com/article",
                            "title": "Example article",
                        }
                    }]
                }
            }]
        }
        sources = {}
        collect_grounding_sources(response, sources)
        self.assertEqual(sources["https://example.com/article"], "Example article")

    def test_grounding_sources_are_rendered_as_markdown_links(self):
        markdown = format_grounding_sources({
            "https://example.com/article": "Example article"
        })
        self.assertIn("[Example article](https://example.com/article)", markdown)

    def test_non_http_grounding_urls_are_ignored(self):
        response = {
            "candidates": [{
                "grounding_metadata": {
                    "grounding_chunks": [{
                        "web": {"uri": "javascript:alert(1)", "title": "Unsafe"}
                    }]
                }
            }]
        }
        sources = {}
        collect_grounding_sources(response, sources)
        self.assertEqual(sources, {})


class EndpointMetadataTests(unittest.TestCase):
    def test_health_reports_version(self):
        result = asyncio.run(health())
        self.assertEqual(result["version"], APP_VERSION)
        self.assertEqual(result["status"], "ok")

    def test_capabilities_do_not_claim_unimplemented_features(self):
        result = asyncio.run(capabilities())
        self.assertTrue(result["chat"])
        self.assertTrue(result["streaming"])
        self.assertIn("image_generation", result)
        self.assertIn("image_analysis", result)
        self.assertTrue(result["web_search"])
        self.assertFalse(result["web_research"])
        self.assertEqual(result["web_search_provider"], "Tavily")
        self.assertTrue(result["file_analysis"])
        self.assertFalse(result["python_execution"])


if __name__ == "__main__":
    unittest.main()


class FileAnalysisTests(unittest.TestCase):
    def test_plain_text_is_extracted(self):
        from services.file_service import analyze_uploaded_file
        result = analyze_uploaded_file("nota.txt", "Hola desde Taren".encode())
        self.assertEqual(result["file_type"], "txt")
        self.assertEqual(result["extracted_text"], "Hola desde Taren")

    def test_json_is_formatted(self):
        from services.file_service import analyze_uploaded_file
        result = analyze_uploaded_file("datos.json", b'{"name":"Taren"}')
        self.assertIn('"name": "Taren"', result["extracted_text"])

    def test_unsupported_extension_is_rejected(self):
        from services.file_service import FileAnalysisError, analyze_uploaded_file
        with self.assertRaises(FileAnalysisError):
            analyze_uploaded_file("program.exe", b"not safe")

    def test_empty_file_is_rejected(self):
        from services.file_service import FileAnalysisError, analyze_uploaded_file
        with self.assertRaises(FileAnalysisError):
            analyze_uploaded_file("empty.txt", b"")
