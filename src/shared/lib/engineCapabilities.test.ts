import { describe, expect, it } from 'vitest'
import { isChromiumEngine } from './engineCapabilities'

describe('isChromiumEngine', () => {
  it('detects Chromium engines from their user agent', () => {
    expect(isChromiumEngine('Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0')).toBe(true)
  })

  it('rejects WebKit engines (WKWebView, webkit2gtk, Safari)', () => {
    expect(isChromiumEngine('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/620.1.15 (KHTML, like Gecko) Version/26.0 Safari/620.1.15')).toBe(false)
    expect(isChromiumEngine('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/620.1.15 (KHTML, like Gecko) Tauri/1.0 Safari/620.1.15')).toBe(false)
  })
})
