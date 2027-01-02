# Hotfix release could not put a fix live

**Who noticed, and how:** the first test run of `Hotfix release`.
**What users saw, and for how long:** nothing; the live site was not touched.
An urgent fix could not have gone out this way from when it was added.
**Why it happened:** `production` needs the four checks on a pull request. The
workflow ran CI with `workflow_dispatch`, whose checks GitHub does not count,
and the merge was refused: "4 of 4 required status checks are expected"
(run 53238997524).
**What stops it happening again:** the pull request is opened with its own key,
so CI runs on it as on any other. Test the route with a one-line change after
changing it (CONTRIBUTING.md, Releasing).
