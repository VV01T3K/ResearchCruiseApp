import { describe, expect, it, vi } from 'vite-plus/test';
import writeXlsxFile from 'write-excel-file/node';

import {
  exportCruiseDayDetailsToXlsx,
  parseCruiseDayDetailsFromCsv,
  parseCruiseDayDetailsFromFile,
  parseCruiseDayDetailsFromXlsx,
} from '@/lib/applications/csvParser';

const exported = vi.hoisted(() => ({ rows: [] as (string | number | null)[][] }));
vi.mock('write-excel-file/browser', () => ({
  default: (rows: (string | number | null)[][]) => {
    exported.rows = rows;
    return { toFile: async () => {} };
  },
}));

async function xlsxFile(rows: (string | number | null)[][]): Promise<File> {
  const buffer = await writeXlsxFile(rows).toBuffer();
  return new File([new Uint8Array(buffer)], 'cruise-days.xlsx');
}

describe('parseCruiseDayDetailsFromXlsx', () => {
  it('reads cruise days from the first sheet', async () => {
    const file = await xlsxFile([
      ['Dzien', 'Godziny', 'Zadanie', 'Rejon', 'Uwagi'],
      [1, 12, 'Pomiary CTD', 'Głębia Gdańska', 'Brak'],
      [null, null, null, null, null],
      [2, 6.5, 'Połów', 'Rynna Słupska', null],
    ]);

    await expect(parseCruiseDayDetailsFromXlsx(file)).resolves.toEqual([
      {
        number: 1,
        hours: 12,
        taskName: 'Pomiary CTD',
        region: 'Głębia Gdańska',
        position: '',
        comment: 'Brak',
      },
      {
        number: 2,
        hours: 7,
        taskName: 'Połów',
        region: 'Rynna Słupska',
        position: '',
        comment: '',
      },
    ]);
  });

  it('reads positions in the exported layout', async () => {
    const file = await xlsxFile([
      ['LAT', '', '', 'LONG', '', '', 'Nazwa Punktu'],
      ['54', '30.5', 'N', '18', '45.2', 'E', 'P1'],
    ]);

    const [row] = await parseCruiseDayDetailsFromXlsx(file);

    expect(row.position).toBe('54 30.5 N, 18 45.2 E - P1');
  });

  it('keeps positions through export and re-import', async () => {
    const positions = [
      '54 30.5 N, 18 45.2 E - P1',
      'Stacja pomiarowa Głębia Gdańska A',
      '116 stacja Gdańsk Nowy Port',
      'Głębia - P2',
      '',
    ];
    await exportCruiseDayDetailsToXlsx(
      positions.map((position) => ({
        number: 1,
        hours: 1,
        taskName: '',
        region: '',
        position,
        comment: '',
      }))
    );

    const rows = await parseCruiseDayDetailsFromXlsx(await xlsxFile(exported.rows));

    expect(rows.map((row) => row.position)).toEqual(positions.slice(0, -1));
  });

  it('rejects files that are not spreadsheets', async () => {
    const file = new File(['not a spreadsheet'], 'broken.xlsx');

    await expect(parseCruiseDayDetailsFromXlsx(file)).rejects.toThrow('Nie udało się odczytać pliku XLSX');
  });
});

describe('parseCruiseDayDetailsFromFile', () => {
  it.each(['dni.csv', 'dni.txt'])('reads %s as CSV text', async (name) => {
    const file = new File(['Dzien;Godziny;Zadanie\n1;12;Pomiary CTD'], name);

    await expect(parseCruiseDayDetailsFromFile(file)).resolves.toMatchObject([
      { number: 1, hours: 12, taskName: 'Pomiary CTD' },
    ]);
  });

  it('rejects other formats instead of reading them as CSV', async () => {
    const file = new File(['binary'], 'dni.xls');

    await expect(parseCruiseDayDetailsFromFile(file)).rejects.toThrow('Nieobsługiwany format pliku');
  });

  it.each([
    ['Dzien;Godziny\n367;1', 'Wiersz 2: dzień musi być liczbą całkowitą od 0 do 366.'],
    ['Dzien;Godziny\n1,5;1', 'Wiersz 2: dzień'],
    ['Tytuł;\nDzien;Godziny\n1;1\n\n1;-5,5', 'Wiersz 5: liczba godzin musi być liczbą od 0 do 24.'],
    ['Dzien;Godziny\n1;25', 'Wiersz 2: liczba godzin'],
    ['Dzien;Godziny\n1;24,4', 'Wiersz 2: liczba godzin'],
    ['Dzien;Godziny\n1;-0,4', 'Wiersz 2: liczba godzin'],
    [`Dzien\n${'1\n'.repeat(1001)}`, 'zbyt wiele wierszy'],
    ['x'.repeat(1024 * 1024 + 1), 'zbyt duży'],
  ])('rejects impossible imports: %#', async (content, message) => {
    await expect(parseCruiseDayDetailsFromFile(new File([content], 'dni.csv'))).rejects.toThrow(message);
  });

  it('rounds decimal-comma hours and reports the spreadsheet row', async () => {
    await expect(parseCruiseDayDetailsFromFile(new File(['Dzien;Godziny\n1;6,5'], 'dni.csv'))).resolves.toMatchObject([
      { number: 1, hours: 7 },
    ]);
    const file = await xlsxFile([['Tytuł'], ['Dzien', 'Godziny'], [1, 1], [null, null], [1, '-5,5']]);
    await expect(parseCruiseDayDetailsFromXlsx(file)).rejects.toThrow('Wiersz 5: liczba godzin');
  });
});

