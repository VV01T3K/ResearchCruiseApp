import { submitApplicationForm } from '@/integrations/tanstack/form/submitApplicationForm';
import { useIsFetching } from '@tanstack/react-query';
import { contractScansFilter } from '@/features/applications/hooks/useHistoricalContracts';
import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useReactToPrint } from 'react-to-print';

import { ActionsSection } from '@/features/applications/components/formA/ActionsSection';
import { ContractsSection } from '@/features/applications/components/formA/ContractsSection';
import { CruiseGoalSection } from '@/features/applications/components/formA/CruiseGoalSection';
import { CruiseLengthSection } from '@/features/applications/components/formA/CruiseLengthSection';
import { CruiseManagerInfoSection } from '@/features/applications/components/formA/CruiseManagerInfoSection';
import { MembersSection } from '@/features/applications/components/formA/MembersSection';
import { PermissionsSection } from '@/features/applications/components/formA/PermissionsSection';
import { PrintTemplate } from '@/features/applications/components/formA/PrintTemplate';
import { PublicationsSection } from '@/features/applications/components/formA/PublicationsSection';
import { ResearchAreaSection } from '@/features/applications/components/formA/ResearchAreaSection';
import { ResearchTasksSection } from '@/features/applications/components/formA/ResearchTasksSection';
import { SPUBTasksSection } from '@/features/applications/components/formA/SPUBTasksSection';
import { SupervisorInfoSection } from '@/features/applications/components/formA/SupervisorInfoSection';
import type { FormAViewModel } from '@/features/applications/models/formA-view-model';
import { useTypedAppFormContext } from '@/integrations/tanstack/form/hook';
import { formADefaultValues, type FormAValues } from '@/features/applications/schemas/formA.schema';

type Props = {
  context: FormAViewModel & {
    onSaveDraft: () => void;
    actionsDisabled?: boolean;
  };
};
export function FormView({ context }: Props) {
  const form = useTypedAppFormContext({ defaultValues: formADefaultValues });
  const isLoadingScans = useIsFetching(contractScansFilter) > 0;
  const componentRef = useRef<HTMLDivElement>(null);
  const [printValues, setPrintValues] = useState<FormAValues | null>(null);

  const handlePrint = useReactToPrint({
    contentRef: componentRef,
    onBeforePrint: () => {
      flushSync(() => setPrintValues(form.state.values));
      return Promise.resolve();
    },
    onAfterPrint: () => setPrintValues(null),
    onPrintError: () => setPrintValues(null),
  });

  return (
    <>
      <form
        noValidate
        className="space-y-8"
        onSubmit={(event) => {
          event.preventDefault();
          event.stopPropagation();
          void submitApplicationForm(form, false);
        }}
      >
        <CruiseManagerInfoSection context={context} />
        <CruiseLengthSection context={context} />
        <PermissionsSection context={context} />
        <ResearchAreaSection context={context} />
        <CruiseGoalSection context={context} />
        <ResearchTasksSection context={context} />
        <ContractsSection context={context} />
        <MembersSection context={context} />
        <PublicationsSection context={context} />
        <SPUBTasksSection context={context} />
        <SupervisorInfoSection context={context} />
        <form.FormErrors />
        <ActionsSection
          onSaveDraft={context.onSaveDraft}
          onPrint={handlePrint}
          disabled={context.actionsDisabled || isLoadingScans}
          context={context}
        />
      </form>
      {printValues && <PrintTemplate ref={componentRef} context={context} values={printValues} />}
    </>
  );
}
