import { Table } from '@/integrations/tanstack/table/features';

import { Button } from '@/components/shared/Button';

type Props<T extends object> = {
  table: Table<T>;
  compact?: boolean;
  onClear?: () => void;
};
export function TableClearFiltersButton<T extends object>({ table, compact, onClear }: Props<T>) {
  function isAnyFilterActive() {
    return table.getAllColumns().some((column) => column.getIsFiltered());
  }

  if (compact && !isAnyFilterActive()) return null;

  return (
    <Button
      key="clearFiltersBtn"
      size={compact ? 'xs' : undefined}
      className={compact ? 'shrink-0' : undefined}
      onClick={() => {
        table.resetColumnFilters();
        onClear?.();
      }}
      variant="primaryOutline"
      disabled={!isAnyFilterActive()}
    >
      Wyczyść filtry
    </Button>
  );
}
