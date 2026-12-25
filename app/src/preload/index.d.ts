import type { Hub, OverlayApi } from './index'

declare global {
  interface Window {
    hub: Hub
    overlay?: OverlayApi
  }
}
