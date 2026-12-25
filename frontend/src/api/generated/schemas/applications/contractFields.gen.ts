import * as zod from 'zod';
import { FileContent } from './fileContent.gen.ts';

export const contractFieldsIdRegExp = new RegExp('^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$');


export const ContractFields = zod.object({
  "id": zod.string().regex(contractFieldsIdRegExp).nullish(),
  "category": zod.string().optional(),
  "institutionName": zod.string().nullish(),
  "institutionUnit": zod.string().nullish(),
  "institutionLocalization": zod.string().nullish(),
  "description": zod.string().nullish(),
  "scans": zod.array(FileContent).optional()
});

export type ContractFields = zod.input<typeof ContractFields>;
export type ContractFieldsOutput = zod.output<typeof ContractFields>;
