# Pitch Please

A free, open-source tuner for any tuning. It runs in your browser, works great on your phone, and never sends your audio anywhere.

**Use it:** https://pitchplz.pages.dev

## Why

Most tuner apps lock alternate tunings behind ads or a paywall. Pitch Please lets you tune to Standard, Drop D, DADGAD, open tunings, or anything you make up, for free.

## Run it locally

```sh
npm install
npm run dev
```

Then open the URL Vite prints. Mic access needs `localhost` or HTTPS.

```sh
npm test        # pitch detection and note math tests
npm run build   # production build in dist/
```

## How it works

Your mic audio is analyzed on your device with the McLeod Pitch Method, which handles the strong overtones of guitar strings without jumping an octave. Nothing is recorded or uploaded.

## License

MIT
