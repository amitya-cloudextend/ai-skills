const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '../plugins/extendinsights-netsuite/skills/xavi-report-builder');
const read = name => fs.readFileSync(path.join(root, 'references', name), 'utf8');

function block(file, marker) {
  const blocks = [...read(file).matchAll(/```javascript\n([\s\S]*?)```/g)].map(m => m[1]);
  const result = blocks.find(b => b.includes(marker));
  assert.ok(result, `Missing runnable example: ${file} ${marker}`);
  return result;
}

const colIndex = col => [...col].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);

const colLetter = num => {
  let out = '';
  let n = num;
  while (n) {
    n--;
    out = String.fromCharCode(65 + (n % 26)) + out;
    n = Math.floor(n / 26);
  }
  return out;
};

function capture() {
  const cells = new Map();
  return {
    cells,
    sheet: {
      getRange(address) {
        const m = address.match(/^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/);
        assert.ok(m, address);
        return {
          set formulas(rows) {
            const width = colIndex(m[3] || m[1]) - colIndex(m[1]) + 1;
            const height = +(m[4] || m[2]) - +m[2] + 1;
            assert.equal(rows.length, height, address);
            rows.forEach((row, y) => {
              assert.equal(row.length, width, address);
              row.forEach((formula, x) => {
                cells.set(`${colLetter(colIndex(m[1]) + x)}${+m[2] + y}`, formula);
              });
            });
          }
        };
      }
    }
  };
}

function run(code, extra = {}) {
  const cap = capture();
  vm.runInNewContext(code, {
    sheet: cap.sheet,
    includePriorYear: true,
    includeTextHelpers: false,
    ...extra
  });
  return cap.cells;
}

function evaluateDate(formula, inputs) {
  let text = formula.slice(1);
  for (const [cell, value] of Object.entries(inputs)) {
    text = text.replaceAll(cell, String(value));
  }
  return vm.runInNewContext(text, { DATE: (y, m, d) => new Date(Date.UTC(y, m - 1, d)) });
}

const iso = date => date.toISOString().slice(0, 10);

test('all fiscal starts generate twelve consecutive months, including leap years', () => {
  const cells = run(block('_conventions.md', 'const months'));
  for (const year of [2023, 2024, 2025]) {
    for (let start = 1; start <= 12; start++) {
      for (let monthOffset = 0; monthOffset < 12; monthOffset++) {
        for (const [row, fyYear] of [[3, year], [4, year - 2]]) {
          const actual = evaluateDate(cells.get(`${colLetter(4 + monthOffset)}${row}`), {
            '$B$2': year,
            '$B$11': year - 2,
            '$B$9': start
          });
          assert.equal(iso(actual), iso(new Date(Date.UTC(fyYear, start - 1 + monthOffset, 1))));
        }
      }
    }
  }
});

test('quarter boundaries partition the same fiscal year without gaps or overlaps', () => {
  const cells = run(block('_conventions.md', 'const quarterStarts'));
  for (let start = 1; start <= 12; start++) {
    for (let quarter = 0; quarter < 4; quarter++) {
      for (const [startRow, endRow, year] of [[8, 9, 2025], [10, 11, 2022]]) {
        const inputs = { '$B$2': 2025, '$B$11': 2022, '$B$9': start };
        assert.equal(
          iso(evaluateDate(cells.get(`${colLetter(4 + quarter)}${startRow}`), inputs)),
          iso(new Date(Date.UTC(year, start - 1 + 3 * quarter, 1)))
        );
        assert.equal(
          iso(evaluateDate(cells.get(`${colLetter(4 + quarter)}${endRow}`), inputs)),
          iso(new Date(Date.UTC(year, start + 1 + 3 * quarter, 1)))
        );
      }
    }
  }
});

