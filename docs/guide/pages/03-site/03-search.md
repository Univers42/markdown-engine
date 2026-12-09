---
description: An index built with the site, searched in the browser.
---

# Search

The build writes one index of every section of every page: its title, heading, URL and the first 1,000 characters of its text. The browser fetches it the first time the search box gets focus, then searches it locally.

- Every word typed must appear; case and accents are ignored.
- Matches in a title or heading rank first; eight results show.
- **Enter** opens the first result, **Escape** clears the box.

`search: false` in a page's front matter leaves it out; `search: false` in the config removes the index and the box.
