# A wedding could stay on loading and never open

**Who noticed, and how:** the weekly Sentry review (SENTRY-BRONZE-RIDGE-1N, 26 reports).
**What users saw, and for how long:** in at least one browser, from 30 December: opening the app reads the spare copy of a last change before the wedding itself, and that read never finished. Fixed on 2 January; live at the next release.
**Why it happened:** the stack shows the transaction reporting "complete" while the result of its second read was not yet in. The read threw inside that event handler, where nothing catches it, so the promise never settled. The read committed its transaction early, as writes must; that this is what let it complete early is the likely cause, not one reproduced here (added by #512).
**What stops it happening again:** `suite/lib/store/spareRead.test.ts`: a read does not commit early, and one that cannot be read fails instead of waiting for ever.
