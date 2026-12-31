import { useSyncExternalStore } from 'react';
import type { ColumnFiltersState, OnChangeFn, SortingState } from '@tanstack/react-table';
import { ColumnDef } from '@/integrations/tanstack/table/features';
import { MagnifyingGlassPlusIcon, TrashIcon } from '@phosphor-icons/react';

import { Badge } from '@/components/shared/Badge';
import { Button, ButtonLink } from '@/components/shared/Button';
import { Guard } from '@/components/shared/Guard';
import { Table } from '@/components/shared/table/Table';
import { Role } from '@/integrations/auth/types';
import { isInRole, useCurrentUser } from '@/integrations/tanstack/query/auth';
import { formatDate, toCalendarMonths } from '@/lib/dateUtils';
import { getPersonName, isUnassignedPerson } from '@/lib/applications/person';
import { ManagerCell } from './ManagerCell';
import { getCruiseStatusLabel, StatusBadge } from './StatusBadge';
import { TitleBadge } from './TitleBadge';
import type {
  ApplicationSummaryResponse as CruiseApplicationSummaryResponse,
  CruiseResponse,
} from '@/api/generated/schemas';

const WIDE_TABLE_QUERY = '(min-width: 1400px)';

function subscribeWideTable(onChange: () => void) {
  const mql = window.matchMedia(WIDE_TABLE_QUERY);
  mql.addEventListener('change', onChange);
  return () => mql.removeEventListener('change', onChange);
}

function getWideTableSnapshot() {
  return window.matchMedia(WIDE_TABLE_QUERY).matches;
}

type Props = {
  cruises: CruiseResponse[];
  deleteCruise: (cruise: CruiseResponse) => void;
  buttons: React.ReactNode[];
  columnFilters: ColumnFiltersState;
  setColumnFilters: OnChangeFn<ColumnFiltersState>;
  sorting: SortingState;
  setSorting: OnChangeFn<SortingState>;
};
export function TableView({
  cruises,
  deleteCruise,
  buttons,
  columnFilters,
  setColumnFilters,
  sorting,
  setSorting,
}: Props) {
  const currentUser = useCurrentUser();
  const isWide = useSyncExternalStore(subscribeWideTable, getWideTableSnapshot);
  const managerNames = new Map(
    cruises.map(({ mainManager }) => [mainManager.id, getPersonName(mainManager) || 'Nie przypisano'])
  );
  const columns: ColumnDef<CruiseResponse>[] = [
    {
      header: 'Numer',
      id: 'number',
      accessorFn: (row) => row.number,
      filterFn: 'arrIncludes',
      sortFn: (a, b) => compareCruiseNumber(a.original.number, b.original.number),
      cell: (cell) => <span className="font-bold">{cell.getValue() as string}</span>,
      meta: { filterInputType: 'text' },
      size: 100,
    },
    {
      header: 'Tytuł',
      id: 'title',
      accessorFn: (row) => row.title ?? 'Brak tytułu',
      cell: ({ row }) => (
        <TitleBadge title={row.original.title ?? undefined} shipUnavailable={row.original.shipUnavailable} />
      ),
      size: 88,
    },
    {
      header: 'Data rozpoczęcia',
      id: 'startDate',
      accessorFn: (row) => row.startDate,
      getUniqueValues: (row) => toCalendarMonths(row.startDate),
      filterFn: 'inUniqueValues',
      sortDescFirst: true,
      cell: (cell) => (
        <span className="inline-flex flex-wrap justify-center gap-x-1">
          {formatDate(cell.getValue() as string, 'dateTime')
            .split(' ')
            .map((part) => (
              <span key={part}>{part}</span>
            ))}
        </span>
      ),
      meta: {
        getFilterOptionLabel: (value) => formatDate(`${value}-01`, 'monthName'),
        getFilterOptionGroup: (value) => value.slice(0, 4),
      },
      size: 112,
    },
    {
      header: 'Data zakończenia',
      id: 'endDate',
      accessorFn: (row) => row.endDate,
      getUniqueValues: (row) => toCalendarMonths(row.endDate),
      filterFn: 'inUniqueValues',
      sortDescFirst: true,
      cell: (cell) => (
        <span className="inline-flex flex-wrap justify-center gap-x-1">
          {formatDate(cell.getValue() as string, 'dateTime')
            .split(' ')
            .map((part) => (
              <span key={part}>{part}</span>
            ))}
        </span>
      ),
      meta: {
        getFilterOptionLabel: (value) => formatDate(`${value}-01`, 'monthName'),
        getFilterOptionGroup: (value) => value.slice(0, 4),
      },
      size: 112,
    },
    {
      header: 'Status',
      id: 'status',
      accessorFn: (row) => row.status,
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
      meta: { getFilterOptionLabel: (value) => getCruiseStatusLabel(value as CruiseResponse['status']) },
      size: 104,
    },
    {
      header: 'Kierownik główny',
      id: 'mainManager',
      accessorFn: (row) => managerNames.get(row.mainManager.id),
      getUniqueValues: (row) => [row.mainManager.id],
      filterFn: 'inUniqueValues',
      cell: (context) => (
        <ManagerCell
          context={context}
          avatarName={
            isUnassignedPerson(context.row.original.mainManager)
              ? ''
              : `${context.row.original.mainManager.firstName} ${context.row.original.mainManager.lastName}`
          }
        />
      ),
      meta: {
        getFilterOptionLabel: (id) => managerNames.get(id) ?? 'Nieznany kierownik',
      },
      size: 128,
    },
    ...(isInRole(currentUser, [Role.Administrator, Role.ShipOwner, Role.CruiseManager, Role.ShipCrew])
      ? [
          {
            header: 'Zgłoszenia',
            cell: ({ row }) => <ApplicationsCell applications={row.original.applications} />,
            // Narrow enough to fit 1100px; from 1400px the spare width keeps the application link on one line.
            size: isWide ? 240 : 108,
          } satisfies ColumnDef<CruiseResponse>,
        ]
      : []),
    {
      id: 'actions',
      header: () => <span className="sr-only">Akcje</span>,
      cell: ({ row }) => <ActionsCell cruise={row.original} deleteCruise={deleteCruise} />,
      size: 136,
    },
  ];
  return (
    <Table
      columns={columns}
      data={cruises}
      virtualized
      buttons={(predefinedButtons) => buttons.concat(predefinedButtons)}
      columnFiltersState={columnFilters}
      setColumnFiltersState={setColumnFilters}
      sortingState={sorting}
      setSortingState={setSorting}
    />
  );
}

