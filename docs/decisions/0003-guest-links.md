# Rebuild guests' links from a key, and store only a hash

- Date: 2026-12-28
- Status: accepted, as part of building the pilot
- Owner: Pankaj

## Context/problem

A coordinator needs to open a household's link more than once: to share it, share it again, or copy it for someone without WhatsApp. Storing the link would mean that a leaked copy of the database opens every guest's invitation. Storing only a hash would mean that a link can be shown once.

## Options considered

- **Store the link,** and rely on nobody reading the database.
- **Store only a hash,** and make a new link each time. Every earlier link would stop working.
- **Rebuild the link** from the household's ID, a random value in the database and a key that is kept outside it. Store a hash to look it up.

## Decision

Rebuild it. The key is `LINK_SECRET`. Links for members and elders are shown once and stored only as a hash, because a new one is easily made.

## Consequences and trade-offs

- A copy of the database alone opens nothing.
- Replacing a household's link only needs a new random value.
- Changing or losing `LINK_SECRET` stops every link already shared, and there's no way to change it gradually. It needs a safe copy.
