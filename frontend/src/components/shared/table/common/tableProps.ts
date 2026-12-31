import { RowData, TableFeatures } from '@tanstack/react-table';
import { Table } from '@/integrations/tanstack/table/features';
import { InfiniteScrollProps } from '@/components/shared/table/common/TableInfiniteScrollTrigger';

// Lets a column supply every filter option with its count instead of deriving it from loaded rows.
declare module '@tanstack/react-table' {
  interface ColumnMeta<TFeatures extends TableFeatures, TData extends RowData, TValue> {
    filterOptions?: Map<string, number>;
    filterInputType?: 'number' | 'date' | 'text';
    getFilterOptionLabel?: (value: string) => string;
    getFilterOptionGroup?: (value: string) => string;
  }
}

export type TableProps<T extends object> = {
  table: Table<T>;
  buttons?: (predefinedButtons: React.ReactNode[], table: Table<T>) => React.ReactNode[];
  emptyTableMessage?: string;
  errors?: string[];
  showRequiredAsterisk?: boolean;
  infiniteScroll?: InfiniteScrollProps;
  virtualized?: boolean;
  className?: string;
};
