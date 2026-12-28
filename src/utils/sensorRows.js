"use strict";

// Normalized, unquoted CSV for one probe. No conversions or vendor inference.
const metrics = {
  bluelab: { ph: [0, 14], ecMsCm: [0, 100], solutionTempC: [-10, 80] },
  grodan: { waterPct: [0, 100], ecMsCm: [0, 100], rootTempC: [-10, 80] }
};

const timestamp = /^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(Z|[+-](?:(?:0\d|1[0-3]):[0-5]\d|14:00))$/;

function instant(stamp, row) {
  const parts = timestamp.exec(stamp);
  if (parts && parts[2] !== "-00:00") {
    // Validate the original calendar day before applying its offset.
    const calendar = new Date(parts[1] + "T00:00:00Z");
    const ts = new Date(stamp);
    if (Number.isFinite(+calendar) && calendar.toISOString().slice(0, 10) === parts[1] &&
        Number.isFinite(+ts)) return ts;
  }
  throw new Error("Check the date, time and UTC offset on row " + row);
}

function measurement(value, range, row) {
  const [min, max] = range;
  const n = Number(value);
  // Reject underflow and fractions rounded back onto an integer range boundary.
  if (!/^-?\d+(?:\.\d+)?$/.test(value) || n < min || n > max ||
      (n === 0 && /[1-9]/.test(value)) ||
      ((n === min || n === max) && /\.\d*[1-9]/.test(value))) {
    throw new Error("Check the reading and units on row " + row);
  }
  return n === 0 ? 0 : n;
}

function parseSensorRows(provider, csv) {
  if (typeof provider !== "string" || !Object.hasOwn(metrics, provider) ||
      typeof csv !== "string" || csv.length > 64000)
    throw new Error("Invalid sensor export");

  const input = csv.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  if (/[^\x20-\x7E\t\n]|"/.test(input)) throw new Error("Use plain unquoted CSV");
  const lines = input.replace(/\n$/, "").split("\n");
  if (lines.length < 2 || lines.length > 501) throw new Error("Use 1–500 readings");
  const fields = line => line.split(",").map(value => value.trim());
  const [first, ...columns] = fields(lines.shift());
  const allowed = metrics[provider];
  if (first !== "timestamp" || !columns.length || new Set(columns).size !== columns.length ||
      columns.some(name => !Object.hasOwn(allowed, name)))
    throw new Error("Check column names and units");

  const seen = new Set();
  return lines.map((line, index) => {
    const row = index + 2;
    const [stamp, ...values] = fields(line);
    if (values.length !== columns.length) throw new Error("Check the column count on row " + row);
    const ts = instant(stamp, row);
    if (seen.has(+ts)) throw new Error("Duplicate timestamp on row " + row);
    seen.add(+ts);
    const readings = {};
    columns.forEach((key, i) => {
      readings[key] = measurement(values[i], allowed[key], row);
    });
    return { ts, readings };
  });
}

// Validate a stored document before projecting any metrics into a response.
function isSensorProvider(provider) {
  return typeof provider === "string" && Object.hasOwn(metrics, provider);
}

function validSensorReadings(provider, readings) {
  if (!isSensorProvider(provider) || !readings || typeof readings !== "object" ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(readings))) return false;
  const allowed = metrics[provider];
  const keys = Object.keys(readings);
  return keys.length > 0 && keys.every(key => {
    if (!Object.hasOwn(allowed, key)) return false;
    const [min, max] = allowed[key];
    return Number.isFinite(readings[key]) && readings[key] >= min && readings[key] <= max;
  });
}

module.exports = { parseSensorRows, isSensorProvider, validSensorReadings };
