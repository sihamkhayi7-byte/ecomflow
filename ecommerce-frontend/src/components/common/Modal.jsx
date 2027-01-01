import { useLayoutEffect, useRef } from 'react';
import { X } from 'lucide-react';

const Modal = ({ open, onClose, title, size = 'md', footer, children }) => {
  const dialogRef = useRef(null);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return undefined;
    dialog.showModal();
    return () => dialog.close();
  }, [open]);

  if (!open) return null;

  const sizeClass = size === 'lg' ? 'ef-modal-lg' : size === 'sm' ? 'ef-modal-sm' : '';

  return (
    <dialog
      ref={dialogRef}
      className="ef-modal-backdrop"
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        onClose?.();
      }}
    >
      <div className={`ef-modal ${sizeClass}`}>
        <div className="ef-modal-header">
          <h3 className="ef-modal-title">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="ef-btn ef-btn-ghost ef-btn-icon"
            aria-label="Fermer"
          >
            <X size={18} />
          </button>
        </div>
        <div className="ef-modal-body">{children}</div>
        {footer && <div className="ef-modal-footer">{footer}</div>}
      </div>
      <button
        type="button"
        className="ef-modal-dismiss"
        tabIndex={-1}
        aria-label="Fermer en dehors de la fenêtre"
        onClick={onClose}
      />
    </dialog>
  );
};

export default Modal;
