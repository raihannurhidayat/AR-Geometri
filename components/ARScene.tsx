"use client";

import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type Ref,
} from "react";
import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
// @ts-expect-error -- mind-ar does not ship TypeScript declarations for this entry point
import { MindARThree } from "mind-ar/dist/mindar-image-three.prod.js";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GEOMETRIES } from "@/features/geometry/data/geometries";
import type { GeometryItem } from "@/features/geometry/types/geometry";
import { cn } from "@/lib/utils";

interface MindARAnchor {
  group: THREE.Group;
  targetIndex: number;
  visible: boolean;
  onTargetFound: (() => void) | null;
  onTargetLost: (() => void) | null;
}

interface MindARController {
  processingVideo?: boolean;
  stopProcessVideo: () => void;
  processVideo: (video: HTMLVideoElement) => void;
  dispose?: () => void;
  onUpdate?: ((data: { type: string; [key: string]: unknown }) => void) | null;
}

interface MindARThreeInstance {
  renderer: THREE.WebGLRenderer;
  cssRenderer?: { domElement: HTMLElement };
  scene: THREE.Scene;
  camera: THREE.Camera;
  anchors: MindARAnchor[];
  controller?: MindARController;
  video?: HTMLVideoElement | null;
  ui?: {
    loadingModal?: HTMLElement;
    scanningMask?: HTMLElement;
    compatibilityModal?: HTMLElement;
  };
  addAnchor: (targetIndex: number) => MindARAnchor;
  start: () => Promise<void>;
  stop: () => void;
}

export type ARScenePhase = "loading" | "scanning" | "locked" | "error";

export interface ARSceneStatusInfo {
  phase: ARScenePhase;
  errorTitle?: string;
  errorMessage?: string;
}

export interface ARSceneHandle {
  rescan: () => Promise<void>;
  resetTransform: () => void;
  retryInit: () => void;
}

interface ARSceneProps {
  ref?: Ref<ARSceneHandle>;
  autoRotate: boolean;
  scaleFactor: number;
  onAutoRotateChange: (next: boolean) => void;
  onScaleFactorChange: (next: number) => void;
  onTargetLocked: (geo: GeometryItem) => void;
  onStatusChange: (status: ARSceneStatusInfo) => void;
}

const TARGET_SIZE_IN_MARKER_UNITS = 0.65;
const INSPECTION_CAMERA_Z = 5.4;
const INSPECTION_CAMERA_FOV = 45;
const DEFAULT_ROTATION_X = 0.32;
const DEFAULT_ROTATION_Y = 0.48;
const MIN_SCALE = 0.5;
const MAX_SCALE = 2.4;

function clampScale(value: number): number {
  return Math.min(Math.max(value, MIN_SCALE), MAX_SCALE);
}

/**
 * Compute comfortable target bounding size in the inspection camera frustum
 * so the 3D shape fits cleanly on both narrow portrait phones and wide desktops.
 */
function computeInspectionFitSize(aspect: number): number {
  const safeAspect = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  const halfFovRad = THREE.MathUtils.degToRad(INSPECTION_CAMERA_FOV * 0.5);
  const visibleHeight = 2 * INSPECTION_CAMERA_Z * Math.tan(halfFovRad);
  const visibleWidth = visibleHeight * safeAspect;
  return Math.min(visibleWidth * 0.54, visibleHeight * 0.44);
}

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

  wrapper.position.set(0, 0, TARGET_SIZE_IN_MARKER_UNITS * 0.5 + 0.06);
  wrapper.rotation.set(0.35, 0.45, 0);
  wrapper.add(model);
  return wrapper;
}

/**
 * Clone and normalize a loaded GLB scene to unit-centered dimensions
 * (max side = 1.0) so viewport-fit scaling can adapt seamlessly on resize.
 */
function normalizeModelForInspection(sourceModel: THREE.Object3D): THREE.Group {
  const cloned = sourceModel.clone(true);
  cloned.traverse((obj) => {
    obj.frustumCulled = false;
  });

  const wrapper = new THREE.Group();
  const box = new THREE.Box3().setFromObject(cloned);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const maxDim = Math.max(size.x, size.y, size.z) || 1;
  const scale = 1 / maxDim;

  cloned.scale.setScalar(scale);
  cloned.position.set(-center.x * scale, -center.y * scale, -center.z * scale);
  wrapper.add(cloned);
  return wrapper;
}

