# Google Play Store Release Checklist — Bound

- **App Name:** Bound
- **Package ID:** `com.bound.attendance`
- **Developer / Publisher:** `algomancerx`
- **Support Email:** `algomancerx@gmail.com`

---

## 1. Host Legal Pages on GitHub Pages
Your legal documents are hosted in `https://github.com/algomancerx/bound-legal.git` (so your main `Bound` app repository can stay **Private**):

1. Open GitHub → `algomancerx/bound-legal` → **Settings → Pages**
2. Under **Build and deployment**, set **Source** = `Deploy from a branch`
3. Select branch `main` and folder `/ (root)`, then click **Save**
4. Verify your live HTTPS URLs (usually live within 1–2 minutes):
   - **Privacy Policy:** `https://algomancerx.github.io/bound-legal/privacy.html`
   - **Terms of Service:** `https://algomancerx.github.io/bound-legal/terms.html`
   - **Legal Hub:** `https://algomancerx.github.io/bound-legal/`

---

## 2. Google Play Console → App Content

- **Privacy policy URL:** `https://algomancerx.github.io/bound-legal/privacy.html`
- **Data safety:**
  - *Does your app collect or share any of the required user data types?*
    - **Before live billing / with direct Google Play Billing only:** **No** (all classes, logs, and settings stay local in SQLite; Google Play handles payments directly).
    - **If you later add RevenueCat (`react-native-purchases`):** Update to **Yes** for *Purchase history* / *App User ID* (Collected for App Functionality, encrypted in transit, not sold or used for ads).
- **Ads:** **No**, my app does not contain ads.
- **App access:** All functionality is accessible without login / special credentials (note in reviewer notes if Pro paywall is still in test mode vs live Play Billing).
- **Content rating (IARC):** Utility / Productivity / Education with no user-generated content, violence, or gambling → **Everyone / 3+**.
- **Target audience & content:** `13–15`, `16–17`, `18+` (keep **Under 13** unchecked unless targeting children under Google Families Policy).
- **News / COVID-19 / Financial / Health / Government:** All **No**.

---

## 3. Store Listing Assets & Suggested Copy

- **Short description (≤ 80 chars):**
  `Track college attendance, check skip buffers, and plan leaves locally.` *(69 chars)*
- **Required graphics:**
  - App icon: `512 × 512` PNG
  - Feature graphic: `1024 × 500` PNG/JPG
  - Phone screenshots: `2–8` images (Home Hero Card, Attendance Planner Skip/Attend, Subject Stats, 5×2 Home Screen Widget, Dark & Light themes)

---

## 4. Before Submitting Production Build (`.aab`)

1. Integrate real **Google Play Billing** (`react-native-purchases` / RevenueCat or `react-native-iap`) and configure `Semester (₹99 / 6 months)` + `Yearly (₹149 / year)` in **Play Console → Monetize → Subscriptions**.
2. Remove/guard dev-only `"Tap to Revert Test"` debug toggle in `app/paywall.tsx`.
3. Build Android App Bundle via EAS (`eas.json` → `production`):
   ```bash
   eas build --platform android --profile production
   ```
4. For newer personal Play Console accounts, complete the **12 testers for 14 continuous days** Closed Testing requirement before applying for Production access.