import { getBaseMapOption } from './basemaps';
import type { BaseMapId, Topic } from '../types/lasso';

interface ShareImageOptions {
  mapCanvas: HTMLCanvasElement;
  topic: Topic;
  baseMapId: BaseMapId;
}

/**
 * お題タイトル（例：あなたが思う「横浜駅西口」の範囲）を
 * シェア用タイトル（例：わたしの「横浜駅西口」）へ変換する
 */
export function formatShareTitle(topicTitle: string): string {
  const match = topicTitle.match(/「([^」]+)」/);
  if (match) {
    return `わたしの「${match[1]}」`;
  }
  return topicTitle;
}

/**
 * 角丸矩形パスを描画するヘルパー
 */
function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * MapLibre の Canvas とお題タイトルを合成し、SNSシェア用の高解像度PNG DataURLを生成する
 */
export function generateShareImageDataUrl(options: ShareImageOptions): string {
  const { mapCanvas, topic, baseMapId } = options;

  const width = 1080;
  const height = 1080;
  const headerH = 92;
  const mapH = height - headerH;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('画像生成用 Canvas コンテキストの初期化に失敗しました。');
  }

  // 全体背景
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, width, height);

  // 1. ヘッダー描画（タイトル＋ブランドロゴ）
  const headerGrad = ctx.createLinearGradient(0, 0, width, headerH);
  headerGrad.addColorStop(0, '#0f172a');
  headerGrad.addColorStop(1, '#1e293b');
  ctx.fillStyle = headerGrad;
  ctx.fillRect(0, 0, width, headerH);

  // シェアタイトル：わたしの「$area」
  const shareTitle = formatShareTitle(topic.title);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 34px system-ui, -apple-system, BlinkMacSystemFont, "Hiragino Sans", "Noto Sans JP", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(shareTitle, 36, headerH / 2, width - 220);

  // 右上にブランドピル
  const badgeW = 136;
  const badgeH = 34;
  drawRoundedRect(ctx, width - badgeW - 32, (headerH - badgeH) / 2, badgeW, badgeH, 17);
  ctx.fillStyle = '#ea580c';
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 17px system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Lassomap', width - badgeW / 2 - 32, headerH / 2 + 1);
  ctx.textAlign = 'left';

  // 2. 地図Canvasを中央トリミング（cover相当）で大きく描画
  const srcW = mapCanvas.width;
  const srcH = mapCanvas.height;
  const srcAspect = srcW / Math.max(1, srcH);
  const dstAspect = width / mapH;

  let sx = 0;
  let sy = 0;
  let sw = srcW;
  let sh = srcH;

  if (srcAspect > dstAspect) {
    sw = srcH * dstAspect;
    sx = (srcW - sw) / 2;
  } else {
    sh = srcW / dstAspect;
    sy = (srcH - sh) / 2;
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, headerH, width, mapH);
  ctx.clip();
  ctx.drawImage(mapCanvas, sx, sy, sw, sh, 0, headerH, width, mapH);
  ctx.restore();

  // 出典表記（左下・ベースマップに応じて動的切替）
  const creditText = getBaseMapOption(baseMapId).creditLabel;
  ctx.font = '500 12px system-ui, -apple-system, sans-serif';
  const creditW = Math.ceil(ctx.measureText(creditText).width) + 18;
  drawRoundedRect(ctx, 18, height - 34, creditW, 24, 6);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.fill();
  ctx.fillStyle = '#334155';
  ctx.fillText(creditText, 27, height - 22);

  return canvas.toDataURL('image/png');
}

/**
 * DataURL を PNG ファイルとしてダウンロードする
 */
export function downloadDataUrl(dataUrl: string, filename: string): void {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * X（Twitter）投稿画面の URL を生成する
 */
export function buildXShareUrl(topic: Topic): string {
  const params = new URLSearchParams({ text: formatShareTitle(topic.title) });
  return `https://x.com/intent/tweet?${params.toString()}`;
}
