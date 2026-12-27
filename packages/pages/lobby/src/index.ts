import { Lobby } from "./component";

export * from "./component";

if (!customElements.get("cd-lobby")) customElements.define("cd-lobby", Lobby);
