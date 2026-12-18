# Paperweight app

Expo development build (not Expo Go). The app only gets `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`, from `app/.env`.

* `npm run ios`: build and install on the iPhone plugged into this Mac (free Apple ID signing; the app expires every 7 days, so run it again then).
* `npm start`: start the dev server for the installed app.
* `npm run types`: regenerate `src/lib/database.types.ts` after every migration.
