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
const index = s => [...s].reduce((n,c) => n*26+c.charCodeAt(0)-64,0);
const letter = n => {let s='';while(n){n--;s=String.fromCharCode(65+n%26)+s;n=Math.floor(n/26);}return s;};
function capture() {
  const cells = new Map();
  return { cells, sheet: {getRange(address) {
    const m = address.match(/^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/);
    assert.ok(m, address);
    return {set formulas(rows) {
      const width = index(m[3]||m[1])-index(m[1])+1;
      const height = +(m[4]||m[2])-+m[2]+1;
      assert.equal(rows.length,height,address);
      rows.forEach((row,y) => {assert.equal(row.length,width,address);row.forEach((f,x) =>
        cells.set(`${letter(index(m[1])+x)}${+m[2]+y}`,f));});
    }};
  }}};
}
function run(code, extra={}) {const c=capture();vm.runInNewContext(code,{sheet:c.sheet,includePriorYear:true,...extra});return c.cells;}
function evaluateDate(formula, inputs) {
  let text = formula.slice(1);
  for (const [cell,value] of Object.entries(inputs)) text=text.replaceAll(cell,String(value));
  return vm.runInNewContext(text,{DATE:(y,m,d)=>new Date(Date.UTC(y,m-1,d))});
}
const iso = d => d.toISOString().slice(0,10);

