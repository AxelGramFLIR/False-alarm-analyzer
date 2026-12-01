/* Evaluation targets (false alarms per camera and day) – shared by main and renderer.
   Default values from the specification tables "Traffic incident detection inside tunnels / outdoors".
   The tables apply to AI cameras; xml2 uses the same values for now (editable in the app). */
(function (root) {
  const CAMERA_MODELS = [{ id: 'ai', title: 'AI' }, { id: 'xml2', title: 'xml2' }];
  const SENSORS = ['visual', 'thermal'];
  const SITES = ['tunnel', 'outdoor'];
  const INCIDENTS = ['stoppedVehicle', 'queue', 'wrongWay', 'smoke', 'fire', 'pedestrians', 'fallenObjects', 'underspeed', 'overspeed'];

  const INCIDENT_TITLES = {
    stoppedVehicle: 'Stopped vehicle', queue: 'Queue', wrongWay: 'Wrong-way driver', smoke: 'Smoke', fire: 'Fire',
    pedestrians: 'Pedestrians', fallenObjects: 'Fallen objects', underspeed: 'Underspeed', overspeed: 'Overspeed',
  };
  const SENSOR_TITLES = { visual: 'Visual', thermal: 'Thermal' };
  const SITE_TITLES = { tunnel: 'Tunnel', outdoor: 'Outdoor' };

  // [stoppedVehicle, queue, wrongWay, smoke, fire, pedestrians, fallenObjects, underspeed, overspeed]
  const TABLE = {
    'tunnel|visual': [0.01, 0.015, 0.015, 0.025, null, 0.01, 0.05, 0.01, 0.01],
    'tunnel|thermal': [0.01, 0.015, 0.015, null, 0.01, 0.01, 0.05, 0.01, 0.01],
    'outdoor|visual': [0.05, 0.02, 0.02, null, null, 0.05, 0.25, 0.05, 0.05],
    'outdoor|thermal': [0.05, 0.02, 0.02, null, null, 0.05, 0.05, 0.05, 0.05],
  };

  function defaultTarget(incident, site, sensor /* , model */) {
    const row = TABLE[`${site}|${sensor}`];
    if (!row) return null;
    const v = row[INCIDENTS.indexOf(incident)];
    return v === undefined ? null : v;
  }

  /** Maps an event type folder name (e.g. "Stopped_Vehicle", "Level_of_Service_3") to an incident type. */
  function incidentFromEventType(name) {
    const n = String(name).toLowerCase().replace(/[^a-z]/g, '');
    if (n.includes('stopped')) return 'stoppedVehicle';
    if (n.includes('levelofservice') || n.includes('queue') || n.includes('congestion') || n.includes('stau')) return 'queue';
    if (n.includes('inverse') || n.includes('wrongway') || n.includes('ghost') || n.includes('contresens')) return 'wrongWay';
    if (n.includes('smoke') || n.includes('rauch') || n.includes('fumee')) return 'smoke';
    if (n.includes('fire') || n.includes('brand') || n.includes('feu')) return 'fire';
    if (n.includes('pedestrian') || n.includes('person') || n.includes('fussg') || n.includes('pieton')) return 'pedestrians';
    if (n.includes('fallen') || n.includes('object') || n.includes('debris')) return 'fallenObjects';
    if (n.includes('underspeed') || n.includes('slow')) return 'underspeed';
    if (n.includes('overspeed') || n.includes('speeding')) return 'overspeed';
    return null;
  }

  const api = {
    CAMERA_MODELS, SENSORS, SITES, INCIDENTS, INCIDENT_TITLES, SENSOR_TITLES, SITE_TITLES,
    defaultTarget, incidentFromEventType,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.EVAL = api;
})(typeof window !== 'undefined' ? window : globalThis);
