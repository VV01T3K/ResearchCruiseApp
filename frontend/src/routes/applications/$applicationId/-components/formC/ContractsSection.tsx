import { CancelledError, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { getGetHistoricalContractScansSuspenseQueryOptions } from '@/api/generated/endpoints/applications.gen';
import { getErrorMessage } from '@/api/errors';
import { mapContractToValues } from '@/features/applications/schemas/formA.schema';
import { ColumnDef } from '@/integrations/tanstack/table/features';

import { Accordion } from '@/components/shared/Accordion';
import { InputErrorsList } from '@/components/shared/inputs/parts/InputErrorsList';
import { toast } from '@/components/shared/layout/toast';
import { Table } from '@/components/shared/table/Table';
import { ActionsHeader, DeleteRowCell } from '@/integrations/tanstack/table/DeleteRowCell';
import { getErrors } from '@/integrations/tanstack/form/errors';
import { AddMenuButton } from '@/features/applications/components/form-controls/AddMenuButton';
import { useTypedAppFormContext } from '@/integrations/tanstack/form/hook';
import type { FormCViewModel } from '@/features/applications/models/formC-view-model';
import { formCDefaultValues } from '@/features/applications/schemas/formC.schema';
import { ContractValues, getContractCategoryName } from '@/features/applications/schemas/types/ContractValues';

export function ContractsSection({ context }: { context: FormCViewModel }) {
  const form = useTypedAppFormContext({ defaultValues: formCDefaultValues });
  const queryClient = useQueryClient();
  const { isReadonly, formAInitValues } = context;

  // Scans still loading for a form the user has left or stopped editing must not hold up the next one.
  useEffect(
    () => () => void queryClient.cancelQueries({ queryKey: ['applications', 'contracts'] }, { silent: true }),
    [queryClient, isReadonly]
  );

  function getColumns(): ColumnDef<ContractValues>[] {
    return [
      {
        header: 'Lp.',
        cell: ({ row }) => `${row.index + 1}. `,
        size: 5,
      },
      {
        header: 'Kategoria',
        accessorFn: (row) => getContractCategoryName(row.category),
        cell: ({ row }) => (
          <form.AppField name={`contracts[${row.index}].category`}>
            {(field) => getContractCategoryName(field.state.value)}
          </form.AppField>
        ),
        size: 10,
      },
      {
        header: 'Instytucja',
        accessorFn: (row) => `${row.institutionName}, ${row.institutionUnit}, ${row.institutionLocalization}`,
        cell: ({ row }) => (
          <>
            <form.AppField name={`contracts[${row.index}].institutionName`}>
              {(field) => (
                <field.TextField
                  aria-label={`Nazwa instytucji, wiersz ${row.index + 1}`}
                  label="Nazwa instytucji"
                  placeholder='np. "Uniwersytet Gdański"'
                  disabled={isReadonly}
                />
              )}
            </form.AppField>
            <form.AppField name={`contracts[${row.index}].institutionUnit`}>
              {(field) => (
                <field.TextField
                  aria-label={`Jednostka, wiersz ${row.index + 1}`}
                  label="Jednostka"
                  placeholder='np. "Wydział Biologii"'
                  disabled={isReadonly}
                />
              )}
            </form.AppField>
            <form.AppField name={`contracts[${row.index}].institutionLocalization`}>
              {(field) => (
                <field.TextField
                  aria-label={`Lokalizacja instytucji, wiersz ${row.index + 1}`}
                  label="Lokalizacja instytucji"
                  placeholder='np. "Gdańsk"'
                  disabled={isReadonly}
                />
              )}
            </form.AppField>
          </>
        ),
        size: 30,
      },
      {
        header: 'Opis',
        accessorFn: (row) => row.description,
        cell: ({ row }) => (
          <form.AppField name={`contracts[${row.index}].description`}>
            {(field) => (
              <field.TextField
                aria-label={`Opis, wiersz ${row.index + 1}`}
                label="Opis"
                placeholder='np. "Umowa o współpracy"'
                disabled={isReadonly}
              />
            )}
          </form.AppField>
        ),
        size: 30,
      },
      {
        header: 'Skany',
        accessorFn: (row) => row.scans,
        enableColumnFilter: false,
        enableSorting: false,
        cell: ({ row }) => (
          <form.AppField name={`contracts[${row.index}].scans`}>
            {(field) => (
              <field.FileField
                allowMultiple={true}
                label="Skany"
                uploadMessage="Kliknij lub przeciągnij pliki"
                maxSizeInMb={2}
                disabled={isReadonly}
              />
            )}
          </form.AppField>
        ),
        size: 20,
      },
      {
        id: 'actions',
        header: ActionsHeader,
        cell: DeleteRowCell,
        size: 5,
      },
    ];
  }
  const columns = getColumns();

  return (
    <Accordion
      title="8. Umowy regulujące współpracę, w ramach której zostały zrealizowane zadania badawcze"
      expandedByDefault
    >
      <div>
        <form.AppField name="contracts" mode="array">
          {(field) => (
            <>
              <Table
                columns={columns}
                meta={{
                  removeRow: (index) => {
                    field.removeValue(index);
                    field.handleBlur();
                  },
                }}
                data={field.state.value}
                buttons={() => [
                  <AddMenuButton
                    key="new"
                    options={[
                      { name: 'Krajowa', category: 'domestic' },
                      { name: 'Międzynarodowa', category: 'international' },
                    ].map(({ name, category }) => ({
                      label: name,
                      onSelect: () => {
                        field.pushValue({
                          category: category as ContractValues['category'],
                          institutionName: '',
                          institutionUnit: '',
                          institutionLocalization: '',
                          description: '',
                          scans: [],
                        });
                        field.handleBlur();
                      },
                    }))}
                    variant="primary"
                    disabled={isReadonly}
                  >
                    Dodaj nowy kontrakt
                  </AddMenuButton>,
                  <AddMenuButton
                    key="historical"
                    options={formAInitValues.historicalContracts.map((contract) => ({
                      label: `${contract.institutionName}, ${contract.institutionUnit}, ${contract.institutionLocalization} - ${contract.description}`,
                      onSelect: async () => {
                        let scans = contract.scans ?? [];
                        if (scans.length === 0 && contract.id) {
                          const loadingToast = toast.loading('Wczytywanie skanów umowy...');
                          try {
                            scans = await queryClient.query({
                              ...getGetHistoricalContractScansSuspenseQueryOptions(contract.id),
                              networkMode: 'always',
                            });
                          } catch (error) {
                            if (error instanceof CancelledError) return;
                            toast.error(getErrorMessage(error, 'Nie udało się wczytać skanów umowy'));
                            return;
                          } finally {
                            toast.dismiss(loadingToast);
                          }
                        }
                        field.pushValue(mapContractToValues({ ...contract, scans }));
                        field.handleBlur();
                      },
                    }))}
                    variant="primaryOutline"
                    disabled={isReadonly}
                  >
                    Dodaj historyczną umowę
                  </AddMenuButton>,
                ]}
                emptyTableMessage="Nie dodano żadnej umowy."
                disabled={isReadonly}
                errors={getErrors(field.state.meta, form.state.submissionAttempts)}
              />
              <InputErrorsList errors={getErrors(field.state.meta, form.state.submissionAttempts)} />
            </>
          )}
        </form.AppField>
      </div>
    </Accordion>
  );
}
