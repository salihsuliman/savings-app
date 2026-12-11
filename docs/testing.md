# Testing

## Every change

```bash
npm run check            # typecheck, lint, Jest, Edge Function tests
npm run test:db          # database tests (needs `supabase start`)
npm run test:sync-local  # a full sync against the local database with made-up data
```

## On devices

The Maestro flows in `.maestro/` use local made-up data, never real accounts.

1. Start the local database: `supabase start`.
2. Build the app for the simulator, pointed at it. The runner refuses any build that isn't.

   ```bash
   npx expo prebuild -p ios
   cd ios
   EXPO_PUBLIC_SUPABASE_URL=http://localhost:54321 \
   EXPO_PUBLIC_SUPABASE_ANON_KEY="$(supabase status -o env | sed -n 's/^ANON_KEY="\(.*\)"$/\1/p')" \
   xcodebuild -workspace Kitty.xcworkspace -scheme Kitty -configuration Release \
     -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' \
     -derivedDataPath build/sim CODE_SIGNING_ALLOWED=NO build
   ```

3. Run the matrix:

   ```bash
   scripts/maestro-matrix.sh ios/build/sim/Build/Products/Release-iphonesimulator/Kitty.app \
     phase3,phase4,phase6 1 2 3 5
   ```

It signs in by itself, using the local test inbox. Screenshots land in
`.maestro/screenshots/final/<device>/` (not committed).
