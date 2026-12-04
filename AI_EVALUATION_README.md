# HackGuard-AI — AI Evaluation, Tools & Submission Changes

This file lists everything added on top of the original project: the LLM framework, the AI tools,
the scoring agent, the new submission options, publishing, and team deletion.

---

## 1. Setup

```bash
cd backend
npm install                                   # adds multer + pdf-parse
node --env-file=.env scripts/run-phase3-migration.mjs   # attachments + AI report tables
node --env-file=.env scripts/run-phase4-migration.mjs   # hackathons.allow_resubmission
npm run dev
```

`backend/.env` (see `.env.example`):

| Variable | Purpose |
|---|---|
| `GROQ_API_KEY` | Groq text LLM (scoring agent, PDF evaluation) — **required** |
| `GROQ_MODEL` | Default `llama-3.3-70b-versatile` |
| `HF_TOKEN` | Hugging Face token for image-to-text |
| `HF_IMAGE_MODEL` | Optional preferred vision model(s), comma separated. Unset = auto-detect |
| `IMAGE_PROVIDER` | `auto` (Hugging Face first, Groq backup), `huggingface` or `groq` |
| `GROQ_VISION_MODEL` | Groq vision model used as image fallback |

On start the server prints `[LLM] .env: <path> | GROQ_API_KEY found/MISSING`. The `.env` is always loaded
from `backend/.env`, whatever folder the server is started from. Restart after every `.env` change.

---

## 2. Backend LLM framework — `backend/llm/`

| Path | What it does |
|---|---|
| `index.js` | Exports `llm` (`tools`, `chat`, `runTool`, `listTools`, `status`) |
| `config.js` | Reads all settings from env (keys, models, size limits) |
| `errors.js` | `LLMError` with status + code |
| `toolRegistry.js` | Registers tools by name |
| `providers/groq.js` | Groq chat completion (JSON mode) and Groq vision |
| `providers/huggingface.js` | Hugging Face image-to-text (auto-finds live vision models, retries) |
| `providers/imageText.js`, `providers/http.js` | Shared prompt/cleanup and timed fetch |
| `tools/pdfEvaluatorTool.js` | **Tool `pdf_evaluator`** |
| `tools/imageToTextTool.js` | **Tool `image_to_text`** |
| `attachments.js` | Runs the tools on a submission's files and saves the results |
| `agents/submissionEvaluator.js` | **The scoring agent** |
| `prompts/submission-evaluator.system.txt` | **System prompt: how the agent scores** (edit freely, re-read on every call) |

### Tools
- **`pdf_evaluator`** — reads the PDF text (`pdf-parse`), then scores it on a 4-criterion rubric
  (clarity, technical depth, relevance, completeness) with Groq. Falls back to a simple heuristic if Groq fails.
- **`image_to_text`** — describes an image/screenshot. Hugging Face vision model first; if its credits are
  used up or it fails, Groq vision is used. Reports which provider/model produced the text.
- Files are held in memory only (never stored on disk).

### API routes (`/api/llm`, login required)
`GET /tools`, `POST /pdf/evaluate`, `POST /image/describe` — used by the **AI Tools** page.

---

## 3. The scoring agent

When a team leader submits, the agent receives:
1. **GitHub tool output** — repo inspection (files, languages, README/tests/CI/license, security and quality findings, commit integrity) plus rule-based baseline scores.
2. **PDF tool output** — extracted text and the PDF evaluation.
3. **Image tool output** — the description of each image.
4. The hackathon's evaluation criteria (name, weight, max marks), the project title and summary.

How it scores (full rules in the system prompt file):
- Every criterion gets a score from 0 to its max marks, with a summary, strengths and **issues (why marks were cut)**.
- Total = weighted average of the criteria (`score / max × weight`), shown out of 100.
- **Relevance rules:** a PDF or image that is unrelated to the hackathon/project earns **no credit** and is
  flagged in `attachmentChecks` (relevant / partly / irrelevant); it never lowers the GitHub-based score by itself,
  but it cannot raise it. Empty or unreadable files count as nothing.
- If the LLM fails, the rule-based baseline scores are used and the report says so (`mode: heuristic` + warning).
- The exact input sent to the model, the model name and a prompt version (hash) are saved with every report.

### Saved data (migration phase 3)
`submission_attachments` (uploaded files + tool results) and `submission_ai_reports`
(agent input, agent output, mode, model, prompt version, warning). Per-criterion results are in `evaluation_reports`.

---

## 4. Submission options (participant)

- **Submissions** page: optional **PDF** (1) and **images** (up to 5) next to the GitHub URL.
- Live sandbox terminal still streams progress; the report opens automatically when finished.
- Right after evaluation the team sees the **provisional AI score**, per-criterion marks, **marks lost and why**,
  strengths, the AI agent report, PDF/image relevance and tool results.
- The final score and organizer feedback appear only after the admin publishes.

## 5. Resubmission control (admin)

When creating/editing a hackathon the organizer chooses **Allow resubmission after results are published: Yes / No**
(`hackathons.allow_resubmission`, default No). If No, a published result locks the team's submission.
A resubmission re-evaluates the project and resets it to unpublished.

## 6. Publishing (admin)

- **Submissions** page: a green **Publish** button on each evaluated row, and **Publish result / Unpublish** in the detail panel.
- Publish saves the final score (admin override if set, otherwise the AI score) and the publish time.
- Endpoints: `POST /api/submissions/:id/publish` and `/unpublish` (hackathon owner only).
- The existing "Publish Final Results" button still publishes everything at once.
- Admins can still edit criterion marks, override the total and add feedback before publishing.

## 7. Team deletion (participant)

Team leaders get a **Delete Team** button in My Teams → Manage. It removes the team, members, invitations,
join requests, enrollments and submissions (with their reports). Endpoint: `DELETE /api/teams/:teamId` (leader only).

---

## 8. Frontend files

- New: `services/llmService.js`, `components/llm/*` (dropzone, PDF panel, image panel, attachments field, `SubmissionLLMPanel`),
  `components/common/ResubmissionOption.jsx`, `pages/shared/AIToolsPage.jsx` (sidebar **AI Tools**).
- Edited: `ParticipantSubmissions`, `ParticipantResults`, `AdminSubmissions`, `CreateHackathonPage`, `EditHackathonPage`,
  `ParticipantTeam`, `submissionService`, `teamService`, `Sidebar`, `App.jsx`.

## 9. Troubleshooting

| Symptom | Fix |
|---|---|
| "Groq API key is not configured" / log says `GROQ_API_KEY MISSING` | Key must be in `backend/.env` as `GROQ_API_KEY=gsk_...` (no quotes/spaces, not in `.env.example`); restart |
| "Groq rejected the API key" | Key wrong, revoked or copied with extra characters — create a new one at console.groq.com |
| Groq rate limit (429) | Wait, or set a smaller/other `GROQ_MODEL` |
| Image error "credits used up" | Hugging Face credits finished; Groq vision is used automatically (`IMAGE_PROVIDER=auto`) |
| "Results are already published; submissions are locked" | Turn on resubmission for that hackathon, or Unpublish the result |
| Report missing tables | Run the phase 3 migration |
