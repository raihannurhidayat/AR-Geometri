"use client";

import { useEffect, useRef, useState } from "react";
import { GEOMETRIES } from "@/features/geometry/data/geometries";
import * as THREE from "three";
// Sesuaikan import untuk three@0.147.0
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

// mind-ar does not provide TypeScript declarations for this entry point.
// @ts-expect-error
import { MindARThree } from "mind-ar/dist/mindar-image-three.prod.js";

interface ARSceneProps {
  onTargetFound: (geo: typeof GEOMETRIES[0]) => void;
  onTargetLost: () => void;
}

export default function ARScene({ onTargetFound, onTargetLost }: ARSceneProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState("Memuat Kamera...");

  useEffect(() => {
    let mindarThree: any = null;
    let isMounted = true;

    const init = async () => {
      try {
        if (!containerRef.current) return;
        
        // Inisialisasi MindAR
        mindarThree = new MindARThree({
          container: containerRef.current,
          imageTargetSrc: "/targets.mind", // Pastikan file .mind ada di folder public
        });

        const { renderer, scene, camera } = mindarThree;
        const loader = new GLTFLoader();

        // Looping semua bangun ruang dari data geometries
        GEOMETRIES.forEach((geo) => {
          const anchor = mindarThree.addAnchor(geo.targetIndex);
          
          // Load model 3D
          loader.load(geo.modelGlbPath, (gltf: any) => {
            const model = gltf.scene;
            // Sesuaikan skala model jika perlu
            model.scale.set(0.5, 0.5, 0.5);
            anchor.group.add(model);
          });

          // Event saat marker ditemukan
          anchor.onTargetFound = () => {
            if (isMounted) onTargetFound(geo);
          };
          
          // Event saat marker hilang
          anchor.onTargetLost = () => {
            if (isMounted) onTargetLost();
          };
        });

        // Mulai kamera AR
        await mindarThree.start();
        if (isMounted) setStatus("");
        
        // Render loop
        renderer.setAnimationLoop(() => {
          renderer.render(scene, camera);
        });

      } catch (error: any) {
        console.error("Error AR:", error);
        if (isMounted) setStatus(`Gagal: ${error.message}`);
      }
    };

    init();

    // Cleanup saat komponen ditutup (SUDAH DIPERBAIKI)
        // Cleanup saat komponen ditutup
    return () => {
      isMounted = false;
      // Gunakan optional chaining (?.) agar tidak error jika objek undefined
      if (mindarThree?.stop) {
        try {
          mindarThree.stop();
          if (mindarThree?.renderer) {
            mindarThree.renderer.setAnimationLoop(null);
          }
        } catch (e) {
          console.warn("Cleanup error (abaikan):", e);
        }
      }
    };
  }, [onTargetFound, onTargetLost]);

  return (
    <div className="relative w-full h-screen bg-black">
      {status && (
        <div className="absolute inset-0 flex items-center justify-center z-50 text-white font-bold text-center px-4">
          <p className="text-lg">{status}</p>
        </div>
      )}
      <div ref={containerRef} className="absolute inset-0 w-full h-full" />
    </div>
  );
}