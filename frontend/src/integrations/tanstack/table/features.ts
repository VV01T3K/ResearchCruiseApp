import {
  columnFacetingFeature,
  columnFilteringFeature,
  columnSizingFeature,
  columnVisibilityFeature,
  createFacetedRowModel,
  createFacetedUniqueValues,
  createFilteredRowModel,
  constructFilterFn,
  createSortedRowModel,
  filterFn_arrHas,
  filterFn_arrIncludes,
  metaHelper,
  rowSelectionFeature,
  rowSortingFeature,
  sortFn_alphanumeric,
  tableFeatures,
} from '@tanstack/react-table';
import type * as TableTypes from '@tanstack/react-table';

export const appTableFeatures = tableFeatures({
  columnFacetingFeature,
  columnFilteringFeature,
  columnSizingFeature,
  columnVisibilityFeature,
  rowSelectionFeature,
  rowSortingFeature,
  facetedRowModel: createFacetedRowModel(),
  facetedUniqueValues: createFacetedUniqueValues(),
  filteredRowModel: createFilteredRowModel(),
  sortedRowModel: createSortedRowModel(),
  filterFns: {
    arrHas: filterFn_arrHas,
    arrIncludes: filterFn_arrIncludes,
    inUniqueValues: constructFilterFn({
      ...filterFn_arrIncludes,
      filter: (_value, selected: unknown[], row, columnId) =>
        row.getUniqueValues(columnId).some((value) => selected.includes(value)),
    }),
  },
  sortFns: { alphanumeric: sortFn_alphanumeric },
  tableMeta: metaHelper<{ removeRow?: (index: number) => void }>(),
});

export type ColumnDef<T extends TableTypes.RowData, TValue = unknown> = TableTypes.ColumnDef<
  typeof appTableFeatures,
  T,
  TValue
>;
export type Row<T extends TableTypes.RowData> = TableTypes.Row<typeof appTableFeatures, T>;
export type Cell<T extends TableTypes.RowData, TValue = unknown> = TableTypes.Cell<typeof appTableFeatures, T, TValue>;
export type Header<T extends TableTypes.RowData, TValue> = TableTypes.Header<typeof appTableFeatures, T, TValue>;
export type Table<T extends TableTypes.RowData> = TableTypes.Table<typeof appTableFeatures, T>;
