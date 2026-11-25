/**
 * Android hardware/gesture back coordination.
 *
 * The back button must feel native:
 *   1. an open modal/dialog closes first,
 *   2. an unsaved bill asks for confirmation instead of being silently lost,
 *   3. detail pages return to their list, top-level pages return to the
 *      dashboard, and pressing back twice on the dashboard exits the app.
 *
 * Modals and pages register here; the single Android listener (see
 * pages/AndroidBack.tsx) consumes the registry. Nothing here stores data.
 */

type ModalCloser = () => boolean;

const modalClosers: ModalCloser[] = [];

/**
 * Register a modal's close callback. Returns an unregister function. The most
 * recently opened modal is closed first, which matches the visual stack.
 */
export function registerModalCloser(closer: ModalCloser): () => void {
  modalClosers.push(closer);
  return () => {
    const index = modalClosers.lastIndexOf(closer);
    if (index >= 0) modalClosers.splice(index, 1);
  };
}

/** Close the top-most open modal. Returns true when something was closed. */
export function closeTopModal(): boolean {
  for (let i = modalClosers.length - 1; i >= 0; i--) {
    try {
      if (modalClosers[i]()) return true;
    } catch {
      /* keep trying lower modals */
    }
  }
  return false;
}

/** Number of currently open registered modals (used by tests). */
export function openModalCount(): number {
  return modalClosers.length;
}

type UnsavedCheck = () => boolean;

let unsavedCheck: UnsavedCheck | null = null;

/**
 * Register the page that owns unsaved input (the bill form). Returns an
 * unregister function.
 */
export function registerUnsavedCheck(check: UnsavedCheck): () => void {
  unsavedCheck = check;
  return () => {
    if (unsavedCheck === check) unsavedCheck = null;
  };
}

export function hasUnsavedWork(): boolean {
  try {
    return !!unsavedCheck?.();
  } catch {
    return false;
  }
}
