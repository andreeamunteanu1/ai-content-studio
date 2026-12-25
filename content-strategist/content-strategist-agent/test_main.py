import os
import unittest
from unittest.mock import patch, AsyncMock
from fastapi.testclient import TestClient
from main import app, Batch, normalize, provider, call_model
from fastapi import HTTPException

def candidate(id="a", sources="[S1] docs", claims="Fact [S1]"):
    return {"id":id,"topic":"A useful AI tip","claims":claims,"sources":sources}
def batch(*ideas):
    return Batch.model_validate({"week_start":"2026-12-28","ideas":list(ideas)})
def evaluation(id="a", score=8):
    return {"id":id,"scores":dict.fromkeys(["audience_relevance","educational_value","humour_potential","novelty","shareability","evidence_quality"],score),
            "rationale":"Specific and useful","content_type":"practical_tip","format":"reel","hook":"Try this instead",
            "creative_concept":"Compare two prompts","creative_instructions":["Show the inputs","Show the contrast"],
            "cta":"Save for later","production_complexity":"low","verification":["Verify feature availability"]}
class Tests(unittest.TestCase):
    def test_scoring_and_duration(self):
        r=normalize(batch(candidate()),[evaluation()])
        self.assertEqual(r["evaluations"][0]["score"],80)
        self.assertEqual(r["evaluations"][0]["duration_seconds"],35)
        self.assertTrue(r["evaluations"][0]["review_required"])
    def test_partial_and_unknown(self):
        r=normalize(batch(candidate(),candidate("b")),[evaluation(),{"id":"b"},{"id":["bad"]},evaluation("unknown")])
        self.assertEqual(len(r["evaluations"]),1)
        self.assertTrue(r["warnings"])
    def test_evidence_gate(self):
        r=normalize(batch(candidate(sources="")),[evaluation(score=10)])
        self.assertEqual(r["evaluations"][0]["scores"]["evidence_quality"],3)
    def test_chat_and_health(self):
        with patch("main.call_model",new=AsyncMock(return_value=[evaluation()])):
            c=TestClient(app)
            self.assertEqual(c.get("/health").status_code,200)
            result=c.post("/chat",json={"message":batch(candidate()).model_dump_json(),"context":{"format":"json"}})
            self.assertEqual(result.status_code,200)
            self.assertIn("evaluations",result.json()["response"])
            self.assertEqual(c.post("/chat",json={"message":"hello"}).status_code,422)
    def test_gateway(self):
        with patch.dict(os.environ,{"LLM_PROVIDER_URL":"https://gateway.test/model","LLM_PROVIDER_KEY":"fake"},clear=True):
            endpoint,headers=provider()
            self.assertEqual(endpoint,"https://gateway.test/model/chat/completions")
            self.assertEqual(headers,{"API-Key":"fake"})
    def test_duplicate_input(self):
        c=TestClient(app)
        self.assertEqual(c.post("/evaluate",json={"week_start":"2026-12-28","ideas":[candidate(),candidate()]}).status_code,422)

class ProviderTests(unittest.IsolatedAsyncioTestCase):
    async def test_rate_limit(self):
        import httpx
        response=httpx.Response(429,headers={"Retry-After":"91"})
        with patch("main.provider",return_value=("https://gateway.test",{})), patch("httpx.AsyncClient") as ctx:
            ctx.return_value.__aenter__.return_value.post=AsyncMock(return_value=response)
            with self.assertRaises(HTTPException) as e:
                await call_model(batch(candidate()))
            self.assertEqual(e.exception.status_code,429)
            self.assertEqual(e.exception.headers["Retry-After"],"91")
if __name__=="__main__":unittest.main()
