# AI Copilot (bring-your-own-key)

Desktop only (>760px): a sparkle icon on the right rail opens **AI Copilot**. On mobile it is hidden and the layout is unchanged.

## Keys
- Click the key icon (panel header), the provider chip, or "Masukkan API key". Pick a provider, paste your own key, and optionally set a base URL or model. Use **Tes koneksi** to test it and **Hapus key** to remove it.
- Keys are stored **only in this browser**: `localStorage` (`tw-ai-keys-v1`), or `sessionStorage` if you tick "Jangan simpan, hanya sesi ini". They are never sent to Tradingwise for storage and never written to logs, URLs or the notification log. Browser extensions on the same device can read keys stored in the browser, so use a dedicated key with a spending limit.
- Requests go straight from the browser to the provider (`credentials: omit`, `referrerPolicy: no-referrer`).

## Providers (preset endpoints)
| Provider | Base URL | Auth | Adapter |
|---|---|---|---|
| OpenAI | https://api.openai.com/v1 | Bearer | OpenAI-compatible |
| Anthropic | https://api.anthropic.com/v1 | x-api-key + anthropic-version + anthropic-dangerous-direct-browser-access | Messages |
| Google Gemini | https://generativelanguage.googleapis.com/v1beta/openai | Bearer | OpenAI-compatible |
| OpenRouter | https://openrouter.ai/api/v1 | Bearer | OpenAI-compatible |
| Groq | https://api.groq.com/openai/v1 | Bearer | OpenAI-compatible |
| Mistral | https://api.mistral.ai/v1 | Bearer | OpenAI-compatible |
| DeepSeek | https://api.deepseek.com | Bearer | OpenAI-compatible |
| xAI (Grok) | https://api.x.ai/v1 | Bearer | OpenAI-compatible |
| Together AI | https://api.together.xyz/v1 | Bearer | OpenAI-compatible |
| Fireworks | https://api.fireworks.ai/inference/v1 | Bearer | OpenAI-compatible |
| Cerebras | https://api.cerebras.ai/v1 | Bearer | OpenAI-compatible |
| Perplexity | https://api.perplexity.ai | Bearer | OpenAI-compatible (no tool calling, no /models: chat only) |
| Hugging Face router | https://router.huggingface.co/v1 | Bearer | OpenAI-compatible |
| Ollama (local) | http://localhost:11434/v1 | none | OpenAI-compatible; start with `OLLAMA_ORIGINS` allowing the Tradingwise origin |
| LM Studio (local) | http://localhost:1234/v1 | none | OpenAI-compatible; turn on "Enable CORS" in the server settings |
| Custom | your URL | optional Bearer | OpenAI-compatible |

The model list is loaded live from each provider's `/models` endpoint. A small editable fallback list covers providers without one, or a failed request. Responses are streamed (SSE).

Local servers are plain http, so browsers block them from an https page (mixed content). Use them from `http://localhost` (the Node server).

## Optional proxy (Node server only)
`POST|GET /api/ai/proxy`, with the target in the `x-ai-target` header and the key in the normal auth header. The UI shows the "Lewat server Tradingwise" toggle only when `/api/ai/health` responds.
- Only https preset hosts are allowed, and only these paths: `/chat/completions`, `/messages`, `/models`. Requests with userinfo, ports or query strings are refused, and redirects are not followed. It cannot be used as an open proxy or for SSRF.
- Requires the `x-tw-ai: 1` header (which forces a CORS preflight that this server never approves) and rejects `Sec-Fetch-Site: cross-site`.
- Only these headers are forwarded: authorization, x-api-key, anthropic-version, content-type, accept and x-title. Cookies and Origin are dropped.
- Nothing is stored or logged: no key, body or response. Limits are a 2 MB body and a 120 s timeout. Set `AI_PROXY=off` to disable it.
- **The static / Vercel build (dist/) and the edge worker have no proxy, so they always call providers browser-direct.**

## Agent
Tools map only to existing app functions:
- get_chart_state, get_indicator_values, get_smc_signals
- set_symbol, set_timeframe, add_indicator, remove_indicator
- draw_trendline, draw_horizontal_line, draw_fibonacci
- list_drawings, select_drawing
- delete_drawing* and create_price_alert*

*These need an "Izinkan" click first.

Every step appears in the chat. An agent cursor animates to the toolbar button or chart point it acts on. Stop aborts the request.

The model receives only market context: symbol (cTrader shown by name, never account or instrument ids), timeframe, a summary of the last 40 candles, enabled indicators and the drawing count. It never receives keys or account data.

## Pine Script tab
**Tulis / Jelaskan / Perbaiki** use the AI. Generated code can be inserted into the Pine Editor, or inserted and run, through the existing subset parser (`src/pine.js`). Features outside the subset are listed. "Cek" and Run work without a key.
