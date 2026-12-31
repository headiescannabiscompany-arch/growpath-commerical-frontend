const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");
const config = getDefaultConfig(__dirname);
const resolve = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, name, platform) => {
  if (name.startsWith("@/")) {
    if (!["@/api/apiRequest", "@/api/logs"].includes(name)) throw Error("Unexpected alias");
    name = path.resolve(__dirname, "src", name.slice(2) + ".js");
  }
  return (resolve || context.resolveRequest)(context, name, platform);
};
module.exports = config;
