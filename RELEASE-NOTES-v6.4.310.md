# Language Miner 6.4.310 — account connection and password recovery

Sign-in now distinguishes an unreachable account service from invalid credentials. Transient connection failures retain the remembered account credentials, and account requests have a bounded timeout. Existing player profiles and saved learning progress are not reset by these failures.

Password recovery requires the authentication module to be available. An accepted recovery request uses neutral wording: it does not claim that an account exists or that an email was delivered. Failures remain visible, duplicate requests are guarded, and rate-limit responses receive retry guidance. The password-update action also fails clearly if the required authentication module is unavailable.

The account backend's configured hostname was confirmed unavailable through independent DNS resolvers. This release improves client behavior; it does not restore or replace the Supabase project. Project status and restoration require the owner's Supabase access. No account deletion was established, and no real player password or live reset request was used for testing.

The repaired authentication scripts and matching cache version are shipped together for the installed website. The existing 10-word courses remain included. The separately built native Android widget candidate remains at its frozen 6.4.309 source and is still awaiting compatible APK signing.

The [6.4.311 GitHub package](RELEASE-NOTES-v6.4.311.md) supersedes that historical native-source status: it includes the portable Android project and approved widget artwork directly in the repository.
