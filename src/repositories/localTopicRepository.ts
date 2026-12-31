import type { Polygon } from 'geojson';
import { buildSeedDataset } from '../data/seedTopics';
import {
  calcAreaKm2,
  calculateComparisonStats,
  polygonToH3Cells,
} from '../lib/geo';
import type {
  Submission,
  SubmitLassoResult,
  Topic,
  TopicCell,
  TopicRepository,
} from '../types/lasso';

const STORAGE_KEY = 'lasso-map:store:v2';

interface LocalStoreState {
  topics: Topic[];
  submissions: Submission[];
  cells: TopicCell[];
}

/**
 * フロントエンド完結型（localStorage）のリポジトリ実装
 *
 * 【DB 移行時のポイント】
 * Cloudflare Workers (Hono) + D1 または Supabase へ移行する際は、
 * このクラスと同じ `TopicRepository` を実装した `ApiTopicRepository` を作成し、
 * `src/repositories/index.ts` のエクスポートを差し替えるだけで移行できます。
 */
export class LocalTopicRepository implements TopicRepository {
  private loadState(): LocalStoreState {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as LocalStoreState;
        if (Array.isArray(parsed.topics) && Array.isArray(parsed.cells)) {
          return parsed;
        }
      }
    } catch {
      // 破損時はシードから再構築
    }

    const seeded = buildSeedDataset();
    this.saveState(seeded);
    return seeded;
  }

  private saveState(state: LocalStoreState): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ストレージ上限超過時はメモリ上のみ継続
    }
  }

  async listTopics(): Promise<Topic[]> {
    const state = this.loadState();
    return [...state.topics];
  }

  async getTopic(topicId: string): Promise<Topic | null> {
    const state = this.loadState();
    return state.topics.find((t) => t.id === topicId) ?? null;
  }

  async getHeatmapCells(topicId: string): Promise<TopicCell[]> {
    const state = this.loadState();
    return state.cells.filter((c) => c.topicId === topicId);
  }

  async submitLasso(topicId: string, polygon: Polygon): Promise<SubmitLassoResult> {
    const state = this.loadState();
    const topic = state.topics.find((t) => t.id === topicId);
    if (!topic) {
      throw new Error('指定されたお題が見つかりませんでした。');
    }

    // ポリゴンを H3 セル一覧へ変換（最大セル数のバリデーション込み）
    const userCells = polygonToH3Cells(polygon, topic.h3Resolution, topic.maxCells);
    const yourAreaKm2 = calcAreaKm2(polygon);

    const submission: Submission = {
      id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      topicId,
      polygon,
      cells: userCells,
      areaKm2: yourAreaKm2,
      createdAt: new Date().toISOString(),
    };

    // 生データを追加
    state.submissions.push(submission);
    topic.submissionCount += 1;

    // 集計セル（topic_cells）をインクリメント
    const topicCellMap = new Map<string, TopicCell>();
    for (const c of state.cells) {
      if (c.topicId === topicId) {
        topicCellMap.set(c.h3Index, c);
      }
    }

    for (const h3Index of userCells) {
      const existing = topicCellMap.get(h3Index);
      if (existing) {
        existing.count += 1;
      } else {
        const created: TopicCell = { topicId, h3Index, count: 1 };
        state.cells.push(created);
        topicCellMap.set(h3Index, created);
      }
    }

    this.saveState(state);

    const updatedTopicCells = Array.from(topicCellMap.values());
    const topicSubmissionAreas = state.submissions
      .filter((s) => s.topicId === topicId)
      .map((s) => s.areaKm2);

    const stats = calculateComparisonStats({
      userCells,
      allCells: updatedTopicCells,
      yourAreaKm2,
      allAreasKm2: topicSubmissionAreas,
      totalSubmissions: topic.submissionCount,
    });

    return {
      submission,
      topic: { ...topic },
      cells: updatedTopicCells,
      stats,
    };
  }

  async resetAll(): Promise<void> {
    const seeded = buildSeedDataset();
    this.saveState(seeded);
  }
}
