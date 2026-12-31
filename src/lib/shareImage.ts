import { formatAreaKm2 } from './geo';
import type { ComparisonStats, Topic } from '../types/lasso';

interface ShareImageOptions {
  mapCanvas: HTMLCanvasElement;
  topic: Topic;
  stats: ComparisonStats;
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
 * MapLibre の Canvas と統計情報を合成し、SNSシェア用の高解像度PNG DataURLを生成する
 */
export function generateShareImageDataUrl(options: ShareImageOptions): string {
  const { mapCanvas, topic, stats } = options;

  const width = 1200;
  const height = 800;
  const headerH = 112;
  const footerH = 136;
  const mapH = height - headerH - footerH;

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

  // 1. ヘッダー描画
  const headerGrad = ctx.createLinearGradient(0, 0, width, headerH);
  headerGrad.addColorStop(0, '#0f172a');
  headerGrad.addColorStop(1, '#1e293b');
  ctx.fillStyle = headerGrad;
  ctx.fillRect(0, 0, width, headerH);

  // ブランドピル
  drawRoundedRect(ctx, 36, 24, 152, 34, 17);
  ctx.fillStyle = '#6366f1';
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 18px system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('Lassomap', 64, 41);

  // 回答数バッジ
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 17px system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`累計 ${stats.totalSubmissions.toLocaleString()} 人が回答`, width - 36, 41);
  ctx.textAlign = 'left';

  // お題タイトル
  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 30px system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(topic.title, 36, 84, width - 72);

  // 2. 地図Canvasを中央トリミング（cover相当）で描画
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

  // 地図上の凡例オーバーレイ（右下）
  const legendW = 260;
  const legendH = 66;
  const legendX = width - legendW - 24;
  const legendY = headerH + mapH - legendH - 20;

  drawRoundedRect(ctx, legendX, legendY, legendW, legendH, 12);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
  ctx.fill();

  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 13px system-ui, -apple-system, sans-serif';
  ctx.fillText('青線：あなたの囲み / 色：みんなの重なり', legendX + 14, legendY + 22);

  const barX = legendX + 14;
  const barY = legendY + 38;
  const barW = legendW - 28;
  const barH = 12;
  const barGrad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
  barGrad.addColorStop(0, '#38bdf8');
  barGrad.addColorStop(0.35, '#facc15');
  barGrad.addColorStop(0.7, '#f97316');
  barGrad.addColorStop(1, '#ef4444');
  drawRoundedRect(ctx, barX, barY, barW, barH, 6);
  ctx.fillStyle = barGrad;
  ctx.fill();

  // 出典表記（左下）
  drawRoundedRect(ctx, 18, headerH + mapH - 34, 168, 24, 6);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.fill();
  ctx.fillStyle = '#334155';
  ctx.font = '500 12px system-ui, -apple-system, sans-serif';
  ctx.fillText('地理院タイル（国土地理院）', 26, headerH + mapH - 22);

  // 3. フッター統計エリア
  const footerY = headerH + mapH;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, footerY, width, footerH);

  // 区切り線
  ctx.fillStyle = '#334155';
  ctx.fillRect(0, footerY, width, 2);

  // 統計カード3枚
  const cards = [
    {
      label: 'みんなとの一致度',
      value: `${stats.agreementRate}%`,
      sub: stats.verdictLabel,
      accent: '#818cf8',
    },
    {
      label: 'あなたが囲った広さ',
      value: formatAreaKm2(stats.yourAreaKm2),
      sub: `平均（${formatAreaKm2(stats.averageAreaKm2)}）の ${stats.areaRatio.toFixed(2)}倍`,
      accent: '#38bdf8',
    },
    {
      label: 'ハッシュタグ',
      value: '#Lassomap',
      sub: 'あなたの感覚も囲ってみよう',
      accent: '#fb923c',
    },
  ];

  const cardGap = 20;
  const padX = 36;
  const cardW = (width - padX * 2 - cardGap * 2) / 3;
  const cardH = 96;
  const cardY = footerY + 20;

  cards.forEach((card, idx) => {
    const cx = padX + idx * (cardW + cardGap);
    drawRoundedRect(ctx, cx, cardY, cardW, cardH, 14);
    ctx.fillStyle = '#1e293b';
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 14px system-ui, -apple-system, sans-serif';
    ctx.fillText(card.label, cx + 18, cardY + 24);

    ctx.fillStyle = card.accent;
    ctx.font = '800 28px system-ui, -apple-system, sans-serif';
    ctx.fillText(card.value, cx + 18, cardY + 56, cardW - 36);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '500 13px system-ui, -apple-system, sans-serif';
    ctx.fillText(card.sub, cx + 18, cardY + 81, cardW - 36);
  });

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
export function buildXShareUrl(topic: Topic, stats: ComparisonStats): string {
  const text = [
    `【${topic.title}】を囲ってみた！`,
    `みんなとの一致度：${stats.agreementRate}%（${stats.verdictLabel}）`,
    `囲った広さ：${formatAreaKm2(stats.yourAreaKm2)}（平均の${stats.areaRatio.toFixed(2)}倍）`,
    '#Lassomap',
  ].join('\n');

  const params = new URLSearchParams({ text });
  return `https://x.com/intent/tweet?${params.toString()}`;
}
