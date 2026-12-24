import '@testing-library/jest-dom/vitest'

// jsdom implements the HTMLDialogElement constructor and its `open` property
// (which correctly reflects the `open` attribute) but not `showModal()`/
// `close()`. Vitest also doesn't process real stylesheets during tests, so
// `display: none` must be toggled here via an inline style for RTL's
// accessibility-tree queries (getByRole/getByLabelText) to correctly treat a
// closed dialog as absent, matching real-browser UA-stylesheet behavior.
if (!HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.open = true
    this.style.display = ''
  }
}

if (!HTMLDialogElement.prototype.close) {
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    const wasOpen = this.open
    this.open = false
    this.style.display = 'none'
    if (wasOpen) this.dispatchEvent(new Event('close'))
  }
}

// jsdom has no layout, so it implements neither of these. HomePage calls both;
// tests that care about scrolling spy on them.
Element.prototype.scrollIntoView ??= () => {}
window.scrollTo = () => {}

// jsdom does not implement window.matchMedia at all. Default every query to
// "not matching" so components that call useIsMobile() render their desktop
// branch during tests unless a test explicitly stubs matchMedia to simulate
// a mobile viewport (see src/hooks/useIsMobile.test.ts for the pattern).
if (!window.matchMedia) {
  window.matchMedia = function matchMedia(query: string): MediaQueryList {
    return {
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    } as MediaQueryList
  }
}
