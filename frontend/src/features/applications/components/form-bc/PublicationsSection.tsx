import { ColumnDef } from '@/integrations/tanstack/table/features';

import { Accordion } from '@/components/shared/Accordion';
import { Table } from '@/components/shared/table/Table';
import { PublicationInstructions } from '@/features/applications/components/PublicationInstructions';
import type { FormBViewModel } from '@/features/applications/models/formB-view-model';
import {
  getPublicationCategoryLabel,
  PublicationValues,
} from '@/features/applications/schemas/types/PublicationValues';

export function PublicationsSection({ context }: { context: Pick<FormBViewModel, 'formA'> }) {
  const { formA } = context;

  const columns: ColumnDef<PublicationValues>[] = [
    {
      header: 'Lp.',
      cell: ({ row }) => `${row.index + 1}. `,
      size: 10,
    },
    {
      header: 'Kategoria',
      accessorFn: (row) => getPublicationCategoryLabel(row.category),
      enableColumnFilter: false,
      enableSorting: false,
      size: 10,
    },
    {
      header: 'Informacje',
      accessorFn: (row) => `${row.doi}, ${row.authors}, ${row.title}, ${row.magazine}`,
      enableColumnFilter: false,
      enableSorting: false,
      cell: ({ row }) => (
        <div className="grid min-w-80 grid-cols-2 gap-x-4 md:mx-32 md:min-w-0 md:gap-0 md:text-left">
          <div className="font-semibold">DOI:</div>
          <div className="text-center">{row.original.doi}</div>
          <div className="font-semibold">Autorzy:</div>
          <div className="text-center">{row.original.authors}</div>
          <div className="font-semibold">Tytuł:</div>
          <div className="text-center">{row.original.title}</div>
          <div className="font-semibold">Czasopismo:</div>
          <div className="text-center">{row.original.magazine}</div>
        </div>
      ),
      size: 40,
    },
    {
      header: 'Rok wydania',
      accessorFn: (row) => {
        if (row.year === 0) {
          return 1900;
        } else {
          return row.year;
        }
      },
      enableColumnFilter: false,
      enableSorting: false,
      size: 10,
    },
    {
      header: 'Punkty ministerialne',
      accessorFn: (row) => row.ministerialPoints,
      enableColumnFilter: false,
      enableSorting: false,
      size: 10,
    },
  ];

  return (
    <Accordion title="10. Publikacje" expandedByDefault>
      <PublicationInstructions />
      <div>
        <Table
          data={formA.publications}
          buttons={() => []}
          columns={columns}
          emptyTableMessage="Nie dodano żadnej publikacji."
        />
      </div>
    </Accordion>
  );
}