function loadGlbModel(loader: GLTFLoader, path: string): Promise<THREE.Group> {
  return new Promise((resolve, reject) => {
    loader.load(
      path,
      (gltf: GLTF) => resolve(gltf.scene),
      undefined,
      (err: unknown) => reject(err)
    );
  });
}

/**
 * Enforce explicit stacking order and compositing layers so mobile WebKit / Android
 * hardware video surfaces never paint over the transparent Three.js WebGL canvas.
 */
function configureMindARLayers(instance: MindARThreeInstance) {
  const canvas = instance.renderer.domElement;
  canvas.style.zIndex = "2";
  canvas.style.transform = "translateZ(0)";
  canvas.style.backgroundColor = "transparent";
  canvas.style.pointerEvents = "none";

  if (instance.cssRenderer?.domElement) {
    instance.cssRenderer.domElement.style.zIndex = "3";
    instance.cssRenderer.domElement.style.pointerEvents = "none";
  }

  if (instance.video) {
    instance.video.muted = true;
    instance.video.playsInline = true;
    instance.video.style.zIndex = "0";
    instance.video.style.pointerEvents = "none";
    instance.video.style.transform = "translateZ(0)";
  }
}

function addSceneLighting(scene: THREE.Scene) {
  const hemiLight = new THREE.HemisphereLight(0xffffff, 0xdbeafe, 1.2);
  scene.add(hemiLight);

  const ambientLight = new THREE.AmbientLight(0xffffff, 0.75);
  scene.add(ambientLight);

  const keyLight = new THREE.DirectionalLight(0xffffff, 1.45);
  keyLight.position.set(3, 5, 6);
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xffffff, 0.65);
  fillLight.position.set(-4, -3, 4);
  scene.add(fillLight);
}

function waitAnimationFrames(count: number): Promise<void> {
  return new Promise((resolve) => {
    let remaining = count;
    const step = () => {
      remaining -= 1;
      if (remaining <= 0) {
        resolve();
      } else {
        requestAnimationFrame(step);
      }
    };
    requestAnimationFrame(step);
  });
}