test('all fiscal starts generate twelve consecutive months, including leap years', () => {
  const cells=run(block('_conventions.md','const months'));
  for (const year of [2023,2024,2025]) for(let start=1;start<=12;start++) {
    for(let m=0;m<12;m++) for(const [row,y] of [[3,year],[4,year-2]]) {
      const actual=evaluateDate(cells.get(`${letter(4+m)}${row}`),{'$B$2':year,'$B$11':year-2,'$B$9':start});
      assert.equal(iso(actual),iso(new Date(Date.UTC(y,start-1+m,1))));
    }
  }
});
test('quarter boundaries partition the same fiscal year without gaps or overlaps', () => {
  const cells=run(block('_conventions.md','const quarterStarts'));
  for(let start=1;start<=12;start++) for(let q=0;q<4;q++) for(const [sr,er,y] of [[8,9,2025],[10,11,2022]]) {
    const inputs={'$B$2':2025,'$B$11':2022,'$B$9':start};
    assert.equal(iso(evaluateDate(cells.get(`${letter(4+q)}${sr}`),inputs)),iso(new Date(Date.UTC(y,start-1+3*q,1))));
    assert.equal(iso(evaluateDate(cells.get(`${letter(4+q)}${er}`),inputs)),iso(new Date(Date.UTC(y,start+1+3*q,1))));
  }
});
test('summary whole-fill covers every revenue and expense month with shared scope', () => {
  const helpers=run(block('_conventions.md','const months'));
  const cells=run(block('templates-income-statement.md','const liveRows'));
  for(const row of [31,32,35,38,41]) for(let m=0;m<12;m++) {
    const f=cells.get(`${letter(m+3)}${row}`);
    assert.ok(f, `Missing ${letter(m+3)}${row}`);
    assert.ok(f.includes('$B$3,$B$4,$B$5,$B$6,$B$8'));
    const h=`${letter(m+4)}3`;assert.ok(helpers.has(h));
    assert.ok(f.includes(`$${letter(m+4)}$3,$${letter(m+4)}$3`));
  }
  for(const addr of helpers.keys()) assert.ok(!cells.has(addr), `Helper overwritten: ${addr}`);
});
test('summary arithmetic includes other income once and subtracts other expense', () => {
  const cells=run(block('templates-income-statement.md','const liveRows'));
  const values={C31:100,C32:7,C35:30,C38:20,C41:5};
  for(const row of [33,36,39,42]) {
    const f=cells.get(`C${row}`).slice(1).replace(/[A-Z]+\d+/g,c=>{assert.ok(c in values);return String(values[c]);});
    values[`C${row}`]=vm.runInNewContext(f);
  }
  assert.equal(values.C36,70);assert.equal(values.C39,50);assert.equal(values.C42,52);
});
test('budget column maps contain no overlap and reserve all periods before FY', () => {
  for(const quarterly of [false,true]) {
    const code=block('templates-budget.md','const colLetter');
    const blocks=vm.runInNewContext(code+'\nblocks',{isQuarterly:quarterly});
    assert.equal(blocks.length,quarterly?5:13);
    const cols=blocks.flatMap(b=>Object.values(b));assert.equal(new Set(cols).size,cols.length);
    assert.equal(blocks.at(-1).actual,quarterly?'S':'AY');assert.equal(blocks.at(-1).percent,quarterly?'V':'BB');
    assert.equal(index(blocks.at(-1).actual),3+(quarterly?4:12)*4);
  }
});
test('budget calls use quarter range helpers with account, book and category slots intact', () => {
  const code=block('templates-budget.md','const budgetFormula');
  for(let q=0;q<4;q++) {
    const formula=vm.runInNewContext(code+`\nbudgetFormula(37,${q})`);
    const calls=[...formula.matchAll(/XAVI\.BUDGET\(([^)]+)\)/g)];
    assert.equal(calls.length,1);
    const a=calls[0][1].split(',');
    assert.equal(a.length,9);
    assert.equal(a[0],'$A37');
    assert.equal(a[1],`$${letter(4+q)}$8`);
    assert.equal(a[2],`$${letter(4+q)}$9`);
    assert.equal(a.slice(3).join(','),'$B$3,$B$4,$B$5,$B$6,$B$8,$B$7');
  }
});
test('as-of fiscal start never lies after as-of or more than eleven months before it', () => {
  const formula=read('_conventions.md').match(/\| E14 \|[^\n]+`(=[^`]+)`/)[1];
  for(const year of [2024,2025]) for(let month=1;month<=12;month++) for(let start=1;start<=12;start++) {
    const f=formula.slice(1).replaceAll('$B$12','asOf').replaceAll('$B$9','start');
    const d=vm.runInNewContext(f,{asOf:new Date(Date.UTC(year,month-1,1)),start,
      YEAR:d=>d.getUTCFullYear(),MONTH:d=>d.getUTCMonth()+1,IF:(c,a,b)=>c?a:b,DATE:(y,m,d)=>new Date(Date.UTC(y,m-1,d))});
    const delta=(year-d.getUTCFullYear())*12+month-1-d.getUTCMonth();
    assert.ok(delta>=0 && delta<12);assert.equal(d.getUTCMonth()+1,start);
  }
});
test('balance-sheet includes UnbilledRec and equity formulas match per-formula argument order', () => {
  const bs=read('templates-balance-sheet.md');
  assert.ok(bs.includes('| 33 | Unbilled receivables | UnbilledRec |'));
  assert.ok(bs.includes('| 36 | Total current assets | SUM(C31:C35) |'));
  assert.ok(bs.includes('| 58 | Total equity | SUM(C54:C57) |'));
  assert.ok(bs.includes('| 62 | Balance check | C42-C60 |'));
  const lines=bs.split('\n').filter(l=>/^C5[4-7]: =/.test(l));
  assert.equal(lines.length,4);
  assert.ok(lines[0].includes('XAVI.TYPEBALANCE("Equity",,$E$13,$B$3,$B$4,$B$5,$B$6,$B$8)'));
  assert.ok(lines[0].includes('XAVI.BALANCE($B$10,,$E$13,$B$3,$B$4,$B$5,$B$6,$B$8)'));
  assert.equal(lines[1],'C55: =XAVI.RETAINEDEARNINGS($E$13,$B$3,$B$8,$B$6,$B$4,$B$5)');
  assert.equal(lines[2],'C56: =XAVI.NETINCOME($E$14,$E$13,$B$3,$B$8,$B$6,$B$4,$B$5)');
  assert.equal(lines[3],'C57: =XAVI.CTA($E$13,$B$3,$B$8)');
});
test('every NETINCOME, RETAINEDEARNINGS, and CTA formula across references matches v1.13 argument order', () => {
  const refDir = path.join(root, 'references');
  const files = fs.readdirSync(refDir).filter(f => f.endsWith('.md'));
  const counts = { NETINCOME: 0, RETAINEDEARNINGS: 0, CTA: 0 };
  for (const name of files) {
    const text = read(name);
    for (const m of text.matchAll(/XAVI\.(NETINCOME|RETAINEDEARNINGS|CTA)\(([^)]+)\)/g)) {
      const fn = m[1];
      const a = m[2].split(',').map(s => s.trim());
      if (!a.some(arg => arg.includes('$'))) continue;
      counts[fn]++;
      if (fn === 'NETINCOME') {
        assert.ok(a.length >= 7 && a.length <= 9, `${name}: NETINCOME arg count ${a.length}`);
        assert.equal(a.slice(2,7).join(','),'$B$3,$B$8,$B$6,$B$4,$B$5',`${name}: ${m[0]}`);
      } else if (fn === 'RETAINEDEARNINGS') {
        assert.ok(a.length >= 6 && a.length <= 8, `${name}: RETAINEDEARNINGS arg count ${a.length}`);
        assert.equal(a.slice(1,6).join(','),'$B$3,$B$8,$B$6,$B$4,$B$5',`${name}: ${m[0]}`);
      } else if (fn === 'CTA') {
        assert.ok(a.length >= 1 && a.length <= 3, `${name}: CTA arg count ${a.length}`);
        if (a.length === 3) assert.equal(a.slice(1).join(','),'$B$3,$B$8',`${name}: ${m[0]}`);
      }
    }
  }
  assert.ok(counts.NETINCOME > 0 && counts.RETAINEDEARNINGS > 0 && counts.CTA > 0, JSON.stringify(counts));
});
test('aging template fills standard buckets with v1.13 AGING argument order', () => {
  const cells = run(block('templates-aging.md','const agingBuckets'));
  const expectedBuckets = ['current','1-30','31-60','61-90','90+','total'];
  expectedBuckets.forEach((bucket, i) => {
    const f = cells.get(`${letter(3+i)}31`);
    assert.ok(f, `Missing ${letter(3+i)}31`);
    const m = f.match(/^=XAVI\.AGING\(([^)]+)\)$/);
    assert.ok(m, f);
    const a = m[1].split(',');
    assert.equal(a.length, 11);
    assert.equal(a[0], '"AR"');
    assert.equal(a[1], '$A31');
    assert.equal(a[2], `"${bucket}"`);
    assert.equal(a.slice(3,6).join(','), '$E$13,$E$14,$E$15');
    assert.equal(a.slice(6).join(','), '$B$3,$B$4,$B$5,$B$6,$B$8');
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
  for(const f of fs.readdirSync(root,{recursive:true}).filter(f=>f.endsWith('.md'))) {
    const source=path.join(root,f);const text=fs.readFileSync(source,'utf8');
    for(const m of text.matchAll(/\]\(([^)]+)\)/g)) {
      if (/^(https?:|#)/.test(m[1]))continue;
      assert.ok(fs.existsSync(path.resolve(path.dirname(source),m[1].split('#')[0])),`${f}: ${m[1]}`);
    }
  }
});

test('single-year examples do not write comparison helpers', () => {
  const monthly=run(block('_conventions.md','const months'),{includePriorYear:false});
  const quarters=run(block('_conventions.md','const quarterStarts'),{includePriorYear:false});
  assert.equal(monthly.has('D4'),false);assert.equal(monthly.has('D6'),false);
  assert.equal(quarters.has('D10'),false);assert.equal(quarters.has('D11'),false);
  assert.ok(monthly.has('D3'));assert.ok(quarters.has('D8'));
});
