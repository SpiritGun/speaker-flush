# Speaker Flush

A standalone Expo/React Native speaker-flush utility for iPhone, with an Android code path: one screen, one minute of tone sweep and noise. The original Swift implementation is preserved on the [archive/native-swift branch](https://github.com/SpiritGun/speaker-flush/tree/archive/native-swift). No Newly account, SDK, or build service is required.

## Development

Use Bun (the dependency lockfile is `bun.lock`), a compatible Node.js version, and the Xcode version required by the installed Expo SDK.

```sh
bun install --frozen-lockfile
bun run check
bunx expo-doctor
bun run ios       # Mac with Xcode; a development build, not Expo Go
bun run android   # Android SDK + device/emulator
```

For changes that only affect JavaScript, use `bun run start` after installing a development build.

`src/app/` contains routes, `src/features/sound/` contains playback and session state, and `src/global.css` plus `design/` define the visual language. `app-store-assets/` contains the original marketing artwork; regenerate screenshots that differ from the final build.

## Mac → TestFlight (local Xcode build)

1. Confirm the App Store Connect record's bundle ID **before** signing. The App Store Connect identifier is `com.xordia.SpeakerFlush`. If an existing App Store record or previous TestFlight build uses a different identifier, keep that existing identifier instead. The proposed build number is 3; choose one higher than the last uploaded build for this version.
2. Install dependencies, run the checks, then generate the native project:
   ```sh
   bun install --frozen-lockfile
   bun run check
   bunx expo prebuild --platform ios --clean
   open ios/*.xcworkspace
   ```
   Generated `ios/` and `android/` folders are intentionally ignored. SDK 57 opts into the scene lifecycle with `expo-build-properties` for Xcode 27 / iOS 27. The local iOS config plugin retains the version/build settings and the CocoaPods build-script sandbox workaround on regeneration. The clean flag discards **generated** project changes; configure permanent changes through Expo config or plugins. If CocoaPods did not install, run `cd ios && pod install` first.
3. In Xcode select the app target, Signing & Capabilities, automatically manage signing, and choose your paid Apple Developer team. Verify iPhone-only, correct bundle ID, version/build, icon, and Release configuration.
4. Run and test the Release build on a physical iPhone (including each scenario below).
5. Select a generic iOS device and Product → Archive. In Organizer choose Distribute App → TestFlight & App Store. Do not choose internal-only distribution for a build intended for App Review.
6. In App Store Connect complete export compliance accurately (validate the current encryption declaration including dependencies), add the processed build to Internal Testing, and install via TestFlight.
7. After testing, use the same eligible build for App Review. Complete privacy disclosures, age rating, pricing, copyright, support and privacy-policy URLs, and matching screenshots. Confirm all artwork claims — include the one-time-purchase screenshot only if the app is paid.

Optional EAS alternative: configure your own Expo account and project using `bunx eas-cli init`, then `bunx eas-cli build --platform ios --profile production`. Submit the resulting store build via EAS Submit or Apple Transporter. The local workflow does not require EAS.

## Release acceptance checklist

- [ ] Launch offline; no login, recording, or microphone prompt. Inspect the generated Info.plist and merged Android manifest for unexpected permissions.
- [ ] Start/stop a flush repeatedly, including rapid taps; verify no ghost playback and no false completion.
- [ ] Verify a completed flush adds exactly one count; stopping early does not.
- [ ] Full minute: the tone sweeps 100 → 500 Hz for 30 s (the Hz reading climbs, the water drains inward from the rim), then pink, brown and white noise, 10 s each, with the exhaust flame.
- [ ] Drag around the dial while idle: ticks click like the date picker, firmer at 1 and 60 s. A dial of 45 s starts at 300 Hz; 30 s or less starts in the noise. Touching the ring never starts or stops a run.
- [ ] Vibration runs the whole flush: barely there for the first 15 s, then building to full strength at 60 s; it returns if you leave and come back mid-flush, and stops with the flush.
- [ ] A completed flush ends with the felt tap, one firm thump, and "Flush completed" in the orb; stopping early gives none of them.
- [ ] Vibration lasts the whole run: thumping rounds on a strong rumble through the first 30 s, full strength through the noise to the very end (past 30 s of vibration, which iOS caps per event), never weak; no audible clicks from the haptics.
- [ ] Right after a flush, turning the dial at once shows the run being set (not the fully lit ring) and "Tap to expel".
- [ ] Lit ticks shed droplets during the tone (more as it climbs) and mist during the noise; dark ticks shed nothing.
- [ ] The page never scrolls or bounces, and fits on the smallest supported iPhone; only the water bubble flexes when tapped.
- [ ] Lock the screen mid-flush; verify the stages keep time and it fades out at the deadline.
- [ ] Interrupt active playback with a call/Siri and disconnect headphones. Playback should stop and the UI reset without auto-resuming.
- [ ] Switch Alpine ↔ Navy from the look bar: the lens slides and settles, the page, title and status bar change together, the orb stays the same; the choice survives a relaunch, whatever the phone's own light/dark setting.
- [ ] All text is Tektur (no system-font flash at launch); the collar's shadow (Alpine) and glow (Navy) look right on small and large iPhones, and the counter sits clear of them.
- [ ] Haptics, saved dial/count/look, ratings, and shader performance on small and ProMotion iPhones.
- [ ] Test on Android before advertising Android or Android background-playback support.
- [ ] Review App Store privacy details and current Apple submission requirements.

Turn the phone's volume all the way up for the best effect, and play through the built-in speaker, not headphones (unplugging stops a flush). A flush does not verify water removal or repair the speaker.

## Checks

```sh
bun run typecheck
bun run lint:slop
bun test
```

Automated tests mock the native audio API and establish lifecycle behavior at the JS boundary; they do not replace real-device/audio testing. The existing Android dev-launcher patch is retained because it changes Kotlin intent handling; remove it only after validating Android builds.
