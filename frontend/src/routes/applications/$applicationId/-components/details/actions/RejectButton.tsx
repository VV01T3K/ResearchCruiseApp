import { XSquareIcon } from '@phosphor-icons/react';

import { Button } from '@/components/shared/Button';

type Props = {
  onReject: () => void;
  disabled: boolean;
};
export function RejectButton({ onReject, disabled }: Props) {
  return (
    <>
      <Button className="w-36 !justify-center lg:w-48" variant="danger" onClick={onReject} disabled={disabled}>
        <XSquareIcon className="h-4 w-4" />
        Odrzuć zgłoszenie
      </Button>
    </>
  );
}
