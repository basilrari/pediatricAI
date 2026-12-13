# PediatricsAI

SvelteKit and Capacitor app for pediatric pre-visit summaries. Clinical rows live in local CSV tables, MiniLM retrieves relevant context, and Gemma 4 E2B is the on-device summarization target. Live speech on Android is filed into one of four report categories.

## Seed data

Six HSIL CSV tables at the repo root, 22 rows total:

| Table | Rows |
| --- | ---: |
| `child_profile` | 3 |
| `biometrics` | 3 |
| `clinical_status` | 2 |
| `prescriptions` | 4 |
| `symptom_timeline` | 5 |
| `transcriptions` | 5 |

The three profiles are Leo Chen, Demo Patient, and Maya Lin. Retrieval keeps at most 8 matches, capped per source at 1 profile, 1 clinical status, 2 biometrics, 2 prescriptions, 3 symptom events, and 2 transcriptions. Embeddings come from `Xenova/all-MiniLM-L6-v2`.

## App

- Home, Reports, Record, and Profile
- Report detail and row search under `/reports`
- Live English transcription through the Android `PediatricsAiTranscription` plugin
- Voice notes classified into symptom timeline, transcription, prescription, or clinical status updates
- Capacitor Android project in `android/`
- Static adapter so the web build can ship inside Capacitor

## Commands

```bash
npm run dev
npm run check
npm run test
npm run model:plan
npm run model:download:android
npm run mobile:sync
npm run mobile:open:android
```

`npm run test` runs 5 unit tests covering CSV ingest, retrieval, prompt context, and the edge-AI runtime description.

## Key entry points

- `src/routes/(appshell)/`: home, reports, record, and profile screens
- `src/lib/features/rag/`: CSV ingest, MiniLM embeddings, and retrieval
- `src/lib/features/media/transcription.ts`: live transcription bridge
- `src/lib/features/edge-ai/`: Gemma runtime contracts
- `scripts/download-gemma.mjs`: Gemma model downloader
- `android/app/src/main/java/com/pediatricsai/previsit/MainActivity.java`: Capacitor plugin registration

## Gemma model setup

- Repo: `litert-community/gemma-4-E2B-it-litert-lm`
- Android file: `gemma-4-E2B-it.litertlm`
- Web file: `gemma-4-E2B-it-web.task`
- Local token source: `HF_TOKEN` in your shell or `.env.local`

```bash
export HF_TOKEN=your_huggingface_token
npm run model:download:android
```

The download target is ignored by git and lands in `android/app/src/main/assets/models/`.
