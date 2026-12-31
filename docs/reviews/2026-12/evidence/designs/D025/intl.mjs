// Is one plural form per text enough, and which region writes the dates?
const langs = ['en', 'de', 'fr', 'es', 'it', 'pt', 'nl', 'sv', 'pl', 'cs', 'ru', 'uk', 'tr', 'el', 'he', 'ar', 'hi', 'ja', 'zh', 'ko']
for (const l of langs) { const p = new Intl.PluralRules(l), set = new Set(); for (let i = 0; i <= 2000; i++) set.add(p.select(i)); console.log(l, p.resolvedOptions().pluralCategories.join(' '), '| whole numbers 0-2000 use:', [...set].join(' ')) }
const list = (l) => new Intl.ListFormat(l, { type: 'conjunction' }).format(['3 faces', '1 edge', '2 objects'])
console.log(list('en'), '|', list('de'), '|', list('ja'))
const d = new Date(Date.UTC(2026, 11, 3, 14, 5))
for (const l of ['en-US', 'en-GB', 'en-DE', 'en-FR', 'en-SE', 'en-JP', 'en', 'de-DE']) console.log(l, '|', new Intl.DateTimeFormat(l, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }).format(d), '|', new Intl.DateTimeFormat(l, { dateStyle: 'short', timeZone: 'UTC' }).format(d))
const loc = (langs, ui) => langs.find((x) => new Intl.Locale(x).language === ui) ?? new Intl.Locale(ui, { region: new Intl.Locale(langs[0]).maximize().region }).toString()
console.log(loc(['de-DE', 'en-US'], 'en'), loc(['de'], 'en'), loc(['ja'], 'en'), loc(['en-GB'], 'en'), loc(['fr-CA', 'fr'], 'en'))
console.log('rtl', ['ar', 'he', 'fa', 'en'].map((l) => { const L = new Intl.Locale(l); return (L.getTextInfo?.() ?? L.textInfo)?.direction }))
