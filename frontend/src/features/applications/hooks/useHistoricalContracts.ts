import { CancelledError, type QueryClient, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { getGetHistoricalContractScansSuspenseQueryOptions } from '@/api/generated/endpoints/applications.gen';
import { getErrorMessage } from '@/api/errors';
import type { ContractFields } from '@/api/generated/schemas';
import { toast } from '@/components/shared/layout/toast';
import { mapContractToValues } from '@/features/applications/schemas/formA.schema';

export const contractScansFilter = { queryKey: ['applications', 'contracts'] };

export const isAddingContract = (queryClient: QueryClient) => queryClient.isFetching(contractScansFilter) > 0;

export function useLoadHistoricalContract(isReadonly: boolean) {
  const queryClient = useQueryClient();

  // Scans still loading for a form the user has left or stopped editing must not hold up the next one.
  useEffect(
    () => () => void queryClient.cancelQueries(contractScansFilter, { silent: true }),
    [queryClient, isReadonly]
  );

  /** Returns undefined when the scans could not be loaded or are no longer needed. */
  return async (contract: ContractFields) => {
    if (contract.scans?.length || !contract.id) return mapContractToValues(contract);
    const loadingToast = toast.loading('Wczytywanie skanów umowy...');
    try {
      const scans = await queryClient.query({
        ...getGetHistoricalContractScansSuspenseQueryOptions(contract.id),
        networkMode: 'always',
      });
      return mapContractToValues({ ...contract, scans });
    } catch (error) {
      if (!(error instanceof CancelledError)) {
        toast.error(getErrorMessage(error, 'Nie udało się wczytać skanów umowy'));
      }
      return undefined;
    } finally {
      toast.dismiss(loadingToast);
    }
  };
}
