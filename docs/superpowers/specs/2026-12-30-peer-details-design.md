# Peer details - design (#445, approved 2026-12-30)

**Why:** the peer cards miss what only the grid shows (amounts, relevance, files), and the peer ID client is shown nowhere.

**Behavior**

- A window above the torrent details, full screen on a phone. Android back closes only this window.
- Opens by tapping a card, by double-clicking a grid row, and from the first entry of the row menu. A single click in the grid does nothing.
- Shows address (with copy), country, connection, client, peer ID client; progress, speeds, amounts, relevance; flags with explanation; files.
- Follows the peers signal of the Peers tab, no request of its own. After a disconnect the last values stay with a note; if the peer returns, the note goes.
- What the server does not send is left out.
- The info button of the cards is removed.

- Look (approved mockup): a hero card with the percent, the state, a bar and the two speeds, then Peer (one row per value), Flags and Files in `app-bb-section-card`, like the General tab.
- The Hungarian progress column of the peers is "Haladás".

**Approaches:** (1) separate window - picked; (2) expanding the card in place - rejected, the list refreshes and would jump.

**Not in it:** a setting for the double click, banning a peer.
