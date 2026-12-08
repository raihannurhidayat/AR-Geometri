"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  CameraOff,
  CheckCircle2,
  Layers,
  Lightbulb,
  Move,
  RefreshCw,
  RotateCcw,
  RotateCw,
  ScanLine,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type {
  ARSceneHandle,
  ARSceneStatusInfo,
} from "@/components/ARScene";
import { FormulaDrawer } from "@/features/ar/components/FormulaDrawer";
import { MarkerModal } from "@/features/geometry/components/MarkerModal";
import type { GeometryItem } from "@/features/geometry/types/geometry";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const ARScene = dynamic(() => import("@/components/ARScene"), {
  ssr: false,
  loading: () => (
    <div className="flex h-dvh w-full items-center justify-center bg-slate-950 p-6">
      <div className="max-w-xs w-full rounded-3xl border-2 border-[#1E293B] bg-[#FFFDF5] p-6 text-center shadow-[6px_6px_0px_#1E293B]">
        <div className="mx-auto mb-3 size-9 rounded-full border-4 border-[#8B5CF6]/25 border-t-[#8B5CF6] animate-spin" />
        <p className="font-heading text-sm font-extrabold text-foreground">
          Memuat Kamera AR...
        </p>
      </div>
    </div>
  ),
});

const MIN_SCALE = 0.5;
const MAX_SCALE = 2.4;