test('summary whole-fill covers every revenue and expense month with shared scope', () => {
  const helpers = run(block('_conventions.md', 'const months'));
  const cells = run(block('templates-income-statement.md', 'const liveRows'));
  for (const row of [31, 32, 35, 38, 41]) {
    for (let monthOffset = 0; monthOffset < 12; monthOffset++) {
      const formula = cells.get(`${colLetter(monthOffset + 3)}${row}`);
      assert.ok(formula, `Missing ${colLetter(monthOffset + 3)}${row}`);
      assert.ok(formula.includes('$B$3,$B$4,$B$5,$B$6,$B$8'));
      const helperCell = `${colLetter(monthOffset + 4)}3`;
      assert.ok(helpers.has(helperCell));
      assert.ok(formula.includes(`$${colLetter(monthOffset + 4)}$3,$${colLetter(monthOffset + 4)}$3`));
    }
  }
  for (const addr of helpers.keys()) {
    assert.ok(!cells.has(addr), `Helper overwritten: ${addr}`);
  }
});

test('summary arithmetic includes other income once and subtracts other expense', () => {
  const cells = run(block('templates-income-statement.md', 'const liveRows'));
  const values = { C31: 100, C32: 7, C35: 30, C38: 20, C41: 5 };
  for (const row of [33, 36, 39, 42]) {
    const expr = cells.get(`C${row}`).slice(1).replace(/[A-Z]+\d+/g, ref => {
      assert.ok(ref in values);
      return String(values[ref]);
    });
    values[`C${row}`] = vm.runInNewContext(expr);
  }
  assert.equal(values.C36, 70);
  assert.equal(values.C39, 50);
  assert.equal(values.C42, 52);
});

test('budget column maps contain no overlap and reserve all periods before FY', () => {
  for (const quarterly of [false, true]) {
    const code = block('templates-budget.md', 'const colLetter');
    const blocks = vm.runInNewContext(`${code}\nblocks`, { isQuarterly: quarterly });
    assert.equal(blocks.length, quarterly ? 5 : 13);
    const cols = blocks.flatMap(b => Object.values(b));
    assert.equal(new Set(cols).size, cols.length);
    assert.equal(blocks.at(-1).actual, quarterly ? 'S' : 'AY');
    assert.equal(blocks.at(-1).percent, quarterly ? 'V' : 'BB');
    assert.equal(colIndex(blocks.at(-1).actual), 3 + (quarterly ? 4 : 12) * 4);
  }
});

test('budget calls use quarter range helpers with account, book and category slots intact', () => {
  const code = block('templates-budget.md', 'const budgetFormula');
  for (let quarter = 0; quarter < 4; quarter++) {
    const formula = vm.runInNewContext(`${code}\nbudgetFormula(37,${quarter})`);
    const calls = [...formula.matchAll(/XAVI\.BUDGET\(([^)]+)\)/g)];
    assert.equal(calls.length, 1);
    const args = calls[0][1].split(',');
    assert.equal(args.length, 9);
    assert.equal(args[0], '$A37');
    assert.equal(args[1], `$${colLetter(4 + quarter)}$8`);
    assert.equal(args[2], `$${colLetter(4 + quarter)}$9`);
    assert.equal(args.slice(3).join(','), '$B$3,$B$4,$B$5,$B$6,$B$8,$B$7');
  }
});

