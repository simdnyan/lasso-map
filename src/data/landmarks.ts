export type LandmarkCategory = 'station' | 'spot' | 'crossing' | 'area';

export interface Landmark {
  id: string;
  name: string;
  /** [経度, 緯度] */
  coordinates: [number, number];
  category: LandmarkCategory;
}

/**
 * お題IDごとの主要ランドマーク（目印）定義
 * ベースマップやヒートマップより前面に描画し、囲む際の目印として使う
 */
export const TOPIC_LANDMARKS: Record<string, Landmark[]> = {
  'yokohama-west': [
    {
      id: 'yokohama-sta-west',
      name: '横浜駅西口',
      coordinates: [139.6223, 35.4658],
      category: 'station',
    },
    {
      id: 'takashimaya',
      name: '横浜高島屋',
      coordinates: [139.620675, 35.465538],
      category: 'spot',
    },
    {
      id: 'vivre',
      name: '横浜ビブレ',
      coordinates: [139.618229, 35.464938],
      category: 'spot',
    },
    {
      id: 'hamabowl',
      name: 'ハマボール',
      coordinates: [139.617304, 35.465907],
      category: 'spot',
    },
    {
      id: 'okano',
      name: '岡野交差点',
      coordinates: [139.615617, 35.463499],
      category: 'crossing',
    },
    {
      id: 'tsuruyacho',
      name: '鶴屋町',
      coordinates: [139.61929, 35.46839],
      category: 'area',
    },
    {
      id: 'yokohama-kitanishi',
      name: 'きた西口',
      coordinates: [139.6219, 35.4673],
      category: 'station',
    },
  ],
  minatomirai: [
    {
      id: 'landmark-tower',
      name: 'ランドマークタワー',
      coordinates: [139.631488, 35.454674],
      category: 'spot',
    },
    {
      id: 'markis',
      name: 'マークイズ',
      coordinates: [139.631772, 35.457701],
      category: 'spot',
    },
    {
      id: 'cosmoworld',
      name: 'コスモワールド',
      coordinates: [139.636832, 35.455174],
      category: 'spot',
    },
    {
      id: 'pacifico',
      name: 'パシフィコ横浜',
      coordinates: [139.635655, 35.459434],
      category: 'spot',
    },
    {
      id: 'world-porters',
      name: 'ワールドポーターズ',
      coordinates: [139.6388, 35.4539],
      category: 'spot',
    },
    {
      id: 'akarenga',
      name: '赤レンガ倉庫',
      coordinates: [139.642909, 35.452651],
      category: 'spot',
    },
    {
      id: 'sakuragicho',
      name: '桜木町駅',
      coordinates: [139.630957, 35.451007],
      category: 'station',
    },
    {
      id: 'shintakashima',
      name: '新高島駅',
      coordinates: [139.626684, 35.461964],
      category: 'station',
    },
  ],
};

export function getLandmarksForTopic(topicId: string): Landmark[] {
  return TOPIC_LANDMARKS[topicId] ?? [];
}