export default function ARScene({
  ref,
  autoRotate,
  scaleFactor,
  onAutoRotateChange,
  onScaleFactorChange,
  onTargetLocked,
  onStatusChange,
}: ARSceneProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const interactionRef = useRef<HTMLDivElement | null>(null);

  const [initEpoch, setInitEpoch] = useState(0);
  const [isLocked, setIsLocked] = useState(false);
  const [isLoadingLockedModel, setIsLoadingLockedModel] = useState(false);
  const [modelError, setModelError] = useState<string | null>(null);

  // Latest callback refs so MindAR/animation callbacks never read stale closures
  const onAutoRotateChangeRef = useRef(onAutoRotateChange);
  const onScaleFactorChangeRef = useRef(onScaleFactorChange);
  const onTargetLockedRef = useRef(onTargetLocked);
  const onStatusChangeRef = useRef(onStatusChange);

  useEffect(() => {
    onAutoRotateChangeRef.current = onAutoRotateChange;
    onScaleFactorChangeRef.current = onScaleFactorChange;
    onTargetLockedRef.current = onTargetLocked;
    onStatusChangeRef.current = onStatusChange;
  }, [onAutoRotateChange, onScaleFactorChange, onTargetLocked, onStatusChange]);

  // Synchronized runtime state refs for 60fps render loop and gesture listeners
  const autoRotateRef = useRef(autoRotate);
  const scaleFactorRef = useRef(scaleFactor);
  useEffect(() => {
    autoRotateRef.current = autoRotate;
  }, [autoRotate]);
  useEffect(() => {
    scaleFactorRef.current = clampScale(scaleFactor);
  }, [scaleFactor]);

  // Engine & lock state refs
  const mindarRef = useRef<MindARThreeInstance | null>(null);
  const isMountedRef = useRef(true);
  const isLockedRef = useRef(false);
  const lockedGeoIdRef = useRef<string | null>(null);
  const isRescanningRef = useRef(false);
  const processingLoopRunningRef = useRef(false);
  const processIdleWaitersRef = useRef<Array<() => void>>([]);
  const modelLoaderRef = useRef<GLTFLoader | null>(null);
  const modelCacheRef = useRef<Map<string, Promise<THREE.Group>>>(new Map());

  const inspectionRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    pivotGroup: THREE.Group;
    fitSize: number;
    entranceScale: number;
  } | null>(null);

  // Gesture refs
  const isPointerDownRef = useRef(false);
  const lastPointerPosRef = useRef({ x: 0, y: 0 });
  const lastPinchDistanceRef = useRef<number | null>(null);

  const getOrLoadModel = useCallback((geo: GeometryItem): Promise<THREE.Group> => {
    const existing = modelCacheRef.current.get(geo.id);
    if (existing) return existing;

    const loader = modelLoaderRef.current ?? new GLTFLoader();
    modelLoaderRef.current = loader;

    const promise = loadGlbModel(loader, geo.modelGlbPath).catch((err) => {
      if (modelCacheRef.current.get(geo.id) === promise) {
        modelCacheRef.current.delete(geo.id);
      }
      throw err;
    });
    modelCacheRef.current.set(geo.id, promise);
    return promise;
  }, []);

  const waitProcessingLoopIdle = useCallback(async (controller?: MindARController) => {
    if (!controller) return;
    controller.stopProcessVideo();
    if (processingLoopRunningRef.current) {
      await new Promise<void>((resolve) => {
        const timeoutId = window.setTimeout(() => {
          processingLoopRunningRef.current = false;
          resolve();
        }, 450);
        processIdleWaitersRef.current.push(() => {
          window.clearTimeout(timeoutId);
          resolve();
        });
      });
    }
    await waitAnimationFrames(2);
  }, []);

  const mountLockedGeometry = useCallback(
    async (geo: GeometryItem) => {
      const inspection = inspectionRef.current;
      if (!inspection) return;

      while (inspection.pivotGroup.children.length > 0) {
        inspection.pivotGroup.remove(inspection.pivotGroup.children[0]);
      }
      inspection.pivotGroup.rotation.set(DEFAULT_ROTATION_X, DEFAULT_ROTATION_Y, 0);
      inspection.entranceScale = 0.65;

      setModelError(null);
      setIsLoadingLockedModel(true);
      try {
        const sourceModel = await getOrLoadModel(geo);
        if (
          !isMountedRef.current ||
          !isLockedRef.current ||
          lockedGeoIdRef.current !== geo.id ||
          !inspectionRef.current
        ) {
          return;
        }
        const normalized = normalizeModelForInspection(sourceModel);
        inspectionRef.current.pivotGroup.add(normalized);
      } catch (err) {
        console.error(`Gagal menyiapkan model inspeksi ${geo.modelGlbPath}:`, err);
        if (
          isMountedRef.current &&
          isLockedRef.current &&
          lockedGeoIdRef.current === geo.id
        ) {
          setModelError("Model 3D gagal dimuat. Periksa koneksi lalu coba lagi.");
        }
      } finally {
        if (isMountedRef.current) {
          setIsLoadingLockedModel(false);
        }
      }
    },
    [getOrLoadModel]
  );

  const handleRetryModelLoad = useCallback(() => {
    const geoId = lockedGeoIdRef.current;
    if (!geoId) return;
    const geo = GEOMETRIES.find((item) => item.id === geoId);
    if (!geo) return;
    modelCacheRef.current.delete(geo.id);
    void mountLockedGeometry(geo);
  }, [mountLockedGeometry]);

  useImperativeHandle(
    ref,
    () => ({
      rescan: async () => {
        if (isRescanningRef.current) return;
        const instance = mindarRef.current;
        if (!instance) return;

        isRescanningRef.current = true;
        try {
          isLockedRef.current = false;
          lockedGeoIdRef.current = null;
          setIsLocked(false);
          setIsLoadingLockedModel(false);
          setModelError(null);

          if (inspectionRef.current) {
            const { pivotGroup } = inspectionRef.current;
            while (pivotGroup.children.length > 0) {
              pivotGroup.remove(pivotGroup.children[0]);
            }
            pivotGroup.rotation.set(DEFAULT_ROTATION_X, DEFAULT_ROTATION_Y, 0);
            inspectionRef.current.entranceScale = 1;
          }

          // Reset MindAR anchor states so even the same marker can fire onTargetFound again
          for (const anchor of instance.anchors) {
            anchor.visible = false;
            anchor.group.visible = false;
          }

          await waitProcessingLoopIdle(instance.controller);

          if (!isMountedRef.current || mindarRef.current !== instance) return;

          if (instance.video && instance.video.paused) {
            instance.video.play().catch(() => {});
          }

          if (instance.controller && instance.video) {
            processingLoopRunningRef.current = true;
            instance.controller.processVideo(instance.video);
          }

          onStatusChangeRef.current({ phase: "scanning" });
        } finally {
          isRescanningRef.current = false;
        }
      },
      resetTransform: () => {
        if (inspectionRef.current) {
          inspectionRef.current.pivotGroup.rotation.set(
            DEFAULT_ROTATION_X,
            DEFAULT_ROTATION_Y,
            0
          );
        }
        scaleFactorRef.current = 1;
        autoRotateRef.current = true;
        onScaleFactorChangeRef.current(1);
        onAutoRotateChangeRef.current(true);
      },
      retryInit: () => {
        isLockedRef.current = false;
        lockedGeoIdRef.current = null;
        setIsLocked(false);
        setIsLoadingLockedModel(false);
        setModelError(null);
        setInitEpoch((prev) => prev + 1);
      },
    }),
    [waitProcessingLoopIdle]
  );

  // 1. Initialize MindAR + Inspection Three.js Scene
  useEffect(() => {
    isMountedRef.current = true;
    isLockedRef.current = false;
    lockedGeoIdRef.current = null;
    isRescanningRef.current = false;
    processingLoopRunningRef.current = false;

    let isCancelled = false;
    let isDisposing = false;
    let mindarThree: MindARThreeInstance | null = null;
    let rendererCanvas: HTMLCanvasElement | null = null;
    const container = containerRef.current;
    let mountEl: HTMLDivElement | null = null;

    const handleWebGLContextLost = (event: Event) => {
      if (isDisposing || isCancelled) return;
      event.preventDefault();
      console.error("WebGL context lost on AR canvas.");
      onStatusChangeRef.current({
        phase: "error",
        errorTitle: "Tampilan 3D Terhenti",
        errorMessage:
          "Memori grafis perangkat terganggu. Ketuk tombol di bawah untuk memulai ulang kamera AR.",
      });
    };

    const cleanupMindAR = () => {
      isDisposing = true;
      window.removeEventListener("resize", handleResize);
      if (rendererCanvas) {
        rendererCanvas.removeEventListener("webglcontextlost", handleWebGLContextLost);
        rendererCanvas = null;
      }

      isLockedRef.current = false;
      lockedGeoIdRef.current = null;
      isRescanningRef.current = false;
      processingLoopRunningRef.current = false;
      processIdleWaitersRef.current.splice(0).forEach((resolve) => resolve());

      if (mindarThree) {
        try {
          mindarThree.renderer?.setAnimationLoop(null);
          if (mindarThree.controller && mindarThree.video?.srcObject) {
            mindarThree.stop();
          } else if (mindarThree.video?.srcObject) {
            const tracks = (mindarThree.video.srcObject as MediaStream).getTracks();
            tracks.forEach((track) => track.stop());
          }
          // Clear reference so MindAR's own unremovable window resize handler becomes a no-op
          mindarThree.video = undefined;
          mindarThree.controller?.dispose?.();
          mindarThree.renderer?.dispose?.();
          mindarThree.renderer?.forceContextLoss?.();
          mindarThree.ui?.loadingModal?.remove?.();
          mindarThree.ui?.scanningMask?.remove?.();
          mindarThree.ui?.compatibilityModal?.remove?.();
        } catch (e) {
          console.warn("Cleanup error (abaikan):", e);
        }
        mindarThree = null;
      }

      if (mindarRef.current) {
        mindarRef.current = null;
      }

      inspectionRef.current = null;
      modelCacheRef.current.clear();

      if (mountEl) {
        mountEl.remove();
        mountEl = null;
      }
    };

    const handleResize = () => {
      const targetContainer = containerRef.current;
      const inspection = inspectionRef.current;
      if (!targetContainer || !inspection) return;

      const w = targetContainer.clientWidth || window.innerWidth;
      const h = targetContainer.clientHeight || window.innerHeight;
      if (w <= 0 || h <= 0) return;

      const aspect = w / h;
      inspection.camera.aspect = aspect;
      inspection.camera.updateProjectionMatrix();
      inspection.fitSize = computeInspectionFitSize(aspect);
    };

    const init = async () => {
      try {
        if (!container || isCancelled) return;
        setIsLocked(false);
        setIsLoadingLockedModel(false);
        setModelError(null);
        onStatusChangeRef.current({ phase: "loading" });

        const isLocalhost =
          window.location.hostname === "localhost" ||
          window.location.hostname === "127.0.0.1";
        if (!window.isSecureContext && !isLocalhost) {
          onStatusChangeRef.current({
            phase: "error",
            errorTitle: "Koneksi Tidak Aman (HTTP)",
            errorMessage:
              "Akses kamera browser memerlukan koneksi HTTPS atau domain localhost.",
          });
          return;
        }

        if (!navigator.mediaDevices?.getUserMedia) {
          onStatusChangeRef.current({
            phase: "error",
            errorTitle: "Kamera Tidak Didukung",
            errorMessage:
              "Browser atau perangkat ini tidak mendukung akses kamera WebRTC. Coba gunakan Chrome atau Safari terbaru.",
          });
          return;
        }

        mountEl = document.createElement("div");
        mountEl.dataset.mindarContainer = "true";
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
          uiScanning: "no",
          uiError: "no",
        }) as MindARThreeInstance;
        mindarThree = instance;
        mindarRef.current = instance;

        const { renderer, scene, camera } = instance;
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        rendererCanvas = renderer.domElement;
        rendererCanvas.addEventListener("webglcontextlost", handleWebGLContextLost);
        configureMindARLayers(instance);
        addSceneLighting(scene);

        // Setup standalone inspection scene & camera so locked 3D objects stay centered
        // independently of MindAR's marker matrix & near-plane scale.
        const w = container.clientWidth || window.innerWidth;
        const h = container.clientHeight || window.innerHeight;
        const aspect = w / Math.max(h, 1);

        const inspectionScene = new THREE.Scene();
        addSceneLighting(inspectionScene);

        const inspectionCamera = new THREE.PerspectiveCamera(
          INSPECTION_CAMERA_FOV,
          aspect,
          0.1,
          100
        );
        inspectionCamera.position.set(0, 0, INSPECTION_CAMERA_Z);
        inspectionCamera.lookAt(0, 0, 0);

        const pivotGroup = new THREE.Group();
        pivotGroup.rotation.set(DEFAULT_ROTATION_X, DEFAULT_ROTATION_Y, 0);
        inspectionScene.add(pivotGroup);

        inspectionRef.current = {
          scene: inspectionScene,
          camera: inspectionCamera,
          pivotGroup,
          fitSize: computeInspectionFitSize(aspect),
          entranceScale: 1,
        };

        window.addEventListener("resize", handleResize);

        // Preload all GLB models and attach cloned previews to MindAR anchors
        GEOMETRIES.forEach((geo) => {
          const anchor = instance.addAnchor(geo.targetIndex);

          void getOrLoadModel(geo)
            .then((loadedScene) => {
              if (isCancelled || mindarRef.current !== instance) return;
              const anchorCopy = loadedScene.clone(true);
              const wrapper = normalizeModelForAnchor(anchorCopy);
              anchor.group.add(wrapper);
            })
            .catch((err) => {
              if (!isCancelled) {
                console.warn(`Preload model ${geo.modelGlbPath} tertunda/gagal:`, err);
              }
            });

          anchor.onTargetFound = () => {
            if (isCancelled || isLockedRef.current || isRescanningRef.current) return;

            // Lock onto detected geometry and decouple completely from marker tracking
            isLockedRef.current = true;
            lockedGeoIdRef.current = geo.id;

            instance.controller?.stopProcessVideo();
            for (const a of instance.anchors) {
              a.visible = false;
              a.group.visible = false;
            }

            setIsLocked(true);
            onTargetLockedRef.current(geo);
            onStatusChangeRef.current({ phase: "locked" });
            void mountLockedGeometry(geo);
          };

          // Intentionally do nothing onTargetLost because the 3D model is decoupled once locked
          anchor.onTargetLost = () => {};
        });

        processingLoopRunningRef.current = true;
        await instance.start();
        if (isCancelled) {
          cleanupMindAR();
          return;
        }

        if (instance.controller) {
          const origOnUpdate = instance.controller.onUpdate;
          instance.controller.onUpdate = (data) => {
            origOnUpdate?.(data);
            if (data.type === "processDone" && !instance.controller?.processingVideo) {
              processingLoopRunningRef.current = false;
              processIdleWaitersRef.current.splice(0).forEach((resolve) => resolve());
            }
          };
        }

        configureMindARLayers(instance);

        if (instance.video?.play) {
          instance.video.play().catch(() => {});
        }

        // Recompute aspect once video/container layout settles
        handleResize();
        onStatusChangeRef.current({ phase: "scanning" });

        renderer.setAnimationLoop(() => {
          if (isLockedRef.current && inspectionRef.current) {
            const insp = inspectionRef.current;

            if (autoRotateRef.current && !isPointerDownRef.current) {
              insp.pivotGroup.rotation.y += 0.01;
            }

            // Smooth pop-in entrance animation on first lock
            if (insp.entranceScale < 1) {
              insp.entranceScale = Math.min(
                1,
                insp.entranceScale + (1 - insp.entranceScale) * 0.22 + 0.008
              );
            }

            const finalScale =
              insp.fitSize * scaleFactorRef.current * insp.entranceScale;
            insp.pivotGroup.scale.setScalar(finalScale);

            renderer.render(insp.scene, insp.camera);
          } else {
            renderer.render(scene, camera);
          }
        });
      } catch (error: unknown) {
        console.error("Error AR:", error);
        if (!isCancelled) {
          const message =
            error instanceof Error && error.message
              ? error.message
              : "Pastikan izin kamera diberikan di browser lalu coba lagi.";
          onStatusChangeRef.current({
            phase: "error",
            errorTitle: "Gagal Membuka Kamera AR",
            errorMessage: message,
          });
        }
      }
    };

    // Defer 1 tick so React StrictMode's immediate unmount cancels the first init
    // before MindARThree/getUserMedia is invoked twice.
    const timerId = window.setTimeout(() => {
      void init();
    }, 0);

    return () => {
      isCancelled = true;
      isMountedRef.current = false;
      window.clearTimeout(timerId);
      cleanupMindAR();
    };
  }, [getOrLoadModel, initEpoch, mountLockedGeometry]);

  // 2. Interactive Pointer & Touch Gestures for Locked 3D Model
  useEffect(() => {
    const el = interactionRef.current;
    if (!el || !isLocked) return;

    const pauseAutoRotate = () => {
      if (autoRotateRef.current) {
        autoRotateRef.current = false;
        onAutoRotateChangeRef.current(false);
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === "touch" || e.button !== 0) return;
      isPointerDownRef.current = true;
      lastPointerPosRef.current = { x: e.clientX, y: e.clientY };
      pauseAutoRotate();
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      if (!isPointerDownRef.current || !inspectionRef.current) return;
      const dx = e.clientX - lastPointerPosRef.current.x;
      const dy = e.clientY - lastPointerPosRef.current.y;
      lastPointerPosRef.current = { x: e.clientX, y: e.clientY };

      inspectionRef.current.pivotGroup.rotation.y += dx * 0.0085;
      inspectionRef.current.pivotGroup.rotation.x += dy * 0.0085;
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      isPointerDownRef.current = false;
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      pauseAutoRotate();
      const delta = e.deltaY < 0 ? 0.12 : -0.12;
      const next = clampScale(scaleFactorRef.current + delta);
      scaleFactorRef.current = next;
      onScaleFactorChangeRef.current(next);
    };

    const onTouchStart = (e: TouchEvent) => {
      pauseAutoRotate();
      if (e.touches.length === 1) {
        isPointerDownRef.current = true;
        lastPointerPosRef.current = {
          x: e.touches[0].clientX,
          y: e.touches[0].clientY,
        };
      } else if (e.touches.length === 2) {
        isPointerDownRef.current = false;
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        lastPinchDistanceRef.current = Math.hypot(dx, dy);
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 1 && isPointerDownRef.current && inspectionRef.current) {
        e.preventDefault();
        const dx = e.touches[0].clientX - lastPointerPosRef.current.x;
        const dy = e.touches[0].clientY - lastPointerPosRef.current.y;
        lastPointerPosRef.current = {
          x: e.touches[0].clientX,
          y: e.touches[0].clientY,
        };
        inspectionRef.current.pivotGroup.rotation.y += dx * 0.0085;
        inspectionRef.current.pivotGroup.rotation.x += dy * 0.0085;
      } else if (e.touches.length === 2 && lastPinchDistanceRef.current !== null) {
        e.preventDefault();
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const currentDist = Math.hypot(dx, dy);
        const distDelta = currentDist - lastPinchDistanceRef.current;
        lastPinchDistanceRef.current = currentDist;

        const next = clampScale(scaleFactorRef.current + distDelta * 0.006);
        scaleFactorRef.current = next;
        onScaleFactorChangeRef.current(next);
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length === 0) {
        isPointerDownRef.current = false;
        lastPinchDistanceRef.current = null;
      } else if (e.touches.length === 1) {
        lastPinchDistanceRef.current = null;
        lastPointerPosRef.current = {
          x: e.touches[0].clientX,
          y: e.touches[0].clientY,
        };
        isPointerDownRef.current = true;
      }
    };

    el.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("touchstart", onTouchStart, { passive: false });
    el.addEventListener("touchmove", onTouchMove, { passive: false });
    el.addEventListener("touchend", onTouchEnd);
    el.addEventListener("touchcancel", onTouchEnd);

    return () => {
      isPointerDownRef.current = false;
      lastPinchDistanceRef.current = null;
      el.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("touchend", onTouchEnd);
      el.removeEventListener("touchcancel", onTouchEnd);
    };
  }, [isLocked]);

  return (
    <div className="relative w-full h-dvh overflow-hidden bg-slate-950 select-none">
      {/* MindAR Live Camera & WebGL Canvas Mount */}
      <div
        ref={containerRef}
        className="absolute inset-0 w-full h-full z-0 isolate overflow-hidden"
      />

      {/* Subtle top/bottom vignette for HUD legibility */}
      <div className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-b from-black/45 via-transparent to-black/55" />

      {/* Dedicated Gesture Capture Layer (Active only when 3D model is locked) */}
      <div
        ref={interactionRef}
        className={cn(
          "absolute inset-0 z-20",
          isLocked
            ? "pointer-events-auto touch-none cursor-grab active:cursor-grabbing"
            : "pointer-events-none"
        )}
      />

      {/* Brief spinner if GLB model is still streaming right when marker locks */}
      {isLocked && isLoadingLockedModel && (
        <div className="pointer-events-none absolute inset-0 z-25 flex items-center justify-center">
          <div className="flex items-center gap-2 rounded-full border-2 border-[#1E293B] bg-[#FFFDF5] px-4 py-2 text-xs font-bold text-foreground shadow-[3px_3px_0px_#1E293B]">
            <div className="size-4 rounded-full border-2 border-[#8B5CF6]/30 border-t-[#8B5CF6] animate-spin" />
            <span>Memuat model 3D...</span>
          </div>
        </div>
      )}

      {/* Retry card if GLB model fails to load on slow or flaky mobile connections */}
      {isLocked && !isLoadingLockedModel && modelError && (
        <div className="absolute inset-0 z-25 flex items-center justify-center p-6 pointer-events-none">
          <div className="pointer-events-auto max-w-xs w-full rounded-3xl border-2 border-[#1E293B] bg-[#FFFDF5] p-5 text-center shadow-[6px_6px_0px_#1E293B]">
            <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-2xl border-2 border-[#1E293B] bg-[#FBBF24] text-[#1E293B] shadow-[3px_3px_0px_#1E293B]">
              <AlertTriangle className="size-6" strokeWidth={2.5} />
            </div>
            <p className="font-heading text-sm font-black text-foreground">
              Model 3D Gagal Dimuat
            </p>
            <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
              {modelError}
            </p>
            <Button
              size="sm"
              variant="candyMint"
              onClick={handleRetryModelLoad}
              className="mt-4 w-full gap-1.5 text-xs font-bold"
            >
              <RefreshCw className="size-3.5" strokeWidth={2.5} />
              <span>Muat Ulang Model 3D</span>
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
