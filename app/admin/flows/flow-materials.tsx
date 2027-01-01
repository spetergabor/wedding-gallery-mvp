"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type TransitionStartFunction } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Maximize2, NotebookPen, Pencil, Trash2, Upload, X } from "lucide-react";
import { flowImageEdge, flowUploadLimit, type FlowGoal, type FlowNote, type FlowPhoto } from "@/lib/flow-project";
import { saveFlow } from "./actions";
import type { flowCopy } from "./copy";
import styles from "./flows.module.css";

type Copy = typeof flowCopy.hu;
const photoUrl = (photo: FlowPhoto) => "/api/admin/flows/photos/" + photo.id;

// Keep large camera files within the per-request budget before sending them.
// The server still decodes, validates and re-encodes every image.
async function uploadFile(file: File) {
  if (file.size <= flowUploadLimit) return file;
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return null;
  const image = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  try {
    const scale = Math.min(1, flowImageEdge / Math.max(image.width, image.height));
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.fillStyle = "white";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
  } finally {
    image.close();
  }
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
  return blob && blob.size <= flowUploadLimit ? new File([blob], file.name, { type: blob.type }) : null;
}

function PhotoViewer({ photos, initial, copy, close, remove }: {
  photos: FlowPhoto[];
  initial: number;
  copy: Copy;
  close: () => void;
  remove: (photo: FlowPhoto) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const [index, setIndex] = useState(initial);
  const [failed, setFailed] = useState(false);
  const photo = photos[index];
  const move = (offset: number) => {
    setFailed(false);
    setIndex((current) => (current + offset + photos.length) % photos.length);
  };
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    closeButton.current?.focus();
    return () => node.close();
  }, []);

  return (
    <dialog
      className={styles.viewer}
      ref={dialog}
      aria-label={copy.photos}
      onCancel={close}
      onKeyDown={(event) => {
        if (event.key === "ArrowLeft") move(-1);
        if (event.key === "ArrowRight") move(1);
      }}
      onClick={(event) => { if (event.target === event.currentTarget) close(); }}
    >
      <div className={styles.viewerBar}>
        <span aria-live="polite">{index + 1} / {photos.length}</span>
        <strong>{photo.filename}</strong>
        <button type="button" aria-label={copy.remove} onClick={() => { close(); remove(photo); }}>
          <Trash2 size={17} />
        </button>
        <button type="button" ref={closeButton} aria-label={copy.close} onClick={close}><X size={21} /></button>
      </div>
      <div className={styles.previewPhoto}>
        {failed ? <p role="alert">{copy.photoFailed}</p> : (
          <img key={photo.id} src={photoUrl(photo)} alt={photo.filename} onError={() => setFailed(true)} />
        )}
        {photos.length > 1 && (
          <>
            <button type="button" aria-label={copy.previousPhoto} onClick={() => move(-1)}><ChevronLeft /></button>
            <button type="button" aria-label={copy.nextPhoto} onClick={() => move(1)}><ChevronRight /></button>
          </>
        )}
      </div>
    </dialog>
  );
}

