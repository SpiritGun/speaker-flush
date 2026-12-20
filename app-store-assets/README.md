# Speaker Flush: App Store artwork

These screenshots use real screens captured from the original build of Speaker Flush (version 1.0.0, build 2) on the iOS simulator. The status bar clock was changed to 9:41; nothing else in the app screens was edited. Colours come from the app icon: navy `#011350` and cyan `#25F2FE`. The type is Inter.

All PNGs are sRGB. The App Store files are fully opaque, with no transparency.

## App icon

| File | Size | Where it goes |
|---|---|---|
| `app-icon/AppIcon-1024.png` | 1024 × 1024, RGB, opaque, square corners | This is the original icon file, copied exactly as it is in the app. Expo puts it into the build automatically, so App Store Connect doesn't need a separate upload. Keep it as the master copy. |

## iPhone screenshots (App Store Connect → your app → version 1.0 → Previews and Screenshots)

| Folder | Size | Display size in App Store Connect |
|---|---|---|
| `iphone-6.9/` | 1320 × 2868 portrait | **iPhone 6.9" Display**. This is the required size; Apple scales it down for smaller iPhones. |
| `iphone-6.5/` | 1284 × 2778 portrait | **iPhone 6.5" Display**. This one is optional; upload it if App Store Connect asks for 6.5" screenshots. |

These match Apple's accepted sizes as of December 2026: 6.9" takes 1320 × 2868, 1290 × 2796 or 1260 × 2736; 6.5" takes 1284 × 2778 or 1242 × 2688. Upload them in this order. The first three appear in search results.

1. `01-water-eject.png`: "Give Your Speaker a Fresh Start". The Water eject screen, ready to start.
2. `02-frequency-control.png`: "Find the Right Frequency". The frequency slider at 237 Hz, with the reset button and the duration choices.
3. `03-timed-sessions.png`: "Tap. Flush. Done.". An eject counting down with the progress ring, and the 15 s / 30 s / 60 s durations.
4. `04-noise-generator.png`: "Find Your Perfect Sound". The Noise screen with White, Pink and Brown.
5. `05-sleep-focus.png`: "Your Moment of Calm". Pink noise playing with a 30-minute sleep timer.
6. `06-one-time-purchase.png`: "Pay Once. Enjoy Forever. No Ads. No Subscriptions." This one only fits if Speaker Flush is a **paid app** in App Store Connect (Pricing and Availability). If it's free, leave screenshot 6 out, because the claim would be misleading. The app has no ads, no subscriptions and no in-app purchases.

No iPad screenshots: the App Store listing is iPhone only.

## Promotional (website, social media, press; not uploaded to App Store Connect)

| File | Size |
|---|---|
| `promotional/landscape-header.png` | 1920 × 1080 |
| `promotional/square-promotion.png` | 1080 × 1080 |
| `promotional/portrait-promotion.png` | 1080 × 1920 |

## Branding

| File | Size | Notes |
|---|---|---|
| `branding/brand-symbol.png` | 1024 × 1024, transparent | The icon's droplet and waves on their own, with no background. |
| `branding/speaker-flush-logo.png` | 2015 × 600, transparent | Symbol and white name, for dark backgrounds. |
| `branding/speaker-flush-logo-on-light.png` | 2015 × 600, transparent | Symbol and navy name, for light backgrounds. |
| `branding/branded-background.png` | 1920 × 1080, opaque | Navy gradient with faint cyan sound arcs, no text. |

## Previews

`previews/` has contact sheets of everything above, for a quick look. They're not for upload.

## Accuracy

Before submission, compare these screenshots with the final production build and regenerate any that differ.

**These screenshots predate the one-screen redesign and must be regenerated before submission.** The current build is a single screen: a one-minute flush (a 100–500 Hz tone sweep for 30 s, then pink, brown and white noise for 30 s), a dial to start part-way, a Moisture/Dust choice and a flush counter. There is no frequency slider, duration picker, noise page, volume control or sleep timer. Any new screenshots must make no claims of guaranteed water removal, dust removal or repairs, no microphone features, and no ratings, reviews or awards.
