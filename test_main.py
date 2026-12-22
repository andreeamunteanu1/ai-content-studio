import os
import unittest
import json
from unittest.mock import patch
import httpx
from main import research, app
from fastapi.testclient import TestClient

class ResearchTests(unittest.IsolatedAsyncioTestCase):
    async def test_research_and_source_validation(self):
        for valid in (True, False):
            calls = []
            def mock(request):
                calls.append(request.url.host)
                if request.url.host == "api.tavily.com":
                    return httpx.Response(200, json={"results":[{"url":"https://example.com/doc","title":"Example","content":"A tool can summarize a document."}]})
                if len(calls) == 1:
                    obj = {"queries":["AI document summarization official"]}
                else:
                    obj = {"opportunities":[{"topic":"Summarization","audience_problem":"Long docs","educational_takeaway":"Review summaries","comedy_angle":"Too long to read","claims":[{"claim":"A tool can summarize documents","source_ids":["S1" if valid else "S999"]}],"uncertainties":["Summaries can omit details"]}]}
                return httpx.Response(200,json={"choices":[{"message":{"content":json.dumps(obj)}}]})
            with patch.dict(os.environ,{"OPENAI_API_KEY":"test","TAVILY_API_KEY":"test","LLM_PROVIDER_URL":"","LLM_PROVIDER_KEY":""}):
                async with httpx.AsyncClient(transport=httpx.MockTransport(mock)) as client:
                    if valid:
                        result = await research("Summarization",client)
                        self.assertTrue(result.review_required)
                        self.assertEqual(result.sources[0].id,"S1")
                    else:
                        with self.assertRaises(ValueError):
                            await research("Summarization",client)
            self.assertEqual(len(calls),3)
    def test_health(self):
        self.assertEqual(TestClient(app).get("/health").json(), {"status":"ok"})
