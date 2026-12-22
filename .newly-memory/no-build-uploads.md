---
name: no-build-uploads
description: The user uploads builds to App Store Connect themselves; Newly must never publish a build
metadata:
  node_type: memory
  type: feedback
  originSessionId: 10ec8f0d-9a20-47c3-9af4-eac96bfe17ae
  modified: 2026-12-22T02:30:51.471Z
---

Never upload a build to App Store Connect or TestFlight from Newly, and never submit for review. The user uploads builds themselves (bundle com.xordia.SpeakerFlush). Screenshot and header sets uploaded from the store-screenshots card are fine.

**Why:** The user said "I dont want any more uploade from newly to apple connect" after builds 1–2. They upload builds 5+ themselves.
**How to apply:** Simulator previews are fine. Don't use publish_app. Store scenes live in src/app/store-scene/[scene].tsx. Large marketing files go in legacy-attachments/ so the preview stays under its 100 MB limit.
