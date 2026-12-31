import * as zod from 'zod';

export const getApplicationFilterCountsParamsNumberItemRegExpTwo = new RegExp('^-?(?:0|[1-9]\\d*)$');
export const getApplicationFilterCountsParamsYearItemRegExpTwo = new RegExp('^-?(?:0|[1-9]\\d*)$');
export const getApplicationFilterCountsParamsCruiseManagerItemRegExp = new RegExp('^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$');

export const GetApplicationFilterCountsParams = zod.object({
  "number": zod.array(zod.union([zod.int(),zod.stringFormat('int32', getApplicationFilterCountsParamsNumberItemRegExpTwo)])).optional(),
  "date": zod.array(zod.iso.date()).optional(),
  "status": zod.array(zod.string()).optional(),
  "year": zod.array(zod.union([zod.int(),zod.stringFormat('int32', getApplicationFilterCountsParamsYearItemRegExpTwo)])).optional(),
  "cruiseManager": zod.array(zod.string().regex(getApplicationFilterCountsParamsCruiseManagerItemRegExp)).optional()
})

export type GetApplicationFilterCountsParams = zod.input<typeof GetApplicationFilterCountsParams>;
export type GetApplicationFilterCountsParamsOutput = zod.output<typeof GetApplicationFilterCountsParams>;
