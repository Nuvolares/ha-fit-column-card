# Changelog

## 0.1.0 — 2026-12-17

- First release. `custom:fit-column-card` shares the screen height between the `custom:fit-section-card` sections inside it: everything fits → all open; otherwise sections stay open from the top down, the first that doesn't fit scrolls inside itself and the ones below collapse to their heading. Opening a section gives it priority and collapses the lowest open ones; closing one keeps it closed.
