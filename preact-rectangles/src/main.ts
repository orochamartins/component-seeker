import { on, showUI, emit } from '@create-figma-plugin/utilities'

import {
  CloseHandler,
  NavigateToNodeHandler,
  OpenLibraryLinkHandler,
  ScanFrameHandler,
  FrameScannedHandler,
  SelectionHighlightHandler,
  UpdateInstanceHandler,
  UpdateInstancesHandler,
  ComponentInstance,
  NonComponentElement,
  DetachedFromInfo
} from './types'

async function scanFrame(resultIdsOut?: Set<string>): Promise<void> {
  const selection = figma.currentPage.selection

  if (selection.length === 0) {
    emit<FrameScannedHandler>('FRAME_SCANNED', {
      frameName: '',
      componentInstances: [],
      nonComponentElements: [],
      error: 'Please select a frame or component to scan'
    })
    return
  }

  const selectedNode = selection[0]

  // Check if selected node is a frame or has children
  if (!('children' in selectedNode)) {
    emit<FrameScannedHandler>('FRAME_SCANNED', {
      frameName: selectedNode.name,
      componentInstances: [],
      nonComponentElements: [],
      error: 'Selected element must be a frame or container with children'
    })
    return
  }

  const earlyEmit = (
    frameName: string,
    componentInstances: ComponentInstance[],
    nonComponentElements: NonComponentElement[],
    error?: string
  ) => {
    if (resultIdsOut) {
      resultIdsOut.clear()
      componentInstances.forEach((c) => resultIdsOut!.add(c.id))
      nonComponentElements.forEach((n) => resultIdsOut!.add(n.id))
    }
    emit<FrameScannedHandler>('FRAME_SCANNED', {
      frameName,
      componentInstances,
      nonComponentElements,
      error
    })
  }

  const componentInstances: ComponentInstance[] = []
  const nonComponentElements: NonComponentElement[] = []

  function collectInstancesFromNode(node: SceneNode): void {
    if (node.type === 'INSTANCE') {
      const instance = node as InstanceNode
      if (!instance.visible) return
      // Only show top-level instances: don't show instances that are children of other instances
      if (instance.parent && instance.parent.type === 'INSTANCE') return
      const mainComponent = instance.mainComponent
      const libraryName = mainComponent?.parent && 'name' in mainComponent.parent
        ? mainComponent.parent.name
        : 'Local Components'
      const isRemote = mainComponent?.remote ?? false
      let libraryFileUrl: string | undefined
      if (mainComponent && 'documentationLinks' in mainComponent && mainComponent.documentationLinks?.length) {
        const figmaFileLink = mainComponent.documentationLinks.find(
          (link) => link.uri.includes('figma.com/file/') || link.uri.includes('figma.com/design/')
        )
        if (figmaFileLink) libraryFileUrl = figmaFileLink.uri
      }
      componentInstances.push({
        id: instance.id,
        name: instance.name,
        componentName: mainComponent?.name || 'Unknown Component',
        libraryName: libraryName,
        mainComponentId: mainComponent?.id ?? '',
        mainComponentIsRemote: isRemote,
        libraryFileUrl,
        hasPendingUpdates: false,
        x: instance.x,
        y: instance.y,
        width: instance.width,
        height: instance.height
      })
      return
    }
    // Don't recurse into detached instances: their children are not shown in Components tab
    if (node.type === 'FRAME' && 'detachedInfo' in node && node.detachedInfo) return
    if ('children' in node) {
      for (const child of node.children) {
        collectInstancesFromNode(child)
      }
    }
  }

  function pushNonComponentElement(node: SceneNode): void {
    let detachedFrom: DetachedFromInfo | undefined
    if (node.type === 'FRAME' && 'detachedInfo' in node && node.detachedInfo) {
      const info = node.detachedInfo
      if (info.type === 'local') {
        const mainComp = figma.getNodeById(info.componentId)
        const componentName =
          mainComp && mainComp.type === 'COMPONENT' ? mainComp.name : 'Main component'
        detachedFrom = { type: 'local', componentId: info.componentId, componentName }
      } else {
        detachedFrom = { type: 'library', componentKey: info.componentKey }
      }
    }
    // Use AUTO_LAYOUT for frames with auto layout so the UI can show the right icon
    let type = node.type
    if (node.type === 'FRAME' && 'layoutMode' in node && node.layoutMode !== 'NONE') {
      type = 'AUTO_LAYOUT'
    }
    nonComponentElements.push({
      id: node.id,
      name: node.name,
      type,
      x: node.x,
      y: node.y,
      width: node.width,
      height: node.height,
      detachedFrom
    })
  }

  function isDetachedInstance(node: BaseNode): boolean {
    return 'type' in node && node.type === 'FRAME' && 'detachedInfo' in node && !!node.detachedInfo
  }

  /** Collect non-instance elements; recurse except into detached instances. Don't show children of a detached instance. */
  function collectNonComponentsFromNode(node: SceneNode, parent: BaseNode | null): void {
    if (node.type === 'INSTANCE') return
    if (parent && isDetachedInstance(parent)) return // child of detached instance: don't show, just show the parent
    if (isDetachedInstance(node)) {
      pushNonComponentElement(node)
      return // show only the detached instance, not its children
    }
    pushNonComponentElement(node)
    if ('children' in node) {
      for (const child of node.children) {
        collectNonComponentsFromNode(child, node)
      }
    }
  }

  for (const child of selectedNode.children) {
    collectInstancesFromNode(child)
    collectNonComponentsFromNode(child, selectedNode)
  }

  // For remote component instances, check if a newer version exists in the library
  const pendingChecks = componentInstances
    .filter((inst) => inst.mainComponentIsRemote)
    .map(async (inst) => {
      const node = figma.getNodeById(inst.id)
      if (!node || node.type !== 'INSTANCE') return
      const instance = node as InstanceNode
      try {
        const main = await instance.getMainComponentAsync()
        if (!main?.key) return
        const imported = await figma.importComponentByKeyAsync(main.key)
        inst.hasPendingUpdates = imported.id !== main.id
      } catch {
        inst.hasPendingUpdates = false
      }
    })
  await Promise.all(pendingChecks)

  earlyEmit(selectedNode.name, componentInstances, nonComponentElements)
}

