# Website चालू करने के steps (Android phone से, Chrome में)

**GitHub सिर्फ़ code रखता है, website नहीं चलाता।** तीन free accounts चाहिए: **Supabase** (data और files),
**GitHub** (code), **Vercel** (website चलाना)। कोई button न दिखे तो Chrome के menu में "Desktop site" चालू करें।

## भाग 1: Supabase
1. supabase.com → **New project** → Region: **Mumbai** → बनने तक रुकें।
2. बाएँ menu में **SQL Editor** खोलें। `supabase-setup.sql` file का **पूरा** text copy करके paste करें → **Run**।
   अगर warning का box आए तो confirm करें। आख़िर में `Setup complete` और `3` दिखना चाहिए।
3. ये तीन चीज़ें copy करके रखें:
   - **Project URL** (`https://....supabase.co`), Project Settings → Data API या ऊपर **Connect** button में
   - **Publishable key** (`sb_publishable_...`), Project Settings → API Keys
   - **Secret key** (`sb_secret_...`), उसी page पर। **यह किसी को न दें और GitHub पर न लिखें।**

## भाग 2: GitHub
**ZIP को सीधे GitHub में upload करके छोड़ना काम नहीं करेगा; उसे खोलना (unzip) ज़रूरी है।**

1. github.com → **New repository** → **Private** चुनें → **Add a README** चालू करें → **Create**।
2. Repository में **Code → Codespaces → Create codespace on main**।
3. बाईं तरफ़ files की list में खाली जगह को देर तक दबाएँ → **Upload…** → `indian-official-ram.zip` चुनें।
4. नीचे **Terminal** में यह पूरी line paste करके Enter दबाएँ:

```bash
unzip -o '*.zip' && rm *.zip && git add -A && git commit -m "website" && git push
```

## भाग 3: Vercel
1. vercel.com → **Continue with GitHub** → **Add New → Project** → अपनी repository को **Import** करें।
2. **Environment Variables** में ये तीन भरें (नाम बिल्कुल ऐसे ही):

| Name | Value |
|---|---|
| `SUPABASE_URL` | Project URL |
| `SUPABASE_PUBLISHABLE_KEY` | Publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | Secret key |

3. **Deploy** दबाएँ। आपका link `https://....vercel.app` होगा।
4. बाद में कोई value बदलें तो **Deployments → Redeploy** करें।

Website पर आने वाले से सिर्फ़ **2027** माँगा जाएगा। (Code बदलना हो तो Vercel में `ACCESS_CODE` जोड़ें।)

## भाग 4: जाँच (दो phones से)
एक phone से photo, video, link और APK डालें। दूसरे phone पर website खोलें: सब लगभग 20 seconds में दिखना चाहिए।

## Free plan की सीमाएँ (December 2026 में जाँची गईं, बदल सकती हैं)
- एक file अधिकतम **50 MB**, कुल storage **1 GB**, और हर महीने download की सीमा 5 GB (और 5 GB cached)।
- **1 हफ़्ते** तक कोई activity न हो तो Supabase project pause हो जाता है; dashboard से दोबारा चालू करें। Data बना रहता है।
- Vercel का free plan सिर्फ़ non-commercial काम के लिए है।

## दिक्कत आए तो
| Screen पर | क्या करें |
|---|---|
| Setup is not finished | Vercel में लिखा हुआ variable जोड़ें, फिर Redeploy |
| could not reach the database or storage | URL और Secret key जाँचें, SQL दोबारा Run करें, project pause तो नहीं |
| Storage refused the key (401) | `SUPABASE_PUBLISHABLE_KEY` दोबारा copy करें, Redeploy |
| Video काला दिखे | Video को H.264 MP4 में बदलकर डालें |
