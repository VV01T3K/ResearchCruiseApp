import { Button } from '@/components/shared/Button';
import { Modal } from '@/components/shared/Modal';

type Props = {
  title: string;
  children?: React.ReactNode;
  confirmLabel: string;
  confirmVariant?: 'primary' | 'danger';
  isOpen: boolean;
  isPending: boolean;
  onConfirm: () => void;
  onClose: () => void;
};

export function ConfirmationModal({
  title,
  children,
  confirmLabel,
  confirmVariant = 'danger',
  isOpen,
  isPending,
  onConfirm,
  onClose,
}: Props) {
  return (
    <Modal title={title} isOpen={isOpen} onClose={onClose} dismissible={!isPending}>
      {children}
      <div className="mt-4 flex flex-row gap-4">
        <Button variant={confirmVariant} className="basis-2/3" onClick={onConfirm} loading={isPending}>
          {confirmLabel}
        </Button>
        <Button variant="primaryOutline" className="basis-1/3" onClick={onClose} disabled={isPending}>
          Anuluj
        </Button>
      </div>
    </Modal>
  );
}
