import { Combobox } from '@base-ui/react/combobox';
import { Subscribe } from '@tanstack/react-table';
import { Header } from '@/integrations/tanstack/table/features';
import { compareFilterOptions, getColumnTitle } from '@/integrations/tanstack/table/filterOptions';
import { CheckIcon, MagnifyingGlassIcon, MinusIcon } from '@phosphor-icons/react';
import React from 'react';

import { Button } from '@/components/shared/Button';
import { Checkbox } from '@/components/shared/inputs/Checkbox';
import { cn } from '@/lib/utils';

const SHORT_LIST_MAX = 7;

const fieldClassName =
  'block w-full rounded-lg border border-border bg-surface-muted text-sm font-normal text-foreground transition duration-300 ease-in-out placeholder:text-muted-foreground focus:border-primary focus:shadow-sm focus:outline-hidden';

type Props<TData extends object, TValue> = {
  header: Header<TData, TValue>;
  inputRef: React.RefObject<HTMLInputElement | null>;
};
export function TableFilterList<TData extends object, TValue>({ header, inputRef }: Props<TData, TValue>) {
  const { column } = header;
  const {
    filterInputType: inputType,
    filterOptions,
    getFilterOptionLabel,
    getFilterOptionGroup,
  } = column.columnDef.meta ?? {};
  const [search, setSearch] = React.useState(() =>
    inputType ? ((column.getFilterValue() as string[] | undefined)?.[0] ?? '') : ''
  );
  const shortListRef = React.useRef<HTMLDivElement>(null);

  // Snapshot options on open so picking one can't make others vanish mid-selection. A column-supplied
  // list wins over deriving one from loaded rows, and stays live because it can arrive or change while open.
  const [snapshot] = React.useState(() => new Map<string, number>(column.getFacetedUniqueValues()));
  const [everSelected, setEverSelected] = React.useState(() => (column.getFilterValue() as string[] | undefined) ?? []);
  const options = React.useMemo<FilterOption[]>(() => {
    const values = new Map(filterOptions ?? snapshot);
    for (const value of everSelected) {
      if (!values.has(value)) values.set(value, 0);
    }
    const entries = [...values];
    const direction = column.columnDef.sortDescFirst ? -1 : 1;
    const getSortKey = getFilterOptionGroup ? String : (getFilterOptionLabel ?? ((value: string) => value));
    if (!filterOptions) entries.sort(([a], [b]) => direction * compareFilterOptions(getSortKey(a), getSortKey(b)));
    return entries.map(([value, count]) => ({ value, count, label: getFilterOptionLabel?.(value) ?? String(value) }));
  }, [filterOptions, snapshot, everSelected, column, getFilterOptionLabel, getFilterOptionGroup]);
  const isShortList = !inputType && options.length <= SHORT_LIST_MAX;
  const groups = React.useMemo(() => {
    if (!getFilterOptionGroup) return undefined;
    const byGroup = new Map<string, FilterOption[]>();
    for (const option of options) {
      const group = getFilterOptionGroup(option.value);
      byGroup.set(group, [...(byGroup.get(group) ?? []), option]);
    }
    return [...byGroup].map(([value, items]) => {
      const whole = { value, label: value, count: 0, groupValues: items.map((item) => item.value) };
      return { value, whole, items: [whole, ...items] };
    });
  }, [options, getFilterOptionGroup]);
  const wholeGroups = groups?.map(({ whole }) => whole) ?? [];

  const query = search.trim().toLocaleLowerCase();
  const visibleOptions = React.useMemo(
    () => options.filter(({ label }) => label.toLocaleLowerCase().includes(query)),
    [options, query]
  );
  function setFilter(values: string[]) {
    setEverSelected((selected) => [...new Set([...selected, ...values])]);
    column.setFilterValue(values.length ? values : undefined);
  }

  function clearFilter() {
    if (inputType) setSearch('');
    column.setFilterValue(undefined);
    (inputRef.current ?? shortListRef.current?.querySelector<HTMLElement>('[role="checkbox"]'))?.focus();
  }

  return (
    <Subscribe
      source={column.table.atoms.columnFilters}
      selector={() => (column.getFilterValue() as string[] | undefined) ?? []}
    >
      {(filterValue) => {
        const isWhole = (whole: { groupValues: string[] }) =>
          whole.groupValues.every((value) => filterValue.includes(value));
        const footer = (
          <div className="flex items-center justify-between gap-2 border-t border-border-muted px-3 py-2">
            <span role="status" className="text-xs font-normal text-muted-foreground tabular-nums">
              {!inputType && `Wybrano: ${filterValue.length} z ${options.length}`}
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
                  value={search}
                  onChange={({ target: { value } }) => {
                    setSearch(value);
                    column.setFilterValue(value ? [value] : undefined);
                  }}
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
                {(groups?.flatMap(({ items }) => items) ?? options).map((option) =>
                  option.groupValues ? (
                    <SelectManyCheckbox
                      key={`group-${option.value}`}
                      label={option.label}
                      values={option.groupValues}
                      filterValue={filterValue}
                      setFilter={setFilter}
                    />
                  ) : (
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
                  )
                )}
              </div>
              {footer}
            </>
          );
        }

        return (
          <Combobox.Root
            inline
            open
            multiple
            items={groups ?? options}
            filteredItems={
              groups?.flatMap(({ value, items: [whole, ...rest] }) => {
                const shown = rest.filter((option) => visibleOptions.includes(option));
                const items = whole.label.toLocaleLowerCase().includes(query) ? [whole, ...shown] : shown;
                return shown.length ? [{ value, items }] : [];
              }) ?? visibleOptions
            }
            value={[
              ...options.filter(({ value }) => filterValue.includes(value)),
              ...wholeGroups.filter((whole) => isWhole(whole)),
            ]}
            onValueChange={(selected) => {
              const toggled = wholeGroups.find((whole) => selected.includes(whole) !== isWhole(whole));
              setFilter(
                toggled
                  ? [
                      ...filterValue.filter((value) => !toggled.groupValues.includes(value)),
                      ...(selected.includes(toggled) ? toggled.groupValues : []),
                    ]
                  : selected.filter((option) => !option.groupValues).map(({ value }) => value)
              );
            }}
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
              <SelectManyCheckbox
                label={search ? 'Zaznacz znalezione' : 'Zaznacz wszystkie'}
                values={visibleOptions.map(({ value }) => value)}
                filterValue={filterValue}
                setFilter={setFilter}
              />
            </div>
            <Combobox.Empty className="empty-state font-normal empty:hidden">Brak pasujących opcji</Combobox.Empty>
            <Combobox.List className="max-h-64 overflow-y-auto px-3 pb-2 focus-visible:outline-hidden">
              {groups
                ? (group: { value: string; items: FilterOption[] }) => (
                    <Combobox.Group
                      key={group.value}
                      items={group.items}
                      aria-label={group.value}
                      className="not-first:mt-1 not-first:border-t not-first:border-border-muted not-first:pt-1"
                    >
                      <Combobox.Collection>
                        {(option: FilterOption) => (
                          <FilterOptionItem
                            key={option.value}
                            option={option}
                            mixed={
                              !!option.groupValues && option.groupValues.some((value) => filterValue.includes(value))
                            }
                          />
                        )}
                      </Combobox.Collection>
                    </Combobox.Group>
                  )
                : (option: FilterOption) => <FilterOptionItem key={option.value} option={option} />}
            </Combobox.List>
            {footer}
          </Combobox.Root>
        );
      }}
    </Subscribe>
  );
}

