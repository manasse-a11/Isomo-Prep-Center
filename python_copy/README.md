# ISOMO Prep Center — Python Edition

Independent Streamlit version on `python-copy`; it does not modify the React production app.

## Local setup (Windows)
```powershell
git clone https://github.com/manasse-a11/Isomo-Prep-Center.git
cd Isomo-Prep-Center
git checkout python-copy
py -m venv .venv
.venv\\Scripts\\Activate.ps1
pip install -r python_copy/requirements.txt
streamlit run python_copy/app.py
```

## Configuration
Create `.streamlit/secrets.toml` locally (do not commit secrets):
```toml
SUPABASE_URL = "https://YOUR_PROJECT.supabase.co"
SUPABASE_ANON_KEY = "YOUR_SUPABASE_ANON_KEY"
GEMINI_API_KEY = "YOUR_GEMINI_API_KEY"
```
Apply `python_copy/schema.sql` in Supabase SQL Editor to create the separate Python tables and RLS policies. Roles are read from trusted Auth `app_metadata`; don't grant teacher/admin roles in the client.

Without Supabase, preview mode is session-only and the role selector is **not authentication**. Do not use demo mode for public deployment.

## Implemented starter modules
- Dashboard and learner practice summary
- DET original sample question bank with randomized practice sets, writing prompts, speech-synthesis listen/type, speaking prompts
- SAT Reading & Writing and Maths practice question banks; SAT Quest stages
- Vocabulary game, search library and Fluency Studio level prototype
- Gemini Study Coach
- Community post prototype with database persistence
- Cohort-scoped teacher progress reporting and teacher-only DMS register/task tracker with persistence\n- System Check page for database-table access and Gemini configuration
- Progress history and CSV export
- Pure scoring, progress helper and vocabulary selection functions with unit tests

## Remaining gaps (not feature-equivalent to production)
Adaptive timed DET mock, official score conversion, 2,000 unique vocabulary curriculum with contextual lessons, comprehensive SAT course/video catalogue and full-length tests, more game types, advanced cohort assignment management, robust community moderation/chat, document file upload, full admin approval/archive/restore lifecycle, stronger automated UI/integration tests, and deployment are not yet complete. Python tables and cohort-scoped RLS policies have been applied to the connected Supabase project; verify access with real student and teacher accounts before public release.

## Hosting
Run on Streamlit-compatible hosting. The Vercel production React app is unchanged.


## DET adaptive practice mock
- 24 original items across reading, language use, vocabulary and listening comprehension, with internal difficulty levels.
- A 45-minute session balances skill coverage and adjusts item difficulty using a transparent rolling practice estimate.
- Results appear only after 20 completed items or time expiry. Reports show raw accuracy and per-skill accuracy.
- This is not an official DET, validated psychometric assessment, or official score conversion. Speaking and extended writing are not automatically scored.
