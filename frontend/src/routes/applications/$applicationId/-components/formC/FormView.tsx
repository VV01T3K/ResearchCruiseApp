import { submitApplicationForm } from '@/integrations/tanstack/form/submitApplicationForm';
import { useIsFetching } from '@tanstack/react-query';
import { contractScansFilter } from '@/features/applications/hooks/useHistoricalContracts';
import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useReactToPrint } from 'react-to-print';

import { ActionsSection } from '@/features/applications/components/form-bc/ActionsSection';
import { AdditionalPermissionsSection } from '@/features/applications/components/form-bc/AdditionalPermissionsSection';
import { CruiseGoalSection } from '@/features/applications/components/form-bc/CruiseGoalSection';
import { CruiseInfoSection } from '@/features/applications/components/form-bc/CruiseInfoSection';
import { PublicationsSection } from '@/features/applications/components/form-bc/PublicationsSection';
import { ResearchEquipmentsSection } from '@/features/applications/components/form-bc/ResearchEquipmentsSection';
import { ShipEquipmentsSection } from '@/features/applications/components/form-bc/ShipEquipmentsSection';
import { AdditionalDescriptionSection } from './AdditionalDescriptionSection';
import { CollectedSamplesSection } from './CollectedSamplesSection';
import { ContractsSection } from './ContractsSection';
import { CruiseDayDetailsSection } from './CruiseDayDetailsSection';
import { CruiseDetailsSection } from './CruiseDetailsSection';
import { CruiseManagerInfoSection } from './CruiseManagerInfoSection';
import { MembersSection } from './MembersSection';
import { PrintTemplate } from './PrintTemplate';
import { ResearchAreaSection } from './ResearchAreaSection';
import { ResearchTasksEffectsSection } from './ResearchTasksEffectsSection';
import { ShipUsageSection } from './ShipUsageSection';
import { SPUBReportDataSection } from './SPUBReportDataSection';
import { SPUBTasksSection } from './SPUBTasksSection';
import { useFormCContext, type FormCViewModel } from '@/features/applications/models/formC-view-model';
import type { FormCValues } from '@/features/applications/schemas/formC.schema';

type Props = {
  context: FormCViewModel & {
    onSaveDraft: () => void;
    actionsDisabled?: boolean;
  };
};
export function FormView({ context }: Props) {
  const form = useFormCContext();
  const isLoadingScans = useIsFetching(contractScansFilter) > 0;
  const componentRef = useRef<HTMLDivElement>(null);
  const [printValues, setPrintValues] = useState<FormCValues | null>(null);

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
        className="space-y-8"
        onSubmit={(event) => {
          event.preventDefault();
          event.stopPropagation();
          void submitApplicationForm(form, false);
        }}
      >
        <CruiseInfoSection context={context} />
        <CruiseManagerInfoSection context={context} />
        <ShipUsageSection context={context} />
        <AdditionalPermissionsSection
          form={form}
          fields={{ permissions: 'permissions' }}
          title="4. Dodatkowe pozwolenia do przeprowadzonych w trakcie rejsu badań"
          context={context}
        />
        <ResearchAreaSection context={context} />
        <CruiseGoalSection context={context} />
        <ResearchTasksEffectsSection context={context} />
        <ContractsSection context={context} />
        <MembersSection context={context} />
        <PublicationsSection context={context} />
        <SPUBTasksSection context={context} />
        <CruiseDetailsSection context={context} />
        <CruiseDayDetailsSection context={context} />
        <ResearchEquipmentsSection
          form={form}
          fields={{ researchEquipments: 'researchEquipments' }}
          title="14. Lista sprzętu i aparatury badawczej użytej podczas rejsu"
          context={context}
        />
        <ShipEquipmentsSection form={form} fields={{ shipEquipmentsIds: 'shipEquipmentsIds' }} context={context} />
        <CollectedSamplesSection context={context} />
        <SPUBReportDataSection context={context} />
        <AdditionalDescriptionSection context={context} />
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
