# Installation, Customization & Deployment Guide

This repository powers the GitHub Profile `README.md` for **Aditya Pandey** (`TheAdityaBuilds`), engineered with path-traced and HDR-rendered 3D visual assets, a programmatic 3D ray-shaded Bloch sphere animation, and **22** self-contained animated SVG compositions compliant with GitHub's Content-Security-Policy (`img-src data:`).

---

## 1. Repository Structure

```text
TheAdityaBuilds/
├── README.md                          # Live GitHub profile README rendered on github.com/TheAdityaBuilds
├── DEPLOY.md                          # Architecture, customization, verification, and deployment guide
├── assets/
│   ├── hero.svg                       # Main 3D cosmic core hero banner with animated orbital rings
│   ├── hero-cosmos-3d.jpg             # Source 1200x620 3D cosmic core render
│   ├── quantum-bloch-3d.gif           # Programmatically rendered 40-frame 3D Bloch sphere GIF
│   ├── quantum-telemetry.svg          # Unitary circuit topology, waveform, and lattice visualization
│   ├── about-identity.svg             # Academic discipline, institution, and domain focus card
│   ├── tech-constellation.svg         # 7-cluster technology constellation with embedded vector icons
│   ├── sec-telemetry.svg              # Section header: GitHub analytics & repository telemetry
│   ├── sec-projects.svg               # Section header: 3D project showcase laboratory
│   ├── project-agrauni.svg            # AGRAUNI 3D viewport & technical specification card
│   ├── project-agrauni-3d.png         # Standalone 960x520 HDR 3D render for AGRAUNI
│   ├── project-chatverse.svg          # CHATVERSE 3D viewport & technical specification card
│   ├── project-chatverse-3d.png       # Standalone 960x520 HDR 3D render for CHATVERSE
│   ├── project-nexus.svg              # NEXUS AI 3D viewport & technical specification card
│   ├── project-nexus-3d.png           # Standalone 960x520 HDR 3D render for NEXUS AI
│   ├── sec-matrix.svg                 # Section header: contribution matrix & commit telemetry
│   ├── milestones-orbital.svg         # Orbital timeline of verified academic, community & project milestones
│   ├── community-gdg.svg              # GDG On Campus — Sharda University, Agra community card
│   ├── philosophy.svg                 # Engineering philosophy quote composition
│   ├── exploring-panel.svg            # Active learning vectors & exploration panel
│   ├── sec-connect.svg                # Section header: connectivity interface
│   ├── btn-github.svg                 # GitHub profile CTA button
│   ├── btn-linkedin.svg               # LinkedIn network CTA button
│   ├── btn-website.svg                # Live portfolio CTA button (aboutaditya.lovable.app)
│   ├── btn-hero-portfolio.svg         # Hero portfolio launch pill
│   ├── btn-instagram.svg              # Instagram social CTA button
│   ├── btn-email.svg                  # Direct email inquiry CTA button
│   └── footer.svg                     # Orbital horizon closing footer
└── scripts/
    ├── render-quantum-3d-gif.mjs      # Pure Node.js 3D Bloch sphere & LZW GIF encoder (zero deps)
    ├── render-projects-3d.mjs         # Pure Node.js 960x520 HDR 3D PNG renderer (zero deps)
    ├── generate-svgs.mjs              # Master generator for all 22 animated SVG compositions
    ├── verify-profile.mjs             # Structure, asset integrity, SVG CSP, and endpoint verifier
    └── asset-data.json                # Embedded Simple Icons vector paths and base64 3D renders
```

---

## 2. Profile Configuration & Customization (`README.md`)

In `TheAdityaBuilds/TheAdityaBuilds`, all live profile endpoints and social channels are already configured:

- **GitHub Telemetry (`TheAdityaBuilds`):** Powers `github-profile-summary-cards`, `streak-stats.demolab.com`, `github-readme-activity-graph`, `ghchart.rshah.org`, and the `komarev.com/ghpvc` visitor counter.
- **Active Channels:** Live Portfolio (`https://aboutaditya.lovable.app`), GitHub (`TheAdityaBuilds`), LinkedIn (`adityapandey9669`), Instagram (`adityapandey_9669`), and Direct Email (`ap294105@gmail.com`).
- **Project Links:** `NEXUS-AI` links directly to `https://github.com/TheAdityaBuilds/NEXUS-AI`. `AGRAUNI` and `CHATVERSE` retain commented repository link blocks inside their `<details>` sections in `README.md` until dedicated public repositories are published.

### Reusing or Forking for Another Profile
If you fork this repository for a different GitHub account:
1. Update every `TheAdityaBuilds` occurrence in `README.md` to your target GitHub username.
2. Update the LinkedIn, Instagram, Portfolio, and `mailto:` links in `README.md` (and update any personal copy inside `scripts/generate-svgs.mjs` before regenerating SVGs).
3. Run `node scripts/verify-profile.mjs` to confirm all links, local assets, and live telemetry cards pass with zero errors.

---

## 3. Deploying to a GitHub Profile Repository

GitHub renders a special profile `README.md` whenever a **public** repository matches your exact GitHub username (`https://github.com/<username>/<username>`).

### Option 1 — Deploy via Git CLI (Recommended)

1. Create a public repository named `<your-exact-github-username>` on GitHub without initializing a default README.
2. Push this repository from your local workspace:

```powershell
git init
git branch -M main
git add README.md DEPLOY.md assets/ scripts/
git commit -m "feat: launch cinematic computational universe GitHub profile"
git remote add origin https://github.com/<your-exact-github-username>/<your-exact-github-username>.git
git push -u origin main
```

*(GitHub renders `README.md` on the profile overview while serving `./assets/*`, and ignores `DEPLOY.md` and `scripts/` on the profile page.)*

### Option 2 — Upload via GitHub Web Interface

1. Open your `<username>/<username>` repository on GitHub.
2. Choose **Add file → Upload files**.
3. Upload `README.md` and the complete `assets/` directory (preserving relative `./assets/*` paths).
4. Commit directly to `main`.

---

## 4. Regenerating & Verifying Assets Programmatically

All rendering, SVG generation, and verification scripts in `scripts/` use **zero external npm dependencies** and run directly on **Node.js v18+** (required for built-in `fetch` and `AbortSignal.timeout`):

```powershell
# Re-render the 40-frame 3D Bloch sphere animated GIF (assets/quantum-bloch-3d.gif)
node scripts/render-quantum-3d-gif.mjs

# Re-render the three 960x520 HDR 3D project showcase PNGs
node scripts/render-projects-3d.mjs

# Regenerate all 22 self-contained animated SVG compositions in assets/
node scripts/generate-svgs.mjs

# Run full README structure, asset integrity, SVG CSP, and live telemetry endpoint checks
node scripts/verify-profile.mjs

# Run offline verification in CI or air-gapped environments (skips live HTTP checks)
node scripts/verify-profile.mjs --skip-network
```
