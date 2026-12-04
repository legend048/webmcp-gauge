const records = [
  {
    station: "NTH-01",
    name: "North Pier",
    region: "Coast",
    temperatureC: 18.4,
    humidity: 72,
  },
  {
    station: "WST-02",
    name: "West Ridge",
    region: "Highlands",
    temperatureC: 12.7,
    humidity: 61,
  },
];
const stationSchema = {
  type: "object",
  properties: {
    station: {
      type: "string",
      description: "Station archive code",
      examples: ["NTH-01"],
    },
  },
  required: ["station"],
  additionalProperties: false,
};
const emptySchema = {
  type: "object",
  properties: {},
  additionalProperties: false,
};
function lookup({ station }) {
  const found = records.find((row) => row.station === station);
  if (!found) throw new Error("Unknown station code");
  return found;
}
const definitions = [
  [
    "get_reading",
    "Read the latest temperature and humidity for a station.",
    stationSchema,
    (args) => {
      const { station, temperatureC, humidity } = lookup(args);
      return { station, temperatureC, humidity };
    },
  ],
  [
    "get_station",
    "Look up a station’s name and reporting region.",
    stationSchema,
    (args) => {
      const { station, name, region } = lookup(args);
      return { station, name, region };
    },
  ],
  [
    "list_regions",
    "List the regions covered by this archive.",
    emptySchema,
    () => [...new Set(records.map((row) => row.region))],
  ],
  [
    "search_stations",
    "Search station names by a text fragment.",
    { type: "object", properties: { query: { type: "string" } } },
    ({ query = "" }) =>
      records.filter((row) =>
        row.name.toLowerCase().includes(query.toLowerCase()),
      ),
  ],
];
const context = document.modelContext;
const toggle = document.querySelector("#toggle"),
  status = document.querySelector("#status");
document.querySelector("form").addEventListener("submit", (event) => {
  event.preventDefault();
  const row = records.find(
    (item) => item.station === new FormData(event.target).get("station"),
  );
  const result = row ? row.name : "Station not found";
  document.querySelector("#found").textContent = result;
  event.respondWith?.(Promise.resolve(result));
});
if (context?.registerTool) {
  try {
    for (const [name, description, inputSchema, handler] of definitions) {
      await context.registerTool({
        name,
        description,
        inputSchema,
        annotations: { readOnlyHint: true },
        execute: async (args) => JSON.stringify(handler(args)),
      });
    }
    status.textContent = "Native tools registered.";
    toggle.disabled = false;
    let optional;
    toggle.onclick = async () => {
      if (optional) {
        optional.abort();
        optional = null;
      } else {
        optional = new AbortController();
        await context.registerTool(
          {
            name: "station_status",
            description: "Read the archive reporting status.",
            inputSchema: emptySchema,
            execute: async () => "Online",
          },
          { signal: optional.signal },
        );
      }
      toggle.textContent = optional
        ? "Disable station status tool"
        : "Enable station status tool";
    };
  } catch (error) {
    status.textContent = error.message;
  }
} else {
  status.textContent =
    "Native WebMCP is off. The form declaration is available for markup inspection.";
}
