"use client";

import { useEffect, useRef, useState } from "react";
import { GEOMETRIES } from "@/features/geometry/data/geometries";
import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";

// @ts-expect-error -- mind-ar does not ship TypeScript declarations for this entry point
import { MindARThree } from "mind-ar/dist/mindar-image-three.prod.js";

interface MindARAnchor {
  group: THREE.Group;
  targetIndex: number;
  onTargetFound: (() => void) | null;
  onTargetLost: (() => void) | null;
}

interface MindARThreeInstance {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.Camera;
  controller?: unknown;
  video?: HTMLVideoElement;
  ui?: {
    loadingModal?: HTMLElement;
    scanningMask?: HTMLElement;
    compatibilityModal?: HTMLElement;
  };
  addAnchor: (targetIndex: number) => MindARAnchor;
  start: () => Promise<void>;
  stop: () => void;
}

interface ARSceneProps {
  onTargetFound: (geo: (typeof GEOMETRIES)[0]) => void;
  onTargetLost: () => void;
}

const TARGET_SIZE_IN_MARKER_UNITS = 0.65;

/**
 * Center, uniformly scale, and lift a loaded GLB model so it sits cleanly
 * in front (+Z) of the MindAR target plane without clipping or oversizing.
 */
function normalizeModelForAnchor(model: THREE.Object3D): THREE.Group {
  const wrapper = new THREE.Group();
  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const maxDim = Math.max(size.x, size.y, size.z) || 1;
  const scale = TARGET_SIZE_IN_MARKER_UNITS / maxDim;

  model.scale.setScalar(scale);
  model.position.set(-center.x * scale, -center.y * scale, -center.z * scale);

  // Float half of target bounding size + margin in +Z so no corner clips behind the card while rotating.
  wrapper.position.set(0, 0, TARGET_SIZE_IN_MARKER_UNITS * 0.5 + 0.06);
  wrapper.rotation.set(0.35, 0.45, 0);
  wrapper.add(model);
  return wrapper;
}

function addSceneLighting(scene: THREE.Scene) {
  const hemiLight = new THREE.HemisphereLight(0xffffff, 0xdbeafe, 1.2);
  scene.add(hemiLight);

  const ambientLight = new THREE.AmbientLight(0xffffff, 0.75);
  scene.add(ambientLight);

  const keyLight = new THREE.DirectionalLight(0xffffff, 1.4);
  keyLight.position.set(3, 5, 6);
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xffffff, 0.6);
  fillLight.position.set(-4, -3, 4);
  scene.add(fillLight);
}

export default function ARScene({ onTargetFound, onTargetLost }: ARSceneProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState("Memuat Kamera & Target AR...");
  const [isError, setIsError] = useState(false);
  const onTargetFoundRef = useRef(onTargetFound);
  const onTargetLostRef = useRef(onTargetLost);

  useEffect(() => {
    onTargetFoundRef.current = onTargetFound;
    onTargetLostRef.current = onTargetLost;
  }, [onTargetFound, onTargetLost]);

  useEffect(() => {
    let mindarThree: MindARThreeInstance | null = null;
    let isMounted = true;
    const container = containerRef.current;
    let mountEl: HTMLDivElement | null = null;
    const animatedModels: Array<{ group: THREE.Group; wrapper: THREE.Group }> = [];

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
          mindarThree.renderer?.dispose?.();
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

        const isLocalhost =
          window.location.hostname === "localhost" ||
          window.location.hostname === "127.0.0.1";
        if (!window.isSecureContext && !isLocalhost) {
          setIsError(true);
          setStatus("Akses kamera memerlukan koneksi HTTPS atau localhost.");
          return;
        }

        if (!navigator.mediaDevices?.getUserMedia) {
          setIsError(true);
          setStatus("Browser atau perangkat ini tidak mendukung akses kamera.");
          return;
        }

        mountEl = document.createElement("div");
        mountEl.className = "relative w-full h-full z-0 isolate overflow-hidden";
        container.appendChild(mountEl);

        const instance = new MindARThree({
          container: mountEl,
          imageTargetSrc: "/main-targets.mind",
          maxTrack: 1,
          filterMinCF: 0.0005,
          filterBeta: 0.01,
          warmupTolerance: 3,
          missTolerance: 8,
          uiLoading: "no",
          uiScanning: "yes",
          uiError: "no",
        }) as MindARThreeInstance;
        mindarThree = instance;

        const { renderer, scene, camera } = instance;
        addSceneLighting(scene);

        const loader = new GLTFLoader();

        GEOMETRIES.forEach((geo) => {
          const anchor = instance.addAnchor(geo.targetIndex);

          loader.load(
            geo.modelGlbPath,
            (gltf: GLTF) => {
              if (!isMounted) return;
              const wrapper = normalizeModelForAnchor(gltf.scene);
              anchor.group.add(wrapper);
              animatedModels.push({ group: anchor.group, wrapper });
            },
            undefined,
            (err: unknown) => {
              console.error(`Gagal memuat model ${geo.modelGlbPath}:`, err);
            }
          );

          anchor.onTargetFound = () => {
            if (isMounted) onTargetFoundRef.current(geo);
          };

          anchor.onTargetLost = () => {
            if (isMounted) onTargetLostRef.current();
          };
        });

        await instance.start();
        if (!isMounted) {
          cleanupMindAR();
          return;
        }

        if (instance.video?.play) {
          instance.video.play().catch(() => {});
        }
        setIsError(false);
        setStatus("");

        renderer.setAnimationLoop(() => {
          for (const item of animatedModels) {
            if (item.group.visible) {
              item.wrapper.rotation.y += 0.012;
            }
          }
          renderer.render(scene, camera);
        });
      } catch (error: unknown) {
        console.error("Error AR:", error);
        if (isMounted) {
          const message =
            error instanceof Error && error.message
              ? error.message
              : "Pastikan izin kamera diberikan di browser.";
          setIsError(true);
          setStatus(`Gagal memulai AR: ${message}`);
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
    <div className="relative w-full h-screen overflow-hidden bg-black">
      {status && (
        <div className="absolute inset-0 flex items-center justify-center z-40 bg-black/70 text-white font-bold text-center px-6">
          <div className="max-w-sm rounded-2xl border border-white/20 bg-slate-900/90 px-6 py-5 shadow-2xl">
            {!isError && (
              <div className="mx-auto mb-3 size-8 rounded-full border-4 border-white/30 border-t-white animate-spin" />
            )}
            <p className="text-sm sm:text-base leading-relaxed">{status}</p>
          </div>
        </div>
      )}
      <div
        ref={containerRef}
        className="absolute inset-0 w-full h-full z-0 isolate overflow-hidden"
      />
    </div>
  );
}
