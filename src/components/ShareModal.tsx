import { Download, Share2, X } from 'lucide-react';
import {
  buildXShareUrl,
  downloadDataUrl,
  formatShareTitle,
} from '../lib/shareImage';
import type { Topic } from '../types/lasso';

interface ShareModalProps {
  imageDataUrl: string;
  topic: Topic;
  onClose: () => void;
}

export function ShareModal({
  imageDataUrl,
  topic,
  onClose,
}: ShareModalProps) {
  const handleDownload = () => {
    const safeName = topic.id.replace(/[^a-zA-Z0-9_-]/g, '');
    downloadDataUrl(imageDataUrl, `lassomap-${safeName || 'result'}.png`);
  };

  const shareTitle = formatShareTitle(topic.title);
  const xShareUrl = buildXShareUrl(topic);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card share-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>{shareTitle}</h2>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="閉じる"
          >
            <X size={20} />
          </button>
        </div>

        <div className="share-preview-box">
          <img
            src={imageDataUrl}
            alt={`${shareTitle} のシェア画像`}
            className="share-preview-img"
          />
        </div>

        <p className="share-hint">
          画像を保存して X（Twitter）などの投稿に添付すると、あなたが囲った範囲をそのまま共有できます。
        </p>

        <div className="modal-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleDownload}
          >
            <Download size={18} />
            画像を保存（PNG）
          </button>
          <a
            href={xShareUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-dark"
          >
            <Share2 size={18} />
            X でポストを作成
          </a>
        </div>
      </div>
    </div>
  );
}
