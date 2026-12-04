"use client";

import { Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { GeometryItem } from "@/features/geometry/types/geometry";

interface FormulaDrawerProps {
  open: boolean;
  geometry: GeometryItem | null;
  onClose: () => void;
}

export function FormulaDrawer({ open, geometry, onClose }: FormulaDrawerProps) {
  if (!open || !geometry) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      {/* Backdrop */}
      <button
        type="button"
        aria-label="Tutup panel rumus"
        onClick={onClose}
        className="absolute inset-0 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-200 cursor-pointer"
      />

      {/* Playful Study Card Drawer */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Rumus dan ciri ${geometry.name}`}
        className="relative z-10 w-full max-h-[82vh] overflow-y-auto rounded-t-2xl sm:rounded-t-3xl border-t-3 sm:border-t-4 border-x-3 sm:border-x-4 border-[#1E293B] bg-[#FFFDF5] p-4 sm:p-6 shadow-[0px_-4px_0px_#1E293B] sm:shadow-[0px_-6px_0px_#1E293B] animate-in slide-in-from-bottom duration-200"
      >
        <div className="mx-auto max-w-xl">
          {/* Header */}
          <div className="flex items-center justify-between pb-3 border-b-2 border-[#1E293B]">
            <div className="flex items-center gap-2.5">
              <div className="flex size-8 sm:size-9 items-center justify-center rounded-xl border-2 border-[#1E293B] bg-[#8B5CF6] text-white shadow-[2px_2px_0px_#1E293B]">
                <Sparkles className="size-4 sm:size-5" strokeWidth={2.5} />
              </div>
              <div>
                <h3 className="font-heading text-base sm:text-lg font-black text-foreground">
                  {geometry.name}
                </h3>
                <p className="text-[10px] font-bold text-muted-foreground uppercase">
                  Target Marker #{geometry.targetIndex}
                </p>
              </div>
            </div>

            <Button
              size="icon-xs"
              variant="candySecondary"
              onClick={onClose}
              aria-label="Tutup panel rumus"
              className="size-7.5 sm:size-8"
            >
              <X className="size-3.5 sm:size-4" strokeWidth={2.5} />
            </Button>
          </div>

          {/* Formula Cards */}
          <div className="mt-3.5 sm:mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
            <div className="rounded-xl sm:rounded-2xl border-2 border-[#1E293B] bg-[#EEF2FF] p-3 sm:p-4 shadow-[3px_3px_0px_#1E293B] sm:shadow-[4px_4px_0px_#1E293B]">
              <Badge variant="violet" size="sm" className="mb-1.5 uppercase tracking-wider text-[10px]">
                Rumus Volume
              </Badge>
              <p className="font-mono text-lg sm:text-xl font-black text-foreground">
                {geometry.formulaVolume.formula}
              </p>
              <p className="mt-1 text-[11px] sm:text-xs text-muted-foreground leading-relaxed">
                {geometry.formulaVolume.description}
              </p>
            </div>

            <div className="rounded-xl sm:rounded-2xl border-2 border-[#1E293B] bg-[#ECFDF5] p-3 sm:p-4 shadow-[3px_3px_0px_#1E293B] sm:shadow-[4px_4px_0px_#1E293B]">
              <Badge variant="mint" size="sm" className="mb-1.5 uppercase tracking-wider text-[10px]">
                Luas Permukaan
              </Badge>
              <p className="font-mono text-lg sm:text-xl font-black text-foreground">
                {geometry.formulaSurface.formula}
              </p>
              <p className="mt-1 text-[11px] sm:text-xs text-muted-foreground leading-relaxed">
                {geometry.formulaSurface.description}
              </p>
            </div>
          </div>

          {/* Characteristics List */}
          <div className="mt-3.5 sm:mt-4 rounded-xl sm:rounded-2xl border-2 border-[#1E293B] bg-white p-3 sm:p-4 shadow-[3px_3px_0px_#1E293B] sm:shadow-[4px_4px_0px_#1E293B]">
            <h4 className="font-heading text-[11px] sm:text-xs font-extrabold text-foreground uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-[#F472B6]" />
              <span>Karakteristik & Ciri Bangun Ruang</span>
            </h4>
            <ul className="space-y-1 sm:space-y-1.5 text-[11px] sm:text-xs text-foreground">
              {geometry.characteristics.map((char, idx) => (
                <li key={idx} className="flex items-start gap-1.5">
                  <span className="text-[#8B5CF6] font-black select-none">●</span>
                  <span className="leading-relaxed">{char}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Variables Legend */}
          <div className="mt-3.5 sm:mt-4 pt-2.5 sm:pt-3 border-t-2 border-[#1E293B]">
            <h4 className="font-heading text-[11px] sm:text-xs font-extrabold text-muted-foreground uppercase tracking-wider mb-2">
              Keterangan Variabel
            </h4>
            <div className="flex flex-wrap gap-1.5 sm:gap-2 text-[11px] sm:text-xs">
              {Object.entries(geometry.variables).map(([key, val]) => (
                <div
                  key={key}
                  className="flex items-center gap-1 sm:gap-1.5 rounded-lg border-2 border-[#1E293B] bg-white px-2 py-0.5 sm:px-2.5 sm:py-1 shadow-[1.5px_1.5px_0px_#1E293B]"
                >
                  <span className="font-mono font-bold text-[#8B5CF6]">{key}</span>
                  <span className="text-muted-foreground">=</span>
                  <span className="font-semibold text-foreground">{val}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
