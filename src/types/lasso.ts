import type { Polygon } from 'geojson';

/**
 * お題（テーマ）のデータ構造
 * 将来 DB (Cloudflare D1 / Supabase) へ移行する際の topics テーブルに対応
 */
export interface Topic {
  id: string;
  title: string;
  description: string;
  /** 初期表示の中心座標 [経度, 緯度] */
  center: [number, number];
  /** 初期ズームレベル */
  zoom: number;
  /** このお題で採用する H3 メッシュ解像度 (例: 5=広域, 8=都市, 10=街区) */
  h3Resolution: number;
  /** 1回の投稿で許可する最大 H3 セル数（面積上限・荒らし対策） */
  maxCells: number;
  /** 累計投稿数 */
  submissionCount: number;
  createdAt: string;
}

/**
 * お題ごとの H3 セル集計データ
 * DB の topic_cells テーブルに対応（読み込み時はこれだけ取得するため超高速）
 */
export interface TopicCell {
  topicId: string;
  h3Index: string;
  count: number;
}

/**
 * ユーザー1件ごとの投げ縄投稿（生データ）
 * DB の submissions テーブルに対応
 */
export interface Submission {
  id: string;
  topicId: string;
  polygon: Polygon;
  /** 投稿ポリゴンに含まれる H3 セルID一覧 */
  cells: string[];
  /** 囲った面積（km²） */
  areaKm2: number;
  createdAt: string;
}

/**
 * 自分の投げ縄とみんなの統計との比較結果
 */
export interface ComparisonStats {
  /** みんなの多数派（中央傾向）との一致度（0〜100%） */
  agreementRate: number;
  /** 自分が囲った面積（km²） */
  yourAreaKm2: number;
  /** みんなの平均面積（km²） */
  averageAreaKm2: number;
  /** 平均に対する倍率（例: 1.25 = 平均の1.25倍） */
  areaRatio: number;
  /** このお題の累計回答数 */
  totalSubmissions: number;
  /** 自分が囲った H3 セル数 */
  selectedCellCount: number;
  /** 一致度に応じた一言コメント */
  verdictLabel: string;
}

/**
 * ヒートマップの描画モード
 */
export type HeatmapDisplayMode = 'hex' | 'smooth';

/**
 * ベースマップ（背景地図）の種別
 */
export type BaseMapId = 'gsi-pale' | 'gsi-std' | 'openfreemap' | 'gsi-photo';

/**
 * 投稿処理の戻り値
 */
export interface SubmitLassoResult {
  submission: Submission;
  topic: Topic;
  cells: TopicCell[];
  stats: ComparisonStats;
}

/**
 * データアクセス層の抽象インターフェース
 * フロント完結（LocalStorage）から DB 連携（Cloudflare Workers + D1 / Supabase）へ
 * UI 側を変更せずに差し替えるための境界
 */
export interface TopicRepository {
  listTopics(): Promise<Topic[]>;
  getTopic(topicId: string): Promise<Topic | null>;
  getHeatmapCells(topicId: string): Promise<TopicCell[]>;
  submitLasso(topicId: string, polygon: Polygon): Promise<SubmitLassoResult>;
  resetAll(): Promise<void>;
}
