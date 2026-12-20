# CommitCon Certificate Download Portal

A standalone static website where participants can search by **name** or **email** and download their official `2008x1310` PNG CommitCon Certificate of Participation.

All 207 participant names and emails are hardcoded in `participants.js`.

## Features

- Instant case-insensitive search by **full name, partial name, or email**
- Client-side `<canvas>` rendering using the official `certificate_template.png` (`2008x1310`) and `arial.ttf` (`Ariana Violeta`) font
- Centered auto-sized names (`102px` -> `32px`, max width `1240px`) at `(1005, 696)`
- Fullscreen preview modal and full-resolution PNG download (`<Name>_certificate.png`)
- Masked email display on partial-name searches (full email shown on exact match)
- Deep link support via `?q=<name-or-email>`
- Zero backend required — ready for **Vercel**, **GitHub Pages**, or **Netlify**

## Run Locally

```bash
python -m http.server 5500 --bind 127.0.0.1
```

Then open <http://127.0.0.1:5500> in your browser.

## Deploy on Vercel

1. Go to <https://vercel.com/new> and import `VeerVaibhav/CommitCon-certificate`.
2. Keep the default settings (configured via `vercel.json` with no build step).
3. Click **Deploy**.
