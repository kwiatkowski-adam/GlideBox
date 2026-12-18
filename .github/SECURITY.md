# Security policy

## Report a vulnerability

Do not report exploitable vulnerabilities in public issues, pull requests or discussions.

Report them privately: [**Security > Report a vulnerability**](https://github.com/kwiatkowski-adam/GlideBox/security/advisories/new).

Include:

- what is affected: the app, the `orca` command line, the file browser, the Git tab, SSH, or something else
- the GlideBox commit you tested and your macOS version
- steps that reproduce it on the latest `main`
- what an attacker starts with, and what they gain

Hardening ideas and bugs that are not security problems go in a normal [issue](https://github.com/kwiatkowski-adam/GlideBox/issues).

## Scope

GlideBox is a local app. Terminals, agents and git run with your own permissions, on purpose, so an agent doing what you asked it to is not a vulnerability. In scope: anything that lets a web page, a repo you open, a file you preview, a remote host or another app run code or read files without your consent.

GlideBox is a fork of [Orca](https://github.com/stablyai/orca). If the problem is in Orca's own code, report it to Orca too, as described in [their security policy](https://github.com/stablyai/orca/security/policy).

## Supported versions

Only the latest `main`. There are no releases yet.
