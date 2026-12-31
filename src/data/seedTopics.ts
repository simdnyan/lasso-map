import type { Polygon, Position } from 'geojson';
import { calcAreaKm2, polygonToH3Cells } from '../lib/geo';
import type { Submission, Topic, TopicCell } from '../types/lasso';

/**
 * 再現性のある擬似乱数生成器（Mulberry32）
 * 初回起動時にリアルなばらつきを持つデモ用ヒートマップを作るために使用
 */
function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 人間の手描きに近い「少し揺らいだ楕円ポリゴン」を生成する
 */
function generateOrganicPolygon(params: {
  centerLng: number;
  centerLat: number;
  radiusLng: number;
  radiusLat: number;
  rand: () => number;
}): Polygon {
  const { centerLng, centerLat, radiusLng, radiusLat, rand } = params;
  const segments = 24;
  const coords: Position[] = [];

  // 中心のわずかなズレとスケールばらつき
  const shiftLng = (rand() - 0.5) * radiusLng * 0.65;
  const shiftLat = (rand() - 0.5) * radiusLat * 0.65;
  const scaleLng = 0.65 + rand() * 0.75;
  const scaleLat = 0.65 + rand() * 0.75;
  const phase1 = rand() * Math.PI * 2;
  const phase2 = rand() * Math.PI * 2;

  for (let i = 0; i < segments; i += 1) {
    const theta = (i / segments) * Math.PI * 2;
    const wobble =
      1 + 0.14 * Math.sin(theta * 2 + phase1) + 0.08 * Math.cos(theta * 3 + phase2);
    const lng = centerLng + shiftLng + Math.cos(theta) * radiusLng * scaleLng * wobble;
    const lat = centerLat + shiftLat + Math.sin(theta) * radiusLat * scaleLat * wobble;
    coords.push([lng, lat]);
  }
  coords.push(coords[0]);

  return {
    type: 'Polygon',
    coordinates: [coords],
  };
}

interface SeedTopicBlueprint {
  topic: Omit<Topic, 'submissionCount'>;
  sampleCount: number;
  baseRadiusLng: number;
  baseRadiusLat: number;
  seed: number;
}

const BLUEPRINTS: SeedTopicBlueprint[] = [
  {
    topic: {
      id: 'yokohama-west',
      title: 'あなたが思う「横浜駅西口」の範囲',
      description:
        '駅ビル・高島屋まわりだけ？岡野交差点や鶴屋町、ハマボールまで？あなたの感覚でぐるっと囲ってみよう。',
      center: [139.6192, 35.466],
      zoom: 15.2,
      h3Resolution: 11,
      maxCells: 1500,
      createdAt: '2026-12-01T00:00:00.000Z',
    },
    sampleCount: 30,
    baseRadiusLng: 0.004,
    baseRadiusLat: 0.0032,
    seed: 101,
  },
  {
    topic: {
      id: 'minatomirai',
      title: 'あなたが思う「みなとみらい」の範囲',
      description:
        'ランドマークやクイーンズ周辺？赤レンガ倉庫や桜木町・新高島まで含む？「みなとみらい」の境界線を囲おう。',
      center: [139.6335, 35.4565],
      zoom: 14.4,
      h3Resolution: 10,
      maxCells: 1200,
      createdAt: '2026-12-02T00:00:00.000Z',
    },
    sampleCount: 32,
    baseRadiusLng: 0.0072,
    baseRadiusLat: 0.0058,
    seed: 202,
  },
];

export interface SeedDataset {
  topics: Topic[];
  submissions: Submission[];
  cells: TopicCell[];
}

/**
 * 初期デモ用のシードデータセットを生成する
 */
export function buildSeedDataset(): SeedDataset {
  const topics: Topic[] = [];
  const submissions: Submission[] = [];
  const cellCountMap = new Map<string, TopicCell>();

  for (const bp of BLUEPRINTS) {
    const rand = createSeededRandom(bp.seed);
    let validCount = 0;

    for (let i = 0; i < bp.sampleCount; i += 1) {
      const poly = generateOrganicPolygon({
        centerLng: bp.topic.center[0],
        centerLat: bp.topic.center[1],
        radiusLng: bp.baseRadiusLng,
        radiusLat: bp.baseRadiusLat,
        rand,
      });

      try {
        const cells = polygonToH3Cells(poly, bp.topic.h3Resolution, bp.topic.maxCells);
        const areaKm2 = calcAreaKm2(poly);
        submissions.push({
          id: `seed-${bp.topic.id}-${i}`,
          topicId: bp.topic.id,
          polygon: poly,
          cells,
          areaKm2,
          createdAt: bp.topic.createdAt,
        });

        for (const h3Index of cells) {
          const key = `${bp.topic.id}:${h3Index}`;
          const existing = cellCountMap.get(key);
          if (existing) {
            existing.count += 1;
          } else {
            cellCountMap.set(key, {
              topicId: bp.topic.id,
              h3Index,
              count: 1,
            });
          }
        }
        validCount += 1;
      } catch {
        // 上限超過のランダムサンプルはスキップ
      }
    }

    topics.push({
      ...bp.topic,
      submissionCount: validCount,
    });
  }

  return {
    topics,
    submissions,
    cells: Array.from(cellCountMap.values()),
  };
}
