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
  const onTargetFoundRef = useRef(onTargetFound);
  const onTargetLostRef = useRef(onTargetLost);

  useEffect(() => {
    onTargetFoundRef.current = onTargetFound;
    onTargetLostRef.current = onTargetLost;
  }, [onTargetFound, onTargetLost]);

  useEffect(() => {
    let mindarThree: any = null;
    let isMounted = true;
    const container = containerRef.current;
    let mountEl: HTMLDivElement | null = null;

    const cleanupMindAR = () => {
      if (mindarThree) {
        try {
          if (mindarThree.renderer) {
            mindarThree.renderer.setAnimationLoop(null);
          }
          if (mindarThree.controller && mindarThree.video?.srcObject) {
            mindarThree.stop();
          } else if (mindarThree.video?.srcObject) {
            const tracks = (mindarThree.video.srcObject as MediaStream).getTracks();
            tracks.forEach((track) => track.stop());
          }
          mindarThree.ui?.loadingModal?.remove?.();
          mindarThree.ui?.scanningMask?.remove?.();
          mindarThree.ui?.compatibilityModal?.remove?.();
        } catch (e) {
          console.warn("Cleanup error (abaikan):", e);
        }
        mindarThree = null;
      }
      if (mountEl) {
        mountEl.remove();
        mountEl = null;
      }
    };

    const init = async () => {
      try {
        if (!container || !isMounted) return;

        mountEl = document.createElement("div");
        mountEl.className = "relative w-full h-full z-0 isolate overflow-hidden";
        container.appendChild(mountEl);

        // Inisialisasi MindAR
        mindarThree = new MindARThree({
          container: mountEl,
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
            if (isMounted) onTargetFoundRef.current(geo);
          };

          // Event saat marker hilang
          anchor.onTargetLost = () => {
            if (isMounted) onTargetLostRef.current();
          };
        });

        // Mulai kamera AR
        await mindarThree.start();
        if (!isMounted) {
          cleanupMindAR();
          return;
        }

        if (mindarThree.video?.play) {
          mindarThree.video.play().catch(() => {});
        }
        setStatus("");

        // Render loop
        renderer.setAnimationLoop(() => {
          renderer.render(scene, camera);
        });
      } catch (error: any) {
        console.error("Error AR:", error);
        if (isMounted) {
          setStatus(`Gagal: ${error?.message || "Tidak dapat mengakses kamera"}`);
        }
      }
    };

    // Defer 1 tick so React StrictMode's immediate unmount cancels the first init
    // before MindARThree/getUserMedia is invoked twice.
    const timerId = window.setTimeout(() => {
      void init();
    }, 0);

    return () => {
      isMounted = false;
      window.clearTimeout(timerId);
      cleanupMindAR();
    };
  }, []);

  return (
    <div className="relative w-full h-screen overflow-hidden">
      {status && (
        <div className="absolute inset-0 flex items-center justify-center z-50 text-white font-bold text-center px-4">
          <p className="text-lg">{status}</p>
        </div>
      )}
      <div
        ref={containerRef}
        className="absolute inset-0 w-full h-full z-0 isolate overflow-hidden"
      />
    </div>
  );
}