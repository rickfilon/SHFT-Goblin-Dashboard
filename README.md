# $HFT Goblin Dashboard

Standalone WoW Forever auction dashboard for the Super Happy Fun Time guild, US PvE Horde. Initial import from the deployed dashboard, version 62.

## Run locally

Open dist/index.html or serve dist with a local static server. With Python installed, run the following from this repository and visit http://localhost:8000.

    python -m http.server 8000 --bind 127.0.0.1 --directory dist

No build step is required. Live auction prices and remote icons require network access. Bundled market snapshots can be stale. Watchlists and preferences are stored in the browser.

## Project layout

- dist/index.html contains the interface, styles and dashboard logic.
- dist/bets.js handles trading patterns.
- dist/crafts.js contains recipes and pricing logic.
- dist/data.js, dist/icons.js and dist/raid.js contain catalog and snapshot data.

## Publish to GitHub

Create an empty repository on GitHub without a README, license or gitignore. Start private while reviewing asset redistribution permissions. Replace YOUR-USERNAME with the owner of the new repository.

    git remote add origin https://github.com/YOUR-USERNAME/SHFT-Goblin-Dashboard.git
    git push -u origin main

For subsequent updates, review your changes before committing.

    git status
    git add dist README.md
    git diff --cached --stat
    git commit -m "Update dashboard"
    git push

Pushing updates the GitHub repository only. The existing hosted dashboard uses a separate deployment process.

## Automatic GitHub Pages deployment

Publish this repository using GitHub Desktop. In the repository on GitHub, open Settings → Pages and select GitHub Actions as the source. Under Actions, choose Deploy dashboard to GitHub Pages and run it on main for the initial deployment. Each subsequent push to main deploys dist. The deployment job links to the site. This creates a separate, normally public website and does not update the ChatGPT Site.
