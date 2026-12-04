import MiniSearch from "minisearch";
import type { Material } from "./session-store";
const words = new Intl.Segmenter("zh", { granularity: "word" });
const tokenize = (text: string) => [...words.segment(text)].filter((item) => item.isWordLike).map((item) => item.segment.toLowerCase());
const indexes = new WeakMap<Material[], { version: string; index: MiniSearch }>();
export function topMaterials(materials: Material[], query: string) {
  const version = materials.map((item) => `${item.id}:${item.text.length}`).join("\n");
  let cached = indexes.get(materials);
  if (!cached || cached.version !== version) {
    const index = new MiniSearch({ fields: ["text", "name"], storeFields: ["text", "name"], tokenize });
    index.addAll(materials.flatMap((material) => material.text.split(/\n{2,}|(?<=[.!?。！？])\s*/).map((text, i) => ({ id: `${material.id}-${i}`, name: material.name, text: text.trim() })).filter((item) => item.text)));
    cached = { version, index }; indexes.set(materials, cached);
  }
  return cached.index.search(query, { prefix: true, boost: { name: 2 } }).slice(0, 6).map((hit) => ({ id: String(hit.id), name: String(hit.name), text: String(hit.text), score: hit.score }));
}
