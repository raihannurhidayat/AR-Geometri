"use client";

import { useEffect, useRef, useState } from "react";
import { GEOMETRIES } from "@/features/geometry/data/geometries";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
// @ts-expect-error mind-ar does not provide TypeScript declarations for this entry point.
import { MindARThree } from "mind-ar/dist/mindar-image-three.prod.js";

export default function ARScene({ onTargetFound, onTargetLost }: any) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState("Memuat...");

  const foundRef = useRef(onTargetFound);
  const lostRef = useRef(onTargetLost);
  useEffect(() => {
    foundRef.current = onTargetFound;
    lostRef.current = onTargetLost;
  }, [onTargetFound, onTargetLost]);

  useEffect(() => {
    let cancelled = false;
    let mindarThree: any = null;
    let startPromise: Promise<any> | null = null;

    // Model yang sedang terdeteksi (untuk interaksi)
    let active: { spinner: THREE.Group; wrapper: THREE.Group } | null = null;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;

    const container = containerRef.current;

    const onPointerDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      container?.setPointerCapture(e.pointerId);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragging || !active) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      active.spinner.rotation.y += dx * 0.01;
      active.spinner.rotation.x += dy * 0.01;
    };
    const onPointerUp = (e: PointerEvent) => {
      dragging = false;
      try {
        container?.releasePointerCapture(e.pointerId);
      } catch {}
    };
    const onWheel = (e: WheelEvent) => {
      if (!active) return;
      e.preventDefault();
      const s = active.wrapper.scale.x * (e.deltaY > 0 ? 0.92 : 1.08);
      active.wrapper.scale.setScalar(Math.min(3, Math.max(0.4, s)));
    };

    if (container) {
      container.addEventListener("pointerdown", onPointerDown);
      container.addEventListener("pointermove", onPointerMove);
      container.addEventListener("pointerup", onPointerUp);
      container.addEventListener("pointercancel", onPointerUp);
      container.addEventListener("wheel", onWheel, { passive: false });
    }

    const init = async () => {
      try {
        if (!container) return;

        setStatus("Memuat model 3D...");
        const loader = new GLTFLoader();
        const models = await Promise.all(
          GEOMETRIES.map(async (geo) => {
            try {
              const gltf = await loader.loadAsync(geo.modelGlbPath);
              return gltf.scene;
            } catch (e) {
              console.error(`Gagal load model ${geo.name}:`, e);
              return null;
            }
          })
        );
        if (cancelled) return;

        setStatus("Menyalakan kamera...");
        mindarThree = new MindARThree({
          container,
          imageTargetSrc: "/targets.mind",
        });
        const { renderer, scene, camera } = mindarThree;

        scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 2));
        const dir = new THREE.DirectionalLight(0xffffff, 2);
        dir.position.set(1, 2, 3);
        scene.add(dir);

        GEOMETRIES.forEach((geo, i) => {
          const anchor = mindarThree.addAnchor(geo.targetIndex);

          const model = models[i];
          let entry: { spinner: THREE.Group; wrapper: THREE.Group } | null = null;

          if (model) {
            const box = new THREE.Box3().setFromObject(model);
            const size = box.getSize(new THREE.Vector3());
            const center = box.getCenter(new THREE.Vector3());
            const maxDim = Math.max(size.x, size.y, size.z);

            if (isFinite(maxDim) && maxDim > 0) {
              const scale = 0.5 / maxDim;
              model.scale.setScalar(scale);
              model.position.set(-center.x * scale, -center.y * scale, -center.z * scale);
            }
            model.traverse((obj: any) => {
              obj.frustumCulled = false;
            });

            // anchor > wrapper (posisi + zoom) > spinner (rotasi) > model
            const spinner = new THREE.Group();
            spinner.add(model);

            const wrapper = new THREE.Group();
            wrapper.add(spinner);
            wrapper.position.set(0, 0, 0.25);
            anchor.group.add(wrapper);

            entry = { spinner, wrapper };
          }

          anchor.onTargetFound = () => {
            if (entry) active = entry;
            foundRef.current?.(geo);
          };
          anchor.onTargetLost = () => {
            if (active === entry) active = null;
            lostRef.current?.();
          };
        });

        startPromise = mindarThree.start();
        await startPromise;

        if (cancelled) {
          mindarThree.stop();
          return;
        }

        // PENTING: paksa canvas di atas video kamera
        (renderer.domElement as HTMLCanvasElement).style.zIndex = "5";

        setStatus("");
        renderer.setAnimationLoop(() => {
          renderer.render(scene, camera);
        });
      } catch (error: any) {
        console.error("Error AR:", error);
        if (!cancelled) setStatus(`Gagal: ${error?.message ?? error}`);
      }
    };

    const timer = setTimeout(init, 100);

    return () => {
      cancelled = true;
      clearTimeout(timer);

      if (container) {
        container.removeEventListener("pointerdown", onPointerDown);
        container.removeEventListener("pointermove", onPointerMove);
        container.removeEventListener("pointerup", onPointerUp);
        container.removeEventListener("pointercancel", onPointerUp);
        container.removeEventListener("wheel", onWheel);
      }

      const instance = mindarThree;
      if (instance) {
        Promise.resolve(startPromise)
          .catch(() => {})
          .then(() => {
            try {
              instance.renderer.setAnimationLoop(null);
              instance.stop();
            } catch (e) {}
          });
      }
    };
  }, []);

  return (
    <div className="relative w-full h-screen overflow-hidden">
      {status && (
        <div className="absolute inset-0 flex items-center justify-center z-50 text-white font-bold text-center px-4 bg-black/50 pointer-events-none">
          <p className="text-lg">{status}</p>
        </div>
      )}

      <div
        ref={containerRef}
        className="mindar-container absolute inset-0 w-full h-full"
        style={{ zIndex: 1, touchAction: "none" }}
      />
    </div>
  );
}