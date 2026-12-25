# Music Map

A map of thousands of artists. Artists sit near each other when the same people listen to both.

- **Map:** colour is the genre family, size is Spotify streams (or monthly listeners, or streams a day). Click an artist for songs with 30-second previews, similar artists, less famous similar artists, collaborations, band members, and the chain of shared songs to any other artist, drawn on the map with a link to share.
- **Collabs:** the same artists placed by who they make songs with. Every line is a pair who share a song: thicker for more songs, coloured when both are in the same genre family. Click an artist to see everyone they have worked with, or keep only pairs with several songs together. Point at a line to see the songs behind it. `#collabs` links straight to it. **Link two artists** is a game: get from one to the other through shared songs in as few steps as you can. The daily puzzle (`#daily`) is the same for everyone, and the streak is kept in the browser.
- **Timeline:** the same artists by the year they started, one lane per genre family.
- **World:** artists by region and country, plus waves such as the British Invasion and K-pop with arrows for where each started and landed. Drag or play the year to watch them come and go. `#world-kpop` links straight to a wave.
- **Biggest:** rankings by streams, listeners, collaborations, number of collaborators, unlikely collabs, missing collabs and most countries worked with, within any genre, year range or country.
- **For you:** load a YouTube Music (Google Takeout) or Spotify listening history to see your most played songs and artists by month or year, and get suggestions weighted by plays, from shared fans or from who your artists work with. Or mark artists, or paste a list. Files are read in the browser and never uploaded. Several exports add up, and plays from dates already loaded are skipped.

## Data
- Streams, listeners and shared songs: [Kworb](https://kworb.net/spotify/)
- Similarity: [ListenBrainz](https://listenbrainz.org/) listening sessions, corrected for overall popularity, with a small boost for shared genres
- Genres, years, countries, members: [MusicBrainz](https://musicbrainz.org/) and [Wikidata](https://www.wikidata.org/)
- First chart years: Billboard data from [Music Through the Decades](https://zachzc3.github.io/music-through-the-decades/)
- Photos and previews: Deezer, loaded live

Start years are approximate. An artist with no genre tags takes the colour of its nearest neighbours and shows no genre.

The waves in `waves.json` are written by hand: edit the dates, places, text and artists there, then run `build/world.py` to check every name. Write `Name@Country` when two artists share a name; `also` is for artists who are not on the map. Country outlines: [Natural Earth](https://www.naturalearthdata.com/).

## Rebuild
`build/fetch.py`, `fetch_mb.py`, `fetch.py` again, `fetch_deezer.py`, `fetch_outer.py <library.xlsx>`, then `build.py`, then `collabs.py` (adds the Collabs layout to `data.json`), then `world.py <ne_50m_admin_0_countries.geojson>`. Needs `numpy`, `igraph` and `openpyxl`. `make_mine.py <library.xlsx>` writes `mine.json`, a private file that is not committed and marks your own artists when you run the site locally.
