import type { StyleSpecification } from 'maplibre-gl';
import type { BaseMapId } from '../types/lasso';

export interface BaseMapOption {
  id: BaseMapId;
  label: string;
  /** MapLibre の style にそのまま渡せる URL または StyleSpecification */
  style: string | StyleSpecification;
  /** シェア画像左下に焼き込む出典クレジット */
  creditLabel: string;
}

/**
 * 選択可能なベースマップ一覧（すべて API キー不要・CORS 対応）
 */
export const BASE_MAP_OPTIONS: BaseMapOption[] = [
  {
    id: 'gsi-pale',
    label: '地理院(淡)',
    creditLabel: '地理院タイル・淡色地図（国土地理院）',
    style: {
      version: 8,
      sources: {
        'gsi-pale': {
          type: 'raster',
          tiles: ['https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png'],
          tileSize: 256,
          maxzoom: 18,
          attribution: '出典：国土地理院（地理院タイル）',
        },
      },
      layers: [
        {
          id: 'gsi-pale-layer',
          type: 'raster',
          source: 'gsi-pale',
        },
      ],
    },
  },
  {
    id: 'gsi-std',
    label: '地理院(標準)',
    creditLabel: '地理院タイル・標準地図（国土地理院）',
    style: {
      version: 8,
      sources: {
        'gsi-std': {
          type: 'raster',
          tiles: ['https://cyberjapandata.gsi.go.jp/xyz/std/{z}/{x}/{y}.png'],
          tileSize: 256,
          maxzoom: 18,
          attribution: '出典：国土地理院（地理院タイル）',
        },
      },
      layers: [
        {
          id: 'gsi-std-layer',
          type: 'raster',
          source: 'gsi-std',
        },
      ],
    },
  },
  {
    id: 'openfreemap',
    label: 'OSM',
    creditLabel: '© OpenFreeMap © OpenStreetMap contributors',
    // positron より情報量が多く、POI（ランドマーク）・駅・3D建物が含まれる liberty スタイル
    style: 'https://tiles.openfreemap.org/styles/liberty',
  },
  {
    id: 'gsi-photo',
    label: '航空写真',
    creditLabel: '地理院タイル・全国最新写真（国土地理院）',
    style: {
      version: 8,
      sources: {
        'gsi-photo': {
          type: 'raster',
          tiles: ['https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/{z}/{x}/{y}.jpg'],
          tileSize: 256,
          maxzoom: 18,
          attribution: '出典：国土地理院（全国最新写真）',
        },
      },
      layers: [
        {
          id: 'gsi-photo-layer',
          type: 'raster',
          source: 'gsi-photo',
        },
      ],
    },
  },
];

export function getBaseMapOption(id: BaseMapId): BaseMapOption {
  return BASE_MAP_OPTIONS.find((opt) => opt.id === id) ?? BASE_MAP_OPTIONS[0];
}
