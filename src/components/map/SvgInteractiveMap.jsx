import React, { useRef, useEffect, useMemo, useCallback } from 'react';
import { select } from 'd3-selection';
import { zoom as d3Zoom, zoomIdentity } from 'd3-zoom';
import { Plus, Minus, RotateCcw } from 'lucide-react';

export const SvgInteractiveMap = ({
  mapData,
  targetFeature,
  questionMode, // 'find-on-map' | 'name-the-place'
  feedback, // { ok, tappedId, tappedName } | null
  showSolution,
  onFeatureClick,
  disabled
}) => {
  const svgRef = useRef(null);
  const gRef = useRef(null);
  const zoomBehaviorRef = useRef(null);

  const { kind, base, targets, width, height, projection, pathGen } = mapData;

  // Initialize D3 Zoom and Pan behavior
  useEffect(() => {
    if (!svgRef.current || !gRef.current) return;

    const zoom = d3Zoom()
      .scaleExtent([1, 14])
      .translateExtent([[-width * 0.5, -height * 0.5], [width * 1.5, height * 1.5]])
      .clickDistance(10)
      .filter((event) => {
        if (event.type === 'touchstart' || event.type === 'touchmove') {
          return event.touches && event.touches.length >= 1;
        }
        return !event.ctrlKey && !event.button;
      })
      .on('zoom', (event) => {
        select(gRef.current).attr('transform', event.transform);
      });

    select(svgRef.current).call(zoom);
    zoomBehaviorRef.current = zoom;

    return () => {
      select(svgRef.current).on('.zoom', null);
    };
  }, [width, height]);

  // Zoom control handlers
  const handleZoomIn = useCallback(() => {
    if (svgRef.current && zoomBehaviorRef.current) {
      select(svgRef.current)
        .transition()
        .duration(250)
        .call(zoomBehaviorRef.current.scaleBy, 1.6);
    }
  }, []);

  const handleZoomOut = useCallback(() => {
    if (svgRef.current && zoomBehaviorRef.current) {
      select(svgRef.current)
        .transition()
        .duration(250)
        .call(zoomBehaviorRef.current.scaleBy, 1 / 1.6);
    }
  }, []);

  const handleResetZoom = useCallback(() => {
    if (svgRef.current && zoomBehaviorRef.current) {
      select(svgRef.current)
        .transition()
        .duration(350)
        .call(zoomBehaviorRef.current.transform, zoomIdentity);
    }
  }, []);

  // Auto-focus on target in "name-the-place" mode or when revealed
  const focusOnTarget = useCallback(() => {
    if (!targetFeature || !svgRef.current || !zoomBehaviorRef.current) return;

    try {
      // 1. Point targets (Cities or Tourist landmarks)
      if (targetFeature.geometry?.type === 'Point') {
        const coords = targetFeature.geometry.coordinates;
        const pt = projection ? projection(coords) : null;
        if (pt && !isNaN(pt[0]) && !isNaN(pt[1])) {
          const scale = 4.2;
          const [cx, cy] = pt;
          select(svgRef.current)
            .transition()
            .duration(500)
            .call(
              zoomBehaviorRef.current.transform,
              zoomIdentity.translate(width / 2 - scale * cx, height / 2 - scale * cy).scale(scale)
            );
          return;
        }
      }

      // 2. Polygon targets (States, Countries, Mountain regions)
      if (pathGen) {
        const bounds = pathGen.bounds(targetFeature);
        const [[x0, y0], [x1, y1]] = bounds;
        const dx = x1 - x0;
        const dy = y1 - y0;
        const size = Math.max(dx, dy);

        if (size > 0 && size < 90) {
          const scale = Math.min(8, Math.max(2, 200 / size));
          const cx = (x0 + x1) / 2;
          const cy = (y0 + y1) / 2;

          select(svgRef.current)
            .transition()
            .duration(500)
            .call(
              zoomBehaviorRef.current.transform,
              zoomIdentity.translate(width / 2 - scale * cx, height / 2 - scale * cy).scale(scale)
            );
        } else {
          handleResetZoom();
        }
      }
    } catch {
      handleResetZoom();
    }
  }, [targetFeature, pathGen, projection, width, height, handleResetZoom]);

  // Focus when questionMode is "name-the-place" or when solution is revealed
  useEffect(() => {
    if (questionMode === 'name-the-place' && targetFeature) {
      focusOnTarget();
    } else if (showSolution && targetFeature) {
      focusOnTarget();
    } else {
      handleResetZoom();
    }
  }, [targetFeature, questionMode, showSolution, focusOnTarget, handleResetZoom]);

  // Target centroid for focal circles and labels
  const centroid = useMemo(() => {
    if (!targetFeature) return null;
    if (targetFeature.geometry?.type === 'Point') {
      const coords = targetFeature.geometry.coordinates;
      return projection ? projection(coords) : null;
    }
    if (!pathGen) return null;
    try {
      const c = pathGen.centroid(targetFeature);
      if (isNaN(c[0]) || isNaN(c[1])) return null;
      return c;
    } catch {
      return null;
    }
  }, [targetFeature, pathGen, projection]);

  const extractClickedCoords = useCallback((feat, event) => {
    if (feat?.geometry?.type === 'Point' && Array.isArray(feat.geometry.coordinates)) {
      return {
        lng: Number(feat.geometry.coordinates[0]),
        lat: Number(feat.geometry.coordinates[1])
      };
    }
    try {
      if (event && svgRef.current && projection?.invert && gRef.current) {
        const pt = svgRef.current.createSVGPoint();
        pt.x = event.clientX;
        pt.y = event.clientY;
        const ctm = gRef.current.getScreenCTM();
        if (ctm) {
          const localPt = pt.matrixTransform(ctm.inverse());
          const inv = projection.invert([localPt.x, localPt.y]);
          if (inv && !isNaN(inv[0]) && !isNaN(inv[1])) {
            return { lng: Number(inv[0]), lat: Number(inv[1]) };
          }
        }
      }
      if (pathGen && projection?.invert && feat) {
        const c = pathGen.centroid(feat);
        const inv = projection.invert(c);
        if (inv && !isNaN(inv[0]) && !isNaN(inv[1])) {
          return { lng: Number(inv[0]), lat: Number(inv[1]) };
        }
      }
    } catch (_err) {}
    return null;
  }, [projection, pathGen]);

  // Precompute SVG path strings only when map dataset changes (avoids recomputing 177+ paths every timer tick)
  const basePaths = useMemo(() => {
    if (!pathGen || !base) return [];
    return base
      .map((feat) => ({ feat, d: pathGen(feat) }))
      .filter((item) => Boolean(item.d));
  }, [base, pathGen]);

  const physPaths = useMemo(() => {
    if (kind !== 'phys' || !pathGen || !targets) return [];
    return targets
      .map((feat) => ({ feat, d: pathGen(feat) }))
      .filter((item) => Boolean(item.d));
  }, [kind, targets, pathGen]);

  const pointTargets = useMemo(() => {
    const merged = [...(targets || [])];
    if (
      targetFeature &&
      targetFeature.geometry?.type === 'Point' &&
      !merged.some((t) => t.id === targetFeature.id)
    ) {
      merged.push(targetFeature);
    }
    if (!merged.length || !projection) return [];
    return merged
      .filter((f) => f.geometry?.type === 'Point' && f.geometry?.coordinates)
      .map((feat) => {
        const pt = projection(feat.geometry.coordinates);
        if (!pt || isNaN(pt[0]) || isNaN(pt[1])) return null;
        return { feat, cx: pt[0], cy: pt[1] };
      })
      .filter(Boolean);
  }, [targets, targetFeature, projection]);

  // Calculate fill colors dynamically for polygon features
  const getFeatureFill = useCallback(
    (feature, layerType) => {
      const isTarget = targetFeature && feature.id === targetFeature.id;
      const isTapped = feedback && feature.id === feedback.tappedId;

      // Solution revealed or answered correctly
      if ((showSolution || (feedback && feedback.ok)) && isTarget) {
        return '#10b981'; // Green
      }

      // Wrong region clicked
      if (feedback && !feedback.ok && isTapped) {
        return '#ef4444'; // Red
      }

      // "Name the place" active highlighted target
      if (questionMode === 'name-the-place' && isTarget) {
        return '#d97706'; // Amber / brown
      }

      // Physical targets layer default
      if (layerType === 'phys') {
        return '#818cf8'; // Soft indigo for mountain ranges, plateaus, etc.
      }

      // Base background land
      return '#e2e8f0';
    },
    [targetFeature, feedback, showSolution, questionMode]
  );

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        minHeight: '260px',
        maxHeight: '620px',
        background: '#c5e2f6', // Natural maritime sea blue
        borderRadius: '12px',
        overflow: 'hidden',
        border: '1.5px solid var(--border)',
        boxShadow: 'inset 0 2px 8px rgba(0,0,0,0.06)'
      }}
    >
      <svg
        ref={svgRef}
        viewBox={`0 0 ${width} ${height}`}
        style={{
          width: '100%',
          height: '100%',
          display: 'block',
          cursor: questionMode === 'find-on-map' && !disabled ? 'crosshair' : 'grab',
          touchAction: 'none'
        }}
        role="img"
        aria-label="Interactive Geography Map"
      >
        <g ref={gRef}>
          {/* Base Country / State Polygons */}
          {basePaths.map(({ feat, d }) => {
            const clickable = kind !== 'phys' && kind !== 'india-points' && questionMode === 'find-on-map' && !disabled;
            return (
              <path
                key={feat.id}
                d={d}
                fill={getFeatureFill(feat, 'base')}
                stroke="#64748b"
                strokeWidth="0.75"
                vectorEffect="non-scaling-stroke"
                role={clickable ? 'button' : undefined}
                tabIndex={clickable ? 0 : undefined}
                aria-label={clickable ? 'Map region' : undefined}
                onClick={(e) => {
                  if (clickable) onFeatureClick(feat, extractClickedCoords(feat, e));
                }}
                onKeyDown={(e) => {
                  if (clickable && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    onFeatureClick(feat, extractClickedCoords(feat, null));
                  }
                }}
                style={{
                  cursor: clickable ? 'pointer' : 'inherit',
                  transition: 'fill 0.2s ease'
                }}
              />
            );
          })}

          {/* Physical Target Overlays (Mountains, Oceans, Deserts, Plateaus, Grasslands) */}
          {kind === 'phys' &&
            physPaths.map(({ feat, d }) => {
              const isTarget = targetFeature && feat.id === targetFeature.id;
              const clickable = questionMode === 'find-on-map' && !disabled;
              return (
                <path
                  key={feat.id}
                  d={d}
                  fill={getFeatureFill(feat, 'phys')}
                  fillOpacity={questionMode === 'name-the-place' && isTarget ? 0.95 : 0.65}
                  stroke={questionMode === 'name-the-place' && isTarget ? '#92400e' : '#4338ca'}
                  strokeWidth={questionMode === 'name-the-place' && isTarget ? '1.5' : '1'}
                  vectorEffect="non-scaling-stroke"
                  pointerEvents="all"
                  role={clickable ? 'button' : undefined}
                  tabIndex={clickable ? 0 : undefined}
                  aria-label={clickable ? 'Physical geography feature' : undefined}
                  onClick={(e) => {
                    if (clickable) onFeatureClick(feat, extractClickedCoords(feat, e));
                  }}
                  onKeyDown={(e) => {
                    if (clickable && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      onFeatureClick(feat, extractClickedCoords(feat, null));
                    }
                  }}
                  style={{
                    cursor: clickable ? 'pointer' : 'inherit',
                    transition: 'all 0.2s ease'
                  }}
                />
              );
            })}

          {/* Point Target Overlays (Indian Cities, Tourist Landmarks, and Custom Lat/Lng Pins) */}
          {pointTargets.map(({ feat, cx, cy }) => {
              const isTarget = targetFeature && feat.id === targetFeature.id;
              const isTapped = feedback && feat.id === feedback.tappedId;
              const isSolved = (showSolution || (feedback && feedback.ok)) && isTarget;
              const isFailed = feedback && !feedback.ok && isTapped;
              const isCurrentHighlight = questionMode === 'name-the-place' && isTarget;
              const clickable = questionMode === 'find-on-map' && !disabled;

              let dotColor = '#334155'; // default slate marker
              let dotRadius = 4.5;
              let strokeColor = '#ffffff';
              let strokeWidth = 1.5;

              if (isSolved) {
                dotColor = '#10b981';
                dotRadius = 7;
                strokeColor = '#ffffff';
                strokeWidth = 2;
              } else if (isFailed) {
                dotColor = '#ef4444';
                dotRadius = 6.5;
                strokeColor = '#ffffff';
                strokeWidth = 2;
              } else if (isCurrentHighlight) {
                dotColor = '#d97706'; // warm amber
                dotRadius = 7;
                strokeColor = '#ffffff';
                strokeWidth = 2;
              }

              return (
                <g
                  key={feat.id}
                  role={clickable ? 'button' : undefined}
                  tabIndex={clickable ? 0 : undefined}
                  aria-label={clickable ? 'Map location marker' : undefined}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (clickable) onFeatureClick(feat, extractClickedCoords(feat, e));
                  }}
                  onKeyDown={(e) => {
                    if (clickable && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      e.stopPropagation();
                      onFeatureClick(feat, extractClickedCoords(feat, null));
                    }
                  }}
                  style={{ cursor: clickable ? 'pointer' : 'default' }}
                >
                  {/* Invisible expanded hit circle for effortless touch / click */}
                  <circle
                    cx={cx}
                    cy={cy}
                    r="18"
                    fill="transparent"
                    pointerEvents="all"
                  />

                  {/* Pulsing beacon aura for highlighted target */}
                  {(isCurrentHighlight || isSolved) && (
                    <circle
                      cx={cx}
                      cy={cy}
                      r="14"
                      fill={isSolved ? 'rgba(16, 185, 129, 0.25)' : 'rgba(217, 119, 6, 0.3)'}
                      stroke={isSolved ? '#10b981' : '#f59e0b'}
                      strokeWidth="1.5"
                      strokeDasharray={isSolved ? 'none' : '3 2'}
                      vectorEffect="non-scaling-stroke"
                    />
                  )}

                  {/* Visible Marker Dot */}
                  <circle
                    cx={cx}
                    cy={cy}
                    r={dotRadius}
                    fill={dotColor}
                    stroke={strokeColor}
                    strokeWidth={strokeWidth}
                    vectorEffect="non-scaling-stroke"
                    style={{ transition: 'all 0.2s ease' }}
                  />

                  {/* Revealed Label when solved or when Show Me clicked */}
                  {(isSolved || (showSolution && isTarget)) && (
                    <text
                      x={cx}
                      y={cy - 12}
                      textAnchor="middle"
                      fontSize="12"
                      fontWeight="800"
                      fill="#0f172a"
                      stroke="#ffffff"
                      strokeWidth="3.5"
                      paintOrder="stroke"
                      style={{ userSelect: 'none', pointerEvents: 'none' }}
                    >
                      {feat.properties?.name}
                    </text>
                  )}
                </g>
              );
            })}

          {/* Focal Ring Around Target (for polygon regions in "Name the place" or upon solution reveal) */}
          {kind !== 'india-points' &&
            (questionMode === 'name-the-place' || showSolution || (feedback && feedback.ok)) &&
            centroid && (
              <>
                {/* Pulsing Outer Focal Ring */}
                <circle
                  cx={centroid[0]}
                  cy={centroid[1]}
                  r="14"
                  fill="none"
                  stroke={
                    showSolution || (feedback && feedback.ok)
                      ? '#10b981'
                      : feedback && !feedback.ok
                      ? '#ef4444'
                      : '#dc2626'
                  }
                  strokeWidth="2.5"
                  strokeDasharray="4 3"
                  vectorEffect="non-scaling-stroke"
                />
                {/* Center Target Dot */}
                <circle
                  cx={centroid[0]}
                  cy={centroid[1]}
                  r="4"
                  fill={
                    showSolution || (feedback && feedback.ok)
                      ? '#10b981'
                      : feedback && !feedback.ok
                      ? '#ef4444'
                      : '#dc2626'
                  }
                  stroke="#ffffff"
                  strokeWidth="1.5"
                  vectorEffect="non-scaling-stroke"
                />
              </>
            )}

          {/* Revealed Place Name Label for polygon targets */}
          {kind !== 'india-points' &&
            (showSolution || (feedback && feedback.ok)) &&
            centroid &&
            targetFeature && (
              <text
                x={centroid[0]}
                y={centroid[1] - 18}
                textAnchor="middle"
                fontSize="14"
                fontWeight="800"
                fill="#0f172a"
                stroke="#ffffff"
                strokeWidth="4"
                paintOrder="stroke"
                style={{ pointerEvents: 'none', userSelect: 'none' }}
              >
                {targetFeature.properties.name}
              </text>
            )}
        </g>
      </svg>

      {/* Floating In-Map Zoom Controls */}
      <div
        style={{
          position: 'absolute',
          top: '12px',
          right: '12px',
          zIndex: 10,
          display: 'flex',
          flexDirection: 'column',
          gap: '4px',
          background: 'rgba(255, 255, 255, 0.95)',
          backdropFilter: 'blur(4px)',
          borderRadius: '8px',
          padding: '4px',
          boxShadow: '0 2px 10px rgba(0,0,0,0.18)',
          border: '1px solid var(--border)'
        }}
      >
        <button
          type="button"
          onClick={handleZoomIn}
          aria-label="Zoom in map"
          style={{
            width: '36px',
            height: '36px',
            background: 'transparent',
            border: 'none',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#1f2937',
            cursor: 'pointer',
            borderRadius: '6px'
          }}
          title="Zoom in (+)"
        >
          <Plus size={20} />
        </button>

        <button
          type="button"
          onClick={handleZoomOut}
          aria-label="Zoom out map"
          style={{
            width: '36px',
            height: '36px',
            background: 'transparent',
            border: 'none',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#1f2937',
            cursor: 'pointer',
            borderRadius: '6px'
          }}
          title="Zoom out (−)"
        >
          <Minus size={20} />
        </button>

        <button
          type="button"
          onClick={handleResetZoom}
          aria-label="Reset map zoom"
          style={{
            width: '36px',
            height: '36px',
            background: 'transparent',
            border: 'none',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#1f2937',
            cursor: 'pointer',
            borderRadius: '6px'
          }}
          title="Reset View"
        >
          <RotateCcw size={17} />
        </button>
      </div>
    </div>
  );
};

export default SvgInteractiveMap;
