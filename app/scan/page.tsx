"use client";

import { useCallback, useState } from "react";
import dynamic from "next/dynamic";
import { GEOMETRIES } from "@/features/geometry/data/geometries";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";

type Geometry = (typeof GEOMETRIES)[number];

// Impor komponen AR secara dinamis (hanya di client side)
const ARScene = dynamic(() => import("@/components/ARScene"), {
  ssr: false,
  loading: () => (
    <div className="flex items-center justify-center h-screen bg-black text-white">
      Memuat Kamera AR...
    </div>
  ),
});

export default function ScanPage() {
  const router = useRouter();
  const [activeGeometry, setActiveGeometry] = useState<Geometry | null>(null);

  // Callback stabil: tidak berubah antar render
  const handleTargetFound = useCallback((geo: Geometry) => {
    setActiveGeometry(geo);
  }, []);

  const handleTargetLost = useCallback(() => {
    setActiveGeometry(null);
  }, []);

  return (
    <div className="relative w-full h-screen bg-black overflow-hidden">
      {/* Komponen Kamera AR: selalu dirender, jangan dibungkus kondisi */}
      <ARScene
        onTargetFound={handleTargetFound}
        onTargetLost={handleTargetLost}
      />

      {/* Tombol Kembali */}
      <Button
        variant="secondary"
        className="absolute top-4 left-4 z-50 rounded-full shadow-lg"
        onClick={() => router.push("/")}
      >
        <ArrowLeft className="w-4 h-4 mr-2" /> Kembali
      </Button>

      {/* Panel Rumus (kiri bawah) */}
      {activeGeometry && (
        <div className="absolute bottom-6 left-4 z-[9999] pointer-events-none w-64">
          <div className="bg-white/95 backdrop-blur-md px-4 py-3 rounded-2xl shadow-xl border-2 border-black w-full">
            <h2 className="text-lg font-black text-center mb-2">
              {activeGeometry.name}
            </h2>
            <div className="flex flex-col gap-1.5">
              <div className="bg-slate-100 p-1.5 rounded-lg text-center">
                <span className="block text-[10px] font-bold text-slate-500 uppercase">
                  Volume
                </span>
                <span className="font-mono text-sm font-bold text-blue-600">
                  {activeGeometry.formulaVolume.formula}
                </span>
              </div>
              <div className="bg-slate-100 p-1.5 rounded-lg text-center">
                <span className="block text-[10px] font-bold text-slate-500 uppercase">
                  Luas Permukaan
                </span>
                <span className="font-mono text-sm font-bold text-green-600">
                  {activeGeometry.formulaSurface.formula}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}