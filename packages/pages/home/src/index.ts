import { Home } from "./component";

export * from "./component";

if (!customElements.get("cd-home")) customElements.define("cd-home", Home);
