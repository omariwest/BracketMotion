import { Component, type ReactNode } from "react";

// The viewer arrives as its own download. If that is interrupted, or the viewer
// fails while drawing, the page says so and can be tried again instead of
// going blank. A failed module is remembered by the browser, so the retry
// loads the page afresh.
export default class ViewerLoadBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="clinical-viewer__message is-error" role="alert">
        <strong>3D viewer unavailable</strong>
        <span>The viewer did not load or stopped unexpectedly. Check the connection and try again.</span>
        <button type="button" onClick={() => window.location.reload()}>Try again</button>
      </div>
    );
  }
}