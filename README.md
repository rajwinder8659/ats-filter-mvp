# Resume ATS Filtering Web App

AI-assisted bulk resume screening monorepo built with **React + TypeScript + shadcn/ui** and **Python FastAPI + Datalab OCR + Gemini** (Datalab PDF-to-JSON OCR in `lite` mode, keyword expansion, candidate chunk summaries, and server-side resume storage/ZIP export).

## Architecture

- **Datalab PDF-to-JSON OCR (`server/app/services/datalab_service.py`)**: Converts uploaded PDFs into structured JSON using Datalab's `/api/v1/convert` endpoint (`mode=lite` by default — the cheapest tier at ~$0.50/1,000 pages, `output_format=json`), caches the JSON per resume on disk, and extracts clean text blocks in reading order.
- **Client-Side ATS Matching (`client/src/utils/matcher.ts`)**: Runs weighted `%` keyword matching with word-boundary regexes and slices compact text chunks around matched sections to minimize AI token usage.
- **Python AI & Storage Backend (`server/app/`)**:
  - `POST /api/resumes/upload` & `POST /api/resumes/{resume_id}/ocr` — Persists uploaded PDFs in `server/storage/resumes/`, runs Datalab PDF-to-JSON OCR, and caches `<resume_id>__ocr.json`.
  - `GET /api/resumes/{resume_id}/ocr-json` — Returns the stored Datalab OCR JSON payload for a resume.
  - `POST /api/keywords` — Expands HR job requirements + manual keywords into a weighted keyword array using Gemini (`gemini-2.5-flash-lite` by default, with local fallback if no API key is set).
  - `POST /api/summarize` — Generates concise candidate summaries & fit labels from filtered resume chunks.
  - `POST /api/resumes/export` — Builds downloadable `.zip` archives with optional `shortlisted_summary.csv`.

## Quick Start

1. **Configure API keys**:
   ```bash
   cp .env.example .env
   # Add your DATALAB_API_KEY and GEMINI_API_KEY to .env
   ```
   *(Datalab defaults to `DATALAB_MODE=lite` for the lowest OCR cost. Gemini also supports local fallback mode if no key is set.)*

2. **Start both services with one command**:
   ```bash
   npm run dev
   ```
   - Frontend: `http://localhost:5173`
   - Backend API: `http://localhost:8000` (Swagger docs at `/docs`)

## Monorepo Layout

```text
resume-filter-app/
├── package.json              # Root scripts (`npm run dev`, `npm run build`, `npm run typecheck`)
├── .env.example              # DATALAB_API_KEY, GEMINI_API_KEY & model configuration
├── client/                   # React + Vite + TypeScript + shadcn/ui
│   └── src/
│       ├── components/       # Workflow panels + shadcn/ui primitives (components/ui/)
│       ├── hooks/            # useAtsWorkflow.ts (end-to-end state orchestration)
│       ├── services/         # api.ts (backend client + Datalab OCR pool)
│       ├── types/            # Shared TypeScript interfaces (ats.ts)
│       └── utils/            # matcher.ts (% scoring & relevant chunk extraction)
└── server/                   # Python FastAPI backend
    ├── requirements.txt
    ├── storage/resumes/      # Persisted PDF uploads, cached OCR JSON & manifest.json
    └── app/
        ├── main.py           # App entry, CORS & /api/health
        ├── config.py         # Settings loader (.env)
        ├── schemas.py        # Pydantic request/response models
        ├── routers/          # keywords.py, summarize.py, resumes.py
        └── services/         # datalab_service.py, gemini_service.py, storage_service.py
```
