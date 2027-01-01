'use strict';
/* the "does it work right" half of the check in Settings: functions are run and their results compared.
   Read-only: no record, column or setting is changed, no file is written. */
(function () {
  const NAMES = {
    ru: { db: 'Записи базы: номера не повторяются', search: 'Поиск находит нужное и не находит лишнего', filters: 'Фильтры по скану', sort: 'Сортировка не теряет записи', tabs: 'Вкладки: все записи на месте', cols: 'Колонки узнаются по названию', head: 'Туркменские заголовки Excel («Inw. №», «Ýyly»)', xlsx: 'Экспорт и чтение Excel', csv: 'Экспорт и чтение CSV', backup: 'Резервная копия открывается и содержит все записи', skip: 'пропущено' },
    tk: { db: 'Bazadaky ýazgylar: belgiler gaýtalanmaýar', search: 'Gözleg gerekligini tapýar', filters: 'Skan süzgüçleri', sort: 'Tertip ýazgylary ýitirmeýär', tabs: 'Goýmalar: ähli ýazgy ýerinde', cols: 'Sütünler ady boýunça tanalýar', head: 'Excel türkmen sözbaşylary («Inw. №», «Ýyly»)', xlsx: 'Excel eksport we okamak', csv: 'CSV eksport we okamak', backup: 'Ätiýaçlyk nusga açylýar we doly', skip: 'geçildi' },
    en: { db: 'Database records: no repeated ids', search: 'Search finds what it should and nothing else', filters: 'Scan filters', sort: 'Sorting keeps every record', tabs: 'Tabs: no record is missing', cols: 'Columns are recognised by name', head: 'Turkmen Excel headers («Inw. №», «Ýyly»)', xlsx: 'Excel export and reading', csv: 'CSV export and reading', backup: 'Backup opens and holds all records', skip: 'skipped' },
  };
  const must = (ok, why) => { if (!ok) throw new Error(why); };
  const same = (a, b) => a.length === b.length && (() => { const s = new Set(a); return b.every(x => s.has(x)); })();

  // the list as it would be for these choices; the person's own choices are put back by the caller
  const listFor = o => { Object.assign(UI, { q: '', filter: 'all', colf: {}, sort: null }, o); UI.listKey = ''; UI._srch = null; return computeList(); };
  function sample() { // three made-up records: the export checks never depend on what is in the archive
    const cols = visibleCols();
    const recs = [1, 2, 3].map(i => {
      const r = { id: i, uuid: 'check-' + i, type: UI.tab || 'manuscript' };
      for (const c of cols) r[c.key] = c.kind === 'check' ? i % 2 === 1 : c.kind === 'number' ? i * 7 : c.kind === 'date' ? '18' + i + '0' : c.kind === 'type' ? r.type : c.kind === 'id' ? i : c.kind === 'list' ? 'A' : `Проба ${i}; "Ýazgy" ${c.key}`;
      r.id = i; return r;
    });
    return { cols, recs, aoa: exportMatrix(recs, cols) };
  }
  async function roundTrip(blob, aoa) {
    const back = parseWorkbook(await blob.arrayBuffer());
    must(back.length === aoa.length, `rows ${back.length} != ${aoa.length}`);
    for (let i = 0; i < aoa.length; i++) for (let j = 0; j < aoa[0].length; j++) {
      const a = cellStr(aoa[i][j]), b = cellStr(back[i][j]);
      must(a === b, `row ${i + 1}, column ${j + 1}: "${a}" -> "${b}"`);
    }
    const plan = buildImportPlan(back, 'check');
    const lost = plan.cols.filter(c => c.target === 'new').map(c => c.name);
    must(!lost.length, 'columns not recognised: ' + lost.join(', '));
  }

  const CHECKS = [
    ['db', () => {
      const seen = new Set();
      for (const r of DB.records) { must(r.uuid && !seen.has(r.uuid), 'repeated or empty id ' + r.uuid); seen.add(r.uuid); }
    }],
    ['search', () => {
      const all = listFor({});
      if (!all.length) return 'skip';
      const r = all[Math.floor(all.length / 2)], word = String(r.title || r.inv || r.author || '').trim().split(/\s+/)[0];
      if (word) { const found = listFor({ q: word }); must(found.includes(r), `"${word}" does not find its record`); const toks = norm(word).split(' ').filter(Boolean); must(found.every(x => toks.every(k => searchKey(x).includes(k))), 'found a record without the word'); }
      must(listFor({ q: 'qqzzxxq9173' }).length === 0, 'a made-up word found something');
    }],
    ['filters', () => {
      const all = listFor({}), yes = listFor({ filter: 'scanned' }), kept = UI.filter === 'scanned', no = listFor({ filter: 'not' });
      if (!all.length || !kept || UI.filter !== 'not') return 'skip';
      must(yes.length + no.length === all.length, `${yes.length} + ${no.length} != ${all.length}`);
      must(yes.every(r => r.scanned) && no.every(r => !r.scanned), 'a record in the wrong filter');
    }],
    ['sort', () => {
      const all = listFor({}).map(r => r.uuid);
      for (const c of tableCols().slice(0, 4)) for (const dir of [1, -1]) must(same(all, listFor({ sort: { key: c.key, dir } }).map(r => r.uuid)), `${c.key}: records lost or added`);
    }],
    ['tabs', () => {
      const tabs = tabList(), keep = UI.tab; let n = 0;
      try { for (const ty of tabs) { UI.tab = ty; n += listFor({}).length; } } finally { UI.tab = keep; }
      const want = liveRecords().filter(r => tabs.includes(tyOf(r))).length;
      must(n === want, `${n} in the tabs, ${want} in the database`);
    }],
    ['cols', () => {
      for (const c of visibleCols()) {
        if (c.kind === 'id' || !builtinOf(c.key)) continue;
        must(matchHeader(colName(c, false)) === c.key, `"${colName(c, false)}" -> ${matchHeader(colName(c, false))}`);
      }
    }],
    ['head', () => {
      for (const [h, key] of [['Inw. №', 'inv'], ['Инв. №', 'inv'], ['Ýyly', 'date']]) must(matchHeader(h) === key, `"${h}" -> ${matchHeader(h)}`);
    }],
    ['xlsx', async () => { await ensureXlsx(); const s = sample(); await roundTrip(xlsxBlob(s.aoa, 'check'), s.aoa); }],
    ['csv', async () => { await ensureXlsx(); const s = sample(); await roundTrip(csvBlob(s.aoa), s.aoa); }],
    ['backup', async () => {
      if (H.enc && !DB._pw) return 'skip';
      const text = await sealFile(backupPayload(), DB._pw, H.enc), back = await openFile(text, DB._pw);
      must(back && back.kind === 'backup' && Array.isArray(back.records), 'not a backup');
      must(back.records.length === DB.records.length, `${back.records.length} != ${DB.records.length}`);
    }],
  ];

  // -> [{ name, state: 'ok' | 'fail' | 'skip', why }]
  window.selfCheck = async function () {
    const N = NAMES[LANG] || NAMES.en, keep = { q: UI.q, filter: UI.filter, colf: UI.colf, sort: UI.sort, tab: UI.tab, sel: new Set(UI.sel) };
    const out = [];
    try {
      for (const [id, run] of CHECKS) {
        try { out.push((await run()) === 'skip' ? { name: N[id], state: 'skip', why: N.skip } : { name: N[id], state: 'ok' }); }
        catch (e) { out.push({ name: N[id], state: 'fail', why: String((e && e.message) || e) }); }
        await new Promise(r => setTimeout(r, 30)); // the screen stays alive between the steps
      }
    } finally {
      Object.assign(UI, { q: keep.q, filter: keep.filter, colf: keep.colf, sort: keep.sort, tab: keep.tab, sel: keep.sel });
      UI.listKey = ''; UI._srch = null; if (UI.route === 'books') refreshList();
    }
    return out;
  };
})();