export default function () {
  const lastResultIds = new Set<string>()

  function updateSelectionHighlight(): void {
    const selection = figma.currentPage.selection
    if (selection.length === 0) {
      emit<SelectionHighlightHandler>('SELECTION_HIGHLIGHT', { nodeId: null })
      return
    }
    let node: BaseNode | null = selection[0]
    while (node) {
      if (lastResultIds.has(node.id)) {
        emit<SelectionHighlightHandler>('SELECTION_HIGHLIGHT', { nodeId: node.id })
        return
      }
      node = node.parent
    }
    emit<SelectionHighlightHandler>('SELECTION_HIGHLIGHT', { nodeId: null })
  }

  // Handle scan request from UI
  on<ScanFrameHandler>('SCAN_FRAME', function () {
    scanFrame(lastResultIds).then(updateSelectionHighlight)
  })

  figma.on('selectionchange', updateSelectionHighlight)
  // Poll selection so highlight updates even if selectionchange doesn't fire (e.g. in some Figma contexts)
  setInterval(updateSelectionHighlight, 400)

  // Handle navigation to specific node (switches to the node's page if needed)
  on<NavigateToNodeHandler>('NAVIGATE_TO_NODE', function (nodeId: string) {
    const node = figma.getNodeById(nodeId)
    if (!node || node.type === 'PAGE') return
    const sceneNode = node as SceneNode
    // Find the page that contains this node (main component may be on another page)
    let current: BaseNode | null = node
    let page: PageNode | null = null
    while (current) {
      if (current.type === 'PAGE') {
        page = current as PageNode
        break
      }
      current = current.parent
    }
    if (!page) return
    if (figma.currentPage !== page) {
      figma.currentPage = page
    }
    figma.currentPage.selection = [sceneNode]
    figma.viewport.scrollAndZoomIntoView([sceneNode])
  })

  async function updateInstanceToLatest(nodeId: string): Promise<boolean> {
    const node = figma.getNodeById(nodeId)
    if (!node || node.type !== 'INSTANCE') return false
    const instance = node as InstanceNode
    try {
      const main = await instance.getMainComponentAsync()
      if (!main?.key) return false
      const imported = await figma.importComponentByKeyAsync(main.key)
      if (imported.id !== main.id) {
        instance.swapComponent(imported)
        return true
      }
    } catch {
      // Ignore import/swap errors
    }
    return false
  }

  // Update single instance to latest library version
  on<UpdateInstanceHandler>('UPDATE_INSTANCE', async function (nodeId: string) {
    await updateInstanceToLatest(nodeId)
    await scanFrame(lastResultIds)
    updateSelectionHighlight()
  })

  // Update all instances with pending updates
  on<UpdateInstancesHandler>('UPDATE_INSTANCES', async function (nodeIds: string[]) {
    for (const nodeId of nodeIds) {
      await updateInstanceToLatest(nodeId)
    }
    await scanFrame(lastResultIds)
    updateSelectionHighlight()
  })

  // Open library file in new tab (when main component is from external library and we have a URL)
  on<OpenLibraryLinkHandler>('OPEN_LIBRARY_LINK', function (url: string) {
    figma.openExternal(url)
  })

  // Handle close
  on<CloseHandler>('CLOSE', function () {
    figma.closePlugin()
  })

  // Show UI with appropriate size
  showUI({
    height: 500,
    width: 320
  })

  // Auto-scan on plugin open if something is selected
  if (figma.currentPage.selection.length > 0) {
    scanFrame(lastResultIds).then(updateSelectionHighlight)
  } else {
    lastResultIds.clear()
    emit<FrameScannedHandler>('FRAME_SCANNED', {
      frameName: '',
      componentInstances: [],
      nonComponentElements: [],
      error: ''
    })
    emit<SelectionHighlightHandler>('SELECTION_HIGHLIGHT', { nodeId: null })
  }
}
