export const CATEGORIES = ['desk', 'lamp', 'chair', 'shelf'] as const;
export type Category = (typeof CATEGORIES)[number];

export interface Product {
  id: number;
  name: string;
  category: Category;
  price: number;
  rating: number;
  inStock: boolean;
  material: string;
}

// Deterministic PRNG so every visitor (and every shared link) sees the same catalogue.
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MATERIALS = ['Oak', 'Walnut', 'Pine', 'Birch', 'Steel', 'Brass', 'Rattan', 'Marble', 'Ash', 'Cherry'];
const STYLES = ['Nordic', 'Loft', 'Studio', 'Classic', 'Arc', 'Compact', 'Modular', 'Atlas', 'Haven', 'Juno'];
const NOUNS: Record<Category, string> = { desk: 'Desk', lamp: 'Lamp', chair: 'Chair', shelf: 'Shelf' };

const rand = mulberry32(8);
export const PRODUCTS: Product[] = Array.from({ length: 72 }, (_, i) => {
  const category = CATEGORIES[Math.floor(rand() * CATEGORIES.length)]!;
  const material = MATERIALS[Math.floor(rand() * MATERIALS.length)]!;
  const style = STYLES[Math.floor(rand() * STYLES.length)]!;
  return {
    id: i + 1,
    name: `${style} ${material} ${NOUNS[category]}`,
    category,
    price: Math.round(20 + rand() * 780),
    rating: Math.round((2.5 + rand() * 2.5) * 10) / 10,
    inStock: rand() > 0.3,
    material,
  };
});

/** Cool tints per material for the product thumbnails. */
export const MATERIAL_TINT: Record<string, string> = {
  Oak: '#0ea5e9',
  Walnut: '#0369a1',
  Pine: '#65a30d',
  Birch: '#84cc16',
  Steel: '#64748b',
  Brass: '#eab308',
  Rattan: '#14b8a6',
  Marble: '#94a3b8',
  Ash: '#22d3ee',
  Cherry: '#6366f1',
};