export default function ScanPage() {
  const arSceneRef = useRef<ARSceneHandle | null>(null);

  const [statusInfo, setStatusInfo] = useState<ARSceneStatusInfo>({
    phase: "loading",
  });
  const [lockedGeometry, setLockedGeometry] = useState<GeometryItem | null>(null);
  const [autoRotate, setAutoRotate] = useState(true);
  const [scaleFactor, setScaleFactor] = useState(1);
  const [isFormulaDrawerOpen, setIsFormulaDrawerOpen] = useState(false);
  const [isMarkerModalOpen, setIsMarkerModalOpen] = useState(false);
  const [isRescanning, setIsRescanning] = useState(false);

  // Reset transient session state when Next.js <Activity> hides /scan on route change
  useLayoutEffect(() => {
    return () => {
      setStatusInfo({ phase: "loading" });
      setLockedGeometry(null);
      setAutoRotate(true);
      setScaleFactor(1);
      setIsFormulaDrawerOpen(false);
      setIsMarkerModalOpen(false);
      setIsRescanning(false);
    };
  }, []);

  const handleTargetLocked = useCallback((geo: GeometryItem) => {
    setLockedGeometry(geo);
    setAutoRotate(true);
    setScaleFactor(1);
    setIsFormulaDrawerOpen(false);
  }, []);

  const handleStatusChange = useCallback((next: ARSceneStatusInfo) => {
    setStatusInfo(next);
  }, []);

  const handleZoom = useCallback((delta: number) => {
    setAutoRotate(false);
    setScaleFactor((prev) =>
      Math.min(Math.max(Number((prev + delta).toFixed(2)), MIN_SCALE), MAX_SCALE)
    );
  }, []);

  const handleToggleAutoRotate = useCallback(() => {
    setAutoRotate((prev) => !prev);
  }, []);

  const handleResetView = useCallback(() => {
    arSceneRef.current?.resetTransform();
  }, []);

  const handleRescan = useCallback(async () => {
    if (isRescanning) return;
    setIsRescanning(true);
    setIsFormulaDrawerOpen(false);
    setLockedGeometry(null);
    setAutoRotate(true);
    setScaleFactor(1);
    try {
      await arSceneRef.current?.rescan();
    } finally {
      setIsRescanning(false);
    }
  }, [isRescanning]);

  const handleRetryCamera = useCallback(() => {
    setLockedGeometry(null);
    setIsFormulaDrawerOpen(false);
    arSceneRef.current?.retryInit();
  }, []);

  const isLocked = statusInfo.phase === "locked" && lockedGeometry !== null;
  const isScanning = statusInfo.phase === "scanning";
  const isLoading = statusInfo.phase === "loading";
  const isError = statusInfo.phase === "error";

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-slate-950 select-none">
      {/* 1. Core MindAR + Detached Three.js Inspection Engine */}
      <ARScene
        ref={arSceneRef}
        autoRotate={autoRotate}
        scaleFactor={scaleFactor}
        onAutoRotateChange={setAutoRotate}
        onScaleFactorChange={setScaleFactor}
        onTargetLocked={handleTargetLocked}
        onStatusChange={handleStatusChange}
      />

      {/* 2. Top Floating Header HUD */}
      <header className="pointer-events-none absolute top-0 inset-x-0 z-30 flex items-center justify-between gap-2 p-3 sm:p-4">
        <Link
          href="/"
          className={cn(
            buttonVariants({ variant: "candySecondary", size: "sm" }),
            "pointer-events-auto gap-1 sm:gap-1.5 shadow-[2px_2px_0px_#1E293B] sm:shadow-[3px_3px_0px_#1E293B] text-xs font-bold px-2.5 sm:px-3.5 h-8.5 sm:h-9 shrink-0"
          )}
        >
          <ArrowLeft className="size-3.5 sm:size-4" strokeWidth={2.5} />
          <span className="hidden sm:inline">Beranda</span>
        </Link>

        {/* Center Status Pill */}
        <div className="pointer-events-none flex items-center gap-1.5 sm:gap-2 rounded-full border-2 border-[#1E293B] bg-white px-3 sm:px-4 py-1 sm:py-1.5 text-foreground shadow-[2px_2px_0px_#1E293B] sm:shadow-[3px_3px_0px_#1E293B] min-w-0 max-w-[58vw] sm:max-w-md">
          {isLocked && lockedGeometry ? (
            <>
              <span className="flex size-4.5 sm:size-5 items-center justify-center rounded-md bg-[#8B5CF6] text-[9px] sm:text-[10px] font-bold text-white shrink-0">
                #{lockedGeometry.targetIndex}
              </span>
              <span className="font-heading text-xs sm:text-sm font-extrabold truncate">
                {lockedGeometry.name}
              </span>
              <span className="hidden sm:inline-flex items-center gap-1 rounded-full border border-[#1E293B] bg-[#34D399] px-2 py-0.5 text-[10px] font-extrabold text-[#1E293B] shrink-0">
                <CheckCircle2 className="size-3" strokeWidth={2.5} />
                Terkunci 3D
              </span>
            </>
          ) : isScanning ? (
            <>
              <span className="size-2 rounded-full bg-[#FBBF24] animate-pulse shrink-0" />
              <ScanLine className="size-3.5 text-[#8B5CF6] shrink-0" strokeWidth={2.5} />
              <span className="font-heading text-[11px] sm:text-xs font-extrabold truncate">
                Arahkan ke Kartu Marker
              </span>
            </>
          ) : isError ? (
            <>
              <span className="size-2 rounded-full bg-[#EF4444] shrink-0" />
              <span className="font-heading text-[11px] sm:text-xs font-extrabold truncate">
                Kamera Bermasalah
              </span>
            </>
          ) : (
            <>
              <span className="size-3 rounded-full border-2 border-[#8B5CF6]/30 border-t-[#8B5CF6] animate-spin shrink-0" />
              <span className="font-heading text-[11px] sm:text-xs font-extrabold truncate">
                Menyiapkan Kamera...
              </span>
            </>
          )}
        </div>

        {/* Right: Marker Catalog Button */}
        <Button
          size="sm"
          variant="candySecondary"
          onClick={() => setIsMarkerModalOpen(true)}
          className="pointer-events-auto gap-1.5 shadow-[2px_2px_0px_#1E293B] sm:shadow-[3px_3px_0px_#1E293B] text-xs font-bold h-8.5 sm:h-9 px-2.5 sm:px-3.5 shrink-0"
          title="Lihat Katalog Kartu Marker"
        >
          <Layers className="size-3.5 sm:size-4 text-[#8B5CF6]" strokeWidth={2.5} />
          <span className="hidden sm:inline">Kartu</span>
        </Button>
      </header>

      {/* 3. Playful Candy Scanning Reticle (Visible only while actively scanning) */}
      {isScanning && (
        <div className="pointer-events-none absolute inset-0 z-25 flex flex-col items-center justify-center px-4">
          <div className="relative size-56 sm:size-68 rounded-3xl border-3 border-dashed border-white/75 bg-black/15 flex items-center justify-center transition-all">
            {/* Animated Scanning Laser Line */}
            <div className="absolute inset-x-3 h-1 rounded-full bg-gradient-to-r from-transparent via-[#FBBF24] to-transparent shadow-[0_0_14px_#FBBF24] animate-pulse top-1/2 -translate-y-1/2" />

            {/* Chunky Corner Brackets */}
            <div className="absolute -top-2 -left-2 size-6 border-t-4 border-l-4 border-[#FBBF24] rounded-tl-xl" />
            <div className="absolute -top-2 -right-2 size-6 border-t-4 border-r-4 border-[#FBBF24] rounded-tr-xl" />
            <div className="absolute -bottom-2 -left-2 size-6 border-b-4 border-l-4 border-[#FBBF24] rounded-bl-xl" />
            <div className="absolute -bottom-2 -right-2 size-6 border-b-4 border-r-4 border-[#FBBF24] rounded-br-xl" />

            {/* Instruction Sticker Pill */}
            <div className="absolute -bottom-14 sm:-bottom-16 inset-x-0 flex justify-center">
              <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#1E293B] bg-white px-3.5 py-1.5 text-[11px] sm:text-xs font-bold text-foreground shadow-[3px_3px_0px_#1E293B] whitespace-nowrap">
                <ScanLine className="size-3.5 text-[#8B5CF6]" strokeWidth={2.5} />
                <span>Arahkan kamera ke kartu marker 🔍</span>
              </span>
            </div>
          </div>
        </div>
      )}

      {/* 4. Interactive Gesture Hint Pill (Visible when 3D model is locked) */}
      {isLocked && (
        <div className="pointer-events-none absolute top-16 sm:top-18 inset-x-0 z-25 flex justify-center px-3 animate-in fade-in duration-200">
          <div className="inline-flex items-center gap-1.5 sm:gap-2 rounded-full border-2 border-[#1E293B] bg-white/95 px-3 py-1 text-[10px] sm:text-[11px] font-bold text-foreground shadow-[2px_2px_0px_#1E293B] sm:shadow-[3px_3px_0px_#1E293B]">
            <Move className="size-3 sm:size-3.5 text-[#8B5CF6] shrink-0" strokeWidth={2.5} />
            <span className="sm:hidden">Geser 1 jari putar • Cubit zoom</span>
            <span className="hidden sm:inline">
              Geser untuk memutar 360° • Scroll / cubit untuk zoom
            </span>
          </div>
        </div>
      )}

      {/* 5. Mobile Vertical 3D Controls Dock (Right-Middle, visible when locked) */}
      {isLocked && (
        <aside
          aria-label="Kontrol Interaksi 3D Mobile"
          className="absolute right-3 top-1/2 -translate-y-1/2 z-30 flex sm:hidden flex-col items-center gap-1.5 rounded-2xl border-2 border-[#1E293B] bg-white/95 backdrop-blur-xs p-1.5 shadow-[4px_4px_0px_#1E293B] animate-in fade-in duration-200"
        >
          <Button
            size="icon-sm"
            variant={autoRotate ? "candyMint" : "candySecondary"}
            onClick={handleToggleAutoRotate}
            className="size-8.5"
            title={autoRotate ? "Matikan Putar Otomatis" : "Nyalakan Putar Otomatis"}
            aria-label="Toggle putar otomatis"
          >
            <RotateCw
              className={cn("size-4", autoRotate && "animate-spin")}
              strokeWidth={2.5}
            />
          </Button>

          <div className="w-4 h-0.5 bg-[#1E293B] rounded-full" />

          <Button
            size="icon-sm"
            variant="candySecondary"
            onClick={() => handleZoom(0.2)}
            className="size-8.5"
            title="Perbesar Model (Zoom In)"
            aria-label="Perbesar model"
          >
            <ZoomIn className="size-4" strokeWidth={2.5} />
          </Button>

          <Button
            size="icon-sm"
            variant="candySecondary"
            onClick={() => handleZoom(-0.2)}
            className="size-8.5"
            title="Perkecil Model (Zoom Out)"
            aria-label="Perkecil model"
          >
            <ZoomOut className="size-4" strokeWidth={2.5} />
          </Button>

          <Button
            size="icon-sm"
            variant="candySecondary"
            onClick={handleResetView}
            className="size-8.5"
            title="Reset Ukuran & Orientasi"
            aria-label="Reset ukuran dan posisi model"
          >
            <RotateCcw className="size-4" strokeWidth={2.5} />
          </Button>

          <div className="w-4 h-0.5 bg-[#1E293B] rounded-full" />

          <Button
            size="icon-sm"
            variant="candy"
            onClick={() => setIsFormulaDrawerOpen(true)}
            className="size-8.5"
            title="Lihat Rumus & Ciri Geometri"
            aria-label="Buka rumus dan karakteristik bangun ruang"
          >
            <BookOpen className="size-4" strokeWidth={2.5} />
          </Button>
        </aside>
      )}

      {/* 6. Bottom Floating Action Bar HUD */}
      <footer className="pointer-events-none absolute bottom-4 sm:bottom-6 inset-x-0 z-30 flex flex-col items-center gap-2.5 px-3">
        {isLocked && lockedGeometry ? (
          <div className="pointer-events-auto flex flex-col items-center gap-2.5 w-full max-w-md animate-in fade-in slide-in-from-bottom duration-200">
            {/* Desktop Floating Controls Dock */}
            <div className="hidden sm:flex items-center justify-center gap-2 rounded-full border-2 border-[#1E293B] bg-white p-1.5 shadow-[5px_5px_0px_#1E293B]">
              <Button
                size="sm"
                variant={autoRotate ? "candyMint" : "candySecondary"}
                onClick={handleToggleAutoRotate}
                className="h-8.5 px-3 text-xs gap-1.5"
                title="Putar Otomatis"
              >
                <RotateCw
                  className={cn("size-3.5", autoRotate && "animate-spin")}
                  strokeWidth={2.5}
                />
                <span>Rotasi</span>
              </Button>

              <div className="h-4 w-0.5 bg-[#1E293B]" />

              <Button
                size="icon-sm"
                variant="candySecondary"
                onClick={() => handleZoom(0.2)}
                title="Perbesar Model (Zoom In)"
                aria-label="Perbesar model"
                className="size-8.5"
              >
                <ZoomIn className="size-4" strokeWidth={2.5} />
              </Button>

              <Button
                size="icon-sm"
                variant="candySecondary"
                onClick={() => handleZoom(-0.2)}
                title="Perkecil Model (Zoom Out)"
                aria-label="Perkecil model"
                className="size-8.5"
              >
                <ZoomOut className="size-4" strokeWidth={2.5} />
              </Button>

              <Button
                size="icon-sm"
                variant="candySecondary"
                onClick={handleResetView}
                title="Reset Ukuran & Orientasi"
                aria-label="Reset ukuran dan posisi model"
                className="size-8.5"
              >
                <RotateCcw className="size-4" strokeWidth={2.5} />
              </Button>

              <div className="h-4 w-0.5 bg-[#1E293B]" />

              <Button
                size="sm"
                variant="candy"
                onClick={() => setIsFormulaDrawerOpen(true)}
                className="h-8.5 px-3.5 text-xs gap-1.5"
              >
                <BookOpen className="size-3.5" strokeWidth={2.5} />
                <span>Rumus & Ciri</span>
              </Button>
            </div>

            {/* Primary Re-Scan CTA Row (Mobile & Desktop) */}
            <div className="flex items-center justify-center gap-2">
              <Button
                size="default"
                variant="candyYellow"
                onClick={handleRescan}
                disabled={isRescanning}
                className="h-10 sm:h-10.5 px-5 text-xs sm:text-sm font-extrabold gap-2 shadow-[4px_4px_0px_#1E293B]"
              >
                <RefreshCw
                  className={cn("size-4", isRescanning && "animate-spin")}
                  strokeWidth={2.5}
                />
                <span>Scan Ulang Marker</span>
              </Button>

              <Button
                size="default"
                variant="candy"
                onClick={() => setIsFormulaDrawerOpen(true)}
                className="sm:hidden h-10 px-4 text-xs font-extrabold gap-1.5 shadow-[4px_4px_0px_#1E293B]"
              >
                <BookOpen className="size-4" strokeWidth={2.5} />
                <span>Rumus</span>
              </Button>
            </div>
          </div>
        ) : isScanning ? (
          <div className="pointer-events-auto">
            <Button
              size="sm"
              variant="candySecondary"
              onClick={() => setIsMarkerModalOpen(true)}
              className="shadow-[3px_3px_0px_#1E293B] text-xs gap-1.5 px-3.5 h-9"
            >
              <Lightbulb className="size-4 text-[#FBBF24]" strokeWidth={2.5} />
              <span>Belum punya kartu? Buka Katalog</span>
            </Button>
          </div>
        ) : null}
      </footer>

      {/* 7. Loading Overlay */}
      {isLoading && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-6">
          <div className="max-w-xs w-full rounded-3xl border-3 border-[#1E293B] bg-[#FFFDF5] p-6 text-center shadow-[8px_8px_0px_#1E293B]">
            <div className="mx-auto mb-3 size-10 rounded-full border-4 border-[#8B5CF6]/25 border-t-[#8B5CF6] animate-spin" />
            <h2 className="font-heading text-base sm:text-lg font-black text-foreground">
              Menyiapkan Scanner AR
            </h2>
            <p className="mt-1.5 text-xs text-muted-foreground leading-relaxed">
              Mengaktifkan kamera dan memuat data target bangun ruang...
            </p>
          </div>
        </div>
      )}

      {/* 8. Error Overlay */}
      {isError && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-6">
          <div className="max-w-md w-full rounded-3xl border-3 border-[#1E293B] bg-[#FFFDF5] p-6 text-center shadow-[8px_8px_0px_#1E293B]">
            <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-2xl border-2 border-[#1E293B] bg-[#EF4444] text-white shadow-[4px_4px_0px_#1E293B]">
              <CameraOff className="size-8" strokeWidth={2.5} />
            </div>
            <h2 className="font-heading text-xl sm:text-2xl font-black text-foreground">
              {statusInfo.errorTitle || "Kamera Belum Terhubung"}
            </h2>
            <p className="mt-2 text-xs sm:text-sm text-muted-foreground leading-relaxed">
              {statusInfo.errorMessage ||
                "Pastikan peramban Anda memiliki izin akses ke kamera perangkat."}
            </p>
            <div className="mt-6 flex flex-col gap-3">
              <Button
                variant="candyMint"
                size="lg"
                onClick={handleRetryCamera}
                className="w-full h-11 text-sm"
              >
                Coba Buka Kamera Lagi
              </Button>
              <Link
                href="/"
                className={cn(
                  buttonVariants({ variant: "candySecondary", size: "lg" }),
                  "w-full h-11 text-xs flex items-center justify-center"
                )}
              >
                Kembali ke Beranda
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* 9. Formula & Characteristics Bottom Drawer */}
      <FormulaDrawer
        open={isFormulaDrawerOpen}
        geometry={lockedGeometry}
        onClose={() => setIsFormulaDrawerOpen(false)}
      />

      {/* 10. Marker Catalog Dialog */}
      <MarkerModal
        open={isMarkerModalOpen}
        onOpenChange={setIsMarkerModalOpen}
      />
    </div>
  );
}
