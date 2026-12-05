/**
 * termcode updatable UI entry (shim).
 *
 * The full interactive UI lives in src/ui/* (TSX, rendered by OpenTUI).
 * This file exists as a stable, server-updatable UI module marker.
 */
export const TERMCODE_UI_VERSION = "0.1.0";

export function describeUi() {
  return {
    name: "termcode-ui",
    version: TERMCODE_UI_VERSION,
    modules: [
      "src/ui/Header.tsx",
      "src/ui/TabBar.tsx",
      "src/ui/Sidebar.tsx",
      "src/ui/EditorView.tsx",
      "src/ui/Welcome.tsx",
      "src/ui/Overlays.tsx",
      "src/ui/StatusBar.tsx",
      "src/ui/atoms.tsx",
    ],
  };
}
