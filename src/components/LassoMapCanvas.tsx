import type { Feature, FeatureCollection, LineString, Polygon, Position } from 'geojson';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import {
  buildNormalizedPolygon,
  h3CellsToHeatmapPoints,
  h3CellsToHexFeatureCollection,
} from '../lib/geo';
import type { HeatmapDisplayMode, Topic, TopicCell } from '../types/lasso';

export type MapInteractionMode = 'draw' | 'pan';

export interface LassoMapCanvasHandle {
  getCanvas: () => HTMLCanvasElement | null;
  getViewState: () => { center: [number, number]; zoom: number } | null;
  resetViewToTopic: () => void;
}

interface LassoMapCanvasProps {
  topic: Topic;
  interactionMode: MapInteractionMode;
  heatmapMode: HeatmapDisplayMode;
  showHeatmap: boolean;
  cells: TopicCell[];
  userPolygon: Polygon | null;
  onPolygonDrawn: (polygon: Polygon) => void;
}

interface HoverCellInfo {
  x: number;
  y: number;
  count: number;
  percent: number;
}

const EMPTY_FC: FeatureCollection = {
  type: 'FeatureCollection',
  features: [],
};

/**
 * 国土地理院 淡色地図をベースにした MapLibre スタイル
 * APIキー不要かつ CORS 対応のため、Canvas からのシェア画像書き出しが可能
 */
const GSI_PALE_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  sources: {
    'gsi-pale': {
      type: 'raster',
      tiles: ['https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png'],
      tileSize: 256,
      maxzoom: 18,
      attribution: '出典：国土地理院（地理院タイル）',
    },
  },
  layers: [
    {
      id: 'gsi-pale-layer',
      type: 'raster',
      source: 'gsi-pale',
    },
  ],
};

