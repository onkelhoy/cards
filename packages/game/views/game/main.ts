import { startApp } from "@cards/game";

Object.assign(window, { cards: await startApp() });
