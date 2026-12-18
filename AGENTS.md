# Speaker Flush

Keep the Expo application standalone; do not reintroduce builder-specific analytics, runtime dependencies, or build hooks. Use the existing design tokens and preserve the app's native-feeling UI. Do not add recording permissions: Speaker Flush only plays audio.

Run `bun run check` before opening a pull request. Test sound lifecycle and background playback on physical devices before shipping. The standalone Swift implementation is preserved in `archive/native-swift`.
