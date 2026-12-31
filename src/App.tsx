import type { Polygon } from 'geojson';
import {
  Camera,
  Compass,
  Hand,
  Lasso,
  Layers,
  MapPin,
  RotateCcw,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  LassoMapCanvas,
  type LassoMapCanvasHandle,
  type MapInteractionMode,
} from './components/LassoMapCanvas';
import { ShareModal } from './components/ShareModal';
import { getLandmarksForTopic } from './data/landmarks';
import { BASE_MAP_OPTIONS } from './lib/basemaps';
import { generateShareImageDataUrl } from './lib/shareImage';
import { topicRepository } from './repositories';
import type { BaseMapId, Topic } from './types/lasso';
import './App.css';

export function App() {
  const mapHandleRef = useRef<LassoMapCanvasHandle | null>(null);

  const [topics, setTopics] = useState<Topic[]>([]);
  const [selectedTopicId, setSelectedTopicId] = useState<string>('');

  // 描画状態
  const [interactionMode, setInteractionMode] =
    useState<MapInteractionMode>('draw');
  const [draftPolygon, setDraftPolygon] = useState<Polygon | null>(null);

  // 地図表示設定
  const [baseMapId, setBaseMapId] = useState<BaseMapId>('gsi-pale');
  const [showLandmarks, setShowLandmarks] = useState(true);

  // UI 状態・モーダル
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [shareImageUrl, setShareImageUrl] = useState<string | null>(null);

  const currentTopic = topics.find((t) => t.id === selectedTopicId) ?? topics[0] ?? null;
  const currentLandmarks = currentTopic ? getLandmarksForTopic(currentTopic.id) : [];

  // 初期ロード：お題一覧取得
  const loadTopics = useCallback(async () => {
    const list = await topicRepository.listTopics();
    setTopics(list);
    if (list.length > 0) {
      setSelectedTopicId(list[0].id);
    }
  }, []);

  useEffect(() => {
    void loadTopics();
  }, [loadTopics]);

  // 選択お題変更時に描画状態をリセット
  useEffect(() => {
    if (!selectedTopicId) return;
    setDraftPolygon(null);
    setInteractionMode('draw');
    setErrorMessage(null);
    setShareImageUrl(null);
  }, [selectedTopicId]);

  const handlePolygonDrawn = useCallback((poly: Polygon) => {
    setErrorMessage(null);
    setDraftPolygon(poly);
  }, []);

  const handleOpenShare = () => {
    if (!currentTopic || !draftPolygon) return;
    const mapCanvas = mapHandleRef.current?.getCanvas();
    if (!mapCanvas) {
      setErrorMessage('地図の描画領域を取得できませんでした。');
      return;
    }

    try {
      const dataUrl = generateShareImageDataUrl({
        mapCanvas,
        topic: currentTopic,
        baseMapId,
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

  return (
    <div className="app-shell">
      {/* 全画面マップ */}
      {currentTopic && (
        <LassoMapCanvas
          ref={mapHandleRef}
          topic={currentTopic}
          baseMapId={baseMapId}
          interactionMode={interactionMode}
          heatmapMode="hex"
          showHeatmap={false}
          landmarks={currentLandmarks}
          showLandmarks={showLandmarks}
          cells={[]}
          userPolygon={draftPolygon}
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
            <span className="proto-pill">Standalone</span>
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
                </button>
              ))}
            </div>

            <div className="header-actions">
              <div
                className="basemap-switcher"
                role="group"
                aria-label="背景地図の切り替え"
              >
                <Layers size={13} className="basemap-icon" />
                {BASE_MAP_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={baseMapId === opt.id ? 'active' : ''}
                    onClick={() => setBaseMapId(opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className={`btn-ghost-sm ${showLandmarks ? 'active' : ''}`}
                onClick={() => setShowLandmarks((v) => !v)}
                title="主要ランドマーク（目印）の表示切替"
              >
                <MapPin size={14} />
                目印
              </button>
              <button
                type="button"
                className="btn-ghost-sm"
                onClick={() => mapHandleRef.current?.resetViewToTopic()}
                title="お題の初期位置へ戻る"
              >
                <Compass size={15} />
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
                <span>囲み完了 — 画像にしてシェアするか、描き直せます</span>
              ) : interactionMode === 'draw' ? (
                <span>地図上をドラッグ（なぞる）して範囲を囲ってください</span>
              ) : (
                <span>地図の位置やズームを調整したら「投げ縄で囲む」へ戻してください</span>
              )}
            </div>
          </div>

          {draftPolygon && (
            <div className="draw-panel-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleOpenShare}
              >
                <Camera size={18} />
                この範囲を画像でシェア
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
            </div>
          )}
        </div>
      </footer>

      {/* シェア画像モーダル */}
      {shareImageUrl && currentTopic && (
        <ShareModal
          imageDataUrl={shareImageUrl}
          topic={currentTopic}
          onClose={() => setShareImageUrl(null)}
        />
      )}
    </div>
  );
}

export default App;