type ApplicationsCellProps = {
  applications: CruiseApplicationSummaryResponse[];
};
function ApplicationsCell({ applications }: ApplicationsCellProps) {
  if (!applications || applications.length === 0) {
    return <Badge variant="info">Brak zgłoszeń</Badge>;
  }
  return (
    <div className="flex flex-col items-center gap-4 text-balance">
      {applications.map((application) => (
        <div className="flex flex-col gap-2" key={application.id}>
          <ButtonLink
            to="/applications/$applicationId/details"
            params={{ applicationId: application.id }}
            variant="primaryOutline"
            size="sm"
          >
            <div className="flex w-full flex-wrap items-center justify-around gap-2">
              <div>Zgłoszenie nr.{application.number}</div> <Badge>{application.points} pkt.</Badge>
            </div>
          </ButtonLink>
        </div>
      ))}
    </div>
  );
}

type ActionsCellProps = {
  cruise: CruiseResponse;
  deleteCruise: (cruise: CruiseResponse) => void;
};
function ActionsCell({ cruise, deleteCruise }: ActionsCellProps) {
  return (
    <div className="grid min-w-30 grid-cols-1 gap-2">
      <ButtonLink
        variant="primary"
        size="sm"
        to="/cruises/$cruiseId"
        params={{ cruiseId: cruise.id }}
        className="w-full !justify-center"
      >
        <MagnifyingGlassPlusIcon className="h-4 w-4" />
        Szczegóły
      </ButtonLink>
      <Guard allowedRoles={[Role.Administrator, Role.ShipOwner]}>
        {(cruise.status === 'new' || cruise.status === 'confirmed') && (
          <Button
            variant="dangerOutline"
            size="sm"
            className="w-full !justify-center"
            onClick={() => deleteCruise(cruise)}
          >
            <TrashIcon className="h-4 w-4" />
            Usuń
          </Button>
        )}
      </Guard>
    </div>
  );
}

function compareCruiseNumber(a: string, b: string) {
  const [aYear, aNumber] = a.split('/').map(Number);
  const [bYear, bNumber] = b.split('/').map(Number);

  if (aYear !== bYear) {
    return aYear - bYear;
  }
  return aNumber - bNumber;
}
