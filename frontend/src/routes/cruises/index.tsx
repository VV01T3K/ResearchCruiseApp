import { useQueryClient } from '@tanstack/react-query';
import { createFileRoute, lazyRouteComponent, stripSearchParams } from '@tanstack/react-router';
import { functionalUpdate } from '@tanstack/react-table';
import { z } from 'zod';
import { allowOnly } from '@/lib/guards';
import { ArrowSquareOutIcon, PlusIcon } from '@phosphor-icons/react';
import { Suspense, useState } from 'react';
import { ApiError, getErrorMessage } from '@/api/errors';
import { Button, ButtonLink } from '@/components/shared/Button';
import { Guard } from '@/components/shared/Guard';
import { Layout } from '@/components/shared/Layout';
import { Modal } from '@/components/shared/Modal';
import { Tabs } from '@/components/shared/Tabs';
import { toast } from '@/components/shared/layout/toast';
import { Role } from '@/integrations/auth/types';
import { ConfirmationModal } from '@/features/confirmation/ConfirmationModal';
import { ExportForm } from '@/features/cruises/components/ExportForm';
import { TableView } from '@/features/cruises/components/TableView';
import {
  getGetCruisesSuspenseQueryOptions,
  useAutoPlanCruises,
  useDeleteCruise,
  useGetCruisesSuspense,
} from '@/api/generated/endpoints/cruises.gen';
import { groupedQueryStaleTime, refreshQueries } from '@/integrations/tanstack/query/root-provider';
import { CruiseStatus, type AutoPlanResponse, type CruiseResponse } from '@/api/generated/schemas';

// Reloads the page once when a newer release has replaced the file.
const CruiseCalendar = lazyRouteComponent(
  () => import('@/features/cruises/components/CruiseCalendar'),
  'CruiseCalendar'
);

const tabs = ['list', 'calendar'] as const;
const defaultView = { tab: 'list', sortBy: 'number', descending: true } as const;

const filterOf = <T extends z.ZodType>(value: T) => z.array(value).min(1).max(1000).optional().catch(undefined);

const searchSchema = z.object({
  tab: z.enum(tabs).default(defaultView.tab).catch(defaultView.tab),
  number: filterOf(z.string()),
  title: filterOf(z.string()),
  startDate: filterOf(z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/)),
  endDate: filterOf(z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/)),
  status: filterOf(CruiseStatus),
  mainManager: filterOf(z.guid()),
  sortBy: z
    .enum(['number', 'title', 'startDate', 'endDate', 'status', 'mainManager', 'none'])
    .default(defaultView.sortBy)
    .catch(defaultView.sortBy),
  descending: z.boolean().default(defaultView.descending).catch(defaultView.descending),
});

export const Route = createFileRoute('/cruises/')({
  component: CruisesPage,
  beforeLoad: allowOnly.authenticated(),
  validateSearch: searchSchema,
  search: { middlewares: [stripSearchParams(defaultView)] },
  loader: ({ context }) => context.queryClient.query({ ...getGetCruisesSuspenseQueryOptions(), staleTime: 'static' }),
  preloadStaleTime: 0,
});

