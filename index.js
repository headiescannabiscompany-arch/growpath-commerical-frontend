const { AppRegistry, Platform, Pressable, Text, View } = require('react-native');
if (Platform.OS !== 'ios' || __DEV__) throw Error('iOS Release required');
const FixtureReader = globalThis.XMLHttpRequest;
let calls = 0;
function deny() { calls++; throw Error('No network for this fixture'); }
globalThis.fetch = async () => deny();
globalThis.XMLHttpRequest = globalThis.WebSocket = globalThis.EventSource = deny;
const React = require('react');
const fs = require('expo-file-system/legacy');
const { exportToCsv, scheduleCsvRecovery } = require('./src/utils/exportToCsv');
const { saveTimelinePdfBlob } = require('./src/utils/personalGrowPdfDownload');
const { validatePersonalGrowPdfBlob } = require('./src/api/personalGrowPdf');
const { scheduleTimelinePdfRecovery } = require('./src/utils/timelinePdfCache');
const pdf = require('./fixture');
const folders = {
  CSV: fs.cacheDirectory + 'growpath-csv-handoffs-v1/',
  PDF: fs.cacheDirectory + 'growpath-timeline-pdf-v1/'
};
let dir, marker, kind;
function localPdf() {
  // Decode a bundled synthetic report into the same native Blob type as a download.
  return new Promise((resolve, reject) => {
    const reader = new FixtureReader();
    reader.open('GET', 'data:application/pdf;base64,' + pdf);
    reader.responseType = 'blob';
    reader.onload = () => {
      const blob = reader.response;
      if (blob?.size !== 28548) return reject(Error('fixture size'));
      resolve(blob.slice(0, blob.size, 'application/pdf'));
    };
    reader.onerror = () => reject(Error('fixture load'));
    reader.send();
  });
}
const value = 'keep across restarts';
let probe = '';
async function checkBoundaries() {
  const blob = await localPdf();
  const tail = blob.slice(blob.size - 1024);
  const prior = await new Promise(resolve => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result || '');
    reader.onerror = () => resolve('');
    reader.readAsText(tail, 'ISO-8859-1');
  });
  const scope = {isCurrentScope: () => true};
  await validatePersonalGrowPdfBlob(blob, scope);
  // The pinned report contains a NUL at byte 27849. Append it and seven
  // following bytes after the real EOF without converting binary to text.
  const invalid = new Blob([blob, blob.slice(27849, 27857)], {type:'application/pdf'});
  check(invalid.size === blob.size + 8);
  const rejected = await validatePersonalGrowPdfBlob(invalid, scope).then(
    () => false, e => e.code === 'PDF_RESPONSE_INVALID');
  check(rejected);
  probe = 'Trailer text length ' + prior.length + ', EOF ' + prior.includes('%%EOF') +
    ', binary valid, extra bytes rejected';
}
const expected = '"Date","Notes"\r\n"2026-12-30","Caf\u00e9, ""West"""';
function check(ok) { if (!ok || calls) throw Error('mismatch'); }
async function inspect() {
  check(await fs.readAsStringAsync(marker) === value);
  const entries = (await fs.readDirectoryAsync(dir)).filter(n => dir + n !== marker);
  check(entries.length <= 1);
  for (const name of entries) {
    if (kind === 'CSV') {
      check(/^gp-[0-9a-z]{8,11}-[1-3]-trial-qa\.csv$/.test(name));
      check(await fs.readAsStringAsync(dir + name) === expected);
    } else {
      check(/^gp-[0-9]{13}-[1-3]-growpath-timeline\.pdf$/.test(name));
      check(await fs.readAsStringAsync(dir + name, {encoding:fs.EncodingType.Base64}) === pdf);
    }
  }
  return entries.length;
}
async function prepare(set, selected) {
  check(fs.cacheDirectory && fs.cacheDirectory.startsWith('file:///'));
  const pending = [];
  for (const id of Object.keys(folders)) {
    if ((await fs.getInfoAsync(folders[id])).exists) pending.push(id);
  }
  check(pending.length <= 1 && (!selected || !pending.length));
  if (!selected && !pending.length) return set('Choose');
  kind = selected || pending[0];
  dir = folders[kind];
  marker = dir + 'unrelated.' + kind.toLowerCase();
  if (!(await fs.getInfoAsync(dir)).exists) {
    await fs.makeDirectoryAsync(dir, {intermediates: true});
    await fs.writeAsStringAsync(marker, value);
    check(await inspect() === 0);
    if (kind === 'PDF') await checkBoundaries();
    set('Fresh');
  } else {
    check(await inspect() === 1);
    set('Interrupted');
    await new Promise(done => setTimeout(done, 45000));
    check(await inspect() === 1);
    set('Grace');
    await new Promise(done => setTimeout(done, 22000));
    check(await inspect() === 0);
    await fs.deleteAsync(marker);
    check((await fs.readDirectoryAsync(dir)).length === 0);
    await fs.deleteAsync(dir);
    check(!(await fs.getInfoAsync(dir)).exists);
    set('Recovered');
  }
}
let count = 0;
async function send(set) {
  const n = ++count;
  set('Waiting ' + n);
  if (kind === 'CSV') {
    const result = await exportToCsv('trial-qa',
      [{date:'2026-12-30', notes:'Caf\u00e9, "West"'}],
      [{key:'date',label:'Date'}, {key:'notes',label:'Notes'}]);
    check(result.ok && result.method === 'native-share-file' && result.rowCount === 1);
  } else {
    const result = await saveTimelinePdfBlob(await localPdf(), {isCurrentScope: () => true});
    check(result.method === 'native-share-file' && result.filename === 'growpath-timeline.pdf');
  }
  check(await inspect() === 0);
  set('Returned ' + n);
}
function App() {
  const [state, set] = React.useState('Starting');
  React.useEffect(() => { prepare(set).catch(() => set('Setup failed')); }, []);
  return <View style={{flex:1,justifyContent:'center',alignItems:'center'}}>
    <Text>{state}</Text>
    {!!probe && <Text>{probe}</Text>}
    {state === 'Choose' && Object.keys(folders).map(id =>
      <Pressable key={id} accessibilityRole="button" accessibilityLabel={id} style={{padding:32}}
        onPress={() => prepare(set, id).catch(e => set('Setup failed ' + (e.code || e.message)))}><Text>{id}</Text></Pressable>)}
    {['Fresh','Returned 1','Returned 2'].includes(state) &&
      <Pressable accessibilityRole="button" accessibilityLabel="Share trial" style={{padding:32}}
        onPress={() => send(set).catch(e => set('Share failed ' + (e.code || e.message)))}><Text>Share trial</Text></Pressable>}
  </View>;
}
AppRegistry.registerComponent('main', () => App);
scheduleCsvRecovery();
scheduleTimelinePdfRecovery();
