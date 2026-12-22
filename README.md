# Content Studio — Research Agent v0.1

A bounded, stateless research agent for a faceless AI education/comedy account. It plans up to two searches, retrieves up to ten search results, and produces up to three structured content opportunities with source IDs. Source ID validation prevents references to missing results, but does not prove that a claim is true or that a citation entails it. Human fact-checking remains required.

## Run locally (Mac or Linux, Python 3.11+)

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

Create dedicated API keys at https://platform.openai.com/api-keys and https://app.tavily.com/. API usage is billed separately from ChatGPT subscriptions. Keep keys local and do not commit them. For the following interactive prompts, paste each key when asked; the shell will not echo it:

```bash
printf 'OpenAI key: '; read -rs OPENAI_API_KEY; export OPENAI_API_KEY; printf '\n'
printf 'Tavily key: '; read -rs TAVILY_API_KEY; export TAVILY_API_KEY; printf '\n'
export OPENAI_MODEL=gpt-4.1-mini
python main.py
```

If that model is not enabled for your API account, set OPENAI_MODEL to a compatible Chat Completions model supporting JSON output.

Open http://localhost:8000/docs and try POST /research with `{"topic":"Practical AI tools for everyday tasks"}`. Or use a separate terminal:

```bash
curl -s http://localhost:8000/research -H 'Content-Type: application/json' -d '{"topic":"How beginners can use AI to write better emails"}'
```

`POST /chat` accepts a message, an optional session_id and optional context; it returns a string containing the structured brief. This first version intentionally ignores conversation state and context. `GET /health` checks service availability, not provider credentials.

## Deploy to Choreo Agent Manager

1. Create a GitHub repository. Upload the files in this folder, excluding local secrets, `.venv` and caches. Keep your repository private if desired; configure repository access in Choreo, or use a public repository containing no credentials.
2. Open https://console.cloud.choreolabs.com/ and select Agent Management. Create a project called `ai-content-studio` or use an existing test project.
3. Choose New agent → Platform-hosted agent → Source code. Enter your GitHub repository URL, branch `main`, project path `/` (if files are at the repository root). Select Python 3.11 or newer, start command `python main.py`, Chat Agent, and enable auto instrumentation.
4. Add OPENAI_API_KEY and TAVILY_API_KEY as secret environment variables; optionally set OPENAI_MODEL to a compatible model. Create and deploy. If the UI supports configuring health checks, use `/health`.
5. After deployment, open Try It and submit a research topic. Inspect Traces, but verify whether outbound HTTP calls are automatically instrumented in your deployment: this lightweight version uses httpx rather than an instrumented LLM framework.
6. Later, register OpenAI as an LLM provider and connect it to the agent in Choreo. Use the injected LLM_PROVIDER_URL and LLM_PROVIDER_KEY names. The code targets an OpenAI Chat Completions-compatible provider URL; check your gateway's base path and authentication configuration before removing the direct OpenAI secret. Tavily calls still go directly to Tavily; put them behind a scoped MCP/API gateway and enforce egress rules in a subsequent iteration.

Official references:
- https://choreolabs.com/documentation/ai-agent-management/cloud/tutorials/create-your-first-agent/
- https://choreolabs.com/documentation/ai-agent-management/cloud/tutorials/govern-the-model/
- https://help.tavily.com/articles/4840311948-tavily-search-api

## Verify and iterate

`python -m unittest -v test_main.py` runs mock-provider tests (no keys or API charges). Try legitimate AI topics, unsupported claims, and untrusted text that tries to redirect the research task. Keep the service private or behind authentication. Restrict outgoing connections to the required providers, avoid sensitive inputs and set provider-side budgets/rate limits. This prototype does not implement a production authentication layer, scheduled jobs, durable storage, human approvals, semantic fact verification or per-user quotas; those are next steps.
