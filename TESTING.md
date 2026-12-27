# Testing guide

## Automated tests (no accounts needed)
```bash
npm install
npx playwright install chromium   # ffmpeg is also required
npm test
```
These run the production build against a **local mock** of Supabase (`scripts/mock-supabase.mjs`). The mock runs the real
`supabase-setup.sql` on an in-process Postgres and imitates the Storage API. The test overwrites the `.next` build folder,
so run `npm run build` again before `npm start`.

**Not covered by the mock:** your hosted Supabase project and its API gateway, Vercel, and a physical Android phone. Use the checklist below after deploying.

## Checklist on the live website (two phones)
| # | Test | Expected |
|---|---|---|
| 1 | Enter `0000` | "Wrong access code" |
| 2 | Enter `2027` on both phones | Home page opens |
| 3 | Open `/api/media` in a private tab | "Please enter the access code again." |
| 4 | Phone A uploads a photo | Progress, then "Published!"; phone B sees it within about 20 seconds |
| 5 | Phone B uploads an MP4 (20–50 MB) | Phone A can play and seek it |
| 6 | During a large upload, turn internet off and on, press Retry if shown | Upload continues and posts once |
| 7 | Publish a link | Clickable, opens in a new tab |
| 8 | Upload an APK | Warning shown; Download works on the other phone |
| 9 | Refresh, close Chrome, reopen | All posts are still there, newest first |
| 10 | Redeploy in Vercel | All posts are still there |

## If something fails
- Error messages and fixes are listed at the end of [DEPLOYMENT.md](DEPLOYMENT.md).
- A video uploads but shows black: the phone recorded it in a codec the browser cannot play (often HEVC). Export it as H.264 MP4.
