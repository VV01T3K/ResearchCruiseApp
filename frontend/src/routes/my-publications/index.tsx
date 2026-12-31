import { useQueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { allowOnly } from '@/lib/guards';
import { Role } from '@/integrations/auth/types';
import { RowSelectionState } from '@tanstack/react-table';
import { ColumnDef } from '@/integrations/tanstack/table/features';
import { ArrowSquareOutIcon, TrashIcon } from '@phosphor-icons/react';
import React from 'react';
import { getErrorMessage } from '@/api/errors';
import { Button, ButtonAnchor } from '@/components/shared/Button';
import { Layout } from '@/components/shared/Layout';
import { Table } from '@/components/shared/table/Table';
import { toast } from '@/components/shared/layout/toast';
import { ConfirmationModal } from '@/features/confirmation/ConfirmationModal';
import { ActionsHeader } from '@/integrations/tanstack/table/DeleteRowCell';
import { SelectAllPublicationsHeader, SelectPublicationCell } from './-components/PublicationTableCells';
import { UploadButton } from './-components/UploadButton';
import {
  getGetCurrentUserPublicationsSuspenseQueryOptions,
  useDeleteAllCurrentUserPublications,
  useDeleteCurrentUserPublication,
  useGetCurrentUserPublicationsSuspense,
  useImportCurrentUserPublications,
} from '@/api/generated/endpoints/users.gen';
import type { PublicationResponse } from '@/api/generated/schemas';
import { groupedQueryStaleTime, refreshQueries } from '@/integrations/tanstack/query/root-provider';
import { plural } from '@/lib/plural';

export const Route = createFileRoute('/my-publications/')({
  component: MyPublicationsPage,
  beforeLoad: allowOnly.withRoles(Role.Administrator, Role.CruiseManager, Role.ShipOwner),
  loader: ({ context }) =>
    context.queryClient.query({ ...getGetCurrentUserPublicationsSuspenseQueryOptions(), staleTime: 'static' }),
  preloadStaleTime: 0,
});

function MyPublicationsPage() {
  const [selectedPublications, setSelectedPublications] = React.useState<RowSelectionState>({});
  const [isDeleteAllModalOpen, setIsDeleteAllModalOpen] = React.useState(false);
  const [publicationsToDelete, setPublicationsToDelete] = React.useState<PublicationResponse[]>([]);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = React.useState(false);
  const [isDeleting, setIsDeleting] = React.useState(false);
  const ownPublicationsQuery = useGetCurrentUserPublicationsSuspense({ query: { staleTime: groupedQueryStaleTime } });
  const queryClient = useQueryClient();
  const deletePublicationMutation = useDeleteCurrentUserPublication({
    mutation: { meta: { handlesError: true, invalidates: false }, scope: { id: 'delete-publications' } },
  });
  const deleteAllOwnPublicationsMutation = useDeleteAllCurrentUserPublications();
  const uploadPublicationsMutation = useImportCurrentUserPublications({
    mutation: {
      onSuccess: ({ imported, alreadyExisting }) => {
        toast.success(`Zaimportowano: ${imported}. Już na liście: ${alreadyExisting}.`);
      },
    },
  });

  const existingIds = new Set(ownPublicationsQuery.data.map(({ id }) => id));
  const existingSelection = Object.entries(selectedPublications).filter(([id]) => existingIds.has(id));
  if (existingSelection.length < Object.keys(selectedPublications).length) {
    setSelectedPublications(Object.fromEntries(existingSelection));
  }

  const deleteCount = publicationsToDelete.length;
  const deleteLabel =
    deleteCount === 1
      ? 'publikację'
      : `${deleteCount} ${plural(deleteCount, 'publikację', 'publikacje', 'publikacji')}`;

  function askToDelete(publications: PublicationResponse[]) {
    setPublicationsToDelete(publications);
    setIsDeleteModalOpen(true);
  }

  async function deletePublications() {
    setIsDeleting(true);
    const results = await Promise.allSettled(
      publicationsToDelete.map(({ id }) => deletePublicationMutation.mutateAsync({ publicationId: id }))
    );
    const deletedIds = new Set(
      publicationsToDelete.filter((_, i) => results[i].status === 'fulfilled').map(({ id }) => id)
    );
    setSelectedPublications((selected) =>
      Object.fromEntries(Object.entries(selected).filter(([id]) => !deletedIds.has(id)))
    );
    await refreshQueries(queryClient);
    setIsDeleting(false);
    setIsDeleteModalOpen(false);
    const failures = results.filter((result) => result.status === 'rejected');
    if (failures.length > 0) {
      toast.error(
        deleteCount === 1
          ? getErrorMessage(failures[0].reason, 'Nie udało się usunąć publikacji')
          : `Nie udało się usunąć ${failures.length} z ${deleteCount} zaznaczonych publikacji`
      );
    }
  }

  const columns: ColumnDef<PublicationResponse>[] = [
    {
      id: 'selector',
      header: SelectAllPublicationsHeader,
      cell: SelectPublicationCell,
      enableSorting: false,
      enableColumnFilter: false,
      size: 44,
    },
    {
      accessorFn: (row) => row.title,
      header: 'Tytuł',
      cell: (cell) => <p className="font-bold">{cell.getValue() as string}</p>,
      size: 260,
    },
    {
      accessorFn: (row) => row.authors,
      header: 'Autorzy',
      size: 170,
    },
    {
      accessorFn: (row) => row.doi,
      header: 'DOI',
      size: 160,
    },
    {
      accessorFn: (row) => row.magazine,
      header: 'Czasopismo',
      size: 160,
    },
    {
      accessorFn: (row) => row.year,
      header: 'Rok',
      size: 88,
    },
    {
      accessorFn: (row) => row.ministerialPoints,
      header: 'Punkty ministerialne',
      size: 120,
    },
    {
      id: 'actions',
      header: ActionsHeader,
      cell: (cell) => (
        <Button variant="dangerOutline" size="xs" onClick={() => askToDelete([cell.row.original])}>
          <TrashIcon className="h-4 w-4" />
          Usuń
        </Button>
      ),
      size: 92,
    },
  ];

  return (
    <>
      <Layout title="Moje publikacje">
        <Table
          data={ownPublicationsQuery.data}
          columns={columns}
          virtualized
          rowSelectionState={selectedPublications}
          setRowSelectionState={setSelectedPublications}
          getRowId={(row) => row.id}
          emptyTableMessage="Nie dodano żadnej publikacji"
          buttons={(defaultButtons, table) => [
            <UploadButton
              key="upload"
              isImporting={uploadPublicationsMutation.isPending}
              onUpload={(publications) => uploadPublicationsMutation.mutate({ data: publications })}
            />,
            <ButtonAnchor
              key="goToRepository"
              variant="primaryOutline"
              href="https://repozytorium.bg.ug.edu.pl/search.seam"
              target="_blank"
            >
              Przejdź do repozytorium BG
              <ArrowSquareOutIcon className="h-4 w-4" />
            </ButtonAnchor>,
            <Button
              key="removeAllPublications"
              variant="dangerOutline"
              onClick={() => setIsDeleteAllModalOpen(true)}
              disabled={!ownPublicationsQuery.data?.length}
            >
              <TrashIcon className="h-4 w-4" />
              Usuń wszystkie publikacje
            </Button>,
            <Button
              key="removeSelectedPublications"
              variant="dangerOutline"
              onClick={() => askToDelete(table.getFilteredSelectedRowModel().rows.map((row) => row.original))}
              disabled={!table.getFilteredSelectedRowModel().rows.length}
            >
              <TrashIcon className="h-4 w-4" />
              Usuń zaznaczone publikacje
            </Button>,
            ...defaultButtons,
          ]}
        ></Table>
      </Layout>
      <ConfirmationModal
        title={`Czy na pewno chcesz usunąć ${deleteLabel}?`}
        confirmLabel={`Usuń ${deleteLabel}`}
        isOpen={isDeleteModalOpen}
        isPending={isDeleting}
        onConfirm={() => void deletePublications()}
        onClose={() => setIsDeleteModalOpen(false)}
      >
        {deleteCount === 1 && (
          <p className="mb-2 font-semibold wrap-anywhere">
            {publicationsToDelete[0].title ?? publicationsToDelete[0].doi}
          </p>
        )}
        Usunięcie publikacji jest nieodwracalne.
      </ConfirmationModal>
      <ConfirmationModal
        title="Czy na pewno chcesz usunąć wszystkie publikacje?"
        confirmLabel="Usuń wszystkie publikacje"
        isOpen={isDeleteAllModalOpen}
        isPending={deleteAllOwnPublicationsMutation.isPending}
        onConfirm={() =>
          deleteAllOwnPublicationsMutation.mutate(undefined, {
            onSuccess: () => {
              setSelectedPublications({});
              setIsDeleteAllModalOpen(false);
            },
          })
        }
        onClose={() => setIsDeleteAllModalOpen(false)}
      >
        Usunięcie publikacji jest nieodwracalne.
      </ConfirmationModal>
    </>
  );
}
