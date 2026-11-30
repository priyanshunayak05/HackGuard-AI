# LLM framework

Tool framework and scoring agent used by the `/api/llm` routes and by team submissions.

- **Groq** is the text LLM (PDF evaluation, the scoring agent, `llm.chat`).
- **Hugging Face** is used for image-to-text.

```
llm/
  index.js                    llm.chat(), llm.runTool(), llm.listTools(), llm.status()
  toolRegistry.js             register / list / run tools
  config.js                   env settings (models, limits)
  errors.js                   LLMError (status + code)
  attachments.js              runs the PDF / image tools on submission uploads, saves + loads their results
  providers/groq.js           chatCompletion()  (Groq, OpenAI-compatible API)
  providers/huggingface.js    imageToText()     (Hugging Face vision model via the chat endpoint)
  providers/imageText.js      shared image prompt + reply cleanup for both image providers
  providers/http.js           fetch with timeout + error detail helpers
  tools/pdfEvaluatorTool.js   read PDF text -> evaluate with Groq
  tools/imageToTextTool.js    image -> text with a Hugging Face model
  prompts/submission-evaluator.system.txt   HOW THE AGENT SCORES (edit this file to change the rules)
  agents/submissionEvaluator.js             the scoring agent
```

## How a submission is evaluated

1. The team submits the GitHub URL and, optionally, a PDF and up to 5 images.
2. Tools run:
   - GitHub inspector (`services/githubEvaluator.js`) -> repo metadata, tests, CI, security findings, commit audit, sandbox result, code excerpts
   - PDF tool -> text read from the PDF plus its own evaluation
   - Image tool -> one text description per image
3. `agents/submissionEvaluator.js` puts all three tool outputs into one message and sends it to Groq together with
   `prompts/submission-evaluator.system.txt`. The agent scores every hackathon criterion.
4. Saved to the database:
   - `evaluation_reports` / `submissions.ai_total_score`: the per-criterion scores (admins can still override them)
   - `submission_attachments`: the PDF and image tool results (uploaded files are NOT stored)
   - `submission_ai_reports`: the agent output, the exact input sent to it, the model and the prompt version

If `GROQ_API_KEY` is missing or Groq fails, the rule-based scores are used and the report says so.
"Re-run AI Evaluation" (admin) re-uses the saved PDF / image results.

## Setup

1. In `backend/`: `npm install` (adds `multer` and `pdf-parse`).
2. Create the new tables once: `node --env-file=.env scripts/run-phase3-migration.mjs`
3. Add to `backend/.env`:

```
GROQ_API_KEY=your-groq-api-key
HF_TOKEN=your-huggingface-token
# optional
GROQ_MODEL=llama-3.3-70b-versatile
# Leave HF_IMAGE_MODEL unset to auto-detect a working vision model, or set your own:
# HF_IMAGE_MODEL=Qwen/Qwen2.5-VL-7B-Instruct
# Image provider: auto (Hugging Face first, Groq backup), huggingface, or groq
IMAGE_PROVIDER=auto
GROQ_VISION_MODEL=qwen/qwen3.8-27b
LLM_AGENT_MAX_INPUT_CHARS=18000
```

## Adding a tool

1. Create `tools/myTool.js` that default-exports `{ name, description, input, run(input) }`.
2. Register it in `index.js`: `tools.register(myTool)`.
3. Call it with `llm.runTool('my_tool', input)` or add a route in `routes/llm.routes.js`.
