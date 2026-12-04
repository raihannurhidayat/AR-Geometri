"use client";

import { useCallback, useState } from "react";
import dynamic from "next/dynamic";
import { GEOMETRIES } from "@/features/geometry/data/geometries";
import { MarkerModal } from "@/features/geometry/components/MarkerModal";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Layers, ScanLine } from "lucide-react";
import { useRouter } from "next/navigation";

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
  const [activeGeometry, setActiveGeometry] = useState<(typeof GEOMETRIES)[0] | null>(null);
  const [isMarkerModalOpen, setIsMarkerModalOpen] = useState(false);

  const handleTargetFound = useCallback((geo: (typeof GEOMETRIES)[0]) => {
    setActiveGeometry(geo);
  }, []);

  const handleTargetLost = useCallback(() => {
    setActiveGeometry(null);
  }, []);

  return (
    <div className="relative w-full h-screen bg-black overflow-hidden">
      {/* Komponen Kamera AR */}
      <ARScene
        onTargetFound={handleTargetFound}
        onTargetLost={handleTargetLost}
      />

      {/* Bar Kontrol Atas */}
      <div className="absolute top-4 left-4 right-4 z-50 flex items-center justify-between gap-2 pointer-events-none">
        <Button
          variant="secondary"
          className="pointer-events-auto rounded-full shadow-lg"
          onClick={() => router.push("/")}
        >
          <ArrowLeft className="w-4 h-4 mr-2" /> Kembali
        </Button>

        <div className="flex items-center gap-2 pointer-events-auto">
          <div className="hidden sm:inline-flex items-center gap-2 rounded-full border border-white/20 bg-black/70 backdrop-blur-md px-3.5 py-1.5 text-xs font-semibold text-white shadow-lg">
            <span
              className={`size-2 rounded-full ${
                activeGeometry ? "bg-emerald-400" : "bg-amber-400 animate-pulse"
              }`}
            />
            <ScanLine className="w-3.5 h-3.5" />
            <span>
              {activeGeometry
                ? `Terdeteksi: ${activeGeometry.name}`
                : "Arahkan kamera ke kartu marker"}
            </span>
          </div>

          <Button
            variant="secondary"
            className="rounded-full shadow-lg"
            onClick={() => setIsMarkerModalOpen(true)}
          >
            <Layers className="w-4 h-4 mr-1.5" /> Kartu
          </Button>
        </div>
      </div>

      {/* Panel Rumus (Muncul saat marker terdeteksi) */}
      {activeGeometry && (
        <div className="absolute bottom-8 left-4 right-4 z-50 flex justify-center pointer-events-none">
          <div className="bg-white/95 backdrop-blur-md px-6 py-4 rounded-2xl shadow-2xl border-2 border-border max-w-sm w-full text-center">
            <span className="inline-block rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-mono font-bold text-slate-600 mb-1">
              Target #{activeGeometry.targetIndex}
            </span>
            <h2 className="text-2xl font-black text-foreground mb-1">
              {activeGeometry.name}
            </h2>
            <div className="flex flex-col gap-2 mt-3">
              <div className="bg-slate-100 p-2 rounded-lg">
                <span className="block text-xs font-bold text-slate-500 uppercase">Volume</span>
                <span className="font-mono text-lg font-bold text-blue-600">
                  {activeGeometry.formulaVolume.formula}
                </span>
              </div>
              <div className="bg-slate-100 p-2 rounded-lg">
                <span className="block text-xs font-bold text-slate-500 uppercase">Luas Permukaan</span>
                <span className="font-mono text-lg font-bold text-green-600">
                  {activeGeometry.formulaSurface.formula}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      <MarkerModal
        open={isMarkerModalOpen}
        onOpenChange={setIsMarkerModalOpen}
      />
    </div>
  );
}
