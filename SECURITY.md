# Heimdall Security Policy

**Private, experimental software. No warranty. No public issue channel.** Heimdall is a personal plugin
for a personal vault, developed for local use with Dan as the sole maintainer and ruling authority.
There is no security bounty programme, no embargo process, and no promise of timely response. Report
problems to Dan directly.

## What Heimdall touches

- **Documents are converted locally** (PDF/image → text) — local-first, no cloud requirement.
  Nothing is sent to any hosted API.
- **Converted notes land in the vault as ordinary files**, exactly what Muninn indexes — no sibling
  contracts with Muninn/Huginn. The family communicates through the vault.
- **No secrets are stored by Heimdall.** Converted text is ordinary vault content; no redaction layer.

## Current state (M0 skeleton)

This is a pre-implementation policy. No `src/` law exists yet and no vault mutation paths have been built.
The posture (local-first, no hosted API, standalone conversion) is the design law, carried in the
design doc. Any claim beyond it — gate code, line citations — is a ghost claim until measured.
