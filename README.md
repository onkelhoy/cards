# Cards

A full virtual deck of cards for your phones, built on [papit](https://github.com/onkelhoy/papit). Host a table, share the QR code or link, play.

Play it at <https://onkelhoy.github.io/cards/>.

- **Skitgubbe** with the rules watched (or switched off), **Solitaire**, or **Just a deck** where you make up the rules.
- Peer to peer with `@papit/game-network`: the signal server never sees the game, and the table goes on when the host drops.
- Players only get the cards they may see. The host and the next in line hold the whole table.

```bash
npm install
npm start       # dev server and local signal server, open /packages/game/views/game/
npm test        # the rules
npm run pages   # the site into docs/, as GitHub Pages builds it
```
