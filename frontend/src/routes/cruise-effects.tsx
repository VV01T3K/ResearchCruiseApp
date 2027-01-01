import { createFileRoute, stripSearchParams } from '@tanstack/react-router';
import { functionalUpdate } from '@tanstack/react-table';
import { z } from 'zod';
import { allowOnly } from '@/lib/guards';
import { Role } from '@/integrations/auth/types';
import { ColumnDef } from '@/integrations/tanstack/table/features';
import { Alert } from '@/components/shared/Alert';
import { Badge } from '@/components/shared/Badge';
import { Layout } from '@/components/shared/Layout';
import { Link } from '@/components/shared/Link';
import { Table } from '@/components/shared/table/Table';
import { ReadonlyResearchTaskDetails } from '@/features/applications/components/research-tasks/ResearchTaskDetails';
import {
  getGetCurrentUserCruiseEffectsSuspenseQueryOptions,
  useGetCurrentUserCruiseEffectsSuspense,
} from '@/api/generated/endpoints/users.gen';
import { getTaskName, ResearchTaskType } from '@/features/applications/schemas/types/ResearchTaskValues';
import type { CruiseEffectsResponse } from '@/api/generated/schemas';
import { mapResearchTaskToValues } from '@/features/applications/schemas/formA.schema';

const searchSchema = z.object({
  task: z.array(z.enum(ResearchTaskType)).min(1).max(1000).optional().catch(undefined),
  points: z.array(z.string().regex(/^\d+$/)).min(1).max(1000).optional().catch(undefined),
  sortBy: z.enum(['task', 'points']).optional().catch(undefined),
  descending: z.boolean().default(false).catch(false),
});

export const Route = createFileRoute('/cruise-effects')({
  component: CruiseEffectsPage,
  beforeLoad: allowOnly.withRoles(Role.Administrator, Role.ShipOwner, Role.CruiseManager, Role.ShipCrew),
  validateSearch: searchSchema,
  search: { middlewares: [stripSearchParams({ descending: false })] },
  loader: ({ context }) =>
    context.queryClient.query({ ...getGetCurrentUserCruiseEffectsSuspenseQueryOptions(), staleTime: 'static' }),
  preloadStaleTime: 0,
});

function mapEffectsToValues({ items, skippedCount }: CruiseEffectsResponse) {
  return {
    skippedCount,
    items: items.map(({ effect, ...response }) => ({ ...response, effect: mapResearchTaskToValues(effect) })),
  };
}

function CruiseEffectsPage() {
  const { sortBy, descending, ...filters } = Route.useSearch();
  const navigate = Route.useNavigate();
  const columnFilters = Object.entries(filters)
    .filter(([, value]) => value)
    .map(([id, value]) => ({ id, value }));
  const sorting = sortBy ? [{ id: sortBy, desc: descending }] : [];
  const effectsQuery = useGetCurrentUserCruiseEffectsSuspense({
    query: { select: mapEffectsToValues, staleTime: 30_000 },
  });

  const columns: ColumnDef<ReturnType<typeof mapEffectsToValues>['items'][number]>[] = [
    {
      header: 'Lp.',
      cell: ({ row }) => `${row.index + 1}`,
      size: 5,
    },
    {
      id: 'task',
      header: 'Zadanie',
      accessorFn: (row) => getTaskName(row.effect.type),
      getUniqueValues: (row) => [row.effect.type],
      filterFn: 'inUniqueValues',
      meta: { getFilterOptionLabel: getTaskName },
      size: 20,
    },
    {
      header: 'Szczegóły',
      cell: ({ row }) => <ReadonlyResearchTaskDetails data={row.original.effect} />,
    },
    {
      id: 'points',
      header: 'Punkty',
      accessorFn: (row) => row.points,
      meta: { getFilterOptionLabel: (value) => `${value} pkt.` },
      cell: ({ row }) => <Badge>{row.original.points} pkt.</Badge>,
      size: 10,
    },
    {
      header: 'Formularz',
      cell: ({ row }) => (
        <div className="flex flex-col gap-1">
          <Link to="/applications/$applicationId/formC" params={{ applicationId: row.original.cruiseApplicationId }}>
            Formularz C
          </Link>
        </div>
      ),
      size: 10,
    },
  ];

  return (
    <>
      <Layout title="Efekty rejsów">
        {effectsQuery.data.skippedCount > 0 && (
          <div className="mb-4">
            <Alert variant="warning">
              Pominięte efekty: {effectsQuery.data.skippedCount}. Ich formularz C nie jest powiązany z żadnym
              zgłoszeniem, więc nie są też liczone do punktacji.
            </Alert>
          </div>
        )}
        <Table
          data={effectsQuery.data.items}
          columns={columns}
          columnFiltersState={columnFilters}
          setColumnFiltersState={(updater) => {
            const next = functionalUpdate(updater, columnFilters);
            void navigate({
              search: { sortBy, descending, ...Object.fromEntries(next.map(({ id, value }) => [id, value])) },
              replace: true,
              resetScroll: false,
            });
          }}
          sortingState={sorting}
          setSortingState={(updater) => {
            const [next] = functionalUpdate(updater, sorting);
            void navigate({
              search: (previous) => ({ ...previous, sortBy: next?.id as typeof sortBy, descending: next?.desc }),
              replace: true,
              resetScroll: false,
            });
          }}
          emptyTableMessage="Nie znaleziono żadnego efektu rejsu"
        />
      </Layout>
    </>
  );
}
