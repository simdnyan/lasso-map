import { LocalTopicRepository } from './localTopicRepository';
import type { TopicRepository } from '../types/lasso';

/**
 * アプリ全体で利用するリポジトリインスタンス
 *
 * 将来バックエンド（Cloudflare Workers + D1 / Supabase 等）へ移行する際は、
 * ApiTopicRepository を実装してここを差し替えるだけで完了します。
 */
export const topicRepository: TopicRepository = new LocalTopicRepository();
