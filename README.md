# Music Map

A map of thousands of artists. Artists sit near each other when the same people listen to both.

- **Map:** colour is the genre family, size is Spotify streams (or monthly listeners, or streams a day). Click an artist for songs with 30-second previews, similar artists, less famous similar artists, collaborations, band members, and the chain of shared songs to any other artist.
- **Timeline:** the same artists by the year they started, one lane per genre family.
- **Biggest:** rankings by streams, listeners, collaborations and number of collaborators, within any genre, year range or country.
- **For you:** load a YouTube Music (Google Takeout) or Spotify listening history to see your most played songs and artists by month or year, and get suggestions weighted by plays. Or mark artists, or paste a list. Files are read in the browser and never uploaded. Several exports add up, and plays from dates already loaded are skipped.

## Data
- Streams, listeners and shared songs: [Kworb](https://kworb.net/spotify/)
- Similarity: [ListenBrainz](https://listenbrainz.org/) listening sessions, corrected for overall popularity, with a small boost for shared genres
- Genres, years, countries, members: [MusicBrainz](https://musicbrainz.org/) and [Wikidata](https://www.wikidata.org/)
- First chart years: Billboard data from [Music Through the Decades](https://zachzc3.github.io/music-through-the-decades/)
- Photos and previews: Deezer, loaded live

Start years are approximate. An artist with no genre tags takes the colour of its nearest neighbours and shows no genre.

## Rebuild
`build/fetch.py`, `fetch_mb.py`, `fetch.py` again, `fetch_deezer.py`, `fetch_outer.py <library.xlsx>`, then `build.py`. Needs `numpy`, `igraph` and `openpyxl`. `make_mine.py <library.xlsx>` writes `mine.json`, a private file that is not committed and marks your own artists when you run the site locally.
