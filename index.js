const { AppRegistry, Platform, Pressable, Text, View } = require("react-native");
if (Platform.OS !== "ios" || __DEV__) throw Error("Release iOS Simulator required");
let blocked = 0;
function refuse() { blocked++; throw Error("This fixture is offline"); }
globalThis.fetch = async () => refuse();
globalThis.XMLHttpRequest = globalThis.WebSocket = globalThis.EventSource = refuse;
const React = require("react");
const { requireNativeModule } = require("expo");
const { photoStep } = require("./offlineqa/Photo");
const { useTextStep, assertTextIdle, assertTextCalls, expectedCalls } = require("./offlineqa/Text");

const steps = ["Seed earlier folder", "Save drafts", "Send and pause", "Retry and discard", "Verify cleanup"];
const trialStep = requireNativeModule("DraftInspector").trialStep();
function Home() {
  const runText = useTextStep();
  const [status, setStatus] = React.useState("Ready");
  const started = React.useRef(false);
  async function run(step) {
    if (started.current) return;
    started.current = true;
    let part = "Preparation";
    const mark = name => { part = name; setStatus("Working " + name); };
    mark("Preparation");
    try {
      const observer = requireNativeModule("DraftInspector");
      const check = async phase => {
        mark("Inspect " + phase);
        const outcome = await observer.inspect(phase);
        if (outcome !== "Verified") {
          part = outcome;
          throw Error("File assertion");
        }
      };
      const trace = n => { if (observer.checkpoint(n) !== true) throw Error("Trial"); };
      trace(1);
      assertTextIdle();
      if (step === 0) {
        await check("seed");
      } else {
        // Verify the subscriber ran before storage access could repair the directory.
        trace(2);
        await check("launch");
        trace(3);
        if (step === 2) await check("saved");
        mark("Photo step " + step);
        trace(4);
        await photoStep(step, trace);
        trace(40);
        mark("Text step " + step);
        trace(41);
        await runText(step);
        trace(42);
        await check(step === 1 ? "saved" : step === 4 ? "clean" : "empty");
      }
      trace(50);
      mark("Unexpected traffic");
      await new Promise(resolve => setTimeout(resolve, 350));
      assertTextCalls(expectedCalls(step));
      if (blocked !== 0) throw Error("Blocked");
      setStatus("Verified " + step);
    } catch (error) {
      const code = String(error?.message || "");
      // Only the trial's fixed assertion names can leave this screen.
      setStatus("Failed " + (/^(?:photo [a-z ]+|text-[a-z-]+)$/.test(code) ? code : part));
    }
  }
  return <View style={{flex:1,justifyContent:"center",alignItems:"center",backgroundColor:"white"}}>
    <Text accessible testID="trial-status" accessibilityLabel={status}
      style={{fontSize:20,color:"#122622"}}>{status}</Text>
    {status === "Ready" && steps.map((label, i) => i === trialStep &&
      <Pressable key={label} accessibilityRole="button" accessibilityLabel={label}
        style={{margin:8,padding:16,backgroundColor:"#145642"}}
        onPress={() => void run(i)}><Text style={{color:"white"}}>{label}</Text></Pressable>)}
  </View>;
}
AppRegistry.registerComponent("main", () => Home);
