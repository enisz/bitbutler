# Peer Details Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Executed natively, one review at the end.

**Goal:** a live details window for one peer.
**Architecture:** `PeerDetails` modal gets the clicked peer and the `peers` signal; a `linkedSignal` keeps the last known values. `Peers` opens it for the cards and the grid.
**Tech Stack:** Angular 22 signals, ng-bootstrap, AG Grid, Vitest.
**Spec:** docs/superpowers/specs/2026-12-30-peer-details-design.md

## Global Constraints

- Texts in both `us.json` and `hu.json`; `-` instead of an em dash; no new IPC.

## Review Focus

- Peer disconnects while open: values stay, note appears; it goes when the peer returns.
- Partial peer data: a missing field is left out, never "undefined" or "NaN".
- IPv6 address: in brackets in the title and in the copy.
- Two fast taps: one window.
- Selecting text on a card: does not open the window.

### Task 1: helpers

- [ ] `modals/torrent-details/peers/peer.util.ts` + spec: `peerKey(peer): string`, `peerAddress(peer): string`, `activePeerFlags(peer): PeerFlagDefinition[]`; used by the card list, the grid and the flags tooltip.
- [ ] Move `isSelectingText()` to `utils/selection.ts`; add `peer_id_client?: string` to `QbTorrentPeer`.

### Task 2: `modals/peer-details/` + spec

- [ ] Inputs `peer: QbTorrentPeer | null`, `peers: Signal<QbTorrentPeer[]> | null`. Tests: rows, left out fields, follow, disconnect and return, copy.

### Task 3: opening it

- [ ] `PeersList` output `peerOpen`; `Peers.openDetails(peer)`; row menu entry `peer.details`; `onRowDoubleClicked`.

### Task 4: check

- [ ] Lint, full tests, real app against the local server, review.
