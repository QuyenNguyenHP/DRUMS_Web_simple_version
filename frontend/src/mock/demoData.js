// Static demo fixtures for the mock API. Edit names, engines and positions here
// to change what the demo shows; values are generated in demoSignals.js.

export const DEMO_VESSELS = [
  {
    key: "OCEAN-PIONEER",
    label: "Ocean Pioneer",
    engines: ["DG1", "DG2", "DG3"],
    running: ["DG1", "DG2"],
    tracking: { imo: "9900011", mmsi: "990000011", latitude: 1.2041, longitude: 103.8512, speed: 10.5, course: 72.4 },
  },
  {
    key: "SEA-HARMONY",
    label: "Sea Harmony",
    engines: ["DG1", "DG2", "DG3"],
    running: ["DG1"],
    tracking: { imo: "9900023", mmsi: "990000023", latitude: 10.2134, longitude: 107.2918, speed: 0.1, course: 184.0 },
  },
  {
    key: "PACIFIC-STAR",
    label: "Pacific Star",
    engines: ["PORT", "STBD", "DG1", "DG2"],
    running: ["PORT", "STBD", "DG1"],
    tracking: { imo: "9900035", mmsi: "990000035", latitude: 14.5216, longitude: 112.8043, speed: 12.3, course: 31.6 },
  },
  {
    key: "CORAL-BREEZE",
    label: "Coral Breeze",
    engines: ["DG1", "DG2", "DG3"],
    running: ["DG2", "DG3"],
    tracking: { imo: "9900047", mmsi: "990000047", latitude: 9.6421, longitude: 101.9137, speed: 8.7, course: 201.3 },
  },
  {
    key: "GOLDEN-WAVE",
    label: "Golden Wave",
    engines: ["DG1", "DG2", "DG3"],
    running: ["DG1", "DG2"],
    tracking: { imo: "9900059", mmsi: "990000059", latitude: 25.1462, longitude: 54.9071, speed: 9.8, course: 118.2 },
  },
  {
    key: "EASTERN-DAWN",
    label: "Eastern Dawn",
    engines: ["DG1", "DG2", "DG3"],
    running: ["DG1"],
    tracking: { imo: "9900061", mmsi: "990000061", latitude: 3.1187, longitude: 100.6344, speed: 11.6, course: 315.8 },
  },
];

// Analog channels: SVG element id -> database channel name and unit.
export const ANALOG_CHANNELS = [
  { id: "engine_load_ekw", name: "Load", unit: "kW" },
  { id: "engine_speed_rpm", name: "Engine speed", unit: "min-1" },
  { id: "ex_gas_tc_in1_c", name: "Exhaust gas temp. T/C inlet 1", unit: "°C" },
  { id: "ex_gas_tc_in2_c", name: "Exhaust gas temp. T/C inlet 2", unit: "°C" },
  { id: "ex_gas_tc_out_c", name: "Exhaust gas temp. T/C outlet", unit: "°C" },
  { id: "fo_inlet_mpa", name: "Fuel oil pressure engine inlet", unit: "MPa" },
  { id: "ht_cw_inlet_mpa", name: "High temp. cooling water pressure engine inlet", unit: "MPa" },
  { id: "ht_cw_outlet_c", name: "High temp. cooling water temp. engine outlet", unit: "°C" },
  { id: "lo_inlet_c", name: "Lub. oil temp. engine inlet", unit: "°C" },
  { id: "lo_inlet_mpa", name: "Lub. oil pressure", unit: "MPa" },
  { id: "lt_cw_inlet_mpa", name: "Low temp. cooling water pressure engine inlet", unit: "MPa" },
  { id: "no1_temp_c", name: "No.1 cylinder exhaust gas temp.", unit: "°C" },
  { id: "no2_temp_c", name: "No.2 cylinder exhaust gas temp.", unit: "°C" },
  { id: "no3_temp_c", name: "No.3 cylinder exhaust gas temp.", unit: "°C" },
  { id: "no4_temp_c", name: "No.4 cylinder exhaust gas temp.", unit: "°C" },
  { id: "no5_temp_c", name: "No.5 cylinder exhaust gas temp.", unit: "°C" },
  { id: "no6_temp_c", name: "No.6 cylinder exhaust gas temp.", unit: "°C" },
  { id: "running_hour_h", name: "Running hour", unit: "h" },
  { id: "starting_air_mpa", name: "Starting air pressure", unit: "MPa" },
];

const signal = (id, address, label, group, kind = "alarm") => ({ id, address, label, group, kind });

