import type { Polygon } from 'geojson';
import {
  Camera,
  Check,
  Compass,
  Eye,
  Flame,
  Hand,
  Hexagon,
  Lasso,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  LassoMapCanvas,
  type LassoMapCanvasHandle,
  type MapInteractionMode,
} from './components/LassoMapCanvas';
import { ShareModal } from './components/ShareModal';
import { calcAreaKm2, formatAreaKm2 } from './lib/geo';
import { generateShareImageDataUrl } from './lib/shareImage';
import { topicRepository } from './repositories';
import type {
  ComparisonStats,
  HeatmapDisplayMode,
  Topic,
  TopicCell,
} from './types/lasso';
import './App.css';

export function App() {
  const mapHandleRef = useRef<LassoMapCanvasHandle | null>(null);

  const [topics, setTopics] = useState<Topic[]>([]);
  const [selectedTopicId, setSelectedTopicId] = useState<string>('');
  const [cells, setCells] = useState<TopicCell[]>([]);

  // 描画・回答状態
  const [interactionMode, setInteractionMode] =
    useState<MapInteractionMode>('draw');
  const [draftPolygon, setDraftPolygon] = useState<Polygon | null>(null);
  const [submittedPolygon, setSubmittedPolygon] = useState<Polygon | null>(null);
  const [stats, setStats] = useState<ComparisonStats | null>(null);

  // ヒートマップ表示設定（回答前はネタバレ防止で非表示）
  const [showHeatmap, setShowHeatmap] = useState(false);
  const [heatmapMode, setHeatmapMode] = useState<HeatmapDisplayMode>('hex');

  // UI 状態・モーダル
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [shareImageUrl, setShareImageUrl] = useState<string | null>(null);

  const currentTopic = topics.find((t) => t.id === selectedTopicId) ?? topics[0] ?? null;
  const activePolygon = submittedPolygon ?? draftPolygon;

  // 初期ロード：お題一覧取得
  const loadTopics = useCallback(async (preferredId?: string) => {
    const list = await topicRepository.listTopics();
    setTopics(list);
    if (list.length > 0) {
      const targetId =
        preferredId && list.some((t) => t.id === preferredId)
          ? preferredId
          : list[0].id;
      setSelectedTopicId(targetId);
    }
  }, []);

  useEffect(() => {
    void loadTopics();
  }, [loadTopics]);

  // 選択お題変更時に集計セルを取得し、回答状態をリセット
  useEffect(() => {
    if (!selectedTopicId) return;
    let cancelled = false;

    const loadCells = async () => {
      const loadedCells = await topicRepository.getHeatmapCells(selectedTopicId);
      if (!cancelled) {
        setCells(loadedCells);
        setDraftPolygon(null);
        setSubmittedPolygon(null);
        setStats(null);
        setShowHeatmap(false);
        setInteractionMode('draw');
        setErrorMessage(null);
      }
    };

    void loadCells();
    return () => {
      cancelled = true;
    };
  }, [selectedTopicId]);

  const handlePolygonDrawn = useCallback((poly: Polygon) => {
    setErrorMessage(null);
    setSubmittedPolygon(null);
    setStats(null);
    setDraftPolygon(poly);
  }, []);

  const handleSubmitLasso = async () => {
    if (!currentTopic || !draftPolygon) return;
    try {
      setIsSubmitting(true);
      setErrorMessage(null);
      const res = await topicRepository.submitLasso(currentTopic.id, draftPolygon);
      setTopics((prev) =>
        prev.map((t) => (t.id === res.topic.id ? res.topic : t)),
      );
      setCells(res.cells);
      setSubmittedPolygon(draftPolygon);
      setDraftPolygon(null);
      setStats(res.stats);
      setShowHeatmap(true);
      // 結果閲覧時は地図を動かして各セルをホバー確認できるように移動モードへ切替
      setInteractionMode('pan');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : '送信中にエラーが発生しました。',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRetryDraw = () => {
    setDraftPolygon(null);
    setSubmittedPolygon(null);
    setStats(null);
    setShowHeatmap(false);
    setInteractionMode('draw');
    setErrorMessage(null);
  };

  const handleOpenShare = () => {
    if (!currentTopic || !stats) return;
    const mapCanvas = mapHandleRef.current?.getCanvas();
    if (!mapCanvas) {
      setErrorMessage('地図の描画領域を取得できませんでした。');
      return;
    }

    try {
      const dataUrl = generateShareImageDataUrl({
        mapCanvas,
        topic: currentTopic,
        stats,
      });
      setShareImageUrl(dataUrl);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? `画像生成に失敗しました: ${err.message}`
          : '画像生成に失敗しました。',
      );
    }
  };

  const handleResetDemo = async () => {
    if (!window.confirm('ローカルに保存した回答を初期状態に戻しますか？')) {
      return;
    }
    await topicRepository.resetAll();
    await loadTopics();
  };

  const draftAreaLabel = draftPolygon ? formatAreaKm2(calcAreaKm2(draftPolygon)) : null;

  return (
    <div className="app-shell">
      {/* 全画面マップ */}
      {currentTopic && (
        <LassoMapCanvas
          ref={mapHandleRef}
          topic={currentTopic}
          interactionMode={interactionMode}
          heatmapMode={heatmapMode}
          showHeatmap={showHeatmap}
          cells={cells}
          userPolygon={activePolygon}
          onPolygonDrawn={handlePolygonDrawn}
        />
      )}

      {/* 上部フローティングヘッダー */}
      <header className="top-overlay">
        <div className="brand-bar">
          <div className="brand-title">
            <span className="brand-badge">
              <Lasso size={16} />
              Lassomap
            </span>
            <span className="proto-pill">Local Proto</span>
          </div>

          <div className="topic-selector-row">
            <div className="topic-pills" role="tablist" aria-label="お題の選択">
              {topics.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={t.id === currentTopic?.id}
                  className={`topic-pill ${t.id === currentTopic?.id ? 'active' : ''}`}
                  onClick={() => setSelectedTopicId(t.id)}
                >
                  <span>{t.title.replace(/^あなたが思う/, '')}</span>
                  <span className="pill-count">{t.submissionCount}</span>
                </button>
              ))}
            </div>

            <div className="header-actions">
              <button
                type="button"
                className="btn-ghost-sm"
                onClick={() => mapHandleRef.current?.resetViewToTopic()}
                title="お題の初期位置へ戻る"
              >
                <Compass size={15} />
              </button>
              <button
                type="button"
                className="btn-ghost-sm"
                onClick={handleResetDemo}
                title="ローカルデータを初期化"
              >
                <Trash2 size={15} />
              </button>
            </div>
          </div>
        </div>

        {currentTopic && (
          <div className="topic-banner">
            <div className="topic-banner-main">
              <h1>{currentTopic.title}</h1>
              <p>{currentTopic.description}</p>
            </div>
            <div className="topic-meta">
              <span className="meta-chip">
                累計 <strong>{currentTopic.submissionCount}</strong> 人回答
              </span>
              <span className="meta-chip">
                H3解像度 <strong>{currentTopic.h3Resolution}</strong>
              </span>
            </div>
          </div>
        )}
      </header>

      {/* エラートースト */}
      {errorMessage && (
        <div className="error-toast" role="alert">
          <span>{errorMessage}</span>
          <button
            type="button"
            className="toast-close"
            onClick={() => setErrorMessage(null)}
          >
            閉じる
          </button>
        </div>
      )}

      {/* 下部コントロールパネル */}
      <footer className="bottom-overlay">
        {/* 回答後：統計結果カード */}
        {stats && currentTopic ? (
          <div className="result-panel">
            <div className="result-header">
              <div>
                <span className="verdict-badge">{stats.verdictLabel}</span>
                <div className="result-metrics">
                  <div className="metric-item">
                    <span className="metric-label">みんなとの一致度</span>
                    <span className="metric-value accent">
                      {stats.agreementRate}%
                    </span>
                  </div>
                  <div className="metric-divider" />
                  <div className="metric-item">
                    <span className="metric-label">あなたの囲み面積</span>
                    <span className="metric-value">
                      {formatAreaKm2(stats.yourAreaKm2)}
                    </span>
                    <span className="metric-sub">
                      平均の {stats.areaRatio.toFixed(2)}倍（平均{' '}
                      {formatAreaKm2(stats.averageAreaKm2)}）
                    </span>
                  </div>
                </div>
              </div>

              <div className="result-mode-controls">
                <div className="segmented-control" aria-label="ヒートマップ表示形式">
                  <button
                    type="button"
                    className={heatmapMode === 'hex' ? 'active' : ''}
                    onClick={() => setHeatmapMode('hex')}
                  >
                    <Hexagon size={14} />
                    六角形
                  </button>
                  <button
                    type="button"
                    className={heatmapMode === 'smooth' ? 'active' : ''}
                    onClick={() => setHeatmapMode('smooth')}
                  >
                    <Flame size={14} />
                    なめらか
                  </button>
                </div>

                <div className="legend-row">
                  <span>少ない</span>
                  <div className="legend-bar" />
                  <span>多い</span>
                </div>
              </div>
            </div>

            <div className="result-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleOpenShare}
              >
                <Camera size={18} />
                結果画像をシェア
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleRetryDraw}
              >
                <RotateCcw size={16} />
                もう一度囲う
              </button>
            </div>
          </div>
        ) : (
          /* 回答前：投げ縄操作バー */
          <div className="draw-panel">
            <div className="draw-panel-top">
              <div className="segmented-control" aria-label="地図操作モード">
                <button
                  type="button"
                  className={interactionMode === 'draw' ? 'active' : ''}
                  onClick={() => setInteractionMode('draw')}
                >
                  <Lasso size={15} />
                  投げ縄で囲む
                </button>
                <button
                  type="button"
                  className={interactionMode === 'pan' ? 'active' : ''}
                  onClick={() => setInteractionMode('pan')}
                >
                  <Hand size={15} />
                  地図を動かす
                </button>
              </div>

              <div className="draw-status-text">
                {draftPolygon ? (
                  <span>
                    囲み完了（広さ約 <strong>{draftAreaLabel}</strong>）—
                    確定して統計を見るか、描き直せます
                  </span>
                ) : interactionMode === 'draw' ? (
                  <span>地図上をドラッグ（なぞる）して範囲を囲ってください</span>
                ) : (
                  <span>地図の位置やズームを調整したら「投げ縄で囲む」へ戻してください</span>
                )}
              </div>
            </div>

            <div className="draw-panel-actions">
              {draftPolygon ? (
                <>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={handleSubmitLasso}
                    disabled={isSubmitting}
                  >
                    <Check size={18} />
                    {isSubmitting ? '集計中...' : 'この範囲で回答してヒートマップを見る'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => {
                      setDraftPolygon(null);
                      setInteractionMode('draw');
                    }}
                  >
                    <RotateCcw size={16} />
                    描き直す
                  </button>
                </>
              ) : (
                <div className="peek-row">
                  <button
                    type="button"
                    className="btn-link"
                    onClick={() => setShowHeatmap((v) => !v)}
                    disabled={!currentTopic || currentTopic.submissionCount === 0}
                  >
                    <Eye size={15} />
                    {showHeatmap
                      ? 'ヒートマップを隠す'
                      : '先にみんなのヒートマップを見る'}
                  </button>

                  {showHeatmap && (
                    <div className="segmented-control compact">
                      <button
                        type="button"
                        className={heatmapMode === 'hex' ? 'active' : ''}
                        onClick={() => setHeatmapMode('hex')}
                      >
                        六角形
                      </button>
                      <button
                        type="button"
                        className={heatmapMode === 'smooth' ? 'active' : ''}
                        onClick={() => setHeatmapMode('smooth')}
                      >
                        なめらか
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </footer>

      {/* シェア画像モーダル */}
      {shareImageUrl && currentTopic && stats && (
        <ShareModal
          imageDataUrl={shareImageUrl}
          topic={currentTopic}
          stats={stats}
          onClose={() => setShareImageUrl(null)}
        />
      )}
    </div>
  );
}

export default App;
