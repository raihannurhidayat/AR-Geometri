"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { GEOMETRIES } from "@/features/geometry/data/geometries";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";

// Impor komponen AR secara dinamis (hanya di client side)
const ARScene = dynamic(() => import("@/components/ARScene"), { 
  ssr: false,
  loading: () => (
    <div className="flex items-center justify-center h-screen bg-black text-white">
      Memuat Kamera AR...
    </div>
  )
});

export default function ScanPage() {
  const router = useRouter();
  // State untuk menyimpan bangun ruang yang sedang discan
  const [activeGeometry, setActiveGeometry] = useState<typeof GEOMETRIES[0] | null>(null);

  return (
    <div className="relative w-full h-screen bg-black overflow-hidden">
      {/* Komponen Kamera AR */}
      <ARScene 
        onTargetFound={(geo: any) => setActiveGeometry(geo)} 
        onTargetLost={() => setActiveGeometry(null)} 
      />
      
      {/* Tombol Kembali */}
      <Button 
        variant="secondary" 
        className="absolute top-4 left-4 z-50 rounded-full shadow-lg" 
        onClick={() => router.push("/")}
      >
        <ArrowLeft className="w-4 h-4 mr-2" /> Kembali
      </Button>

      {/* Panel Rumus (Muncul saat marker terdeteksi) */}
      {activeGeometry && (
        <div className="absolute bottom-8 left-4 right-4 z-50 flex justify-center pointer-events-none">
          <div className="bg-white/95 backdrop-blur-md px-6 py-4 rounded-2xl shadow-2xl border-2 border-border max-w-sm w-full text-center">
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
    </div>
  );
}