type FilterOption = { value: string; count: number; label: string; groupValues?: string[] };

function SelectManyCheckbox({
  label,
  values,
  filterValue,
  setFilter,
}: {
  label: string;
  values: string[];
  filterValue: string[];
  setFilter: (values: string[]) => void;
}) {
  const selected = values.filter((value) => filterValue.includes(value)).length;
  return (
    <label className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm font-medium text-foreground hover:bg-primary-50">
      <Checkbox
        name={`select-${label}`}
        checked={values.length > 0 && selected === values.length}
        indeterminate={selected > 0 && selected < values.length}
        disabled={!values.length}
        onChange={(checked) =>
          setFilter([...filterValue.filter((value) => !values.includes(value)), ...(checked ? values : [])])
        }
      />
      {label}
    </label>
  );
}

function FilterOptionItem({ option, mixed }: { option: FilterOption; mixed?: boolean }) {
  return (
    <Combobox.Item
      value={option}
      className={cn(
        'group flex h-8 menu-item items-center gap-2.5 rounded-md px-2',
        option.groupValues ? 'font-medium' : 'font-normal'
      )}
    >
      <span
        className={cn(
          'flex size-4 shrink-0 items-center justify-center rounded-md border border-border bg-surface text-inverse-foreground group-data-selected:border-primary group-data-selected:bg-primary',
          mixed && 'border-primary bg-primary'
        )}
      >
        <Combobox.ItemIndicator render={<CheckIcon />} />
        {mixed && <MinusIcon weight="bold" className="group-data-selected:hidden" />}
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
