# Railway Video Worker

The worker is a provider gateway/orchestrator. Railway runs the API; it is not itself a GPU video-generation engine.

## Endpoints

- `GET /health` — Railway health check.
- `GET /api/providers` — reports whether a provider is configured.
- `POST /api/video/jobs` — submits a job. Requires `Authorization: Bearer <WORKER_API_TOKEN>`.

Example request:

```json
{
  "prompt": "A short vertical Indonesian product showcase video",
  "workflow": {}
}
```

The `workflow` object is required for ComfyUI. A cloud HTTP provider receives the prompt and payload at `POST {VIDEO_API_URL}/jobs`.

## Environment variables

Configure these in Railway Variables, never in GitHub or browser code:

- `WORKER_API_TOKEN` — long random secret required for job submission.
- `VIDEO_API_URL` — optional base URL for a compatible video API.
- `VIDEO_API_KEY` — optional API credential for that provider.
- `COMFYUI_URL` — optional reachable ComfyUI server URL. ComfyUI must be reachable from Railway; a private PC on a home network is not reachable without a secure tunnel.
- `ALLOWED_ORIGIN` — optional frontend origin allowed by CORS.

Provider selection: configured cloud HTTP API takes priority; otherwise ComfyUI. If neither is configured, generation is deliberately disabled and returns HTTP 503.

## Hybrid deployment plan

1. Use a compatible hosted video API for jobs when configured.
2. Use a separately hosted/self-hosted ComfyUI GPU endpoint when available.
3. Keep provider credentials only in Railway Variables.
4. Store job state and generated asset metadata in Supabase in the next integration step.

The generic HTTP provider contract currently expects `POST /jobs` and a JSON response. Provider-specific polling, result download, Supabase persistence, retries, and moderation are follow-up implementation work. This gateway does not claim that a submitted job is a finished video.