function CruisesPage() {
  const { tab, sortBy, descending, ...filters } = Route.useSearch();
  const navigate = Route.useNavigate();
  const columnFilters = Object.entries(filters)
    .filter(([, value]) => value)
    .map(([id, value]) => ({ id, value }));
  const sorting = sortBy === 'none' ? [] : [{ id: sortBy, desc: descending }];
  const cruisesQuery = useGetCruisesSuspense({ query: { staleTime: groupedQueryStaleTime } });
  const queryClient = useQueryClient();
  const deleteCruiseMutation = useDeleteCruise({
    mutation: {
      onError: async (error) => {
        if (error instanceof ApiError && (error.status === 404 || error.status === 409)) {
          toast.error('Rejs został w międzyczasie usunięty lub zmieniony.');
          await refreshQueries(queryClient);
          setIsDeletionModalOpen(false);
        } else {
          toast.error(getErrorMessage(error, 'Nie udało się usunąć rejsu'));
        }
      },
    },
  });
  const autoAddCruisesMutation = useAutoPlanCruises();

  const [cruiseSelectedForDeletion, setCruiseSelectedForDeletion] = useState<CruiseResponse | undefined>(undefined);
  const [isDeletionModalOpen, setIsDeletionModalOpen] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [autoPlanResult, setAutoPlanResult] = useState<AutoPlanResponse | undefined>(undefined);

  function askToDelete(cruise: CruiseResponse) {
    setCruiseSelectedForDeletion(cruise);
    setIsDeletionModalOpen(true);
  }

  function autoAddCruises() {
    autoAddCruisesMutation.mutate(undefined, {
      onSuccess: (result) => {
        if (result.skipped.length > 0) {
          setAutoPlanResult(result);
        } else if (result.plannedCount > 0) {
          toast.success(`Dodano automatycznie rejsy: ${result.plannedCount}.`);
        } else {
          toast.success('Brak zaakceptowanych zgłoszeń do zaplanowania.');
        }
      },
    });
  }

  const buttons = [
    <Guard key="autoAddCruises" allowedRoles={[Role.ShipOwner, Role.Administrator]}>
      <Button onClick={autoAddCruises} variant="primaryOutline" loading={autoAddCruisesMutation.isPending}>
        Dodaj rejsy automatycznie
      </Button>
    </Guard>,
    <Guard key="newCruise" allowedRoles={[Role.ShipOwner, Role.Administrator]}>
      <ButtonLink to="/cruises/new">
        <PlusIcon className="h-4 w-4" />
        Nowy rejs
      </ButtonLink>
    </Guard>,
    <Guard key="newBlockade" allowedRoles={[Role.ShipOwner, Role.Administrator]}>
      <ButtonLink to="/cruises/new" search={{ blockade: true }} variant="primaryOutline">
        <PlusIcon className="h-4 w-4" />
        Nowa blokada
      </ButtonLink>
    </Guard>,
    <Guard key="exportCruises" allowedRoles={[Role.ShipOwner, Role.Administrator]}>
      <Button onClick={() => setIsExportModalOpen(true)} variant="primaryOutline">
        <ArrowSquareOutIcon className="h-4 w-4" />
        Eksport
      </Button>
    </Guard>,
  ];

  return (
    <>
      <Layout title="Rejsy">
        <Tabs
          tabNames={['Lista rejsów', 'Kalendarz']}
          selectedTab={tabs.indexOf(tab)}
          onSelectTab={(index) =>
            void navigate({
              search: (previous) => ({ ...previous, tab: tabs[index] }),
              replace: true,
              resetScroll: false,
            })
          }
        >
          <TableView
            cruises={cruisesQuery.data}
            buttons={buttons}
            deleteCruise={askToDelete}
            columnFilters={columnFilters}
            setColumnFilters={(updater) => {
              const next = functionalUpdate(updater, columnFilters);
              void navigate({
                search: { tab, sortBy, descending, ...Object.fromEntries(next.map(({ id, value }) => [id, value])) },
                replace: true,
                resetScroll: false,
              });
            }}
            sorting={sorting}
            setSorting={(updater) => {
              const [next] = functionalUpdate(updater, sorting);
              void navigate({
                search: (previous) => ({
                  ...previous,
                  sortBy: (next?.id ?? 'none') as typeof sortBy,
                  descending: next?.desc,
                }),
                replace: true,
                resetScroll: false,
              });
            }}
          />
          <Suspense fallback={null}>
            <CruiseCalendar cruises={cruisesQuery.data} buttons={buttons} />
          </Suspense>
        </Tabs>
      </Layout>

      <ConfirmationModal
        title={`Czy na pewno chcesz usunąć rejs nr. ${cruiseSelectedForDeletion?.number}?`}
        confirmLabel={`Usuń rejs nr. ${cruiseSelectedForDeletion?.number}`}
        isOpen={isDeletionModalOpen}
        isPending={deleteCruiseMutation.isPending}
        onConfirm={() => {
          if (!cruiseSelectedForDeletion) return;
          deleteCruiseMutation.mutate(
            { cruiseId: cruiseSelectedForDeletion.id, params: { revision: cruiseSelectedForDeletion.revision } },
            { onSuccess: () => setIsDeletionModalOpen(false) }
          );
        }}
        onClose={() => setIsDeletionModalOpen(false)}
      >
        Usunięcie rejsu jest nieodwracalne. Rejs zostanie usunięty, a przypisane do niego zgłoszenia wrócą do statusu
        „Zaakceptowane” i będzie można je ponownie zaplanować.
      </ConfirmationModal>

      <Modal
        title="Wynik automatycznego planowania"
        isOpen={!!autoPlanResult}
        onClose={() => setAutoPlanResult(undefined)}
      >
        <p>Dodano rejsy: {autoPlanResult?.plannedCount}. Pominięte zgłoszenia:</p>
        <ul className="mt-2 list-disc pl-6">
          {autoPlanResult?.skipped.map((application) => (
            <li key={application.applicationId}>
              Nr {application.applicationNumber}: {application.reason}
            </li>
          ))}
        </ul>
      </Modal>

      <Modal title={`Eksportuj rejsy`} isOpen={isExportModalOpen} onClose={() => setIsExportModalOpen(false)}>
        <ExportForm cruises={cruisesQuery.data} onDone={() => setIsExportModalOpen(false)} />
      </Modal>
    </>
  );
}
