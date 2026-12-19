import { Combobox } from '@base-ui/react/combobox';
import { Subscribe } from '@tanstack/react-table';
import { Header } from '@/integrations/tanstack/table/features';
import { compareFilterOptions, getColumnTitle } from '@/integrations/tanstack/table/filterOptions';
import { CheckIcon, MagnifyingGlassIcon } from '@phosphor-icons/react';
import React from 'react';

import { Button } from '@/components/shared/Button';
import { Checkbox } from '@/components/shared/inputs/Checkbox';

const SHORT_LIST_MAX = 7;

const fieldClassName =
  'block w-full rounded-lg border border-border bg-surface-muted text-sm font-normal text-foreground transition duration-300 ease-in-out placeholder:text-muted-foreground focus:border-primary focus:shadow-sm focus:outline-hidden';

type Props<TData extends object, TValue> = {
  header: Header<TData, TValue>;
  inputRef: React.RefObject<HTMLInputElement | null>;
};
export function TableFilterList<TData extends object, TValue>({ header, inputRef }: Props<TData, TValue>) {
  const { column } = header;
  const { filterInputType: inputType, filterOptions, getFilterOptionLabel } = column.columnDef.meta ?? {};
  const [search, setSearch] = React.useState('');
  const shortListRef = React.useRef<HTMLDivElement>(null);

  // Snapshot options on open so picking one can't make others vanish mid-selection. A column-supplied
  // static list wins over deriving one from loaded rows.
  const [options] = React.useState(() => {
    const values = new Map<string, number>(
      filterOptions?.map((value) => [value, 0]) ?? column.getFacetedUniqueValues()
    );
    for (const value of (column.getFilterValue() as string[] | undefined) ?? []) {
      if (!values.has(value)) values.set(value, 0);
    }
    const entries = [...values];
    const direction = column.columnDef.sortDescFirst ? -1 : 1;
    if (!filterOptions) entries.sort(([a], [b]) => direction * compareFilterOptions(a, b));
    return entries.map(([value, count]) => ({ value, count, label: getFilterOptionLabel?.(value) ?? String(value) }));
  });
  const isShortList = !inputType && options.length <= SHORT_LIST_MAX;

  const visibleOptions = React.useMemo(
    () => options.filter(({ label }) => label.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())),
    [options, search]
  );
  function setFilter(values: string[]) {
    column.setFilterValue(values.length ? values : undefined);
  }

  function clearFilter() {
    column.setFilterValue(undefined);
    (inputRef.current ?? shortListRef.current?.querySelector<HTMLElement>('[role="checkbox"]'))?.focus();
  }

  return (
    <Subscribe
      source={column.table.atoms.columnFilters}
      selector={() => (column.getFilterValue() as string[] | undefined) ?? []}
    >
      {(filterValue) => {
        const footer = (
          <div className="flex items-center justify-between gap-2 border-t border-border-muted px-3 py-2">
            <span role="status" className="text-xs font-normal text-muted-foreground tabular-nums">
              {!inputType && !isShortList && `Wybrano: ${filterValue.length} z ${options.length}`}
            </span>
            <Button variant="primaryOutline" size="xs" disabled={!filterValue.length} onClick={clearFilter}>
              Wyczyść filtr
            </Button>
          </div>
        );

        if (inputType) {
          return (
            <>
              <label className="block p-3 text-sm font-normal text-foreground">
                {inputType === 'number'
                  ? 'Numer zgłoszenia'
                  : inputType === 'date'
                    ? 'Data zgłoszenia'
                    : getColumnTitle(column)}
                <input
                  ref={inputRef}
                  type={inputType}
                  placeholder={inputType === 'text' ? 'Wpisz całość lub fragment' : undefined}
                  className={`${fieldClassName} mt-1.5 p-2`}
                  value={filterValue[0] ?? ''}
                  onChange={(event) => column.setFilterValue(event.target.value ? [event.target.value] : undefined)}
                />
              </label>
              {footer}
            </>
          );
        }

        if (isShortList) {
          return (
            <>
              <div ref={shortListRef} className="flex flex-col p-1.5">
                {!options.length && <p className="empty-state font-normal">Brak pasujących opcji</p>}
                {options.map((option) => (
                  <label
                    key={option.value}
                    className="flex h-8 menu-item items-center gap-2.5 rounded-md px-2 font-normal"
                  >
                    <Checkbox
                      name={`filter-${column.id}-${option.value}`}
                      checked={filterValue.includes(option.value)}
                      onChange={(checked) =>
                        setFilter(
                          checked
                            ? [...filterValue, option.value]
                            : filterValue.filter((value) => value !== option.value)
                        )
                      }
                    />
                    <FilterOptionText option={option} />
                  </label>
                ))}
              </div>
              {footer}
            </>
          );
        }

        const visibleValues = new Set(visibleOptions.map(({ value }) => value));
        const selectedVisible = filterValue.filter((value) => visibleValues.has(value)).length;

        return (
          <Combobox.Root
            inline
            open
            multiple
            items={options}
            filteredItems={visibleOptions}
            value={options.filter(({ value }) => filterValue.includes(value))}
            onValueChange={(selected) => setFilter(selected.map(({ value }) => value))}
            inputValue={search}
            onInputValueChange={(value, { reason }) => {
              if (reason === 'input-clear') return;
              setSearch(value);
            }}
            autoHighlight
          >
            <div className="flex flex-col gap-2 p-3 pb-2">
              <div className="relative">
                <MagnifyingGlassIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                <Combobox.Input
                  ref={inputRef}
                  aria-label="Szukaj na liście"
                  placeholder="Szukaj na liście"
                  className={`${fieldClassName} py-2 pr-2 pl-8`}
                />
              </div>
              <label className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm font-medium text-foreground hover:bg-primary-50">
                <Checkbox
                  name="toggleAll"
                  checked={visibleOptions.length > 0 && selectedVisible === visibleOptions.length}
                  indeterminate={selectedVisible > 0 && selectedVisible < visibleOptions.length}
                  disabled={!visibleOptions.length}
                  onChange={(checked) =>
                    setFilter([
                      ...filterValue.filter((value) => !visibleValues.has(value)),
                      ...(checked ? visibleValues : []),
                    ])
                  }
                />
                {search ? 'Zaznacz znalezione' : 'Zaznacz wszystkie'}
              </label>
            </div>
            <Combobox.Empty className="empty-state font-normal empty:hidden">Brak pasujących opcji</Combobox.Empty>
            <Combobox.List className="max-h-64 overflow-y-auto px-3 pb-2 focus-visible:outline-hidden">
              {(option: FilterOption) => <FilterOptionItem key={option.value} option={option} />}
            </Combobox.List>
            {footer}
          </Combobox.Root>
        );
      }}
    </Subscribe>
  );
}

type FilterOption = { value: string; count: number; label: string };

function FilterOptionItem({ option }: { option: FilterOption }) {
  return (
    <Combobox.Item value={option} className="group flex h-8 menu-item items-center gap-2.5 rounded-md px-2 font-normal">
      <span className="flex size-4 shrink-0 items-center justify-center rounded-md border border-border bg-surface text-inverse-foreground group-data-selected:border-primary group-data-selected:bg-primary">
        <Combobox.ItemIndicator render={<CheckIcon />} />
      </span>
      <FilterOptionText option={option} />
    </Combobox.Item>
  );
}

function FilterOptionText({ option }: { option: FilterOption }) {
  return (
    <>
      <span className="min-w-0 flex-1 truncate" title={option.label}>
        {option.label}
      </span>
      {option.count > 0 && (
        <span aria-hidden className="text-xs text-muted-foreground tabular-nums">
          {option.count}
        </span>
      )}
    </>
  );
}
