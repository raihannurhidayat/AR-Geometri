// lib/data.ts

export type ShapeType = "kubus" | "balok" | "piramida" | "prisma-segitiga";

export interface ShapeData {
  id: ShapeType;
  nama: string;
  targetIndex: number;
  modelUtuh: string;
  rumusLuas: string;
  rumusVolume: string;
  jaringJaring: string[];
}

export const SHAPES: ShapeData[] = [
  {
    id: "kubus",
    nama: "Kubus",
    targetIndex: 0, // Pastikan angka ini sama dengan urutan di MindAR compiler
    modelUtuh: "/models/kubus.glb",
    rumusLuas: "L = 6s²",
    rumusVolume: "V = s³",
    jaringJaring: ["6 Persegi"],
  },
  {
    id: "balok",
    nama: "Balok",
    targetIndex: 1,
    modelUtuh: "/models/balok.glb",
    rumusLuas: "L = 2(pl + pt + lt)",
    rumusVolume: "V = p × l × t",
    jaringJaring: ["6 Persegi Panjang"],
  },
  {
    id: "piramida",
    nama: "Piramida",
    targetIndex: 2,
    modelUtuh: "/models/piramida.glb",
    rumusLuas: "L = Luas alas + Jumlah luas sisi tegak",
    rumusVolume: "V = ⅓ × Luas alas × t",
    jaringJaring: ["1 Alas", "n Segitiga"],
  },
  {
    id: "prisma-segitiga",
    nama: "Prisma Segitiga",
    targetIndex: 3,
    modelUtuh: "/models/prisma-segitiga.glb",
    rumusLuas: "L = 2 × Luas alas + Keliling alas × t",
    rumusVolume: "V = Luas alas × t",
    jaringJaring: ["2 Segitiga", "3 Persegi Panjang"],
  },
];