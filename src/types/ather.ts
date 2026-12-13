export type RideMode = 'SmartEco' | 'Zip' | 'Eco' | 'Ride' | 'Sport' | 'Warp';

export type ChargingStatus = 'charging' | 'idle' | 'disconnected';

export type VehicleCommandType = 'stop_charging' | 'ping_vehicle' | 'shutdown';

export interface VehicleProfile {
  vin: string;
  scooterId: string;
  model: string;
  firmwareVersion: string;
  connectStatus: 'active' | 'expired' | 'unknown';
  batteryCapacityKwh: number;
  registrationNumber?: string;
  color?: string;
}

export interface LiveTelemetry {
  soc: number;
  chargingStatus: ChargingStatus;
  estimatedTimeToFullMinutes: number | null;
  odometerKm: number;
  projectedRangeByMode: Partial<Record<RideMode, number>>;
  activeMode: RideMode;
  speedKmh: number;
  isParked: boolean;
  chargerPowerW?: number;
  lastSyncedAt: string;
  fetchedAt: string;
}

export interface RideRecord {
  id: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  distanceKm: number;
  avgSpeedKmh: number;
  topSpeedKmh: number;
  efficiencyWhKm: number;
  energyConsumedWh: number;
  startSoc: number;
  endSoc: number;
  dominantMode: RideMode;
  startLocationName?: string;
  endLocationName?: string;
}

export interface ChargingSession {
  id: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  startSoc: number;
  endSoc: number;
  energyAddedKwh: number;
  chargerType: string;
  avgPowerW: number;
}

export interface TelemetrySnapshot {
  id: string;
  sourceTimestamp: string;
  recordedAt: string;
  soc: number;
  chargingStatus: ChargingStatus;
  odometerKm: number;
}

export interface DashboardSettings {
  batteryCapacityKwh: number;
  electricityRateInrPerKwh: number;
  petrolPriceInrPerLiter: number;
  iceMileageKmPerLiter: number;
  dailyCommuteKm: number;
  reserveSocPercent: number;
  chargeLimitEnabled: boolean;
  chargeLimitTargetSoc: number;
  autoStopAtherCommand: boolean;
  webhookEnabled: boolean;
  webhookUrl: string;
  pollingEnabled: boolean;
  pollingIntervalChargingSec: number;
  pollingIntervalIdleSec: number;
}

export const DEFAULT_DASHBOARD_SETTINGS: DashboardSettings = {
  batteryCapacityKwh: 2.9,
  electricityRateInrPerKwh: 8.0,
  petrolPriceInrPerLiter: 102.0,
  iceMileageKmPerLiter: 45.0,
  dailyCommuteKm: 24,
  reserveSocPercent: 15,
  chargeLimitEnabled: true,
  chargeLimitTargetSoc: 80,
  autoStopAtherCommand: true,
  webhookEnabled: false,
  webhookUrl: '',
  pollingEnabled: false,
  pollingIntervalChargingSec: 15,
  pollingIntervalIdleSec: 300,
};

export interface EndpointDefinition {
  id: string;
  label: string;
  method: 'GET' | 'POST';
  base: 'rest' | 'telemetry' | 'firebase';
  pathTemplate: string;
  description: string;
  sampleBody?: Record<string, unknown>;
}