function NoteReader({ notes, index, copy, select, edit }: {
  notes: FlowNote[];
  index: number;
  copy: Copy;
  select: (id: string | null) => void;
  edit: (note: FlowNote) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const body = useRef<HTMLParagraphElement>(null);
  const note = notes[index];
  const move = (offset: number) => select(notes[(index + offset + notes.length) % notes.length].id);

  useLayoutEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);

  useLayoutEffect(() => {
    body.current!.scrollTop = 0;
    body.current!.focus({ preventScroll: true });
  }, [note.id]);

  return (
    <dialog
      ref={dialog}
      className={styles.noteReader}
      aria-label={copy.note}
      onCancel={() => select(null)}
      onClick={(event) => { if (event.target === event.currentTarget) select(null); }}
      onKeyDown={(event) => {
        if (notes.length < 2 || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return;
        if (event.key === "ArrowLeft") move(-1);
        if (event.key === "ArrowRight") move(1);
      }}
    >
      <header>
        <strong>{copy.note}</strong>
        <button type="button" onClick={() => { select(null); edit(note); }}>
          <Pencil size={15} />{copy.edit}
        </button>
        <button type="button" aria-label={copy.close} onClick={() => select(null)}><X size={20} /></button>
      </header>
      <p ref={body} tabIndex={0}>{note.body}</p>
      {notes.length > 1 && (
        <footer>
          <button type="button" aria-label={copy.previousNote} onClick={() => move(-1)}><ChevronLeft size={20} /></button>
          <span aria-live="polite">{index + 1} / {notes.length}</span>
          <button type="button" aria-label={copy.nextNote} onClick={() => move(1)}><ChevronRight size={20} /></button>
        </footer>
      )}
    </dialog>
  );
}

export function FlowMaterials({ workspace, projectId, goal, copy, pending, startTransition, editNote, removePhoto }: {
  workspace: string;
  projectId: string;
  goal: FlowGoal;
  copy: Copy;
  pending: boolean;
  startTransition: TransitionStartFunction;
  editNote: (note?: FlowNote) => void;
  removePhoto: (photo: FlowPhoto) => void;
}) {
  const picker = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [dragging, setDragging] = useState(false);
  const [viewer, setViewer] = useState<number | null>(null);
  const [readingId, setReadingId] = useState<string | null>(null);
  const noteIndex = goal.notes.findIndex((note) => note.id === readingId);
  const [progress, setProgress] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const upload = useCallback((files: File[]) => {
    if (!files.length || pending) return;
    setProgress("1 / " + files.length);
    setErrors([]);
    startTransition(async () => {
      const failures: string[] = [];
      for (const [index, file] of files.entries()) {
        if (index) setProgress((index + 1) + " / " + files.length);
        try {
          const prepared = await uploadFile(file).catch(() => null);
          if (!prepared) {
            failures.push(file.name + " · " + copy.invalidFile);
            continue;
          }
          const form = new FormData();
          form.set("op", "upload");
          form.set("workspace", workspace);
          form.set("projectId", projectId);
          form.set("goalId", goal.id);
          form.set("file", prepared);
          const result = await saveFlow(form);
          if (result.error) failures.push(file.name + " · " + copy[result.error]);
        } catch {
          failures.push(file.name + " · " + copy.failure);
        }
      }
      setErrors(failures);
      setProgress("");
      if (failures.length < files.length) router.refresh();
    });
  }, [pending, workspace, projectId, goal.id, copy, router, startTransition]);

  useEffect(() => {
    function paste(event: ClipboardEvent) {
      if (event.defaultPrevented || pending || document.querySelector("dialog[open]")) return;
      if (event.target instanceof Element && event.target.closest("input, textarea, [contenteditable]")) return;
      const images = Array.from(event.clipboardData?.files ?? []).filter((file) => file.type.startsWith("image/"));
      if (images.length) {
        event.preventDefault();
        upload(images);
      }
    }
    document.addEventListener("paste", paste);
    return () => document.removeEventListener("paste", paste);
  }, [pending, upload]);

  return (
    <section
      className={styles.materials}
      aria-label={copy.materials}
      data-dragging={dragging || undefined}
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        upload(Array.from(event.dataTransfer.files));
      }}
    >
      <div className={styles.row}>
        <div>
          <h4>{copy.materials}</h4>
          <p aria-live="polite">{progress ? copy.uploading + " · " + progress : copy.dropFiles + " " + copy.formats}</p>
        </div>
        <div className={styles.materialActions}>
          <button type="button" disabled={pending} onClick={() => editNote()}>
            <NotebookPen size={15} />{copy.addNote}
          </button>
          <button type="button" disabled={pending} onClick={() => picker.current?.click()}>
            <Upload size={15} />{copy.upload}
          </button>
          <input
            type="file"
            ref={picker}
            multiple
            hidden
            accept="image/jpeg,image/png,image/webp,.txt,.md"
            onChange={(event) => {
              upload(Array.from(event.target.files ?? []));
              event.target.value = "";
            }}
          />
        </div>
      </div>
      {errors.length > 0 && (
        <div role="alert">
          <strong>{copy.uploadFailed}</strong>
          {errors.map((error, i) => <p key={i}>{error}</p>)}
        </div>
      )}
      {goal.photos.length > 0 && (
        <div className={styles.photos}>
          {goal.photos.map((photo, i) => (
            <button type="button" key={photo.id} onClick={() => setViewer(i)} title={photo.filename}>
              <img src={photoUrl(photo) + "?size=thumb"} alt={photo.filename} loading="lazy" draggable={false} />
            </button>
          ))}
        </div>
      )}
      {goal.notes.length > 0 && (
        <div className={styles.notes}>
          {goal.notes.map((note) => (
            <article key={note.id}>
              <button
                type="button"
                className={styles.notePreview}
                aria-haspopup="dialog"
                aria-label={copy.openNote + " · " + note.body.slice(0, 80)}
                title={copy.openNote}
                onClick={() => setReadingId(note.id)}
              >
                <span>{note.body}</span>
                <Maximize2 size={14} aria-hidden="true" />
              </button>
              <button type="button" className={styles.icon} aria-label={copy.editNote} onClick={() => editNote(note)}>
                <Pencil size={14} />
              </button>
            </article>
          ))}
        </div>
      )}
      {noteIndex >= 0 && (
        <NoteReader notes={goal.notes} index={noteIndex} copy={copy} select={setReadingId} edit={editNote} />
      )}
      {viewer !== null && goal.photos[viewer] && (
        <PhotoViewer photos={goal.photos} initial={viewer} copy={copy} close={() => setViewer(null)} remove={removePhoto} />
      )}
    </section>
  );
}
