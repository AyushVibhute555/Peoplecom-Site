import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import type {
  CanvasTexture,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  WebGLRenderer,
} from "three";
import "./Gallery3D.css";

type GalleryItem = {
  src: string;
  alt: string;
  title?: string;
};

type Gallery3DProps = {
  items: GalleryItem[];
  headingRef: RefObject<HTMLHeadingElement | null>;
  reduced: boolean;
  scrollPerSlide?: number;
};

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

function drawWrappedLabel(
  context: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
) {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";

  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (line && context.measureText(candidate).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }

  if (line) lines.push(line);
  lines.forEach((value, index) =>
    context.fillText(value, x, y + (index - (lines.length - 1) / 2) * lineHeight, maxWidth),
  );
}

function StaticGallery({ items }: { items: GalleryItem[] }) {
  return (
    <div className="container bw-static" role="list">
      {items.map((item) => (
        <figure key={`${item.src}-${item.alt}`} role="listitem">
          <img src={item.src} alt={item.alt} loading="lazy" decoding="async" />
          {item.title ? <figcaption>{item.title}</figcaption> : null}
        </figure>
      ))}
    </div>
  );
}

export function Gallery3D({ items, headingRef, reduced, scrollPerSlide = 9 / 7 }: Gallery3DProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  useLayoutEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (reduced || items.length < 2 || !stage || !canvas) return;

    let renderer: WebGLRenderer | null = null;
    let scene: Scene | null = null;
    let camera: PerspectiveCamera | null = null;
    let geometry: PlaneGeometry | null = null;
    let material: MeshBasicMaterial | null = null;
    let texture: CanvasTexture | null = null;
    let textureCanvas: HTMLCanvasElement | null = null;
    let drawFrame: ((progress: number) => void) | null = null;
    let currentProgress = 0;
    let resizeTimeout: number | undefined;
    let cancelled = false;
    let observer: IntersectionObserver | undefined;
    let revertContext: (() => void) | null = null;
    let refreshScrollTrigger: (() => void) | null = null;

    const cleanupScene = () => {
      drawFrame = null;
      geometry?.dispose();
      material?.dispose();
      texture?.dispose();
      if (renderer) {
        renderer.dispose();
        renderer.forceContextLoss();
      }
      renderer = null;
      scene = null;
      camera = null;
      geometry = null;
      material = null;
      texture = null;
      if (textureCanvas) {
        textureCanvas.width = 0;
        textureCanvas.height = 0;
      }
      textureCanvas = null;
    };

    const resize = () => {
      if (resizeTimeout !== undefined) window.clearTimeout(resizeTimeout);
      resizeTimeout = window.setTimeout(() => {
        resizeTimeout = undefined;
        if (renderer) {
          const width = stage.clientWidth;
          const height = stage.clientHeight;
          if (width > 0 && height > 0) {
            renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
            renderer.setSize(width, height, false);
            if (camera) {
              camera.aspect = width / height;
              camera.updateProjectionMatrix();
            }
            drawFrame?.(currentProgress);
          }
        }
        refreshScrollTrigger?.();
      }, 250);
    };

    const initialize = async () => {
      try {
        const THREE = await import("three");
        if (cancelled) return;

        try {
          renderer = new THREE.WebGLRenderer({
            canvas,
            antialias: true,
            powerPreference: "high-performance",
          });
        } catch {
          if (!cancelled) setWebglFailed(true);
          return;
        }

        const maxTextureSize = Math.min(8192, renderer.capabilities.maxTextureSize);
        const requestedWidth = Math.round(2048 * Math.min(1, 7 / items.length));
        const requestedHeight = Math.round(8192 * Math.min(1, items.length / 7));
        const textureScale = Math.min(
          1,
          maxTextureSize / requestedWidth,
          maxTextureSize / requestedHeight,
        );
        const textureWidth = Math.max(1, Math.floor(requestedWidth * textureScale));
        const textureHeight = Math.max(1, Math.floor(requestedHeight * textureScale));
        const fontSize = Math.round((180 * textureWidth) / 2048);
        const headingStyle = getComputedStyle(headingRef.current ?? stage);
        const fontWeight = headingStyle.fontWeight || "800";
        const fontFamily = headingStyle.fontFamily || "Archivo, Arial, sans-serif";
        const headingFont = `${fontWeight} ${fontSize}px ${fontFamily}`;
        const loadedImages = await Promise.all(items.map((item) => loadImage(item.src)));
        if (document.fonts?.load) await document.fonts.load(headingFont);
        else if (document.fonts) await document.fonts.ready;
        if (cancelled) return;

        const width = stage.clientWidth;
        const height = stage.clientHeight;
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(width, height, false);

        const ink = getComputedStyle(stage).getPropertyValue("--bw-ink").trim() || "#0A1418";
        const teal = getComputedStyle(stage).getPropertyValue("--bw-teal").trim() || "#00A6BE";
        const paper = getComputedStyle(stage).getPropertyValue("--bw-paper").trim() || "#F3F0E8";
        scene = new THREE.Scene();
        renderer.setClearColor(new THREE.Color(ink));

        camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
        const parentWidth = 20;
        const parentHeight = 75;
        const curvature = 35;
        geometry = new THREE.PlaneGeometry(parentWidth, parentHeight, 200, 200);
        const positions = geometry.getAttribute("position");
        for (let i = 0; i < positions.count; i++) {
          const y = positions.getY(i);
          const distanceFromCenter = Math.abs(y / (parentHeight / 2));
          positions.setZ(i, Math.pow(distanceFromCenter, 2) * curvature);
        }
        geometry.computeVertexNormals();

        const slideHeight = 15;
        const gap = 0.5;
        const cycleHeight = items.length * (slideHeight + gap);
        textureCanvas = document.createElement("canvas");
        textureCanvas.width = textureWidth;
        textureCanvas.height = textureHeight;
        const drawingContext = textureCanvas.getContext("2d", {
          alpha: false,
          willReadFrequently: false,
        });
        if (!drawingContext)
          throw new Error("Unable to create the gallery texture canvas context.");

        texture = new THREE.CanvasTexture(textureCanvas);
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.RepeatWrapping;
        texture.minFilter = THREE.LinearFilter;
        texture.magFilter = THREE.LinearFilter;
        texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());

        material = new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide });
        const parentMesh = new THREE.Mesh(geometry, material);
        parentMesh.position.set(0, 0, 0);
        parentMesh.rotation.x = THREE.MathUtils.degToRad(-20);
        parentMesh.rotation.y = THREE.MathUtils.degToRad(20);
        scene.add(parentMesh);

        const distance = 17.5;
        const heightOffset = 5;
        const offsetX = distance * Math.sin(THREE.MathUtils.degToRad(20));
        const offsetZ = distance * Math.cos(THREE.MathUtils.degToRad(20));
        camera.position.set(offsetX, heightOffset, offsetZ);
        camera.lookAt(0, -2, 0);
        camera.rotation.z = THREE.MathUtils.degToRad(-5);

        const drawTexture = () => {
          if (!texture || !textureCanvas) return;
          drawingContext.fillStyle = ink;
          drawingContext.fillRect(0, 0, textureCanvas.width, textureCanvas.height);
          drawingContext.font = headingFont;
          drawingContext.textAlign = "center";
          drawingContext.textBaseline = "middle";
          const extraSlides = 2;

          for (let i = -extraSlides; i < items.length + extraSlides; i++) {
            const slideY = -i * (slideHeight + gap);
            const textureY = (slideY / cycleHeight) * textureCanvas.height;
            let wrappedY = textureY % textureCanvas.height;
            if (wrappedY < 0) wrappedY += textureCanvas.height;
            const slideIndex = ((-i % items.length) + items.length) % items.length;
            const item = items[slideIndex];
            if (!item) continue;
            const slideRect = {
              x: textureCanvas.width * 0.05,
              y: wrappedY,
              width: textureCanvas.width * 0.9,
              height: (slideHeight / cycleHeight) * textureCanvas.height,
            };
            const image = loadedImages[slideIndex];

            drawingContext.save();
            drawingContext.beginPath();
            drawingContext.roundRect(slideRect.x, slideRect.y, slideRect.width, slideRect.height);
            drawingContext.clip();
            if (image) {
              const imageAspect = image.width / image.height;
              const rectAspect = slideRect.width / slideRect.height;
              let drawWidth: number;
              let drawHeight: number;
              let drawX: number;
              let drawY: number;

              if (imageAspect > rectAspect) {
                drawHeight = slideRect.height;
                drawWidth = drawHeight * imageAspect;
                drawX = slideRect.x + (slideRect.width - drawWidth) / 2;
                drawY = slideRect.y;
              } else {
                drawWidth = slideRect.width;
                drawHeight = drawWidth / imageAspect;
                drawX = slideRect.x;
                drawY = slideRect.y + (slideRect.height - drawHeight) / 2;
              }
              drawingContext.drawImage(image, drawX, drawY, drawWidth, drawHeight);
              const title = item.title;
              if (title) {
                drawingContext.fillStyle = paper;
                drawingContext.fillText(
                  title,
                  textureCanvas.width / 2,
                  wrappedY + slideRect.height / 2,
                );
              }
            } else {
              drawingContext.fillStyle = teal;
              drawingContext.fillRect(slideRect.x, slideRect.y, slideRect.width, slideRect.height);
              drawingContext.fillStyle = paper;
              drawingContext.font = `500 ${Math.max(28, Math.round(fontSize * 0.28))}px ${fontFamily}`;
              drawWrappedLabel(
                drawingContext,
                item.alt,
                textureCanvas.width / 2,
                wrappedY + slideRect.height / 2,
                slideRect.width * 0.86,
                Math.max(34, fontSize * 0.34),
              );
              drawingContext.font = headingFont;
            }
            drawingContext.restore();
          }

          texture.needsUpdate = true;
        };

        const renderFrame = (progress: number) => {
          if (!renderer || !scene || !camera || !texture) return;
          texture.offset.y = -progress;
          renderer.render(scene, camera);
        };
        drawTexture();
        drawFrame = renderFrame;

        if (!cancelled) renderFrame(currentProgress);
      } catch (error) {
        cleanupScene();
        if (!cancelled) {
          console.error("Unable to initialize the 3D team gallery.", error);
          setWebglFailed(true);
        }
      }
    };

    const activate = async () => {
      try {
        const { setupGSAP } = await import("@/lib/gsap-setup");
        if (cancelled) return;
        const { gsap, ScrollTrigger } = setupGSAP();
        const context = gsap.context(() => {
          ScrollTrigger.create({
            trigger: stage,
            start: "top top",
            end: () => `+=${items.length * scrollPerSlide * window.innerHeight}`,
            pin: stage,
            invalidateOnRefresh: true,
            onUpdate: (self) => {
              currentProgress = self.progress;
              drawFrame?.(currentProgress);
            },
            onRefresh: (self) => {
              currentProgress = self.progress;
              drawFrame?.(currentProgress);
            },
          });
        }, stage);
        revertContext = () => context.revert();
        refreshScrollTrigger = () => ScrollTrigger.refresh();
        ScrollTrigger.sort();
        ScrollTrigger.refresh();
        window.addEventListener("resize", resize);

        if ("IntersectionObserver" in window) {
          observer = new IntersectionObserver(
            (entries) => {
              if (entries.some((entry) => entry.isIntersecting)) {
                observer?.disconnect();
                void initialize();
              }
            },
            { rootMargin: "150% 0px" },
          );
          observer.observe(stage);
        } else {
          void initialize();
        }
      } catch (error) {
        if (!cancelled) {
          console.error("Unable to activate the 3D team gallery.", error);
          setWebglFailed(true);
        }
      }
    };
    void activate();

    return () => {
      cancelled = true;
      observer?.disconnect();
      window.removeEventListener("resize", resize);
      if (resizeTimeout !== undefined) window.clearTimeout(resizeTimeout);
      revertContext?.();
      cleanupScene();
    };
  }, [headingRef, items, reduced, scrollPerSlide]);

  if (reduced || webglFailed || items.length < 2) return <StaticGallery items={items} />;

  return (
    <div
      ref={stageRef}
      className="bw-stage"
      role="img"
      aria-label={items.map((item) => item.alt).join(". ")}
    >
      <canvas ref={canvasRef} className="bw-canvas" aria-hidden="true" />
      <div className="bw-vignette" aria-hidden="true" />
    </div>
  );
}
