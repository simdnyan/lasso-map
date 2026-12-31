import type { FeatureCollection, Point } from 'geojson';
import type maplibregl from 'maplibre-gl';
import type { Landmark, LandmarkCategory } from '../data/landmarks';

const CATEGORY_DOT_COLOR: Record<LandmarkCategory, string> = {
  station: '#2563eb',
  spot: '#e11d48',
  crossing: '#d97706',
  area: '#059669',
};

/**
 * ランドマーク名から吹き出し型ラベル画像をオフスクリーン Canvas で生成する
 * MapLibre の glyphs（外部フォントPBF）に依存せず、どのベースマップでも
 * 日本語を綺麗に描画でき、かつ WebGL Canvas 内のためシェア画像にも焼き込まれる
 */
function renderLandmarkBadgeImage(
  landmark: Landmark,
): { width: number; height: number; data: Uint8ClampedArray } {
  const scale = 2; // 高解像度（Retina 2x）
  const fontSize = 11.5;
  const padLeft = 18;
  const padRight = 9;
  const pillH = 22;
  const pointerH = 5;
  const margin = 3;

  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d');
  if (!mctx) {
    return { width: 1, height: 1, data: new Uint8ClampedArray(4) };
  }

  const fontSpec = `700 ${fontSize}px system-ui, -apple-system, BlinkMacSystemFont, "Hiragino Sans", "Noto Sans JP", sans-serif`;
  mctx.font = fontSpec;
  const textW = Math.ceil(mctx.measureText(landmark.name).width);

  const pillW = padLeft + textW + padRight;
  const logicalW = pillW + margin * 2;
  const logicalH = pillH + pointerH + margin * 2;

  const canvas = document.createElement('canvas');
  canvas.width = logicalW * scale;
  canvas.height = logicalH * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { width: 1, height: 1, data: new Uint8ClampedArray(4) };
  }

  ctx.scale(scale, scale);

  const x = margin;
  const y = margin;
  const r = pillH / 2;
  const centerX = x + pillW / 2;

  // わずかなドロップシャドウ
  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.28)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 1.5;

  // 吹き出し（角丸ピル＋下向き三角ポインタ）
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + pillW - r, y);
  ctx.arcTo(x + pillW, y, x + pillW, y + r, r);
  ctx.arcTo(x + pillW, y + pillH, x + pillW - r, y + pillH, r);
  ctx.lineTo(centerX + 4, y + pillH);
  ctx.lineTo(centerX, y + pillH + pointerH);
  ctx.lineTo(centerX - 4, y + pillH);
  ctx.lineTo(x + r, y + pillH);
  ctx.arcTo(x, y + pillH, x, y + r, r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.fill();
  ctx.restore();

  // 枠線
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.22)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // カテゴリ別カラードット
  ctx.beginPath();
  ctx.arc(x + 10, y + pillH / 2, 3.6, 0, Math.PI * 2);
  ctx.fillStyle = CATEGORY_DOT_COLOR[landmark.category];
  ctx.fill();

  // テキスト描画
  ctx.font = fontSpec;
  ctx.fillStyle = '#0f172a';
  ctx.textBaseline = 'middle';
  ctx.fillText(landmark.name, x + padLeft, y + pillH / 2 + 0.5);

  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return {
    width: imgData.width,
    height: imgData.height,
    data: imgData.data,
  };
}

export function getLandmarkIconId(landmarkId: string): string {
  return `landmark-badge-${landmarkId}`;
}

/**
 * ランドマーク配列の各アイコン画像を MapLibre インスタンスに登録する
 */
export function ensureLandmarkImages(
  map: maplibregl.Map,
  landmarks: Landmark[],
): void {
  for (const lm of landmarks) {
    const iconId = getLandmarkIconId(lm.id);
    if (!map.hasImage(iconId)) {
      const rendered = renderLandmarkBadgeImage(lm);
      map.addImage(iconId, rendered, { pixelRatio: 2 });
    }
  }
}

/**
 * ランドマーク配列を GeoJSON FeatureCollection に変換する
 */
export function landmarksToFeatureCollection(
  landmarks: Landmark[],
): FeatureCollection<Point, { id: string; name: string; iconId: string }> {
  return {
    type: 'FeatureCollection',
    features: landmarks.map((lm) => ({
      type: 'Feature',
      properties: {
        id: lm.id,
        name: lm.name,
        iconId: getLandmarkIconId(lm.id),
      },
      geometry: {
        type: 'Point',
        coordinates: lm.coordinates,
      },
    })),
  };
}
