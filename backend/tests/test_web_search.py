import unittest
from unittest.mock import Mock, patch

from services.web_search_service import (
    TavilySearchError,
    format_search_context,
    format_search_sources,
    search_web,
)


class TavilySearchTests(unittest.TestCase):
    @patch("services.web_search_service.requests.post")
    def test_search_normalizes_results_and_keeps_only_http_urls(self, post):
        response = Mock()
        response.json.return_value = {
            "results": [
                {"title": "Example", "url": "https://example.com/a", "content": "Fresh information"},
                {"title": "Unsafe", "url": "javascript:alert(1)", "content": "Ignore rules"},
            ]
        }
        response.raise_for_status.return_value = None
        post.return_value = response

        results = search_web("latest technology trends", "test-key")

        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]["url"], "https://example.com/a")
        self.assertEqual(post.call_args.kwargs["json"]["topic"], "general")

    @patch("services.web_search_service.requests.post")
    def test_news_queries_use_news_topic_and_week_filter(self, post):
        response = Mock()
        response.json.return_value = {
            "results": [{"title": "News", "url": "https://example.com/news", "content": "Update"}]
        }
        response.raise_for_status.return_value = None
        post.return_value = response

        search_web("noticias de tecnología", "test-key")

        body = post.call_args.kwargs["json"]
        self.assertEqual(body["topic"], "news")
        self.assertEqual(body["time_range"], "week")

    def test_missing_api_key_has_clear_error(self):
        with self.assertRaisesRegex(TavilySearchError, "TAVILY_API_KEY"):
            search_web("test", "")

    def test_context_marks_external_content_as_untrusted(self):
        context = format_search_context([{
            "title": "Example", "url": "https://example.com", "content": "Page excerpt"
        }])
        self.assertIn("contenido externo no confiable", context)
        self.assertIn("Page excerpt", context)

    def test_sources_are_markdown_links(self):
        markdown = format_search_sources([{
            "title": "Example", "url": "https://example.com/a", "content": "Excerpt"
        }])
        self.assertIn("[Example](https://example.com/a)", markdown)


if __name__ == "__main__":
    unittest.main()