test('as-of fiscal start never lies after as-of or more than eleven months before it', () => {
  const e14Match = read('_conventions.md').match(/\| E14 \|[^\n]+`(=[^`]+)`/);
  assert.ok(e14Match, 'Missing E14 formula in _conventions.md');
  const formula = e14Match[1];
  for (const year of [2024, 2025]) {
    for (let month = 1; month <= 12; month++) {
      for (let start = 1; start <= 12; start++) {
        const expr = formula.slice(1).replaceAll('$B$12', 'asOf').replaceAll('$B$9', 'start');
        const date = vm.runInNewContext(expr, {
          asOf: new Date(Date.UTC(year, month - 1, 1)),
          start,
          YEAR: d => d.getUTCFullYear(),
          MONTH: d => d.getUTCMonth() + 1,
          IF: (cond, a, b) => (cond ? a : b),
          DATE: (y, m, d) => new Date(Date.UTC(y, m - 1, d))
        });
        const delta = (year - date.getUTCFullYear()) * 12 + month - 1 - date.getUTCMonth();
        assert.ok(delta >= 0 && delta < 12);
        assert.equal(date.getUTCMonth() + 1, start);
      }
    }
  }
});

test('balance-sheet includes UnbilledRec and equity formulas match per-formula argument order', () => {
  const bs = read('templates-balance-sheet.md');
  assert.ok(bs.includes('| 33 | Unbilled receivables | UnbilledRec |'));
  assert.ok(bs.includes('| 36 | Total current assets | SUM(C31:C35) |'));
  assert.ok(bs.includes('| 58 | Total equity | SUM(C54:C57) |'));
  assert.ok(bs.includes('| 62 | Balance check | C42-C60 |'));
  const lines = bs.split('\n').filter(line => /^C5[4-7]: =/.test(line));
  assert.equal(lines.length, 4);
  assert.ok(lines[0].includes('XAVI.TYPEBALANCE("Equity",,$E$13,$B$3,$B$4,$B$5,$B$6,$B$8)'));
  assert.ok(lines[0].includes('XAVI.BALANCE($B$10,,$E$13,$B$3,$B$4,$B$5,$B$6,$B$8)'));
  assert.equal(lines[1], 'C55: =XAVI.RETAINEDEARNINGS($E$13,$B$3,$B$8,$B$6,$B$4,$B$5)');
  assert.equal(lines[2], 'C56: =XAVI.NETINCOME($E$14,$E$13,$B$3,$B$8,$B$6,$B$4,$B$5)');
  assert.equal(lines[3], 'C57: =XAVI.CTA($E$13,$B$3,$B$8)');
});

test('every NETINCOME, RETAINEDEARNINGS, and CTA formula and signature across references matches v1.13 argument order', () => {
  const refDir = path.join(root, 'references');
  const files = fs.readdirSync(refDir).filter(file => file.endsWith('.md'));
  const formulaCounts = { NETINCOME: 0, RETAINEDEARNINGS: 0, CTA: 0 };
  const signatureCounts = { NETINCOME: 0, RETAINEDEARNINGS: 0, CTA: 0 };
  const expectedSignatures = {
    NETINCOME: 'fromPeriod,toPeriod,[subsidiary],[accountingBook],[class],[department],[location],[customSegment],[fields]',
    RETAINEDEARNINGS: 'period,[subsidiary],[accountingBook],[class],[department],[location],[customSegment],[fields]',
    CTA: 'period,[subsidiary],[accountingBook]'
  };

  for (const name of files) {
    const text = read(name);
    for (const match of text.matchAll(/(=)?XAVI\.(NETINCOME|RETAINEDEARNINGS|CTA)\(([^)]+)\)/g)) {
      const isFormulaCall = Boolean(match[1]);
      const fn = match[2];
      const args = match[3].split(',').map(arg => arg.trim());
      if (!isFormulaCall) {
        signatureCounts[fn]++;
        assert.equal(args.join(','), expectedSignatures[fn], `${name}: ${match[0]}`);
        continue;
      }
      const normalized = args.map(arg => arg.replaceAll('$', ''));
      formulaCounts[fn]++;
      if (fn === 'NETINCOME') {
        assert.ok(args.length >= 7 && args.length <= 9, `${name}: NETINCOME arg count ${args.length}`);
        assert.equal(normalized.slice(2, 7).join(','), 'B3,B8,B6,B4,B5', `${name}: ${match[0]}`);
      } else if (fn === 'RETAINEDEARNINGS') {
        assert.ok(args.length >= 6 && args.length <= 8, `${name}: RETAINEDEARNINGS arg count ${args.length}`);
        assert.equal(normalized.slice(1, 6).join(','), 'B3,B8,B6,B4,B5', `${name}: ${match[0]}`);
      } else if (fn === 'CTA') {
        assert.ok(args.length >= 1 && args.length <= 3, `${name}: CTA arg count ${args.length}`);
        if (args.length >= 2) assert.equal(normalized[1], 'B3', `${name}: ${match[0]}`);
        if (args.length === 3) assert.equal(normalized[2], 'B8', `${name}: ${match[0]}`);
      }
    }
  }
  assert.ok(
    formulaCounts.NETINCOME > 0 && formulaCounts.RETAINEDEARNINGS > 0 && formulaCounts.CTA > 0,
    JSON.stringify(formulaCounts)
  );
  assert.deepEqual(signatureCounts, { NETINCOME: 1, RETAINEDEARNINGS: 1, CTA: 1 });
});

test('aging template uses numeric internal IDs, fills standard buckets, tracks historical E14, and normalizes E16 recon period', () => {
  const agingDoc = read('templates-aging.md');
  const agingNormalized = agingDoc.replace(/\s+/g, ' ');
  const formulasNormalized = read('formulas.md').replace(/\s+/g, ' ');
  const queriesNormalized = read('queries-and-searches.md').replace(/\s+/g, ' ');

  assert.ok(agingNormalized.includes('numeric internal IDs — `customer.id` for AR or `vendor.id` for AP'));
  assert.ok(agingNormalized.includes('never pass NetSuite\'s free-text `entityid`'));
  assert.ok(formulasNormalized.includes('numeric internal ID (`customer.id` for AR or `vendor.id` for AP'));
  assert.ok(queriesNormalized.includes('SELECT id, entityid, companyname FROM customer'));

  assert.ok(agingNormalized.includes('format as `@` text before writing via `.values`): `today`'));
  assert.ok(agingNormalized.includes('whenever the user specifies a historical `B12` date, explicitly ask'));
  assert.ok(agingDoc.includes('=XAVI.TYPEBALANCE("AcctRec",,$E$16,$B$3,$B$4,$B$5,$B$6,$B$8)'));

  const e14HistMatch = agingDoc.match(/Historical bucket measurement[\s\S]*?: `(=[^`]+)`/);
  assert.ok(e14HistMatch, 'Missing historical E14 formula in templates-aging.md');
  const evalHistAgeAsOf = b12 => {
    const expr = e14HistMatch[1].slice(1)
      .replaceAll('$B$12', 'b12')
      .replaceAll('=', '===')
      .replaceAll('&', '+');
    return vm.runInNewContext(expr, {
      b12,
      IF: (cond, a, b) => (cond ? a : b),
      OR: (...vals) => vals.some(Boolean),
      LOWER: v => String(v).toLowerCase(),
      ISNUMBER: v => v instanceof Date || typeof v === 'number',
      YEAR: d => (d instanceof Date ? d.getUTCFullYear() : NaN),
      MONTH: d => (d instanceof Date ? d.getUTCMonth() + 1 : NaN),
      DAY: d => (d instanceof Date ? d.getUTCDate() : NaN),
      RIGHT: (s, n) => String(s).slice(-n)
    });
  };
  assert.equal(evalHistAgeAsOf(''), 'today');
  assert.equal(evalHistAgeAsOf('today'), 'today');
  assert.equal(evalHistAgeAsOf('TODAY'), 'today');
  assert.equal(evalHistAgeAsOf(new Date(Date.UTC(2026, 2, 5))), '2026-03-05');
  assert.equal(evalHistAgeAsOf(new Date(Date.UTC(2026, 10, 28))), '2026-11-28');
  assert.equal(evalHistAgeAsOf('2026-04-30'), '2026-04-30');

  const e16Match = agingDoc.match(/`E16` \(formula\): `(=[^`]+)`/);
  assert.ok(e16Match, 'Missing E16 recon period formula in templates-aging.md');
  const evalRecon = b12 => {
    const expr = e16Match[1].slice(1)
      .replaceAll('$B$12', 'b12')
      .replaceAll('=', '===');
    return vm.runInNewContext(expr, {
      b12,
      TODAY: () => new Date(Date.UTC(2026, 11, 28)),
      IF: (cond, a, b) => (cond ? a : b),
      OR: (...vals) => vals.some(Boolean),
      LOWER: v => String(v).toLowerCase(),
      ISNUMBER: v => v instanceof Date || typeof v === 'number',
      YEAR: d => (d instanceof Date ? d.getUTCFullYear() : NaN),
      MONTH: d => (d instanceof Date ? d.getUTCMonth() + 1 : NaN),
      DATE: (y, m, d) => new Date(Date.UTC(y, m - 1, d)),
      LEFT: (s, n) => String(s).slice(0, n),
      MID: (s, start, len) => String(s).slice(start - 1, start - 1 + len),
      VALUE: s => Number(s)
    });
  };
  assert.equal(iso(evalRecon('')), '2026-12-01');
  assert.equal(iso(evalRecon('today')), '2026-12-01');
  assert.equal(iso(evalRecon('TODAY')), '2026-12-01');
  assert.equal(iso(evalRecon(new Date(Date.UTC(2026, 2, 15)))), '2026-03-01');
  assert.equal(iso(evalRecon('2026-03-15')), '2026-03-01');

  const cells = run(block('templates-aging.md', 'const agingBuckets'));
  const expectedBuckets = ['current', '1-30', '31-60', '61-90', '90+', 'total'];
  expectedBuckets.forEach((bucket, i) => {
    const formula = cells.get(`${colLetter(3 + i)}31`);
    assert.ok(formula, `Missing ${colLetter(3 + i)}31`);
    const match = formula.match(/^=XAVI\.AGING\(([^)]+)\)$/);
    assert.ok(match, formula);
    const args = match[1].split(',');
    assert.equal(args.length, 11);
    assert.equal(args[0], '"AR"');
    assert.equal(args[1], '$A31');
    assert.equal(args[2], `"${bucket}"`);
    assert.equal(args.slice(3, 6).join(','), '$E$13,$E$14,$E$15');
    assert.equal(args.slice(6).join(','), '$B$3,$B$4,$B$5,$B$6,$B$8');
  });
});

test('range table reserves A2:B14 (including B13/B14) and G13:H16', () => {
  const conv = read('_conventions.md');
  assert.ok(conv.includes('| A2:B14 |'));
  assert.ok(conv.includes('`B13` = custom segments filter'));
  assert.ok(conv.includes('`B14` = NetSuite fields filter'));
  assert.ok(conv.includes('| G13:H16 |'));
});

test('cash flow uses ranged balance-sheet movement calls and includes UnbilledRec', () => {
  const cf = read('templates-cashflow.md');
  assert.ok(cf.includes('`UnbilledRec`'));
  assert.ok(cf.includes('| 41 | Operating cash draft = `SUM(C31:C40)` |'));
  assert.ok(cf.includes('| 52 | Explained net cash change = `C41+C45+C49+C51` |'));
  assert.ok(cf.includes('| 57 | Unreconciled difference = `C56-C55` |'));
  assert.ok(cf.includes('=-XAVI.TYPEBALANCE("AcctRec",$E$14,$E$13,$B$3,$B$4,$B$5,$B$6,$B$8)'));
  assert.ok(cf.includes('=XAVI.TYPEBALANCE("AcctPay",$E$14,$E$13,$B$3,$B$4,$B$5,$B$6,$B$8)'));
  assert.ok(cf.includes('=XAVI.NETINCOME($E$14,$E$13,$B$3,$B$8,$B$6,$B$4,$B$5)'));
});

test('every packaged local Markdown link resolves', () => {
  for (const file of fs.readdirSync(root, { recursive: true }).filter(name => name.endsWith('.md'))) {
    const source = path.join(root, file);
    const text = fs.readFileSync(source, 'utf8');
    for (const match of text.matchAll(/\]\(([^)]+)\)/g)) {
      if (/^(https?:|#)/.test(match[1])) continue;
      assert.ok(
        fs.existsSync(path.resolve(path.dirname(source), match[1].split('#')[0])),
        `${file}: ${match[1]}`
      );
    }
  }
});

test('single-year examples do not write comparison or optional text helpers by default', () => {
  const monthly = run(block('_conventions.md', 'const months'), { includePriorYear: false });
  const monthlyWithText = run(block('_conventions.md', 'const months'), {
    includePriorYear: false,
    includeTextHelpers: true
  });
  const quarters = run(block('_conventions.md', 'const quarterStarts'), { includePriorYear: false });
  assert.equal(monthly.has('D4'), false);
  assert.equal(monthly.has('D5'), false);
  assert.equal(monthly.has('D6'), false);
  assert.equal(monthlyWithText.has('D5'), true);
  assert.equal(monthlyWithText.has('D6'), false);
  assert.equal(quarters.has('D10'), false);
  assert.equal(quarters.has('D11'), false);
  assert.ok(monthly.has('D3'));
  assert.ok(quarters.has('D8'));
});

test('SKILL.md v1.0.2 repair flow guards arg-order fixes, ambiguous arity, confirmation, and logic-bug rebuilds', () => {
  const skill = fs.readFileSync(path.join(root, 'SKILL.md'), 'utf8');
  const sectionMatch = skill.match(/## Repair reports built by v1\.0\.2\r?\n([\s\S]*?)(?=\r?\n## |$)/);
  assert.ok(sectionMatch, 'Missing ## Repair reports built by v1.0.2 section in SKILL.md');
  const repair = sectionMatch[1].replace(/\s+/g, ' ');

  assert.ok(repair.includes('`XAVI.NETINCOME` or `XAVI.RETAINEDEARNINGS`'));
  assert.ok(repair.includes('4-arg `NETINCOME` or 3-arg `RETAINEDEARNINGS`'));
  assert.ok(repair.includes('ask the user when unclear'));
  assert.ok(repair.includes('`XAVI.CTA` passing more than 3 arguments'));
  assert.ok(repair.includes('`XAVI.BUDGET` passing the budget category in the accounting-book slot'));
  assert.ok(repair.includes('non-January fiscal-year start helper errors'));
  assert.ok(repair.includes('Balance Sheet (`FY Start`'));
  assert.ok(repair.includes('Dashboard (`YTD From`'));
  assert.ok(repair.includes('located by label and formula'));
  assert.ok(repair.includes('**ask before changing anything**'));
  assert.ok(repair.includes('Never rewrite silently'));
  assert.ok(repair.includes('do **not** patch those logic issues in place'));
});

test('budget category guidance warns blank/All Categories sums every category, and CTA caveat covers B13/B14 everywhere', () => {
  const budget = read('templates-budget.md').replace(/\s+/g, ' ');
  assert.ok(budget.includes('budget category (when using NetSuite budgets — never hardcode `"Legacy"`)'));
  assert.ok(budget.includes('Leaving `B7` blank or passing `"All Categories"` **sums every NetSuite budget category**'));

  const ctaCaveat = '"CTA is not filtered by department, location, class, custom segments, or fields"';
  for (const name of ['rules.md', 'formulas.md', 'templates-balance-sheet.md']) {
    const text = read(name).replace(/\s+/g, ' ');
    assert.ok(text.includes(ctaCaveat), `${name} missing updated CTA caveat`);
  }
  const skill = fs.readFileSync(path.join(root, 'SKILL.md'), 'utf8').replace(/\s+/g, ' ');
  assert.ok(skill.includes(ctaCaveat), 'SKILL.md missing updated CTA caveat');
  const readmeGuide = read('readme-worksheet.md').replace(/\s+/g, ' ');
  assert.ok(readmeGuide.includes('department/location/class/custom segments/fields filter caveat'));
});
