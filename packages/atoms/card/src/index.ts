import { Card } from "./component";

export * from "./component";
export * from "./decks";

if (!customElements.get("cd-card")) customElements.define("cd-card", Card);
