const { AppRegistry, Platform, Pressable, Text, View } = require('react-native');
if (Platform.OS !== 'ios' || __DEV__) throw Error('iOS Release required');
let calls = 0;
function deny() { calls++; throw Error('No network for this fixture'); }
globalThis.fetch = async () => deny();
globalThis.XMLHttpRequest = globalThis.WebSocket = globalThis.EventSource = deny;
const React = require('react');
const fs = require('expo-file-system/legacy');
const { exportToCsv, scheduleCsvRecovery } = require('./src/utils/exportToCsv');
const dir = fs.cacheDirectory + 'growpath-csv-handoffs-v1/';
const marker = dir + 'unrelated.csv';
const value = 'keep across restarts';
const expected = '"Date","Notes"\r\n"2026-12-30","Caf\u00e9, ""West"""';
function check(ok) { if (!ok || calls) throw Error('mismatch'); }
async function inspect() {
  check(await fs.readAsStringAsync(marker) === value);
  const entries = (await fs.readDirectoryAsync(dir)).filter(n => n !== 'unrelated.csv');
  check(entries.length <= 1);
  for (const name of entries) {
    check(/^gp-[0-9a-z]{8,11}-[1-3]-trial-qa\.csv$/.test(name));
    check(await fs.readAsStringAsync(dir + name) === expected);
  }
  return entries.length;
}
async function prepare(set) {
  check(fs.cacheDirectory && fs.cacheDirectory.startsWith('file:///'));
  if (!(await fs.getInfoAsync(dir)).exists) {
    await fs.makeDirectoryAsync(dir, {intermediates: true});
    await fs.writeAsStringAsync(marker, value);
    check(await inspect() === 0);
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
  const result = await exportToCsv('trial-qa',
    [{date:'2026-12-30', notes:'Caf\u00e9, "West"'}],
    [{key:'date',label:'Date'}, {key:'notes',label:'Notes'}]);
  check(result.ok && result.method === 'native-share-file' && result.rowCount === 1);
  check(await inspect() === 0);
  set('Returned ' + n);
}
function App() {
  const [state, set] = React.useState('Starting');
  React.useEffect(() => { prepare(set).catch(() => set('Setup failed')); }, []);
  return <View style={{flex:1,justifyContent:'center',alignItems:'center'}}>
    <Text>{state}</Text>
    {['Fresh','Returned 1','Returned 2'].includes(state) &&
      <Pressable accessibilityRole="button" accessibilityLabel="Share trial" style={{padding:32}}
        onPress={() => send(set).catch(() => set('Share failed'))}><Text>Share trial</Text></Pressable>}
  </View>;
}
AppRegistry.registerComponent('main', () => App);
scheduleCsvRecovery();
