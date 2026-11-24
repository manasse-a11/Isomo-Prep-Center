# ISOMO Prep Center — Python Edition

Independent Streamlit version on the `python-copy` branch. It does not alter the React/TypeScript production app.

## Run locally (Windows)
```powershell
git clone https://github.com/manasse-a11/Isomo-Prep-Center.git
cd Isomo-Prep-Center
git checkout python-copy
py -m venv .venv
.venv\\Scripts\\Activate.ps1
pip install -r python_copy/requirements.txt
streamlit run python_copy/app.py
```

## Configure
Create `.streamlit/secrets.toml` locally (never commit keys):
```toml
SUPABASE_URL = "https://YOUR_PROJECT.supabase.co"
SUPABASE_ANON_KEY = "YOUR_SUPABASE_ANON_KEY"
GEMINI_API_KEY = "YOUR_GEMINI_API_KEY"
```
Run `python_copy/schema.sql` in the Supabase SQL Editor to create this edition's tables and RLS policies. Auth role comes from trusted `app_metadata`; do not set teacher/admin roles from the public client.

Without Supabase, preview mode is session-only; the role selector is **not authentication** and must not be used for public deployment.

## Current modules
Dashboard; DET practice (reading, writing prompts, listening transcription, speaking prompts); SAT Reading & Writing, Maths, SAT Quest; vocabulary Game Zone; Library; Fluency Studio prototype; Gemini Study Coach; community-post prototype; Teacher portal; Teacher DMS register/task tracker; progress summaries.

## Still missing vs the main application
This is not feature-equivalent yet. The adaptive 45-minute DET mock, official scoring, full 2,000-word Fluency curriculum, SAT video catalogue and full-length tests, interactive game collection, secure teacher cohort reporting, moderated group chat, file uploads, complete admin account lifecycle, and comprehensive automated tests remain to be implemented and verified. Python edition data is separate and does not synchronize automatically with the main app.

## Hosting
Use a Streamlit-compatible host. The existing Vercel React deployment remains unchanged.
