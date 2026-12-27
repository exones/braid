# Sources

What this item read beyond the braid's own [sources](../sources.md), all on 2026-12-27.

- S101 Android DeviceIdleController — https://android.googlesource.com/platform/frameworks/base/+/refs/heads/main/apex/jobscheduler/service/java/com/android/server/DeviceIdleController.java · version: main · read: part (the default times) · says: deep sleep begins after 30 + 4 + 0.5 + 30 minutes without use by the code's own defaults; a deep sleep lasts 60 minutes at first · adopted
- S102 Android config_device_idle.xml — https://android.googlesource.com/platform/frameworks/base/+/refs/heads/main/core/res/res/values/config_device_idle.xml · version: main · read: whole list of times · says: the newest Android overrides three of those times with 15 seconds, so deep sleep can begin within minutes · adopted
- S103 ntfy, "From your phone" — https://docs.ntfy.sh/subscribe/phone/ · version: none noted · read: whole · says: `ntfy://` links subscribe to a topic; priority 4 pops up; delays without "instant delivery" · adopted
- S104 Chromium service_worker_clients.cc — https://github.com/chromium/chromium/blob/159.0.8154.112/third_party/blink/renderer/modules/service_worker/service_worker_clients.cc · version: 159.0.8154.112 · read: part (`openWindow`) · says: an address is refused only when invalid, not displayable or without a tap; no rule against an app link there · adopted as a hint, the phone decides
- S105 RFC 8291, section 5 — the braid's S71 · read: the example · says: the bytes the test compares with · adopted
