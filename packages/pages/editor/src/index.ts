import { Editor } from "./component";

export * from "./component";

if (!customElements.get("cd-editor")) customElements.define("cd-editor", Editor);
