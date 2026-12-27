# Installation, Customization & Deployment Guide

This repository powers the cinematic GitHub Profile `README.md` for **Aditya Pandey**, engineered with path-traced & HDR-rendered 3D visual assets, a programmatic 3D ray-shaded Bloch sphere animation, and 21 self-contained animated SVG compositions compliant with GitHub's Content-Security-Policy (`img-src data:`).

---

## 1. Repository Folder Structure

```text
aditya-pandey-github-profile/
├── README.md                          # main profile readme jo github pe dikhega
├── DEPLOY.md                          # setup aur github pe chadhane ka pura guide
├── assets/
│   ├── hero.svg                       # 3d cosmic core + animated orbit wala main hero banner
│   ├── hero-cosmos-3d.jpg             # raw 1200x620 3d cosmic core render
│   ├── quantum-bloch-3d.gif           # code se render kiya hua 40-frame 3d bloch sphere gif
│   ├── quantum-telemetry.svg          # quantum circuit, wave aur lattice wala svg
│   ├── about-identity.svg             # about me aur college intro wala card
│   ├── tech-constellation.svg         # 7 cluster wala tech stack map official icons ke saath
│   ├── sec-telemetry.svg              # github stats section ka top header
│   ├── sec-projects.svg               # 3d projects lab section ka top header
│   ├── project-agrauni.svg            # agrauni ka 3d + tech spec card
│   ├── project-agrauni-3d.png         # agrauni ka alag se 960x520 hdr 3d render
│   ├── project-chatverse.svg          # chatverse ka 3d + tech spec card
│   ├── project-chatverse-3d.png       # chatverse ka alag se 960x520 hdr 3d render
│   ├── project-nexus.svg              # nexus ai ka 3d + tech spec card
│   ├── project-nexus-3d.png           # nexus ai ka alag se 960x520 hdr 3d render
│   ├── sec-matrix.svg                 # contribution matrix section ka header
│   ├── milestones-orbital.svg         # verified milestones wala orbital timeline
│   ├── community-gdg.svg              # gdg on campus sharda university agra wala card
│   ├── philosophy.svg                 # engineering philosophy quote wala frame
│   ├── exploring-panel.svg            # abhi jo topics explore ho rahe hai unka panel
│   ├── sec-connect.svg                # connect with me section ka header
│   ├── btn-github.svg                 # github wala dark obsidian button
│   ├── btn-linkedin.svg               # linkedin wala dark obsidian button
│   ├── btn-website.svg                # live portfolio button (aboutaditya.lovable.app)
│   ├── btn-hero-portfolio.svg         # hero ke niche wala live portfolio pill
│   ├── btn-instagram.svg              # optional insta button (pehle se bana ke rakha hai)
│   ├── btn-email.svg                  # optional email button (pehle se bana ke rakha hai)
│   └── footer.svg                     # last wala sci-fi horizon footer
└── scripts/
    ├── render-quantum-3d-gif.mjs      # pure node se 3d bloch sphere gif banane wala script
    ├── render-projects-3d.mjs         # teeno projects ke 3d png render karne wala script
    ├── generate-svgs.mjs              # saare 22 svg generate karne wala master script
    └── asset-data.json                # simple-icons ke paths aur 3d base64 frames ka data
```

---

## 2. Replacing Placeholder Links (`README.md`)

To avoid fabricated usernames, contact details, or fake repository URLs, all personal endpoints use two clean search-and-replace tokens:

### Step A — Activate Live GitHub Analytics & Profile Link
Open `README.md` in VS Code (or any editor), press `Ctrl + H` (Find & Replace), and replace **all occurrences** of:

- **Find:** `YOUR_GITHUB_USERNAME`
- **Replace with:** Your exact GitHub username (for example, `adityapandey` — without `@`).

This single replacement activates:
1. Live Profile Details & Contribution Overview (`github-profile-summary-cards`)
2. Live Repository Stats & Language Breakdown cards
3. Live Contribution Streak Telemetry (`streak-stats.demolab.com`)
4. Live Commit Activity Graph (`github-readme-activity-graph`)
5. Live Annual Contribution Calendar (`ghchart.rshah.org`)
6. Your GitHub Connectivity Button & Profile Visitor Counter (`komarev.com/ghpvc`)

### Step B — Activate LinkedIn Connectivity
Press `Ctrl + H` in `README.md`:

- **Find:** `YOUR_LINKEDIN_USERNAME`
- **Replace with:** Your LinkedIn profile slug (the part after `linkedin.com/in/`).

### Step C — Enable Optional Social Channels & Project Links (When Ready)
- **Live Portfolio (`https://aboutaditya.lovable.app`):** Already active and linked in the Hero launch pill, the Digital Identity section, and the Connectivity Interface.
- **Instagram / Email:** In Section 12 (`CONNECT WITH ME`) of `README.md`, pre-rendered obsidian buttons (`./assets/btn-instagram.svg`, `./assets/btn-email.svg`) are included in `assets/` inside an HTML comment block. Uncomment only the channels you want public and insert your verified handle/address.
- **Project Repositories & Live Deployments:** Under `AGRAUNI`, `CHATVERSE`, and `NEXUS AI` (`<details>` blocks), uncomment the `Repository` and/or `Live Preview` lines once those repositories or deployments are publicly accessible.

---

## 3. Deploying to Your GitHub Profile Repository

GitHub renders a special profile README when a public repository has the **exact same name as your GitHub username** (e.g., `https://github.com/<username>/<username>`).

### Option 1 — Deploy via Git CLI (Recommended)

1. On GitHub, create a **New Repository**:
   - **Repository name:** `<your-exact-github-username>`
   - **Visibility:** **Public** (required by GitHub for profile READMEs)
   - Leave *"Initialize this repository with a README"* unchecked if pushing from this folder.
2. Open PowerShell or Terminal in this project folder and run:

```powershell
git init
git branch -M main
git add README.md DEPLOY.md assets/ scripts/
git commit -m "feat: launch cinematic computational universe GitHub profile"
git remote add origin https://github.com/<your-exact-github-username>/<your-exact-github-username>.git
git push -u origin main
```

*(Note: Keep `DEPLOY.md` and `scripts/` in the repo or exclude `DEPLOY.md` if you prefer—GitHub only displays `README.md` on your profile page while serving `./assets/*` seamlessly.)*

### Option 2 — Upload via GitHub Web Interface

1. Open your `<username>/<username>` repository on GitHub.
2. Click **Add file → Upload files**.
3. Drag and drop `README.md` and the entire `assets/` folder (preserving the `assets/` folder name so `./assets/*.svg` and `./assets/*.gif` resolve properly).
4. Click **Commit changes**.

---

## 4. Regenerating Assets Programmatically (Optional)

All programmatic 3D and SVG generators in `scripts/` use **zero external npm dependencies** and run directly on Node.js (`v18+`):

```powershell
# 40-frame 3d bloch sphere aur wave wala gif dobara render karne ke liye
node scripts/render-quantum-3d-gif.mjs

# teeno projects ke 960x520 hdr 3d png dobara banane ke liye
node scripts/render-projects-3d.mjs

# saare 22 animated svg cards ek baar me regenerate karne ke liye
node scripts/generate-svgs.mjs
```
