# Sources

From the plan's two researchers, 2026-12-26 (all accessed that day). Only the sources the briefs rest on. Nothing was tried on a phone.

- S1 Enabling HTTPS — https://tailscale.com/docs/how-to/set-up-https-certificates · version: 2025-12-10 · read: whole · says: setup, the public ledger, no revocation · adopted
- S2 Tailscale Serve — https://tailscale.com/docs/features/tailscale-serve · version: 2026-01-20 · read: whole · says: identity headers and who can forge them · adopted
- S4 Tailscale source, `serve.go` and `local.go` — https://github.com/tailscale/tailscale/tree/v1.104.5/ipn/ipnlocal · version: v1.104.5 · read: part · says: how serve proxies and names the user · adopted
- S5 Tailscale source, `feature/acme` — https://github.com/tailscale/tailscale/tree/v1.104.5/feature/acme · version: v1.104.5 · read: part · says: serve and cert share one certificate; `tailscale cert` renews when due · adopted
- S7 Chromium source, app packaging and push — https://chromium.googlesource.com/chromium/src/+/refs/heads/main/ · version: about commit 3fc15d99 · read: part · says: what installing sends to Google · adopted
- S8 Chromium-discuss, installing from a private network — https://groups.google.com/a/chromium.org/g/chromium-discuss/c/ebh9p7M7P5o · version: August 2018 · read: whole · says: it worked, with browser bars until on default ports · adopted as weak evidence (old, one report)
- S9 Certificate lifetimes — https://letsencrypt.org/2025/12/02/from-90-to-45 · version: 2025-12-02 · read: part · says: 90 days now, 64 from 2027-02-10, 45 from 2028-02-16 · adopted
- S11 RFC 9162 — https://www.rfc-editor.org/rfc/rfc9162.txt · version: RFC 9162 · read: part · says: certificate logs only grow · adopted
- S14 Node.js TLS — https://nodejs.org/docs/latest-v26.x/api/tls.md · version: v26 · read: part · says: `setSecureContext` keeps open connections · adopted
- S52 Chromium push receiver — https://github.com/chromium/chromium/blob/159.0.8154.112/chrome/android/java/src/org/chromium/chrome/browser/services/gcm/ChromeGcmListenerServiceImpl.java · version: 159.0.8154.112 · read: part · says: web push goes through Android's job queue · adopted
- S53 Android DeviceIdleJobsController — https://android.googlesource.com/platform/frameworks/base/+/refs/heads/main/apex/jobscheduler/service/java/com/android/server/job/controllers/DeviceIdleJobsController.java · version: main · read: part · says: jobs wait in Doze unless the app is exempt · adopted
- S54 Doze and App Standby — https://developer.android.com/training/monitoring-device-state/doze-standby · version: none noted · read: part · says: users can exempt an app · adopted
- S56 web-push-php issue 204 — https://github.com/web-push-libs/web-push-php/issues/204 · version: 2019 to 2024 · read: most · says: an urgent push waited until deep sleep ended · adopted (old, anecdotal)
- S57 murmur issue 19 — https://github.com/getumbrel/murmur/issues/19 · version: 2026-11-01 · read: part (body) · says: pushes of normal urgency late or lost on one phone · adopted (one phone)
- S61 RFC 8030 — https://www.rfc-editor.org/rfc/rfc8030.txt · version: December 2016 · read: part · says: lifetime, urgency, what stays visible · adopted
- S62 FCM message lifespan — https://firebase.google.com/docs/cloud-messaging/customize-messages/setting-message-lifespan · version: 2026-12-18 · read: part · says: after a month without contact messages are accepted and dropped · adopted
- S63 ntfy issue 2249 — https://github.com/binwiederhier/ntfy/issues/2249 · version: 2026-11-27, open · read: most · says: hourly failures and new limits on ntfy.sh · adopted
- S71 RFC 8291 — https://www.rfc-editor.org/rfc/rfc8291.txt · version: November 2017 · read: part · says: the encryption, the size limit, the example · adopted
- S73 RFC 8292 — https://www.rfc-editor.org/rfc/rfc8292.txt · version: November 2017 · read: part · says: the signature holds at most 24 h; the contact is optional · adopted
- S78 Chromium silent push rules — https://github.com/chromium/chromium/blob/159.0.8154.112/chrome/browser/push_messaging/push_messaging_notification_manager.cc · version: 159.0.8154.112 · read: most · says: a small daily budget of invisible pushes · adopted
- S80 Android lock-screen buttons — https://android.googlesource.com/platform/frameworks/base/+/refs/heads/main/packages/SystemUI/src/com/android/systemui/statusbar/phone/StatusBarRemoteInputCallback.java · version: main · read: part · says: a button that opens nothing works without unlocking · adopted
- S84 web-push — https://registry.npmjs.org/web-push · version: 4.0.0, 2026-11-06 · read: part (metadata) · says: four dependencies, MPL-2.0 · not adopted: `node:crypto` suffices
- S87 Apple, sending web push — https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers · version: none noted · read: part · says: no invisible pushes · adopted
