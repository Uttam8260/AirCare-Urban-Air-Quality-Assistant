export type Location = {
  name: string;
  country?: string;
  latitude: number;
  longitude: number;
};

export type Pollutant = 'PM2.5' | 'PM10' | 'NO₂' | 'O₃' | 'SO₂' | 'CO';

export type PollutantReading = {
  label: Pollutant;
  value: number | null;
  unit: string;
};

export type AirSnapshot = {
  aqi: number | null;
  category: string;
  color: string;
  dominant: string;
  pollutants: PollutantReading[];
  source: string;
  timestamp: string | null;
  limitation: string;
};

export type HourlyPoint = {
  time: string;
  pm25: number | null;
  pm10: number | null;
  aqi: number | null;
};

export type WeatherSnapshot = {
  temperature: number | null;
  humidity: number | null;
  windSpeed: number | null;
  description: string;
};

export type AirData = {
  current: AirSnapshot;
  hourly: HourlyPoint[];
  weather: WeatherSnapshot;
  fetchedAt: string;
};

export type Activity = 'Exercise' | 'Commute' | 'Outdoor time';
export type Sensitivity = 'children' | 'older adults' | 'sensitive household';

export type Profile = {
  id: string;
  fullName: string;
  email: string;
  phoneNumber: string;
  city: string;
  state: string;
  country: string;
  postalCode: string;
  avatarUrl: string;
  preferredLanguage: string;
  preferredAqiStandard: string;
  preferredCity: string;
  preferredCityCountry: string;
  preferredCityLatitude: number | null;
  preferredCityLongitude: number | null;
  preferredActivity: string;
  preferredActivityHour: number;
  sensitivities: string[];
  preferredTheme: 'light' | 'dark';
  createdAt: string;
  updatedAt: string;
};