export const LassoMapCanvas = forwardRef<LassoMapCanvasHandle, LassoMapCanvasProps>(
  function LassoMapCanvas(
    {
      topic,
      interactionMode,
      heatmapMode,
      showHeatmap,
      cells,
      userPolygon,
      onPolygonDrawn,
    },
    ref,
  ) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const mapRef = useRef<maplibregl.Map | null>(null);
    const isMapReadyRef = useRef(false);

    // 最新のコールバックやモードをイベントハンドラ内から参照するための Ref
    const interactionModeRef = useRef(interactionMode);
    interactionModeRef.current = interactionMode;
    const onPolygonDrawnRef = useRef(onPolygonDrawn);
    onPolygonDrawnRef.current = onPolygonDrawn;

    // 投げ縄描画中の状態
    const isDrawingRef = useRef(false);
    const activePointerIdRef = useRef<number | null>(null);
    const rawCoordsRef = useRef<Position[]>([]);
    const lastScreenPtRef = useRef<{ x: number; y: number } | null>(null);

    const [hoverInfo, setHoverInfo] = useState<HoverCellInfo | null>(null);

    useImperativeHandle(ref, () => ({
      getCanvas: () => mapRef.current?.getCanvas() ?? null,
      getViewState: () => {
        const map = mapRef.current;
        if (!map) return null;
        const c = map.getCenter();
        return {
          center: [c.lng, c.lat],
          zoom: map.getZoom(),
        };
      },
      resetViewToTopic: () => {
        mapRef.current?.flyTo({
          center: topic.center,
          zoom: topic.zoom,
          duration: 500,
        });
      },
    }));

    // 1. 地図の初期化とレイヤー構成
    useEffect(() => {
      if (!containerRef.current) return;

      const map = new maplibregl.Map({
        container: containerRef.current,
        style: GSI_PALE_STYLE,
        center: topic.center,
        zoom: topic.zoom,
        minZoom: 4,
        maxZoom: 18,
        // SNSシェア用画像キャプチャのために必須
        canvasContextAttributes: { preserveDrawingBuffer: true },
        attributionControl: false,
      });

      map.addControl(
        new maplibregl.AttributionControl({ compact: true }),
        'bottom-left',
      );
      map.addControl(
        new maplibregl.NavigationControl({ showCompass: false }),
        'top-right',
      );

      map.on('load', () => {
        // ヒートマップ（六角形メッシュ）ソース＆レイヤー
        map.addSource('heatmap-hex', { type: 'geojson', data: EMPTY_FC });
        map.addLayer({
          id: 'heatmap-hex-fill',
          type: 'fill',
          source: 'heatmap-hex',
          paint: {
            'fill-color': [
              'interpolate',
              ['linear'],
              ['get', 'ratio'],
              0.0,
              '#38bdf8',
              0.25,
              '#4ade80',
              0.5,
              '#facc15',
              0.75,
              '#f97316',
              1.0,
              '#ef4444',
            ],
            'fill-opacity': [
              'interpolate',
              ['linear'],
              ['get', 'ratio'],
              0.0,
              0.18,
              0.3,
              0.38,
              0.7,
              0.58,
              1.0,
              0.72,
            ],
          },
        });
        map.addLayer({
          id: 'heatmap-hex-outline',
          type: 'line',
          source: 'heatmap-hex',
          paint: {
            'line-color': '#ffffff',
            'line-width': 0.6,
            'line-opacity': 0.35,
          },
        });

        // ヒートマップ（なめらかグラデーション）ソース＆レイヤー
        map.addSource('heatmap-points', { type: 'geojson', data: EMPTY_FC });
        map.addLayer({
          id: 'heatmap-smooth',
          type: 'heatmap',
          source: 'heatmap-points',
          layout: { visibility: 'none' },
          paint: {
            'heatmap-weight': ['interpolate', ['linear'], ['get', 'weight'], 0, 0.1, 1, 1],
            'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 5, 0.9, 14, 1.8],
            'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 5, 22, 10, 28, 15, 36],
            'heatmap-opacity': 0.78,
            'heatmap-color': [
              'interpolate',
              ['linear'],
              ['heatmap-density'],
              0,
              'rgba(56, 189, 248, 0)',
              0.2,
              'rgba(56, 189, 248, 0.55)',
              0.45,
              'rgba(74, 222, 128, 0.75)',
              0.65,
              'rgba(250, 204, 21, 0.85)',
              0.85,
              'rgba(249, 115, 22, 0.92)',
              1,
              'rgba(239, 68, 68, 0.96)',
            ],
          },
        });

        // ユーザーの投げ縄（確定・プレビュー）
        map.addSource('user-lasso', { type: 'geojson', data: EMPTY_FC });
        map.addLayer({
          id: 'user-lasso-fill',
          type: 'fill',
          source: 'user-lasso',
          paint: {
            'fill-color': '#4f46e5',
            'fill-opacity': 0.16,
          },
        });
        map.addLayer({
          id: 'user-lasso-line',
          type: 'line',
          source: 'user-lasso',
          paint: {
            'line-color': '#312e81',
            'line-width': 3.5,
          },
        });
        map.addLayer({
          id: 'user-lasso-line-inner',
          type: 'line',
          source: 'user-lasso',
          paint: {
            'line-color': '#6366f1',
            'line-width': 2,
            'line-dasharray': [2, 1.5],
          },
        });

        // 描画中のライブ軌跡
        map.addSource('drawing-stroke', { type: 'geojson', data: EMPTY_FC });
        map.addLayer({
          id: 'drawing-stroke-fill',
          type: 'fill',
          source: 'drawing-stroke',
          paint: {
            'fill-color': '#6366f1',
            'fill-opacity': 0.2,
          },
        });
        map.addLayer({
          id: 'drawing-stroke-line',
          type: 'line',
          source: 'drawing-stroke',
          layout: {
            'line-cap': 'round',
            'line-join': 'round',
          },
          paint: {
            'line-color': '#4f46e5',
            'line-width': 3.5,
          },
        });

        // 六角形セルへのホバーで回答率を表示
        map.on('mousemove', 'heatmap-hex-fill', (e) => {
          if (interactionModeRef.current === 'draw') {
            setHoverInfo(null);
            return;
          }
          const feat = e.features?.[0];
          if (!feat?.properties) return;
          setHoverInfo({
            x: e.point.x,
            y: e.point.y,
            count: Number(feat.properties.count ?? 0),
            percent: Number(feat.properties.percent ?? 0),
          });
        });

        map.on('mouseleave', 'heatmap-hex-fill', () => {
          setHoverInfo(null);
        });

        isMapReadyRef.current = true;
      });

      mapRef.current = map;

      return () => {
        isMapReadyRef.current = false;
        map.remove();
        mapRef.current = null;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // 2. お題切り替え時に地図の中心・ズームを移動
    useEffect(() => {
      const map = mapRef.current;
      if (!map) return;
      map.flyTo({
        center: topic.center,
        zoom: topic.zoom,
        duration: 600,
      });
    }, [topic.id, topic.center, topic.zoom]);

    // 3. 操作モード切り替え（囲むモード中は地図パンをロック）
    useEffect(() => {
      const map = mapRef.current;
      if (!map) return;

      if (interactionMode === 'draw') {
        map.dragPan.disable();
        map.doubleClickZoom.disable();
        setHoverInfo(null);
      } else {
        map.dragPan.enable();
        map.doubleClickZoom.enable();
      }
    }, [interactionMode]);

    // 4. ヒートマップデータと表示モードの同期
    useEffect(() => {
      const map = mapRef.current;
      if (!map) return;

      const applyHeatmap = () => {
        const hexSource = map.getSource('heatmap-hex') as
          | maplibregl.GeoJSONSource
          | undefined;
        const ptSource = map.getSource('heatmap-points') as
          | maplibregl.GeoJSONSource
          | undefined;
        if (!hexSource || !ptSource) return;

        if (!showHeatmap || cells.length === 0) {
          hexSource.setData(EMPTY_FC);
          ptSource.setData(EMPTY_FC);
          return;
        }

        hexSource.setData(
          h3CellsToHexFeatureCollection(cells, topic.submissionCount),
        );
        ptSource.setData(h3CellsToHeatmapPoints(cells, topic.submissionCount));

        const showHex = heatmapMode === 'hex' ? 'visible' : 'none';
        const showSmooth = heatmapMode === 'smooth' ? 'visible' : 'none';

        if (map.getLayer('heatmap-hex-fill')) {
          map.setLayoutProperty('heatmap-hex-fill', 'visibility', showHex);
          map.setLayoutProperty('heatmap-hex-outline', 'visibility', showHex);
        }
        if (map.getLayer('heatmap-smooth')) {
          map.setLayoutProperty('heatmap-smooth', 'visibility', showSmooth);
        }
      };

      if (isMapReadyRef.current) {
        applyHeatmap();
      } else {
        map.once('load', applyHeatmap);
      }
    }, [cells, showHeatmap, heatmapMode, topic.submissionCount]);

    // 5. ユーザーの確定・プレビュー投げ縄ポリゴンの同期
    useEffect(() => {
      const map = mapRef.current;
      if (!map) return;

      const applyUserPolygon = () => {
        const src = map.getSource('user-lasso') as
          | maplibregl.GeoJSONSource
          | undefined;
        if (!src) return;

        if (!userPolygon) {
          src.setData(EMPTY_FC);
          return;
        }

        const feat: Feature<Polygon> = {
          type: 'Feature',
          properties: {},
          geometry: userPolygon,
        };
        src.setData({ type: 'FeatureCollection', features: [feat] });
      };

      if (isMapReadyRef.current) {
        applyUserPolygon();
      } else {
        map.once('load', applyUserPolygon);
      }
    }, [userPolygon]);

    // 6. 投げ縄フリーハンド描画（マウス＆タッチ両対応）
    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      const updateLiveStroke = (coords: Position[]) => {
        const map = mapRef.current;
        const src = map?.getSource('drawing-stroke') as
          | maplibregl.GeoJSONSource
          | undefined;
        if (!src) return;

        if (coords.length < 2) {
          src.setData(EMPTY_FC);
          return;
        }

        const features: Feature<LineString | Polygon>[] = [
          {
            type: 'Feature',
            properties: {},
            geometry: { type: 'LineString', coordinates: coords },
          },
        ];

        if (coords.length >= 3) {
          features.push({
            type: 'Feature',
            properties: {},
            geometry: {
              type: 'Polygon',
              coordinates: [[...coords, coords[0]]],
            },
          });
        }

        src.setData({ type: 'FeatureCollection', features });
      };

      const clearLiveStroke = () => {
        const map = mapRef.current;
        const src = map?.getSource('drawing-stroke') as
          | maplibregl.GeoJSONSource
          | undefined;
        src?.setData(EMPTY_FC);
      };

      const getLocalPoint = (e: PointerEvent) => {
        const rect = container.getBoundingClientRect();
        return { x: e.clientX - rect.left, y: e.clientY - rect.top };
      };

      const handlePointerDown = (e: PointerEvent) => {
        if (interactionModeRef.current !== 'draw') return;
        // 右クリックやマルチタッチ（ピンチズーム等）は無視
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        if (!e.isPrimary) return;

        const map = mapRef.current;
        if (!map) return;

        e.preventDefault();
        container.setPointerCapture(e.pointerId);
        activePointerIdRef.current = e.pointerId;
        isDrawingRef.current = true;

        const pt = getLocalPoint(e);
        lastScreenPtRef.current = pt;
        const lngLat = map.unproject([pt.x, pt.y]);
        rawCoordsRef.current = [[lngLat.lng, lngLat.lat]];
        updateLiveStroke(rawCoordsRef.current);
      };

      const handlePointerMove = (e: PointerEvent) => {
        if (!isDrawingRef.current || activePointerIdRef.current !== e.pointerId) {
          return;
        }
        const map = mapRef.current;
        if (!map) return;

        const pt = getLocalPoint(e);
        const prev = lastScreenPtRef.current;
        // 4px 未満の微小な揺れは間引いて描画を軽く保つ
        if (prev && Math.hypot(pt.x - prev.x, pt.y - prev.y) < 4) {
          return;
        }

        lastScreenPtRef.current = pt;
        const lngLat = map.unproject([pt.x, pt.y]);
        rawCoordsRef.current.push([lngLat.lng, lngLat.lat]);
        updateLiveStroke(rawCoordsRef.current);
      };

      const finishDrawing = (e: PointerEvent) => {
        if (!isDrawingRef.current || activePointerIdRef.current !== e.pointerId) {
          return;
        }

        isDrawingRef.current = false;
        activePointerIdRef.current = null;
        lastScreenPtRef.current = null;
        if (container.hasPointerCapture(e.pointerId)) {
          container.releasePointerCapture(e.pointerId);
        }

        const coords = rawCoordsRef.current;
        rawCoordsRef.current = [];
        clearLiveStroke();

        const map = mapRef.current;
        if (!map || coords.length < 5) return;

        const poly = buildNormalizedPolygon(coords, map.getZoom());
        if (poly) {
          onPolygonDrawnRef.current(poly);
        }
      };

      container.addEventListener('pointerdown', handlePointerDown);
      container.addEventListener('pointermove', handlePointerMove);
      container.addEventListener('pointerup', finishDrawing);
      container.addEventListener('pointercancel', finishDrawing);

      return () => {
        container.removeEventListener('pointerdown', handlePointerDown);
        container.removeEventListener('pointermove', handlePointerMove);
        container.removeEventListener('pointerup', finishDrawing);
        container.removeEventListener('pointercancel', finishDrawing);
      };
    }, []);

    return (
      <div className="map-wrapper">
        <div
          ref={containerRef}
          className={`map-container ${
            interactionMode === 'draw' ? 'mode-draw' : 'mode-pan'
          }`}
        />

        {hoverInfo && showHeatmap && heatmapMode === 'hex' && (
          <div
            className="hex-tooltip"
            style={{
              left: hoverInfo.x + 14,
              top: hoverInfo.y - 14,
            }}
          >
            <span className="hex-tooltip-percent">{hoverInfo.percent}%</span>
            <span className="hex-tooltip-count">
              の人がここを囲みました（{hoverInfo.count}人）
            </span>
          </div>
        )}
      </div>
    );
  },
);
