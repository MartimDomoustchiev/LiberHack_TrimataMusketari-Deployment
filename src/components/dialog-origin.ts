/**
 * Opens a modal dialog so it grows from the button that opened it (origin awareness): the dialog is centred by the
 * browser, so the point to grow from is the trigger's centre, measured from the dialog's own top left corner.
 */
export function openDialogFrom(dialog: HTMLDialogElement | null, trigger: Element | null) {
  if (!dialog) return;
  dialog.showModal();
  if (!trigger) return;
  const t = trigger.getBoundingClientRect();
  const d = dialog.getBoundingClientRect();
  dialog.style.setProperty("--origin", `${Math.round(t.left + t.width / 2 - d.left)}px ${Math.round(t.top + t.height / 2 - d.top)}px`);
}
