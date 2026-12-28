# AlgaeAI

An open, expert-reviewed database of algae and diatoms, with AI-assisted identification as the starting point.

- **Identify**: upload a microscope or bloom image (JPG, PNG, HEIC, TIFF, WebP). A vision model suggests the most likely genus, lists the candidates it ruled out and why, and flags harmful bloom species.
- **Check the evidence**: taxonomy, toxins and ecology come from the curated database where a record exists; otherwise GBIF taxonomy plus clearly labelled AI estimates.
- **Contribute**: signed-in users submit observations (prefilled from an identification). Reviewers approve, reject or return them for revision. Approved observations are published to the open species library with credit.

```
frontend/   Next.js 16 + React 19 + Tailwind CSS 4   (Vercel)
backend/    FastAPI + Gemini                          (Cloud Run / Docker)
neon/       Database schema for Neon Postgres
supabase/   Old Supabase migrations (history) and the library seed data
```

## Running locally

### Backend

```bash
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt -r requirements-dev.txt
cp .env.example .env        # fill in GEMINI_API_KEY and the Neon settings
uvicorn main:app --reload --port 8000
python -m pytest tests      # uses in-memory fakes; no network needed
# Optional, against an empty scratch Postgres:
# TEST_DATABASE_URL=postgresql://... python -m pytest tests/test_postgres.py
```

API docs are served at http://localhost:8000/docs.

### Frontend

```bash
cd frontend
npm install
# .env.local
#   NEXT_PUBLIC_API_URL=http://localhost:8000
npm run dev
```

## Database, sign-in and storage

All three run in one Neon project.

- **Database**: run `neon/schema.sql` on an empty database. Browsers never connect to it; everything goes through the backend.
- **Sign-in**: Neon Auth with email and password. **"Verify at sign-up" must stay on**: reviewers are recognised by email address, and the backend refuses accounts whose address isn't confirmed. Add the site's address under trusted domains.
- **Storage**: a private bucket `uploads` and a public-read bucket `algae-images`, reached through links signed by the `images` function (`neon/functions/images`). Neon gives the function its storage credentials, so the backend needs none. To deploy it: `neon functions deploy images --src neon/functions/images/index.mjs`. Setting `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY` on the backend makes it use storage directly instead.

| Setting | Where |
| --- | --- |
| `DATABASE_URL` | backend |
| `NEXT_PUBLIC_API_URL` | frontend |

`NEON_AUTH_BASE_URL` (both) and `IMAGES_SIGNER_URL`, `AWS_ENDPOINT_URL_S3` (backend) default to the production project; set them to use another one.

The project moved from Supabase in December 2026. `legacy_users` holds the old accounts; when someone signs in with the same verified address, their old identifications and submissions move to the new account.

## How data flows

| Data | Where it lives | Who can see it |
| --- | --- | --- |
| Uploaded images | private `uploads` bucket, shown through short-lived signed URLs | the owner, reviewers, and anyone with the link if shared (guest results are link-viewable) |
| Identification results | `identification_history` | same as above |
| Submissions | `species_submissions` | the contributor and reviewers |
| Approved records | `algae_species`, images copied to the public `algae-images` bucket | everyone |

Rate limits (`ANON_DAILY_IDENTIFY_LIMIT`, `USER_DAILY_IDENTIFY_LIMIT`) are enforced on the server per IP or per account. The limiter is in-memory, so it assumes a single backend instance.

## Reviewers

Reviewers are the accounts listed in `ADMIN_EMAILS` on the backend (comma-separated). The frontend asks `/api/me` whether the signed-in user is a reviewer, so no admin email is baked into the client.