export const DIGITAL_SIGNALS = [
  signal("lo_filter_dp_high", "10001", "Lub oil filter diff. press - High", "Lubrication & fuel"),
  signal("tc_lo_pressure_low", "10009", "Lub. oil for turbocharger pressure - Low", "Lubrication & fuel"),
  signal("fo_leak_tank_level_high", "10012", "Fuel oil leak tank level - High", "Lubrication & fuel"),
  signal("engine_run", "10017", "Engine run", "Operating status", "status"),
  signal("ready_to_start", "10018", "Ready to start", "Operating status", "status"),
  signal("over_speed_stop", "10019", "Over speed (stop)", "Shutdown & safety"),
  signal("ht_cw_outlet_temp_stop_high", "10020", "High temp. cooling water outlet temp. (stop) - High", "Shutdown & safety"),
  signal("lo_inlet_pressure_stop_low", "10021", "Lub oil inlet pressure (stop) - Low", "Shutdown & safety"),
  signal("emergency_stop_remote_local", "10023", "Emergency stop (Remote / Local)", "Shutdown & safety"),
  signal("start_failure", "10024", "Start failure", "Starting & priming"),
  signal("priming_pump_thermal_failure", "10025", "Priming pump thermal failure", "Starting & priming"),
  signal("priming_lo_pressure_low", "10026", "Priming lub. oil pressure (Low)", "Starting & priming"),
  signal("priming_pump_run", "10027", "Priming pump run", "Starting & priming", "status"),
  signal("system_failure", "10033", "System failure", "Control & communication"),
  signal("control_module_failure", "10034", "Control module failure", "Control & communication"),
  signal("safety_module_failure", "10035", "Safety module failure", "Control & communication"),
  signal("ecd_link_failure", "10036", "Link to engine condition display failure", "Control & communication"),
  signal("remote_io1_link_failure", "10037", "Link to remote I/O-1 failure", "Control & communication"),
  signal("remote_io2_link_failure", "10038", "Link to Remote I/O-2 failure", "Control & communication"),
  signal("external_emergency_stop", "10059", "Emergency stop switch of external", "Shutdown & safety"),
  signal("ecd_emergency_stop", "10060", "Emergency stop switch on ECD", "Shutdown & safety"),
  signal("ht_cw_temp_switch_high", "10061", "High temp. cooling water temp. switch (High temp)", "Shutdown & safety"),
  signal("lo_pressure_switch_low", "10062", "Lub. oil pressure switch (Low press)", "Shutdown & safety"),
  signal("emergency_stop_solenoid", "10064", "Emergency stop solenoid valve", "Shutdown & safety"),
  signal("lo_inlet_temp_sensor_failure", "10067", "Lub. oil engine inlet temp. sensor failure", "Sensor failure"),
  signal("ht_cw_outlet_temp_sensor_failure", "10068", "High temp. cooling water engine outlet temp. sensor failure", "Sensor failure"),
  signal("cyl1_exhaust_temp_sensor_failure", "10070", "No.1 cylinder exhaust gas temp. sensor failure", "Cylinder sensor failure"),
  signal("cyl2_exhaust_temp_sensor_failure", "10071", "No.2 cylinder exhaust gas temp. sensor failure", "Cylinder sensor failure"),
  signal("cyl3_exhaust_temp_sensor_failure", "10072", "No.3 cylinder exhaust gas temp. sensor failure", "Cylinder sensor failure"),
  signal("cyl4_exhaust_temp_sensor_failure", "10073", "No.4 cylinder exhaust gas temp. sensor failure", "Cylinder sensor failure"),
  signal("cyl5_exhaust_temp_sensor_failure", "10074", "No.5 cylinder exhaust gas temp. sensor failure", "Cylinder sensor failure"),
  signal("cyl6_exhaust_temp_sensor_failure", "10075", "No.6 cylinder exhaust gas temp. sensor failure", "Cylinder sensor failure"),
  signal("tc_inlet1_temp_sensor_failure", "10078", "Exhaust gas T/C inlet 1 temp. sensor failure", "Sensor failure"),
  signal("tc_inlet2_temp_sensor_failure", "10079", "Exhaust gas T/C inlet 2 temp. sensor failure", "Sensor failure"),
  signal("tc_outlet_temp_sensor_failure", "10080", "Exhaust gas T/C outlet temp. sensor failure", "Sensor failure"),
  signal("ht_cw_inlet_pressure_sensor_failure", "10081", "High temp. cooling water pressure inlet sensor failure", "Sensor failure"),
  signal("lt_cw_inlet_pressure_sensor_failure", "10083", "Low temp. cooling water pressure inlet sensor failure", "Sensor failure"),
  signal("starting_air_pressure_sensor_failure", "10084", "Starting air pressure sensor failure", "Sensor failure"),
  signal("fo_inlet_pressure_sensor_failure", "10085", "Fuel oil engine inlet pressure sensor failure", "Sensor failure"),
  signal("lo_inlet_pressure_sensor_failure", "10089", "Lub oil engine inlet pressure sensor failure", "Sensor failure"),
  signal("speed_pickup_sensor_failure", "10090", "All speed pickup sensor failure", "Sensor failure"),
  signal("load_input_failure", "10091", "Load input failure", "Sensor failure"),
];

// Alarms that switch on during part of every hour so the demo shows alarm states.
export const DEMO_ALARMS = [
  { vessel: "SEA-HARMONY", engine: "DG1", signal: "lo_filter_dp_high", activeMinutes: [0, 25] },
  { vessel: "CORAL-BREEZE", engine: "DG3", signal: "cyl4_exhaust_temp_sensor_failure", activeMinutes: [30, 45] },
];

export const DEMO_USERS = [
  { username: "admin", role: "admin", createdAt: "2026-01-05T08:00:00+00:00" },
  { username: "operator", role: "user", createdAt: "2026-02-12T09:30:00+00:00" },
  { username: "chief.engineer", role: "user", createdAt: "2026-03-20T02:15:00+00:00" },
];

const SERIAL_PREFIX = { DG1: "DE618Z", DG2: "DE618Z", DG3: "DE618Z", PORT: "DK636E", STBD: "DK636E" };

export const engineSerial = (vesselIndex, engineKey, engineIndex) =>
  `${engineKey} ${SERIAL_PREFIX[engineKey] ?? "DE618Z"}${String(7100 + vesselIndex * 10 + engineIndex).padStart(4, "0")}`;
