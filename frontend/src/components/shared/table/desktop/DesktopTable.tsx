import { FlexRender } from '@tanstack/react-table';
import { useRef } from 'react';

import { hasErrors } from '@/components/inputs/invalidInput';
import { RequiredAsterisk } from '@/components/shared/inputs/parts/InputLabel';
import { TableClearFiltersButton } from '@/components/shared/table/common/TableClearFiltersButton';
import { TableInfiniteScrollTrigger } from '@/components/shared/table/common/TableInfiniteScrollTrigger';
import { TableProps } from '@/components/shared/table/common/tableProps';
import { DesktopTableHeader } from '@/integrations/tanstack/table/DesktopTableHeader';
import { TableActiveFilters } from '@/integrations/tanstack/table/TableActiveFilters';
import { TableBody } from '@/integrations/tanstack/table/TableBody';
import { cn } from '@/lib/utils';

export function DesktopTable<T extends object>({
  table,
  buttons,
  emptyTableMessage = 'Lista jest pusta',
  showRequiredAsterisk,
  errors,
  infiniteScroll,
  virtualized,
  className,
}: TableProps<T>) {
  const defaultButtons: React.ReactNode[] = [<TableClearFiltersButton key="clearFiltersBtn" table={table} />];
  const allButtons = buttons ? buttons(defaultButtons, table) : defaultButtons;
  const hasOwnButtons = allButtons.some((button) => !defaultButtons.includes(button));
  const headerRef = useRef<HTMLTableSectionElement>(null);
  const rows = table.getRowModel().rows;
  const hiddenByFilters = table.options.manualFiltering
    ? table.atoms.columnFilters.get().length > 0
    : table.getPreFilteredRowModel().rows.length > 0;
  const headerRowCount = table.getHeaderGroups().length;

  return (
    <div className={cn('mt-2 pt-2', className)} data-toolbarless-table={allButtons.length === 0 || undefined}>
      {allButtons.length > 0 && !hasOwnButtons && (
        <div className="mb-1.5 flex min-h-8.5 items-center gap-4">
          <TableActiveFilters table={table} />
          <TableClearFiltersButton
            table={table}
            compact
            onClear={() => headerRef.current?.querySelector('button')?.focus()}
          />
        </div>
      )}
      {hasOwnButtons && (
        <div className="mb-4 flex flex-wrap items-center justify-end gap-4">
          <TableActiveFilters table={table} />
          {allButtons}
        </div>
      )}
      <div className="-mx-1 overflow-x-auto px-1">
        <table
          className={cn('min-w-full table-fixed border-collapse', virtualized && 'w-full')}
          aria-rowcount={virtualized ? (infiniteScroll?.hasNextPage ? -1 : rows.length + headerRowCount) : undefined}
        >
          <colgroup>
            {table.getAllColumns().map((column) => (
              <col
                key={column.id}
                style={{ width: virtualized ? `${column.getSize()}px` : `${column.columnDef.size}%` }}
              />
            ))}
          </colgroup>
          <thead ref={headerRef}>
            {table.getHeaderGroups().map((headerGroup) => {
              return (
                <tr key={headerGroup.id}>
                  {headerGroup.headers.map((header) => (
                    <DesktopTableHeader key={header.id} header={header}>
                      <FlexRender header={header} />
                    </DesktopTableHeader>
                  ))}
                </tr>
              );
            })}
          </thead>
          <TableBody
            table={table}
            columnCount={table.getVisibleLeafColumns().length}
            headerRowCount={headerRowCount}
            virtualized={virtualized}
            estimateRowHeight={120}
            renderCells={(cells) =>
              cells.map((cell) => {
                return (
                  <td
                    key={cell.id}
                    className={cn('px-1.5 py-3 text-center', virtualized && '[overflow-wrap:anywhere]')}
                  >
                    <FlexRender cell={cell} />
                  </td>
                );
              })
            }
          >
            {rows.length === 0 && !infiniteScroll?.isFetching && (
              <tr>
                <td colSpan={table.getAllColumns().length} className="px-0 pb-0 text-center">
                  <div
                    className={cn(
                      'empty-state rounded-lg border bg-surface-muted',
                      hasErrors(errors) ? 'border-danger text-danger' : 'border-border'
                    )}
                  >
                    {hiddenByFilters ? (
                      'Brak wyników dla wybranych filtrów'
                    ) : (
                      <>
                        <span title={showRequiredAsterisk ? 'Pole jest obowiązkowe do wypełnienia' : undefined}>
                          {emptyTableMessage}
                        </span>
                        {showRequiredAsterisk && <RequiredAsterisk />}
                      </>
                    )}
                  </div>
                </td>
              </tr>
            )}
            {infiniteScroll && (
              <tr role="presentation">
                <td role="presentation" colSpan={table.getAllColumns().length} className="p-0">
                  <TableInfiniteScrollTrigger {...infiniteScroll} />
                </td>
              </tr>
            )}
          </TableBody>
        </table>
      </div>
    </div>
  );
}
