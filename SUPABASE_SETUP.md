# Eirene - Supabase Setup Notes

## Required: Create the profiles table

Run this SQL in your Supabase SQL editor (project: lbwcogbzredtnerthfvw):

CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT,
  baby_birth_date DATE,
  preferred_language TEXT DEFAULT 'english',
  avatar_url TEXT,
  onboarding_complete BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own profile"
  ON public.profiles FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Users can insert their own profile"
  ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);
CREATE POLICY "Users can update their own profile"
  ON public.profiles FOR UPDATE USING (auth.uid() = id);

-- Repair existing policies if profile inserts are rejected by RLS:
DROP POLICY IF EXISTS "Users can view their own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can insert their own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
CREATE POLICY "Users can view their own profile"
  ON public.profiles FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Users can insert their own profile"
  ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);
CREATE POLICY "Users can update their own profile"
  ON public.profiles FOR UPDATE USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- Auto-create profile on signup (optional but recommended)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS 
BEGIN
  INSERT INTO public.profiles (id, name)
  VALUES (NEW.id, NEW.raw_user_meta_data->>'display_name')
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
 LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

## Cloudinary profile photos

The frontend requires these environment variables for unsigned uploads:

    CLOUDINARY_CLOUD_NAME=your_cloud_name
    CLOUDINARY_UPLOAD_PRESET=your_unsigned_upload_preset

The current `.env.local` file does not contain these variables yet. Do not add a Cloudinary API secret; profile photos use the unsigned upload preset only.

## AI companion

The server-side `/api/chat` endpoint requires this variable in `.env.local` or the deployment environment:

  GROQ_API_KEY=your_groq_api_key

Never use a `NEXT_PUBLIC_` prefix for this key. The browser sends only the Supabase access token to the server; Groq is called server-side.

The chat persistence expects `public.ai_conversations` to expose `user_id`, `user_message`, `assistant_response`, and `created_at` columns. Its RLS policies should restrict reads and inserts to `auth.uid() = user_id`.

## NOTE: If you skip this, the app falls back to localStorage for onboarding tracking.

## Auth Settings (Supabase Dashboard > Authentication)
- Email/Password: ENABLED
- Site URL: http://localhost:5173
- Redirect URLs: add http://localhost:5173/reset-password.html

## Run locally
npx serve . --listen 5173
Then visit: http://localhost:5173/welcome.html
