import { EventHandler } from '@create-figma-plugin/utilities'

export interface ComponentInstance {
  id: string
  name: string
  componentName: string
  libraryName: string
  mainComponentId: string
  /** True when the main component lives in an external library file */
  mainComponentIsRemote: boolean
  /** When main component is remote, optional URL to open the library file (e.g. from documentation link) */
  libraryFileUrl?: string
  /** True when the instance has a newer version available in the library (remote components only) */
  hasPendingUpdates?: boolean
  x: number
  y: number
  width: number
  height: number
}

/** When present, the element was detached from a component (local or library). When absent, it was created manually in the file. */
export type DetachedFromInfo =
  | { type: 'local'; componentId: string; componentName: string }
  | { type: 'library'; componentKey: string }

export interface NonComponentElement {
  id: string
  name: string
  type: string
  x: number
  y: number
  width: number
  height: number
  /** Set when the element was detached from a component; undefined when created on file */
  detachedFrom?: DetachedFromInfo
}

export interface ScanFrameHandler extends EventHandler {
  name: 'SCAN_FRAME'
  handler: () => void
}

export interface NavigateToNodeHandler extends EventHandler {
  name: 'NAVIGATE_TO_NODE'
  handler: (nodeId: string) => void
}

export interface UpdateInstanceHandler extends EventHandler {
  name: 'UPDATE_INSTANCE'
  handler: (nodeId: string) => void
}

export interface UpdateInstancesHandler extends EventHandler {
  name: 'UPDATE_INSTANCES'
  handler: (nodeIds: string[]) => void
}

export interface OpenLibraryLinkHandler extends EventHandler {
  name: 'OPEN_LIBRARY_LINK'
  handler: (url: string) => void
}

export interface CloseHandler extends EventHandler {
  name: 'CLOSE'
  handler: () => void
}

export interface FrameScannedHandler extends EventHandler {
  name: 'FRAME_SCANNED'
  handler: (data: {
    frameName: string
    componentInstances: ComponentInstance[]
    nonComponentElements: NonComponentElement[]
    error?: string
  }) => void
}

export interface SelectionHighlightHandler extends EventHandler {
  name: 'SELECTION_HIGHLIGHT'
  handler: (data: { nodeId: string | null }) => void
}
