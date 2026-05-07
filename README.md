# BathroomApp

BathroomApp is now an Expo app built for web first, with a direct path to mobile iOS/Android builds.

## Priority Features Included

- Google sign-in via Supabase Auth
- Add bathrooms
- View bathrooms owned by the logged-in user
- Web and mobile-ready codebase with Expo

## Tech Stack

- Expo (React Native + React Native Web)
- Supabase (Auth + Postgres + RLS)
- Vercel (web deployment)

## 1. Install Dependencies

```bash
npm install
```

## 2. Configure Supabase

1. Create a Supabase project.
2. Enable Google provider in Supabase Auth:
	 - Auth -> Providers -> Google -> Enable
	 - Add authorized redirect URLs for local and production, such as:
		 - `http://localhost:8081`
		 - your Vercel app URL
3. In Supabase SQL Editor, run [supabase/schema.sql](supabase/schema.sql).
4. Copy [.env.example](.env.example) to `.env` and fill values:

```env
EXPO_PUBLIC_SUPABASE_URL=...
EXPO_PUBLIC_SUPABASE_ANON_KEY=...
```

## 3. Run Locally

```bash
npm run web
```

You can also run on mobile simulators/devices with:

```bash
npm run ios
npm run android
```

## 4. Deploy to Vercel

1. Push repo to GitHub.
2. Import project in Vercel.
3. Configure environment variables in Vercel project settings:
	- `EXPO_PUBLIC_SUPABASE_URL`
	- `EXPO_PUBLIC_SUPABASE_ANON_KEY`
4. Build command is already set in [vercel.json](vercel.json):

```bash
npm run build:web
```

5. Output directory: `dist`

## Project Structure

- [App.tsx](App.tsx) - auth and bathroom dashboard screens
- [src/lib/supabase.ts](src/lib/supabase.ts) - Supabase client setup
- [supabase/schema.sql](supabase/schema.sql) - table + RLS policies
- [vercel.json](vercel.json) - Vercel build/output config

## Recommended Next Steps

- Add bathroom editing and delete controls
- Invite teammates and organization/workspace support
- Add bathroom task logs and cleaning history