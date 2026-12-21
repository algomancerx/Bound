---
status: accepted
---

# Freemium Monetization and Entitlement Model

Bound targets price-sensitive students in India who typically use the app for a 3–4 year degree and open the Today screen for 5–10 seconds between classes. We ship a single freemium app with two Google Play subscription **Entitlement Plans** — **Semester** (6 months) and **Yearly** (12 months) — to unlock **Bound Pro** (Ad-Free Experience, Android Home Screen Widgets, and Smart Interactive Notifications), while keeping core daily tracking, Skip Buffer math, Stats/Calendar, and Backup/Restore in the **Free Tier**. Free Tier monetization uses non-intrusive banner ads on secondary screens (Stats, Subject Details, Settings — never on Today) plus optional **Rewarded Unlocks** (1 rewarded ad = 24 hours of Home Screen Widgets + Ad-Free mode), with entitlement state cached locally for offline classroom use and re-verified with Google Play Billing when online.

## Considered Options

- **Ad-free Free Tier + IAP only**: Rejected because ~95%+ of price-sensitive Indian student users are unlikely to convert to paid plans, leaving most active usage unmonetized.
- **Interstitial ads on core actions**: Rejected because pop-up ads during the 5-second Today check-in flow harm retention and Play Store ratings.
- **Lifetime one-time purchase**: Rejected because a student's course lasts 3–4 years, making recurring Semester and Yearly plans a cleaner fit without needing a separate non-consumable SKU.
- **Two separate apps (Free vs. Paid)**: Rejected to avoid splitting Play Store reviews, downloads, and user attendance history.

## Amendment (Paywall & Trial Alignment)

The **Full Year** (12-month, ₹149/yr) Entitlement Plan includes a **7-day free trial** for eligible new subscribers, with an exact billing date timeline and an optional local renewal reminder notification scheduled 2 days before renewal. **This Semester** (6-month, ₹99/6 mo) bills at purchase. **Bound Pro** covers the multi-day Attendance Planner across all subjects, 5×2 & 2×2 Android Home Screen Widgets, Smart Interactive Notifications, and an ad-free experience, while single-subject attendance tracking, Skip Buffer math (`Can miss N` / `Attend next N`), Stats/Calendar, and Backup/Restore remain in the Free Tier.
