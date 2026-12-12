"use client";

import * as React from "react";

export type ComposerImage = {
  id: string;
  file: File;
  url: string;
  name: string;
};

export type RejectReason = "limit" | "type" | "size";

export type FileRejection = { reason: RejectReason; files: File[] };

export type AddFilesResult = {
  accepted: ComposerImage[];
  rejected: FileRejection[];
};

export type FilePipelineOptions = {
  maxImages: number;
  maxFileSize: number;
  images?: ComposerImage[];
  onImagesChange?: (images: ComposerImage[]) => void;
  onRejected?: (rejection: FileRejection) => void;
};

const makeId = () => {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
};

/**
 * Owns image intake: validation, caps, object URLs, decode readiness and
 * rejection reasons. Object URLs are revoked on removal, reset and unmount.
 */
export function useFilePipeline({
  maxImages,
  maxFileSize,
  images: controlledImages,
  onImagesChange,
  onRejected,
}: FilePipelineOptions) {
  const [internalImages, setInternalImages] = React.useState<ComposerImage[]>(
    [],
  );
  const images = controlledImages ?? internalImages;

  const [pendingIds, setPendingIds] = React.useState<ReadonlySet<string>>(
    () => new Set(),
  );

  const imagesRef = React.useRef(images);
  imagesRef.current = images;
  const controlledRef = React.useRef(controlledImages !== undefined);
  controlledRef.current = controlledImages !== undefined;
  const onImagesChangeRef = React.useRef(onImagesChange);
  onImagesChangeRef.current = onImagesChange;
  const onRejectedRef = React.useRef(onRejected);
  onRejectedRef.current = onRejected;
  const limitsRef = React.useRef({ maxImages, maxFileSize });
  limitsRef.current = { maxImages, maxFileSize };

  const createdUrlsRef = React.useRef<Set<string>>(new Set());
  const aliveRef = React.useRef(true);

  React.useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      createdUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      createdUrlsRef.current.clear();
    };
  }, []);

  const commit = React.useCallback((next: ComposerImage[]) => {
    if (!controlledRef.current) setInternalImages(next);
    onImagesChangeRef.current?.(next);
  }, []);

  const releaseUrl = React.useCallback((image: ComposerImage) => {
    if (!createdUrlsRef.current.has(image.url)) return;
    URL.revokeObjectURL(image.url);
    createdUrlsRef.current.delete(image.url);
  }, []);

  const dropPending = React.useCallback((id: string) => {
    setPendingIds((previous) => {
      if (!previous.has(id)) return previous;
      const next = new Set(previous);
      next.delete(id);
      return next;
    });
  }, []);

  const remove = React.useCallback(
    (id: string) => {
      const target = imagesRef.current.find((image) => image.id === id);
      if (!target) return;
      releaseUrl(target);
      dropPending(id);
      commit(imagesRef.current.filter((image) => image.id !== id));
    },
    [commit, dropPending, releaseUrl],
  );

  const reset = React.useCallback(() => {
    imagesRef.current.forEach(releaseUrl);
    setPendingIds((previous) => (previous.size === 0 ? previous : new Set()));
    commit([]);
  }, [commit, releaseUrl]);

  const addFiles = React.useCallback(
    (incoming: File[] | FileList): AddFilesResult => {
      const { maxImages: cap, maxFileSize: sizeCap } = limitsRef.current;
      const files = Array.from(incoming);
      const accepted: ComposerImage[] = [];
      const rejectedMap = new Map<RejectReason, File[]>();
      const reject = (reason: RejectReason, file: File) => {
        const bucket = rejectedMap.get(reason);
        if (bucket) bucket.push(file);
        else rejectedMap.set(reason, [file]);
      };

      const next = [...imagesRef.current];

      for (const file of files) {
        if (!file.type.startsWith("image/")) {
          reject("type", file);
          continue;
        }
        if (file.size > sizeCap) {
          reject("size", file);
          continue;
        }
        if (next.length >= cap) {
          reject("limit", file);
          continue;
        }

        const url = URL.createObjectURL(file);
        createdUrlsRef.current.add(url);
        const record: ComposerImage = {
          id: makeId(),
          file,
          url,
          name: file.name || "image",
        };
        next.push(record);
        accepted.push(record);
        setPendingIds((previous) => new Set(previous).add(record.id));

        // Decode before showing; a corrupt image is dropped and reported.
        const probe = new Image();
        probe.src = url;
        probe
          .decode()
          .then(() => {
            if (aliveRef.current) dropPending(record.id);
          })
          .catch(() => {
            if (!aliveRef.current) return;
            releaseUrl(record);
            dropPending(record.id);
            const current = imagesRef.current;
            if (current.some((image) => image.id === record.id)) {
              commit(current.filter((image) => image.id !== record.id));
            }
            onRejectedRef.current?.({ reason: "type", files: [file] });
          });
      }

      if (accepted.length > 0) commit(next);

      const rejected: FileRejection[] = Array.from(
        rejectedMap,
        ([reason, groupedFiles]) => ({ reason, files: groupedFiles }),
      );
      rejected.forEach((rejection) => onRejectedRef.current?.(rejection));

      return { accepted, rejected };
    },
    [commit, dropPending, releaseUrl],
  );

  return { images, pendingIds, addFiles, remove, reset };
}
