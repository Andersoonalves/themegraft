# Security Policy

ThemeGraft is **pre-alpha** and not yet published. Once packages are released, only the latest minor version will receive security fixes.

## Reporting a vulnerability

Please do **not** open a public issue for security problems.

Report privately through GitHub's **"Report a vulnerability"** feature (private security advisory): open the repository's **Security** tab, choose **Advisories**, then **Report a vulnerability**. This reaches the maintainers privately; no email address is used. Until the public repository exists, no report channel is open.

Include: affected package and version, a description, reproduction steps, and the impact you see. We aim to acknowledge reports within 5 working days and to agree on a disclosure timeline with you.

## Scope

In scope: the published packages (`@themegraft/*`), the build/release tooling, and the official themes. Of particular interest: injection through theme files (for example CSS or script injection via token values or ids), and unsafe handling of untrusted theme input in the compiler or runtime.

Out of scope: vulnerabilities in third-party dependencies with no impact on ThemeGraft (report those upstream), and issues requiring a compromised developer machine.
