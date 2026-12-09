# In-place Themer layouts draw over the Host page; Push shifts `<html>`

The Overlay, Push and Toolbar Themer layouts edit the Host app's real page, which the Themer already themes through `<html>`. They render in the Themer's portal beside the Host tree and never wrap it: the Themer loads after hydration, so a wrapper would remount the Host page when it arrives, and every Host would have to restructure its root layout. Push therefore cannot use the shadcn `SidebarInset`. Instead it sets a physical margin on `<html>` to the sidebar's width and exposes that width as a CSS custom property:

- When docked on the left (`sidebarSide: "left"`, default): `margin-left` and `--themer-inset-left`.
- When docked on the right (`sidebarSide: "right"`): `margin-right` and `--themer-inset-right`.

Both remain physical properties, like the sidebar itself, which is pinned to the chosen physical edge in every document direction: a logical `margin-inline-start` or `margin-inline-end` would shift a right-to-left page on the wrong side. Switching sides or unmounting Push restores the Host's previous inline values and `!important` priorities cleanly.

## Consequences

- The Host's `position: fixed` elements stay anchored to the viewport and sit under the sidebar unless the Host opts them in with `left: var(--themer-inset-left, 0)` (for left-docked Push) or `right: var(--themer-inset-right, 0)` (for right-docked Push). The Playground's single-route `/` sidebar (`AppSidebar`) is the reference example for opting into `--themer-inset-left` and `--themer-inset-right`.
- The viewport does not shrink, so the page's breakpoints and viewport units do not react to Push. Seeing the Theme at other widths is what Workspace's Live frame is for.

## Considered Options

- Wrapping the Host tree in `SidebarProvider`/`SidebarInset`: rejected for the remount above.
- Overlay only, with no Push: rejected because covering the edge of the page hides content that Push keeps visible.
