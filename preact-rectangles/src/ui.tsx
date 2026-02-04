import {
  Button,
  Container,
  IconAutoLayoutHorizontalCenter16,
  IconBoolean16,
  IconButton,
  IconComponent16,
  IconEllipse16,
  IconFrame16,
  IconGroup16,
  IconInstance16,
  IconLine16,
  IconMask16,
  IconNavigateForward16,
  IconPen16,
  IconPolygon16,
  IconRectangle16,
  IconSection16,
  IconStar16,
  IconText16,
  IconSelect24,
  IconUpdates24,
  IconInteractionClickSmall24,
  Muted,
  render,
  SegmentedControl,
  Text,
  VerticalSpace
} from '@create-figma-plugin/ui'
import { emit, on } from '@create-figma-plugin/utilities'
import { h } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'

import {
  CloseHandler,
  NavigateToNodeHandler,
  UpdateInstanceHandler,
  UpdateInstancesHandler,
  ScanFrameHandler,
  FrameScannedHandler,
  SelectionHighlightHandler,
  ComponentInstance,
  NonComponentElement
} from './types'

type TabType = 'components' | 'notComponents'

const truncateStyle: h.JSX.CSSProperties = {
  display: 'block',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  minWidth: 0,
  maxWidth: '100%',
  lineHeight: '16px'
}

const listItemSelectedStyle: h.JSX.CSSProperties = {
  backgroundColor: 'var(--figma-color-bg-secondary)'
}

/** Scroll list full width so row highlight spans edge-to-edge of the plugin */
const listScrollFullWidthStyle: h.JSX.CSSProperties = {
  marginLeft: 'calc(-1 * var(--space-medium))',
  marginRight: 'calc(-1 * var(--space-medium))',
  width: 'calc(100% + 2 * var(--space-medium))',
  boxSizing: 'border-box',
  overflowX: 'visible'
}

// Function to get the appropriate icon based on element type (Figma node types + AUTO_LAYOUT)
function getElementIcon(type: string) {
  const typeLower = type.toLowerCase()
  if (typeLower === 'auto_layout') return <IconAutoLayoutHorizontalCenter16 />
  if (typeLower.includes('instance')) return <IconInstance16 />
  if (typeLower.includes('component')) return <IconComponent16 />
  if (typeLower.includes('frame')) return <IconFrame16 />
  if (typeLower.includes('group')) return <IconGroup16 />
  if (typeLower.includes('rectangle')) return <IconRectangle16 />
  if (typeLower.includes('ellipse')) return <IconEllipse16 />
  if (typeLower.includes('star')) return <IconStar16 />
  if (typeLower.includes('polygon')) return <IconPolygon16 />
  if (typeLower.includes('line')) return <IconLine16 />
  if (typeLower.includes('text')) return <IconText16 />
  if (typeLower.includes('vector')) return <IconPen16 />
  if (typeLower.includes('section')) return <IconSection16 />
  if (typeLower.includes('mask')) return <IconMask16 />
  if (typeLower.includes('boolean')) return <IconBoolean16 />
  return <IconFrame16 />
}

