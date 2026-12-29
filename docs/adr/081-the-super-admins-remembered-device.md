# ADR-081: The Super Admin's Remembered Device

## Status
Accepted

## Date
2026-12-29

## Context

ADR-045 lets a user ask the code page to remember a browser for 30 days, and never the super admin: the platform account sees every company, so its devices were forgotten before every sign-in and the code was always asked. In practice the operator signs in several times a day, on their own computer, and types a code each time. That costs time and doesn't buy much: the password is still asked every time, and a session still ends after the company's idle timeout.

The idle timeout was the other complaint, and needs no change. The session follows its active company's setting, in the platform area too, so the operator raises it in their own company's **Sesiones**, up to 8 hours. The 30-minute default applies only to a session with no company.

## Decision

**The super admin's device is remembered for one day from its last code.** The code page offers it, worded "por 1 día". A day is counted from the moment the super admin enters a code with the box ticked, and using the device doesn't renew it. Every other account keeps ADR-045's 30 days, renewed by use.

**How:** Better Auth keeps one remembered-device period for everyone and renews a device at each use, so it can't hold a day on its own. When the super admin enters a code with the box ticked, core writes one more row, `trust-device-platform-<user id>`, which expires a day later. Before the super admin's sign-in, core checks for it, and if it has expired, forgets every remembered device as before. The row starts with `trust-device-`, so signing out everywhere, a password reset, turning the code off, and the nightly prune remove it with the devices. Better Auth reads only the rows named by its signed cookie, so the row opens nothing by itself. A code entered on a second computer with the box ticked starts a new day for both.

## Consequences

- The operator types the code once a day on their own computer, not at every sign-in.
- Someone who steals the super admin's password and that computer's cookie gets in without a code for the rest of that day. That was impossible before; 30 days, the other accounts' rule, would make it a month.
- The sign-in tells the web how many days the box offers (`rememberDays`), so the page's wording comes from core's rule. The page only words the box: core enforces the day whatever the page sends.
- ADR-045 keeps the rest: the 30 days for everyone else, how devices are forgotten, and the company's idle timeout.