it.each([',', ';'])('imports quoted fields and escaped quotes with delimiter %s', (delimiter) => {
  const csv = [
    ['day', 'hours', 'task name', 'region', 'comment'].join(delimiter),
    ['1', '8', '"Pomiary, woda; osady"', 'Zatoka', '"Stacja ""A"""'].join(delimiter),
  ].join('\n');
  expect(parseCruiseDayDetailsFromCsv(csv)).toEqual([
    {
      number: 1,
      hours: 8,
      taskName: 'Pomiary, woda; osady',
      region: 'Zatoka',
      position: '',
      comment: 'Stacja "A"',
    },
  ]);
});
it('imports Polish headers, CRLF, coordinates and a named station', () => {
  expect(
    parseCruiseDayDetailsFromCsv(
      'dzien;godziny;zadanie;rejon;LAT;;;LONG;;;Nazwa Punktu\r\n1;8;Pomiary;Zatoka;54;30;N;18;40;E;A\r\n\r\n'
    )
  ).toEqual([
    {
      number: 1,
      hours: 8,
      taskName: 'Pomiary',
      region: 'Zatoka',
      position: '54 30 N, 18 40 E - A',
      comment: '',
    },
  ]);
});
it('keeps a quoted multi-line cell in one row', () => {
  expect(parseCruiseDayDetailsFromCsv('day;comment;hours\n1;"linia 1\nlinia 2";8\n2;;4')).toMatchObject([
    { number: 1, comment: 'linia 1\nlinia 2', hours: 8 },
    { number: 2, comment: '', hours: 4 },
  ]);
});
it('rejects an unclosed quote', () => {
  expect(() => parseCruiseDayDetailsFromCsv('day;comment\n1;"bez końca')).toThrow('Nie udało się odczytać pliku.');
});
it('rejects a header without data rows', () => {
  expect(() => parseCruiseDayDetailsFromCsv('day,hours')).toThrow(
    'Plik CSV musi zawierać wiersz nagłówka i przynajmniej jeden wiersz danych'
  );
});
it('rejects an incomplete set of coordinate columns', () => {
  expect(() => parseCruiseDayDetailsFromCsv('day,LAT\n1,54')).toThrow(
    'Jeśli jedna z kolumn latitude(LAT), longitude(LONG) lub "Nazwa Punktu" jest obecna, wszystkie trzy muszą być obecne'
  );
});
it('detects the delimiter after a leading blank line', () => {
  expect(parseCruiseDayDetailsFromCsv('\ndzien;godziny;zadanie\n1;8;Pomiary')).toMatchObject([
    { number: 1, hours: 8, taskName: 'Pomiary' },
  ]);
});
it.each([
  ['Plan rejsu;;', ';'],
  ['Plan rejsu', ','],
  ['Plan rejsu', ';'],
  ['Plan rejsu, lato 2027', ';'],
  ['Rejon, lato 2027', ';'],
  ['Rejon, lato 2027', ','],
  ['Plan; rejsu', ','],
  ['"Plan\nrejsu";;', ';'],
])('takes the delimiter from the header below the title %j (%s)', (title, delimiter) => {
  const rows = [
    ['day', 'comment', 'hours'],
    ['1', 'Test', '8'],
  ].map((cells) => cells.join(delimiter));
  expect(parseCruiseDayDetailsFromCsv([title, ...rows].join('\n'))).toMatchObject([
    { number: 1, comment: 'Test', hours: 8 },
  ]);
});
it('keeps the header when a comment is a column name', () => {
  expect(parseCruiseDayDetailsFromCsv('day,comment\n1,LAT\n2,CTD')).toMatchObject([
    { number: 1, comment: 'LAT' },
    { number: 2, comment: 'CTD' },
  ]);
});
it('allows missing optional columns', () => {
  expect(parseCruiseDayDetailsFromCsv('day\n1')).toEqual([
    { number: 1, hours: 0, taskName: '', region: '', position: '', comment: '' },
  ]);
});
