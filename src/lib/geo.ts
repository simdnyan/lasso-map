import area from '@turf/area';
import { featureCollection, point, polygon as turfPolygon } from '@turf/helpers';
import simplify from '@turf/simplify';
import type { Feature, FeatureCollection, Point, Polygon, Position } from 'geojson';
import { cellToBoundary, cellToLatLng, latLngToCell, polygonToCells } from 'h3-js';
import type { ComparisonStats, TopicCell } from '../types/lasso';

/**
 * 投げ縄の座標列から閉じた簡略化 GeoJSON Polygon を生成する
 * DB 保存や通信量を抑えるため simplify で不要な頂点を間引く
 */
export function buildNormalizedPolygon(
  rawCoords: Position[],
  zoom: number,
): Polygon | null {
  if (rawCoords.length < 3) return null;

  // 始点と終点を一致させてリングを閉じる
  const first = rawCoords[0];
  const last = rawCoords[rawCoords.length - 1];
  const closed: Position[] =
    first[0] === last[0] && first[1] === last[1]
      ? [...rawCoords]
      : [...rawCoords, first];

  const rawFeature = turfPolygon([closed]);

  // ズームレベルに応じた許容誤差（度単位）で頂点を間引く
  const tolerance = Math.max(0.00005, 0.4 / Math.pow(2, zoom));
  const simplified = simplify(rawFeature, {
    tolerance,
    highQuality: true,
  });

  const ring = simplified.geometry.coordinates[0];
  if (!ring || ring.length < 4) {
    return rawFeature.geometry;
  }
  return simplified.geometry;
}

/**
 * ポリゴンの面積を km² で返す
 */
export function calcAreaKm2(poly: Polygon): number {
  const m2 = area(turfPolygon(poly.coordinates));
  return m2 / 1_000_000;
}

/**
 * ポリゴンを H3 セルID一覧に変換する
 * 上限セル数を超える場合はエラーを投げる（広すぎる投げ縄のガード）
 */
export function polygonToH3Cells(
  poly: Polygon,
  resolution: number,
  maxCells: number,
): string[] {
  // h3-js v4: 第3引数 isGeoJson=true で [lng, lat] 順の GeoJSON 座標をそのまま扱える
  let cells = polygonToCells(poly.coordinates, resolution, true);

  // 極小ポリゴンでセル中心を跨がなかった場合は重心セルを1つだけ採用する
  if (cells.length === 0) {
    const ring = poly.coordinates[0];
    if (ring && ring.length > 0) {
      let sumLng = 0;
      let sumLat = 0;
      const count = ring.length - 1 || 1;
      for (let i = 0; i < count; i += 1) {
        sumLng += ring[i][0];
        sumLat += ring[i][1];
      }
      const centerCell = latLngToCell(sumLat / count, sumLng / count, resolution);
      cells = [centerCell];
    }
  }

  if (cells.length > maxCells) {
    throw new Error(
      `囲んだ範囲が広すぎます（最大 ${maxCells} セルまで、現在 ${cells.length} セル）。もう少し絞って囲んでみてください。`,
    );
  }

  return cells;
}

/**
 * H3 集計セルを六角形ポリゴン GeoJSON に変換する（くっきりメッシュ表示用）
 */
export function h3CellsToHexFeatureCollection(
  cells: TopicCell[],
  totalSubmissions: number,
): FeatureCollection<Polygon, { h3Index: string; count: number; ratio: number; percent: number }> {
  const denom = Math.max(1, totalSubmissions);
  const features: Feature<
    Polygon,
    { h3Index: string; count: number; ratio: number; percent: number }
  >[] = cells.map((cell) => {
    // isGeoJson=true で [lng, lat] かつ閉じたリングを返す
    const boundary = cellToBoundary(cell.h3Index, true);
    const ratio = Math.min(1, cell.count / denom);
    return {
      type: 'Feature',
      properties: {
        h3Index: cell.h3Index,
        count: cell.count,
        ratio,
        percent: Math.round(ratio * 100),
      },
      geometry: {
        type: 'Polygon',
        coordinates: [boundary],
      },
    };
  });

  return featureCollection(features);
}

/**
 * H3 集計セルを中心点 GeoJSON に変換する（なめらかヒートマップ表示用）
 */
export function h3CellsToHeatmapPoints(
  cells: TopicCell[],
  totalSubmissions: number,
): FeatureCollection<Point, { h3Index: string; count: number; weight: number }> {
  const denom = Math.max(1, totalSubmissions);
  const features = cells.map((cell) => {
    const [lat, lng] = cellToLatLng(cell.h3Index);
    return point([lng, lat], {
      h3Index: cell.h3Index,
      count: cell.count,
      weight: Math.min(1, cell.count / denom),
    });
  });

  return featureCollection(features);
}

/**
 * 自分の投げ縄とみんなの集計結果から統計・一致度を算出する
 */
export function calculateComparisonStats(params: {
  userCells: string[];
  allCells: TopicCell[];
  yourAreaKm2: number;
  allAreasKm2: number[];
  totalSubmissions: number;
}): ComparisonStats {
  const { userCells, allCells, yourAreaKm2, allAreasKm2, totalSubmissions } = params;

  const userSet = new Set(userCells);
  const denom = Math.max(1, totalSubmissions);

  // 「多数派エリア（35%以上の人が選んだセル）」との Jaccard 係数 + 重み付き一致度で直感的なスコアを算出
  let weightedIntersection = 0;
  let weightedUnion = 0;

  for (const cell of allCells) {
    const p = cell.count / denom; // そのセルが選ばれる確率 (0..1)
    const inUser = userSet.has(cell.h3Index) ? 1 : 0;
    weightedIntersection += Math.min(p, inUser);
    weightedUnion += Math.max(p, inUser);
  }

  const agreementRate =
    weightedUnion > 0 ? Math.round((weightedIntersection / weightedUnion) * 100) : 100;

  const averageAreaKm2 =
    allAreasKm2.length > 0
      ? allAreasKm2.reduce((acc, v) => acc + v, 0) / allAreasKm2.length
      : yourAreaKm2;

  const areaRatio = averageAreaKm2 > 0 ? yourAreaKm2 / averageAreaKm2 : 1;

  let verdictLabel = 'バランス派';
  if (agreementRate >= 75) {
    verdictLabel = 'ど真ん中の多数派！';
  } else if (agreementRate >= 55) {
    verdictLabel = 'ほどよく共感派';
  } else if (areaRatio > 1.35) {
    verdictLabel = '広めにとらえる大らか派';
  } else if (areaRatio < 0.7) {
    verdictLabel = 'ピンポイント厳選派';
  } else {
    verdictLabel = '独自のエリア感覚派！';
  }

  return {
    agreementRate,
    yourAreaKm2,
    averageAreaKm2,
    areaRatio,
    totalSubmissions,
    selectedCellCount: userCells.length,
    verdictLabel,
  };
}

/**
 * 面積を見やすい文字列にフォーマットする
 */
export function formatAreaKm2(areaKm2: number): string {
  if (areaKm2 < 0.1) {
    return `${Math.round(areaKm2 * 1_000_000).toLocaleString()} m²`;
  }
  if (areaKm2 < 10) {
    return `${areaKm2.toFixed(2)} km²`;
  }
  if (areaKm2 < 1000) {
    return `${areaKm2.toFixed(1)} km²`;
  }
  return `${Math.round(areaKm2).toLocaleString()} km²`;
}
