# Karaoke Game 🎤

A phone party game. Put something mic-shaped on the table (a deodorant, a toilet roll, a water bottle), reveal a word card, and race to grab the "mic" and sing a line from a song that contains the word.

**Play:** https://czadam.github.io/karaoke-game/

- Cards in English, Hungarian, or both (one language facing each end of the table)
- Optional scorekeeping: +1 for the one player who sings it right, −1 for anyone who messes up
- 1118 English–Hungarian word pairs in `words.js`, plus 82 not-for-kids ones in `words-adult.js` (off by default, toggle in Settings)
- Plain HTML/CSS/JS, no build step: open `index.html` to run it locally
- Edit or remove words side by side: run `node _admin/server.mjs` and open http://localhost:4321