function Plugin() {
  const [frameName, setFrameName] = useState<string>('')
  const [componentInstances, setComponentInstances] = useState<
    ComponentInstance[]
  >([])
  const [nonComponentElements, setNonComponentElements] = useState<
    NonComponentElement[]
  >([])
  const [error, setError] = useState<string>('')
  const [isLoading, setIsLoading] = useState<boolean>(false)
  const [activeTab, setActiveTab] = useState<TabType>('components')
  const [hasScanned, setHasScanned] = useState<boolean>(false)
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null)
  const [updatingNodeId, setUpdatingNodeId] = useState<string | null>(null)
  const [isUpdatingAll, setIsUpdatingAll] = useState<boolean>(false)
  const [updateAllJustCompleted, setUpdateAllJustCompleted] = useState<boolean>(false)
  const updateAllInProgressRef = useRef(false)

  useEffect(() => {
    return on<FrameScannedHandler>('FRAME_SCANNED', function (data) {
      setFrameName(data.frameName)
      setComponentInstances(data.componentInstances)
      setNonComponentElements(data.nonComponentElements)
      setError(data.error || '')
      setIsLoading(false)
      if (updateAllInProgressRef.current) {
        setUpdateAllJustCompleted(true)
        setIsUpdatingAll(false)
        updateAllInProgressRef.current = false
      } else {
        setUpdateAllJustCompleted(false)
      }
      setHasScanned(true)
      setSelectedNodeId(null)
      setUpdatingNodeId(null)
      // Default to the tab that has content, or Components when both are empty
      if (data.componentInstances.length > 0) {
        setActiveTab(`Components (${data.componentInstances.length})` as TabType)
      } else if (data.nonComponentElements.length > 0) {
        setActiveTab(`Not Components (${data.nonComponentElements.length})` as TabType)
      } else {
        setActiveTab(`Components (0)` as TabType)
      }
    })
  }, [])

  function handleScanFrame() {
    setIsLoading(true)
    setError('')
    emit<ScanFrameHandler>('SCAN_FRAME')
  }

  function handleNavigateToNode(nodeId: string) {
    setSelectedNodeId(nodeId)
    emit<NavigateToNodeHandler>('NAVIGATE_TO_NODE', nodeId)
  }

  function handleUpdateInstanceMouseDown(nodeId: string) {
    setUpdatingNodeId(nodeId)
  }

  function handleUpdateInstance(nodeId: string) {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        emit<UpdateInstanceHandler>('UPDATE_INSTANCE', nodeId)
      })
    })
  }

  const pendingUpdateIds = componentInstances
    .filter((i) => i.hasPendingUpdates)
    .map((i) => i.id)
  const pendingCount = pendingUpdateIds.length

  function handleUpdateAllInstances() {
    updateAllInProgressRef.current = true
    setIsUpdatingAll(true)
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        emit<UpdateInstancesHandler>('UPDATE_INSTANCES', pendingUpdateIds)
      })
    })
  }

  function handleClose() {
    emit<CloseHandler>('CLOSE')
  }

  // Empty state - show when no frame name (either not scanned or no selection)
  if (!frameName || (!hasScanned && !error)) {
    return (
      <Container space="medium">
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            textAlign: 'center',
            height: '100vh',
            gap: 'var(--space-8)'
          }}
        >
          <Text>
            <strong>Select a Frame</strong>
          </Text>
          <VerticalSpace space="extraSmall" />
          <Muted>and press</Muted>
          <VerticalSpace space="extraSmall" />
          <Button onClick={handleScanFrame} disabled={isLoading}>
            {isLoading ? 'Scanning...' : 'Start scanning'}
          </Button>
        </div>
      </Container>
    )
  }

  // Main content after scanning
  return (
    <Container space="medium">
      <VerticalSpace space="small" />
      
      {/* Frame name */}
      {frameName && (
        <div style={{ marginBottom: 'var(--space-12)' }}>
          <Muted>
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', justifyContent: 'center' }}>
             <IconInteractionClickSmall24 />
             {frameName}
            </div>
          </Muted>
        </div>
      )}

      {/* Error state */}
      {error && (
        <div style={{ marginBottom: 'var(--space-12)' }}>
          <Muted style={{ color: 'var(--figma-color-text-danger)' }}>{error}</Muted>
          <VerticalSpace space="small" />
          <Button onClick={handleScanFrame} disabled={isLoading} secondary>
            {isLoading ? 'Scanning...' : 'Start scanning'}
          </Button>
        </div>
      )}

      {/* Tab system */}
      {!error && hasScanned && (
        <div style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 100px)', position: 'relative', overflow: 'visible' }}>
          <style>{`
            .segmented-control-full-width > div {
              width: 100%;
            }
            .segmented-control-full-width > div > label {
              flex: 1;
              min-width: 0;
            }
            @keyframes update-icon-spin {
              from { transform: rotate(0deg); }
              to { transform: rotate(360deg); }
            }
          `}</style>
          <div className="segmented-control-full-width" style={{ width: '100%' }}>
          <SegmentedControl
            onValueChange={(value) => setActiveTab(value as TabType)}
            options={[
              {
                value: `Components (${componentInstances.length})`,
                disabled: componentInstances.length === 0
              },
              {
                value: `Not Components (${nonComponentElements.length})`,
                disabled: nonComponentElements.length === 0
              }
            ]}
            value={activeTab}
          />
          </div>
          <VerticalSpace space="small" />

          {/* Components tab content */}
          {activeTab === `Components (${componentInstances.length})` && (
            <div
              style={{
                flex: 1,
                overflowY: 'auto',
                paddingBottom: '80px',
                ...listScrollFullWidthStyle,
                ...(componentInstances.length === 0
                  ? {
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      minHeight: '200px'
                    }
                  : {})
              }}
            >
              {componentInstances.length === 0 ? (
                <Muted>No component instances found.</Muted>
              ) : (
                componentInstances.map((instance) => (
                  <div
                    key={instance.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '16px',
                      padding: 'var(--space-8) var(--space-medium)',
                      borderBottom: `var(--border-width-1) solid var(--figma-color-border)`,
                      ...(selectedNodeId === instance.id ? listItemSelectedStyle : {})
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', flex: 1, minWidth: 0, gap: 'var(--space-8)' }}>
                      <Muted style={{ flexShrink: 0 }}>
                      <IconInstance16 />
                      </Muted>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <span style={{ fontSize: 'var(--font-size-12)', fontWeight: 'var(--font-weight-bold)', ...truncateStyle }}>
                          {instance.name}
                        </span>
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-4)', flexShrink: 0 }}>
                      {instance.hasPendingUpdates ? (
                        <IconButton
                          style={{
                            color: updatingNodeId === instance.id ? 'var(--figma-color-icon-secondary)' : 'var(--figma-color-icon-brand)',
                            transition: 'color 0.2s ease'
                          }}
                          onMouseDown={() => handleUpdateInstanceMouseDown(instance.id)}
                          onClick={() => handleUpdateInstance(instance.id)}
                          title="Update to latest component version"
                        >
                          <span
                            style={{
                              display: 'inline-flex',
                              animation: updatingNodeId === instance.id ? 'update-icon-spin 0.8s linear infinite' : 'none'
                            }}
                          >
                            <IconUpdates24 />
                          </span>
                        </IconButton>
                      ) : null}
                      <IconButton
                        onClick={() => handleNavigateToNode(instance.id)}
                        title="Navigate to instance"
                      >
                        <IconSelect24 />
                      </IconButton>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* Not Components tab content */}
          {activeTab === `Not Components (${nonComponentElements.length})` && (
            <div
              style={{
                flex: 1,
                overflowY: 'auto',
                paddingBottom: '80px',
                ...listScrollFullWidthStyle
              }}
            >
              {nonComponentElements.length === 0 ? (
                <Muted>No non-component elements found.</Muted>
              ) : (
                nonComponentElements.map((element) => (
                  <div
                    key={element.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '16px',
                      padding: 'var(--space-8) var(--space-medium)',
                      borderBottom: `var(--border-width-1) solid var(--figma-color-border)`,
                      ...(selectedNodeId === element.id ? listItemSelectedStyle : {})
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', flex: 1, minWidth: 0, gap: 'var(--space-8)' }}>
                      <Muted style={{ flexShrink: 0 }}>
                      {getElementIcon(element.type)}
                      </Muted>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <span style={{ fontSize: 'var(--font-size-12)', fontWeight: 'var(--font-weight-bold)', ...truncateStyle }}>
                          {element.name}
                        </span>
                        {element.detachedFrom ? (
                          <span
                            style={{
                              fontSize: 'var(--font-size-11)',
                              color: 'var(--figma-color-text-danger)',
                              fontWeight: 500,
                              display: 'block',
                              marginTop: 'var(--space-2)'
                            }}
                          >
                            Detached Instance
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <IconButton
                      style={{ flexShrink: 0 }}
                      onClick={() => handleNavigateToNode(element.id)}
                      title="Navigate to element"
                    >
                      <IconSelect24 />
                    </IconButton>
                  </div>
                ))
              )}
            </div>
          )}

          {/* Scan Again / Update All - fixed at bottom */}
          <div
            style={{
              position: 'fixed',
              bottom: 0,
              left: 0,
              right: 0,
              width: '100%',
              boxSizing: 'border-box',
              padding: 'var(--space-12)',
              backgroundColor: 'var(--figma-color-bg)',
              borderTop: `var(--border-width-1) solid var(--figma-color-border)`
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'stretch',
                gap: pendingCount >= 1 ? 'var(--space-8)' : 0,
                flexDirection: pendingCount >= 1 ? 'row' : 'column',
                width: '100%'
              }}
            >
              {pendingCount >= 1 ? (
                <div style={{ flex: 1, minWidth: 0 }}>
                  <Button
                    fullWidth
                    secondary
                    onClick={handleUpdateAllInstances}
                    disabled={isLoading || isUpdatingAll || updateAllJustCompleted}
                  >
                    {isUpdatingAll ? 'Updating...' : 'Update All'}
                  </Button>
                </div>
              ) : null}
              <div
                style={{
                  ...(pendingCount >= 1 ? { flex: 1, minWidth: 0 } : {})
                }}
              >
                <Button
                  fullWidth
                  onClick={handleScanFrame}
                  disabled={isLoading}
                >
                  {isLoading ? 'Scanning...' : 'Scan Again'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      <VerticalSpace space="small" />
    </Container>
  )
}

export default render(Plugin)
