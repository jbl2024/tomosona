/**
 * Browser engine detection, used to gate rendering optimizations whose
 * behavior differs between Chromium and WebKit.
 */

/**
 * Whether the current webview runs a Chromium-based engine.
 *
 * Chromium engines (WebView2 on Windows, Chrome/Edge browsers) advertise
 * "Chrome/" in their user agent; WebKit engines (WKWebView on macOS,
 * webkit2gtk on Linux, Safari) never do.
 *
 * Invariant: pure string check on the provided user agent, no DOM access,
 * so it stays testable outside a browser environment.
 */
export function isChromiumEngine(userAgent: string = navigator.userAgent): boolean {
  return userAgent.includes('Chrome/')
}
