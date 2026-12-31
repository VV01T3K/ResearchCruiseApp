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
  useDeleteCurrentUserPublications,
  useGetCurrentUserPublicationsSuspense,
  useImportCurrentUserPublications,
} from '@/api/generated/endpoints/users.gen';
import type { PublicationResponse } from '@/api/generated/schemas';
import { groupedQueryStaleTime } from '@/integrations/tanstack/query/root-provider';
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
  const [publicationsToDelete, setPublicationsToDelete] = React.useState<PublicationResponse[]>([]);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = React.useState(false);
  const ownPublicationsQuery = useGetCurrentUserPublicationsSuspense({ query: { staleTime: groupedQueryStaleTime } });
  const deletePublicationsMutation = useDeleteCurrentUserPublications({
    mutation: {
      onSuccess: () => setIsDeleteModalOpen(false),
      onError: (error) => toast.error(getErrorMessage(error, 'Nie udało się usunąć publikacji')),
    },
  });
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
              key="removeSelectedPublications"
              variant="dangerOutline"
              onClick={() => askToDelete(table.getFilteredSelectedRowModel().rows.map((row) => row.original))}
              disabled={!table.getFilteredSelectedRowModel().rows.length}
            >
              <TrashIcon className="h-4 w-4" />
              Usuń zaznaczone ({table.getFilteredSelectedRowModel().rows.length})
            </Button>,
            ...defaultButtons,
          ]}
        ></Table>
      </Layout>
      <ConfirmationModal
        title={`Czy na pewno chcesz usunąć ${deleteLabel}?`}
        confirmLabel={`Usuń ${deleteLabel}`}
        isOpen={isDeleteModalOpen}
        isPending={deletePublicationsMutation.isPending}
        onConfirm={() => deletePublicationsMutation.mutate({ data: publicationsToDelete.map(({ id }) => id) })}
        onClose={() => setIsDeleteModalOpen(false)}
      >
        {deleteCount === 1 && (
          <p className="mb-2 font-semibold wrap-anywhere">
            {publicationsToDelete[0].title ?? publicationsToDelete[0].doi}
          </p>
        )}
        Usunięcie publikacji jest nieodwracalne.
      </ConfirmationModal>
    </>
  );
}
