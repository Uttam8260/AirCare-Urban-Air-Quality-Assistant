import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity, ArrowUpRight, Bot, Check, ChevronDown, CircleHelp, Cloud, Compass,
  Droplets, ExternalLink, HeartPulse, House, Leaf, MapPin, Menu, MessageCircle, Moon, Navigation,
  Send, ShieldCheck, Sparkles, Sun, Wind, X,
} from 'lucide-react';
import {
  Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import AirMap from './components/AirMap';
import { fetchAirData, searchCities } from './lib/api';
import { askAssistant, type ChatMessage } from './lib/assistant';
import { buildRecommendations, buildSustainableAlternatives } from './lib/recommendations';
import { getLocalReports, saveLocalReport, type LocalReport } from './lib/reports';
import { aqiCategory } from './lib/aqi';
import { formatModelTime } from './lib/time';
import type { Activity as ActivityType, AirData, Location, Sensitivity } from './types';
import { useAuth } from './contexts/AuthContext';
import { ProfileMenu, AuthPanel, ProfilePage, AccountSettings, PrivacySettings, PolicyPage, CookieControls, type AccountPage } from './components/Account';
import { readFunctionalPreferences, saveFunctionalPreferences } from './lib/consent';
import { fetchPrivateReports, savePrivateReport } from './lib/privateReports';

type Page = 'Overview' | 'Forecast' | 'Daily planner' | 'Indoor air' | 'AI assistant' | 'Reports' | AccountPage;
const pages: Array<{ name: Page; icon: typeof Activity }> = [
  { name: 'Overview', icon: Compass },
  { name: 'Forecast', icon: Activity },
  { name: 'Daily planner', icon: HeartPulse },
  { name: 'Indoor air', icon: House },
  { name: 'AI assistant', icon: MessageCircle },
  { name: 'Reports', icon: ShieldCheck },
];
const initialLocation: Location = { name: 'New Delhi', country: 'India', latitude: 28.6139, longitude: 77.209 };
const sensitivities: Sensitivity[] = ['children', 'older adults', 'sensitive household'];

export default function App() {
  const auth = useAuth();
  const [page, setPage] = useState<Page>('Overview');
  const [location, setLocation] = useState<Location>(() => readFunctionalPreferences().city ?? initialLocation);
  const [data, setData] = useState<AirData | null>(null);
  const [loading, setLoading] = useState(true);
  const [dataError, setDataError] = useState('');
  const [stale, setStale] = useState(false);
  const [query, setQuery] = useState('');
  const [cityResults, setCityResults] = useState<Location[]>([]);
  const [searchError, setSearchError] = useState('');
  const [searching, setSearching] = useState(false);
  const [dark, setDark] = useState(() => readFunctionalPreferences().theme === 'dark');
  const [mobileNav, setMobileNav] = useState(false);
  const [activity, setActivity] = useState<ActivityType>('Exercise');
  const [preferredHour, setPreferredHour] = useState(8);
  const [selectedSensitivities, setSelectedSensitivities] = useState<Sensitivity[]>([]);
  const [savingPreferences, setSavingPreferences] = useState(false);
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatSource, setChatSource] = useState<'gemini' | 'fallback' | null>(null);
  const [reports, setReports] = useState<LocalReport[]>([]);
  const [reportsLoading, setReportsLoading] = useState(false);
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportNotice, setReportNotice] = useState('');
  const [locating, setLocating] = useState(false);
  const [cookieSettingsOpen, setCookieSettingsOpen] = useState(false);
  const [consentRevision, setConsentRevision] = useState(0);
  const [storageNotice, setStorageNotice] = useState('');
  const searchController = useRef<AbortController | null>(null);
  const lastDataRef = useRef<{ key: string; data: AirData } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const key = `${location.latitude},${location.longitude}`;
    if (lastDataRef.current?.key !== key) {
      setData(null);
      setStale(false);
    }
    setLoading(true);
    setDataError('');
    fetchAirData(location, controller.signal).then((fresh) => {
      if (controller.signal.aborted) return;
      lastDataRef.current = { key, data: fresh };
      setData(fresh);
      setStale(false);
    }).catch((error: unknown) => {
      if (controller.signal.aborted || (error instanceof DOMException && error.name === 'AbortError')) return;
      setDataError(error instanceof Error ? error.message : 'Could not load air-quality data.');
      const cached = lastDataRef.current?.key === key ? lastDataRef.current.data : null;
      setStale(cached !== null);
      setData(cached);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [location]);

  useEffect(() => {
    let active = true;
    setReportNotice('');
    if (auth.user) {
      setReportsLoading(true);
      void fetchPrivateReports().then((items) => {
        if (active) setReports(items);
      }).catch((error: unknown) => {
        if (active) setReportNotice(error instanceof Error ? error.message : 'Could not load your private reports.');
      }).finally(() => {
        if (active) setReportsLoading(false);
      });
    } else {
      setReportsLoading(false);
      setReports(getLocalReports());
    }
    return () => { active = false; };
  }, [auth.user?.id]);

  useEffect(() => {
    if (auth.loading || !auth.user || !auth.profile) return;
    const profile = auth.profile;
    if (profile.preferredCity && profile.preferredCityLatitude != null && profile.preferredCityLongitude != null) {
      setLocation({
        name: profile.preferredCity,
        country: profile.preferredCityCountry || undefined,
        latitude: profile.preferredCityLatitude,
        longitude: profile.preferredCityLongitude,
      });
    }
    setDark(profile.preferredTheme === 'dark');
    if (profile.preferredActivity === 'Exercise' || profile.preferredActivity === 'Commute' || profile.preferredActivity === 'Outdoor time') {
      setActivity(profile.preferredActivity);
    }
    setPreferredHour(profile.preferredActivityHour);
    setSelectedSensitivities(profile.sensitivities.filter((item): item is Sensitivity => sensitivities.includes(item as Sensitivity)));
  }, [auth.loading, auth.user?.id, auth.profile?.id]);

  useEffect(() => {
    if (auth.user || auth.loading) return;
    const saved = readFunctionalPreferences();
    if (saved.city) setLocation(saved.city);
    if (saved.theme) setDark(saved.theme === 'dark');
  }, [auth.user?.id, auth.loading]);

  useEffect(() => {
    if (auth.user || auth.loading) return;
    try { saveFunctionalPreferences({ city: location, theme: dark ? 'dark' : 'light' }); }
    catch (error) { setStorageNotice(error instanceof Error ? error.message : 'Could not save browser preferences.'); }
  }, [location, dark, auth.user?.id, auth.loading, consentRevision]);

  useEffect(() => {
    if (!auth.user) return;
    if (page === 'Login' || page === 'Create account' || page === 'Forgot password') setPage('Overview');
  }, [auth.user?.id]);

  useEffect(() => {
    if (!auth.recoveryPending || !auth.user) return;
    setPage('Account settings');
    setStorageNotice('Set a new password to finish recovering your account.');
  }, [auth.recoveryPending, auth.user?.id]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (mobileNav) setMobileNav(false);
      if (cityResults.length > 0 || searchError) {
        setCityResults([]);
        setSearchError('');
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [mobileNav, cityResults.length, searchError]);

  const current = data?.current ?? null;
  const category = aqiCategory(current?.aqi ?? null);
  const plan = useMemo(() => buildRecommendations(current, data?.hourly ?? [], {
    activity, preferredHour, sensitivities: selectedSensitivities,
  }), [current, data?.hourly, activity, preferredHour, selectedSensitivities]);
  const alternatives = useMemo(() => buildSustainableAlternatives(current, {
    activity, preferredHour, sensitivities: selectedSensitivities,
  }), [current, activity, preferredHour, selectedSensitivities]);

  const onSearch = async (event: React.FormEvent) => {
    event.preventDefault();
    if (query.trim().length < 2) {
      setSearchError('Enter at least two characters to search.');
      return;
    }
    searchController.current?.abort();
    const controller = new AbortController();
    searchController.current = controller;
    setSearching(true);
    setSearchError('');
    try {
      const results = await searchCities(query, controller.signal);
      if (controller.signal.aborted) return;
      setCityResults(results);
      if (!results.length) setSearchError('No matching cities found. Try a nearby city name.');
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        setSearchError(error instanceof Error ? error.message : 'City search failed.');
      }
    } finally {
      if (!controller.signal.aborted) setSearching(false);
    }
  };

  const chooseCity = (city: Location) => {
    setLocation(city);
    setQuery('');
    setCityResults([]);
    setSearchError('');
  };

  const useMyLocation = () => {
    if (!navigator.geolocation) {
      setSearchError('Location access is not available in this browser.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocation({ name: 'Your location', latitude: coords.latitude, longitude: coords.longitude });
        setLocating(false);
        setSearchError('');
      },
      () => {
        setLocating(false);
        setSearchError('Location permission was denied or could not be determined.');
      },
      { enableHighAccuracy: false, timeout: 10000 },
    );
  };

  const toggleSensitivity = (value: Sensitivity) => {
    setSelectedSensitivities((items) => items.includes(value) ? items.filter((item) => item !== value) : [...items, value]);
  };

  const submitChat = async (event: React.FormEvent) => {
    event.preventDefault();
    const question = chatInput.trim();
    if (question.length < 2 || chatLoading) return;
    setChat((messages) => [...messages, { role: 'user', text: question }]);
    setChatInput('');
    setChatLoading(true);
    try {
      const response = await askAssistant(question, {
        location, air: data, activity, sensitivities: selectedSensitivities,
      });
      setChat((messages) => [...messages, { role: 'assistant', text: response.answer }]);
      setChatSource(response.source);
    } catch {
      setChat((messages) => [...messages, { role: 'assistant', text: 'Could not reach the assistant right now. Please try again.' }]);
      setChatSource('fallback');
    } finally {
      setChatLoading(false);
    }
  };

  const saveReport = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (reportSubmitting) return;
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setReportSubmitting(true);
    setReportNotice('');
    try {
      const report = {
        type: String(form.get('type') ?? ''),
        description: String(form.get('description') ?? ''),
        location: String(form.get('location') ?? ''),
      };
      const created = auth.user
        ? await savePrivateReport(auth.user.id, report)
        : saveLocalReport(report);
      setReports((items) => [created, ...items].slice(0, 50));
      setReportNotice(auth.user ? 'Observation saved privately to your account.' : 'Observation saved on this device only. Create an account to sync private reports.');
      formElement.reset();
    } catch (error) {
      setReportNotice(error instanceof Error ? error.message : 'Could not save this observation.');
    } finally {
      setReportSubmitting(false);
    }
  };

  const navTo = (item: AccountPage | Page) => {
    if ((item === 'Profile' || item === 'Account settings') && !auth.user) {
      setPage('Login');
      setMobileNav(false);
      return;
    }
    setPage(item);
    setMobileNav(false);
  };

  const changeTheme = (nextDark: boolean) => {
    setDark(nextDark);
    if (auth.user) {
      void auth.updateProfile({ preferredTheme: nextDark ? 'dark' : 'light' }).catch((error: unknown) => {
        setStorageNotice(error instanceof Error ? error.message : 'Could not save the theme to your profile.');
      });
    }
  };

  const savePlannerPreferences = async () => {
    if (!auth.user) {
      navTo('Create account');
      return;
    }
    if (savingPreferences) return;
    setSavingPreferences(true);
    try {
      await auth.updateProfile({
        preferredActivity: activity,
        preferredActivityHour: preferredHour,
        sensitivities: selectedSensitivities,
      });
      setStorageNotice('Daily planner preferences saved to your account.');
    } catch (error) {
      setStorageNotice(error instanceof Error ? error.message : 'Could not save your plan preferences.');
    } finally {
      setSavingPreferences(false);
    }
  };

  const modelStatusText = loading
    ? 'Updating model…'
    : dataError && !data
      ? 'Model unavailable'
      : stale
        ? 'Cached model'
        : 'Model estimate';
  const modelStatusClass = loading
    ? 'is-loading'
    : dataError && !data
      ? 'is-error'
      : stale
        ? 'is-stale'
        : '';

  return (
    <div className={`app-shell${dark ? ' dark' : ''}`}>
      <aside className={`sidebar${mobileNav ? ' sidebar-open' : ''}`}>
        <div className="brand">
          <div className="brand-mark" aria-hidden="true"><span /><span /><span /></div>
          <div><strong>aircare</strong><small>URBAN AIR, CLEARER</small></div>
          <button className="icon-btn mobile-close" onClick={() => setMobileNav(false)} aria-label="Close navigation"><X size={18} /></button>
        </div>
        <div className="workspace-label">YOUR SPACE</div>
        <nav className="primary-nav" aria-label="Main navigation">
          {pages.map(({ name, icon: Icon }) => (
            <button key={name} onClick={() => navTo(name)} className={`nav-item${page === name ? ' active' : ''}`} aria-current={page === name ? 'page' : undefined}>
              <Icon size={18} strokeWidth={1.8} /><span>{name}</span>{name === 'AI assistant' && <span className="new-dot" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-tip">
            <div className="tip-icon"><Sparkles size={16} /></div>
            <strong>Small choices add up.</strong>
            <p>Check the forecast before you plan your day outside.</p>
            <button onClick={() => navTo('Daily planner')}>Make a plan <ArrowUpRight size={14} /></button>
          </div>
          <button className="profile-row sidebar-profile-button" onClick={() => navTo(auth.user ? 'Profile' : 'Login')}><div className="avatar">{auth.profile?.fullName?.[0]?.toUpperCase() ?? 'G'}</div><div><strong>{auth.profile?.fullName || 'AirCare guest'}</strong><small>{auth.user ? 'Personal account' : 'Explore as guest'}</small></div><ChevronDown size={16} /></button>
        </div>
      </aside>
      {mobileNav && <button className="nav-scrim" onClick={() => setMobileNav(false)} aria-label="Close navigation" />}

      <main className="main-area">
        <header className="topbar">
          <button className="icon-btn menu-trigger" onClick={() => setMobileNav(true)} aria-label="Open navigation"><Menu size={20} /></button>
          <div className="breadcrumbs"><span>AirCare</span><span className="crumb-slash">/</span><strong>{page}</strong></div>
          <div className="top-actions">
            <span className={`live-status ${modelStatusClass}`} title="Open-Meteo CAMS model estimate"><span /> {modelStatusText}</span>
            <button className="icon-btn theme-toggle" onClick={() => changeTheme(!dark)} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}>{dark ? <Sun size={18} /> : <Moon size={18} />}</button>
            <ProfileMenu user={auth.user} profile={auth.profile} onNavigate={navTo}
              onSignOut={() => { void auth.signOut().then(() => setPage('Overview')).catch((error: unknown) => setStorageNotice(error instanceof Error ? error.message : 'Could not sign out.')); }}
              onCookieSettings={() => setCookieSettingsOpen(true)} />
          </div>
        </header>

        <div className="page-content">
          <section className="page-heading">
            <div><div className="eyebrow"><span className="eyebrow-line" /> YOUR AIR, AT A GLANCE</div><h1>{page === 'Overview' ? 'Breathe a little easier.' : page}</h1>
              <p>{page === 'Overview' ? 'A clearer picture of the air around you, so you can make a better plan.' : pageDescription(page)}</p>
            </div>
            <div className="location-tools">
              <form className="city-search" onSubmit={onSearch} role="search">
                <MapPin size={16} />
                <input aria-label="Search a city" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={location.name} />
                <button aria-label="Search city" disabled={searching}>{searching ? <span className="small-spinner" /> : <ArrowUpRight size={16} />}</button>
              </form>
              <button className="location-btn" onClick={useMyLocation} disabled={locating} aria-label="Use my current location"><Navigation size={15} />{locating ? 'Locating' : 'Use my location'}</button>
              {(cityResults.length > 0 || searchError) && (
                <div className="search-results">
                  {cityResults.map((city) => <button type="button" key={`${city.name}-${city.latitude}-${city.longitude}`} onClick={() => chooseCity(city)}><MapPin size={15} /><span>{city.name}<small>{city.country ?? 'Location'}</small></span><ArrowUpRight size={14} /></button>)}
                  {searchError && <p role="status">{searchError}</p>}
                  <button type="button" className="search-dismiss" onClick={() => { setCityResults([]); setSearchError(''); }}>Dismiss</button>
                </div>
              )}
            </div>
          </section>

          {dataError && <div className={`notice-banner ${stale ? 'warning' : 'error'}`} role="alert">
            <CircleHelp size={17} /><span>{stale ? `Refresh failed. Showing previously fetched data. ${dataError}` : dataError}</span>
            <button onClick={() => setLocation({ ...location })}>Retry</button>
          </div>}

          {page === 'Overview' && <Overview
            location={location} data={data} loading={loading} stale={stale} category={category}
            onNavigate={navTo} />
          }
          {page === 'Forecast' && <Forecast data={data} loading={loading} />}
          {page === 'Daily planner' && <Planner
            activity={activity} setActivity={setActivity} preferredHour={preferredHour} setPreferredHour={setPreferredHour}
            selected={selectedSensitivities} toggle={toggleSensitivity} plan={plan} alternatives={alternatives} loading={loading}
            saving={savingPreferences} authenticated={Boolean(auth.user)} onSave={savePlannerPreferences} onCreateAccount={() => navTo('Create account')} />
          }
          {page === 'Indoor air' && <IndoorAir aqi={current?.aqi ?? null} category={category.category} />}
          {page === 'AI assistant' && <Assistant
            messages={chat} value={chatInput} setValue={setChatInput} submit={submitChat}
            loading={chatLoading} source={chatSource} location={location} aqi={current?.aqi ?? null}
            userInitial={auth.profile?.fullName?.[0]?.toUpperCase() ?? 'Y'} />
          }
          {page === 'Reports' && <Reports
            reports={reports} loading={reportsLoading} submitting={reportSubmitting} onSubmit={saveReport}
            notice={reportNotice} location={location} authenticated={Boolean(auth.user)} onCreateAccount={() => navTo('Create account')} />}
          {page === 'Login' && <AuthPanel page="Login" onNavigate={navTo} onComplete={() => navTo('Overview')} />}
          {page === 'Create account' && <AuthPanel page="Create account" onNavigate={navTo} onComplete={() => navTo('Overview')} />}
          {page === 'Forgot password' && <AuthPanel page="Forgot password" onNavigate={navTo} onComplete={() => navTo('Overview')} />}
          {page === 'Profile' && (auth.loading ? <div className="card loading-card"><span className="small-spinner" /> Loading your profile…</div> : !auth.user ? <AuthPanel page="Login" onNavigate={navTo} onComplete={() => navTo('Profile')} /> : <ProfilePage profile={auth.profile} onRetry={auth.refreshProfile} onSave={async (values) => {
            await auth.updateProfile({
              fullName: values.fullName,
              phoneNumber: values.phoneNumber,
              city: values.city,
              state: values.state,
              country: values.country,
              postalCode: values.postalCode,
              avatarUrl: values.avatarUrl,
              preferredLanguage: values.preferredLanguage,
              preferredAqiStandard: values.preferredAqiStandard,
              preferredCity: values.preferredCity,
              preferredCityCountry: values.preferredCityCountry,
              preferredCityLatitude: values.preferredCityLatitude,
              preferredCityLongitude: values.preferredCityLongitude,
            });
            if (values.preferredCity && values.preferredCityLatitude != null && values.preferredCityLongitude != null) {
              setLocation({
                name: values.preferredCity,
                country: values.preferredCityCountry || undefined,
                latitude: values.preferredCityLatitude,
                longitude: values.preferredCityLongitude,
              });
            }
          }} />)}
          {page === 'Account settings' && (auth.loading ? <div className="card loading-card"><span className="small-spinner" /> Loading account settings…</div> : !auth.user ? <AuthPanel page="Login" onNavigate={navTo} onComplete={() => navTo('Account settings')} /> : <AccountSettings user={auth.user} onNavigate={navTo}
            onChangePassword={auth.changePassword}
            onResetPassword={() => auth.resetPassword(auth.user!.email ?? '')}
            onDelete={async () => { await auth.deleteAccount(); setPage('Overview'); setStorageNotice('Your account and account-linked data were deleted.'); }} />)}
          {(page === 'Privacy policy' || page === 'Terms and conditions' || page === 'Cookie policy') && <PolicyPage page={page} />}
          {page === 'Privacy settings' && <PrivacySettings onCookieSettings={() => setCookieSettingsOpen(true)} />}
          {auth.error && auth.user && <div className="notice-banner error" role="alert"><CircleHelp size={16} /><span>{auth.error}</span><button onClick={auth.clearError}>Dismiss</button></div>}
          {storageNotice && <div className="notice-banner warning" role="status"><CircleHelp size={16} /><span>{storageNotice}</span><button onClick={() => setStorageNotice('')}>Dismiss</button></div>}
          <footer className="page-footer"><span>AirCare uses model-based environmental data to inform—not diagnose.</span><div className="footer-links"><button onClick={() => navTo('Privacy policy')}>Privacy</button><button onClick={() => navTo('Terms and conditions')}>Terms</button><button onClick={() => navTo('Cookie policy')}>Cookies</button><button onClick={() => setCookieSettingsOpen(true)}>Cookie settings</button><a href="https://open-meteo.com/en/docs/air-quality-api" target="_blank" rel="noreferrer">Data <ExternalLink size={12} /></a></div></footer>
        </div>
      </main>
      <CookieControls settingsOpen={cookieSettingsOpen} onConsentChanged={() => setConsentRevision((revision) => revision + 1)} onClose={() => setCookieSettingsOpen(false)} />
    </div>
  );
}

function pageDescription(page: Page): string {
  return {
    Overview: 'Your local air quality at a glance.',
    Forecast: 'See how air quality may change through the day.',
    'Daily planner': 'Low-emission daily routines and sustainable swaps tailored to your day.',
    'Indoor air': 'Evidence-informed steps to make home air cleaner, with why each helps.',
    'AI assistant': 'Ask a question about your air and get a grounded answer.',
    Reports: 'Record observations locally as a guest or privately in your account.',
    Login: 'Sign in to your AirCare account.',
    'Create account': 'Save your preferred city and air-quality preferences.',
    'Forgot password': 'Reset your account password securely.',
    Profile: 'View and update your personal details.',
    'Account settings': 'Manage your password, privacy, and account.',
    'Privacy settings': 'Manage browser storage and learn how your account data is used.',
    'Privacy policy': 'How AirCare handles personal information and location data.',
    'Terms and conditions': 'Important information about using AirCare.',
    'Cookie policy': 'Manage essential and optional browser storage.',
  }[page];
}

function Overview({ location, data, loading, stale, category, onNavigate }: {
  location: Location; data: AirData | null; loading: boolean; stale: boolean;
  category: { category: string; color: string }; onNavigate: (page: Page) => void;
}) {
  const aqi = data?.current.aqi ?? null;
  const current = data?.current;
  return <>
    <div className="hero-grid">
      <section className="card air-hero">
        <div className="hero-top">        <div><div className="card-overline"><span className="pulse-dot" /> CURRENT MODEL-ESTIMATED AIR QUALITY</div><h2>{location.name}{location.country ? <span>, {location.country}</span> : null}</h2><p className="coords">{Math.abs(location.latitude).toFixed(3)}° {location.latitude >= 0 ? 'N' : 'S'}, {Math.abs(location.longitude).toFixed(3)}° {location.longitude >= 0 ? 'E' : 'W'}</p></div><div className="hero-icon"><Wind size={20} /></div></div>
        <div className="aqi-row">
          <div className="aqi-number-wrap"><span className="aqi-number" style={{ color: category.color }}>{loading && !data ? '—' : aqi ?? '—'}</span><span className="aqi-label">ESTIMATED AQI</span></div>
          <div className="aqi-status"><span className="status-pill" style={{ color: category.color, background: `${category.color}18` }}>{loading && !data ? 'Loading' : category.category}</span><strong>{aqi == null ? (loading ? 'Loading air-quality estimates…' : 'Not enough data for a reliable index') : `${category.category} air quality`}</strong><p>{aqi == null ? (loading ? 'Fetching Open-Meteo CAMS model output.' : 'At least 3 valid pollutants, including PM2.5 or PM10, are needed.') : `Largest sub-index: ${current?.dominant ?? 'Unavailable'}`}</p></div>
        </div>
        <div className="gauge-track" aria-label={aqi == null ? 'AQI unavailable' : `AQI ${aqi}`}>
          <div className="gauge-gradient" /><div className="gauge-marker" style={{ left: `${aqi == null ? 0 : Math.min(aqi / 5, 100)}%`, visibility: aqi == null ? 'hidden' : 'visible' }} />
        </div>
        <div className="gauge-labels"><span>Good</span><span>Moderate</span><span>Poor</span><span>Severe</span></div>
        <div className="hero-foot"><span><ShieldCheck size={14} /> {stale ? 'Showing previous update · Open-Meteo CAMS' : current?.source ?? 'Open-Meteo CAMS model'}</span><span>{current?.timestamp ? `Updated ${formatModelTime(current.timestamp)}` : loading ? 'Fetching latest data…' : 'Time unavailable'}</span></div>
      </section>

      <section className="card map-card">
        <div className="section-card-heading"><div><div className="card-overline">YOUR LOCATION</div><h3>Air around you</h3></div><span className="map-label"><span /> Model grid</span></div>
        <AirMap location={location} aqi={aqi} color={category.color} />
        <div className="map-meta"><div><span className="map-dot" style={{ background: category.color }} />{category.category} <span>·</span> {aqi == null ? 'AQI unavailable' : `AQI ${aqi}`}</div><span>OpenStreetMap</span></div>
        <p className="map-disclaimer">One model-grid estimate at your selected coordinates. No monitoring stations are represented.</p>
      </section>
    </div>

    <section className="metrics-grid">
      <MetricCard title="PM2.5" reading={current?.pollutants.find((item) => item.label === 'PM2.5')?.value ?? null} unit="µg/m³" tone="green" />
      <MetricCard title="PM10" reading={current?.pollutants.find((item) => item.label === 'PM10')?.value ?? null} unit="µg/m³" tone="blue" />
      <MetricCard title="Weather" reading={data?.weather.temperature ?? null} unit="°C" tone="amber" icon={<Sun size={17} />} detail={data?.weather.description ?? 'Current conditions'} />
      <MetricCard title="Humidity" reading={data?.weather.humidity ?? null} unit="%" tone="teal" icon={<Droplets size={17} />} detail={data?.weather.windSpeed == null ? 'Relative humidity' : `Wind ${data.weather.windSpeed} km/h`} />
    </section>
    <section className="card pollutant-details">
      <div className="section-card-heading"><div><div className="card-overline">OTHER REPORTED POLLUTANTS</div><h3>More of what’s in the air</h3></div><span className="map-label">CAMS model estimate</span></div>
      <div className="other-pollutant-grid">
        {(current?.pollutants ?? []).filter((reading) => !['PM2.5', 'PM10'].includes(reading.label)).map((reading) => (
          <div className="other-pollutant" key={reading.label}><span>{reading.label}</span><strong>{reading.value == null ? 'Unavailable' : `${reading.value.toFixed(1)} ${reading.unit}`}</strong></div>
        ))}
        {!current?.pollutants.length && ['NO₂', 'O₃', 'SO₂', 'CO'].map((label) => <div className="other-pollutant" key={label}><span>{label}</span><strong>Unavailable</strong></div>)}
      </div>
    </section>

    <div className="section-title-row"><div><div className="eyebrow"><span className="eyebrow-line" /> A BETTER DAY STARTS HERE</div><h2>Today, made a little clearer.</h2></div><button className="text-button" onClick={() => onNavigate('Forecast')}>Explore forecast <ArrowUpRight size={15} /></button></div>
    <div className="overview-lower">
      <ForecastCard data={data} loading={loading} onNavigate={onNavigate} />
      <section className="card insight-card"><div className="insight-top"><div className="insight-icon"><Sparkles size={17} /></div><span>YOUR DAILY INSIGHT</span><span className="insight-tag">PERSONALIZED</span></div>
        {aqi == null ? <><h3>{loading ? 'Checking local estimates…' : 'We’re getting a clearer picture.'}</h3><p>Once enough air-quality readings are available, your activity plan will use the CPCB-style index and hourly forecast.</p></> :
          <><h3>{aqi <= 100 ? 'A little fresh air could feel good.' : 'Make room for a gentler day.'}</h3><p>Estimated AQI is <strong>{aqi} · {category.category}</strong>, driven by {current?.dominant ?? 'an unavailable pollutant'}. {aqi <= 100 ? 'Pair outdoor time with low-emission transport and quieter streets.' : 'Consider lighter activity, public transit or fewer car trips, and check the hourly forecast for a lower-exposure window.'}</p></>}
        <button className="insight-link" onClick={() => onNavigate('Daily planner')}>Build my daily plan <ArrowUpRight size={14} /></button>
      </section>
    </div>
    <div className="integrity-note"><ShieldCheck size={16} /><span><strong>Honest by design.</strong> AirCare estimates use Open-Meteo CAMS model data; official station observations are unavailable here. AQI is CPCB-style and is not an official CPCB reading.</span><button aria-label="AQI methodology information" onClick={() => onNavigate('Forecast')}><CircleHelp size={16} /></button></div>
  </>;
}

function MetricCard({ title, reading, unit, tone, icon, detail }: {
  title: string; reading: number | null; unit: string; tone: string; icon?: React.ReactNode; detail?: string;
}) {
  return <article className={`card metric-card ${tone}`}><div className="metric-head"><span>{title}</span><span className="metric-icon">{icon ?? <Activity size={17} />}</span></div><div className="metric-value">{reading == null ? '—' : reading.toFixed(title === 'Weather' || title === 'Humidity' ? 0 : 1)}<small>{reading == null ? 'Unavailable' : unit}</small></div><div className="metric-foot">{detail ?? (reading == null ? 'Not reported by model' : 'Model estimate')}</div></article>;
}

function ForecastCard({ data, loading, onNavigate }: { data: AirData | null; loading: boolean; onNavigate: (page: Page) => void }) {
  const points = data?.hourly.slice(0, 12) ?? [];
  return <section className="card mini-chart-card"><div className="section-card-heading"><div><div className="card-overline">UP NEXT · HOURLY</div><h3>Air quality trend</h3></div><button className="icon-btn" onClick={() => onNavigate('Forecast')} aria-label="Open full forecast"><ArrowUpRight size={17} /></button></div>
    {points.length ? <div className="mini-chart" role="img" aria-label="Hourly forecast AQI line chart. Missing data points are not shown as AQI estimates."><ResponsiveContainer width="100%" height="100%"><AreaChart data={points} margin={{ left: -22, right: 4, top: 10, bottom: 0 }}><defs><linearGradient id="miniAqi" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#399d79" stopOpacity={0.24} /><stop offset="95%" stopColor="#399d79" stopOpacity={0.01} /></linearGradient></defs><CartesianGrid stroke="#eaf0ec" vertical={false} /><XAxis dataKey="time" tickFormatter={shortTime} tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#8a9890' }} minTickGap={20} /><YAxis hide domain={[0, 'auto']} /><Tooltip labelFormatter={(value) => formatModelTime(String(value))} formatter={(value) => [`${value ?? 'Unavailable'}`, 'Estimated AQI']} /><Area dataKey="aqi" type="monotone" stroke="#429d7b" strokeWidth={2.2} fill="url(#miniAqi)" connectNulls={false} /></AreaChart></ResponsiveContainer></div> : <div className="chart-empty">{loading ? <><span className="small-spinner" /> Loading forecast…</> : 'Hourly forecast unavailable'}</div>}
    <div className="chart-legend"><span><i /> Estimated AQI</span><span>Forecast · model grid</span></div>
  </section>;
}

function Forecast({ data, loading }: { data: AirData | null; loading: boolean }) {
  const points = data?.hourly.slice(0, 24) ?? [];
  const best = points.filter((point) => point.aqi != null).sort((a, b) => (a.aqi ?? Infinity) - (b.aqi ?? Infinity))[0];
  const worst = points.filter((point) => point.aqi != null).sort((a, b) => (b.aqi ?? -Infinity) - (a.aqi ?? -Infinity))[0];
  return <>
    <div className="forecast-summary-grid">
      <div className="card forecast-callout"><div className="callout-icon"><Wind size={20} /></div><div><span className="card-overline">NEXT 24 HOURS</span><h3>{best ? `Lower estimate around ${formatModelTime(best.time)}` : loading ? 'Checking forecast window…' : 'Forecast window unavailable'}</h3><p>{best ? `Lowest calculated hourly AQI: ${best.aqi}. ${worst && worst.time !== best.time ? `Higher estimate around ${formatModelTime(worst.time)} (AQI ${worst.aqi}). ` : ''}Forecasts can shift; check again before heading out.` : loading ? 'Fetching hourly CAMS pollutant estimates.' : 'There are not enough pollutant values to calculate hourly AQI.'}</p></div></div>
      <div className="card forecast-limit"><ShieldCheck size={18} /><div><strong>Forecast, not a promise</strong><p>CAMS model-grid estimates can differ from street-level conditions and official station observations.</p></div></div>
    </div>
    <section className="card chart-panel"><div className="section-card-heading"><div><div className="card-overline">AIR QUALITY OUTLOOK</div><h3>Estimated AQI by hour</h3></div><span className="status-pill muted-pill">Next 24 hours</span></div>
      {points.length ? <div className="large-chart" role="img" aria-label="Estimated AQI by hour for the next 24 hours."><ResponsiveContainer width="100%" height="100%"><AreaChart data={points} margin={{ left: 0, right: 12, top: 12, bottom: 0 }}><defs><linearGradient id="aqiFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#399d79" stopOpacity={0.2} /><stop offset="96%" stopColor="#399d79" stopOpacity={0} /></linearGradient></defs><CartesianGrid stroke="#edf1ee" vertical={false} /><XAxis dataKey="time" tickFormatter={shortTime} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#8a9890' }} minTickGap={25} /><YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#8a9890' }} domain={[0, 'auto']} /><Tooltip labelFormatter={(value) => formatModelTime(String(value), true)} formatter={(value) => [`${value ?? 'Unavailable'}`, 'Estimated AQI']} /><Area dataKey="aqi" type="monotone" stroke="#429d7b" strokeWidth={2.5} fill="url(#aqiFill)" connectNulls={false} /></AreaChart></ResponsiveContainer></div> : <div className="chart-empty large-empty">{loading ? <><span className="small-spinner" /> Loading forecast…</> : 'No hourly AQI forecast is available.'}</div>}
      <div className="chart-legend"><span><i /> Estimated AQI</span><span>Model-based · CPCB-style sub-indices</span></div>
    </section>
    <section className="card pollutant-chart"><div className="section-card-heading"><div><div className="card-overline">PARTICULATE MATTER</div><h3>PM2.5 & PM10 trend</h3></div><span className="status-pill muted-pill">µg/m³</span></div>
      {points.length ? <div className="large-chart" role="img" aria-label="PM2.5 and PM10 hourly concentration forecast in micrograms per cubic meter."><ResponsiveContainer width="100%" height="100%"><AreaChart data={points} margin={{ left: 0, right: 12, top: 12, bottom: 0 }}><CartesianGrid stroke="#edf1ee" vertical={false} /><XAxis dataKey="time" tickFormatter={shortTime} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#8a9890' }} minTickGap={25} /><YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#8a9890' }} /><Tooltip labelFormatter={(value) => formatModelTime(String(value))} formatter={(value, name) => [`${value ?? 'Unavailable'} µg/m³`, name === 'pm25' ? 'PM2.5' : 'PM10']} /><Area dataKey="pm25" type="monotone" stroke="#3b9a78" fill="#3b9a78" fillOpacity={0.08} connectNulls={false} /><Area dataKey="pm10" type="monotone" stroke="#5d91c9" fill="#5d91c9" fillOpacity={0.08} connectNulls={false} /></AreaChart></ResponsiveContainer></div> : <div className="chart-empty large-empty">{loading ? <><span className="small-spinner" /> Loading particulate forecast…</> : 'Particulate forecast unavailable.'}</div>}
      <div className="chart-legend"><span><i /> PM2.5</span><span><i className="blue-dot" /> PM10</span><span>Forecast model output</span></div>
    </section>
  </>;
}

function Planner({ activity, setActivity, preferredHour, setPreferredHour, selected, toggle, plan, alternatives, loading, saving, authenticated, onSave, onCreateAccount }: {
  activity: ActivityType; setActivity: (value: ActivityType) => void; preferredHour: number; setPreferredHour: (value: number) => void;
  selected: Sensitivity[]; toggle: (value: Sensitivity) => void; plan: ReturnType<typeof buildRecommendations>;
  alternatives: ReturnType<typeof buildSustainableAlternatives>; loading: boolean; saving: boolean;
  authenticated: boolean; onSave: () => void; onCreateAccount: () => void;
}) {
  return <>
    <section className="planner-intro"><div className="planner-icon"><HeartPulse size={22} /></div><div><span className="card-overline">YOUR PERSONAL LOW-EMISSION PLAN</span><h2>Thoughtful, lower-emission steps for your day.</h2><p>{authenticated ? 'Save your activity and household preferences to your account.' : 'Explore freely; create an account to save preferences across devices.'}</p></div></section>
    <div className="planner-layout">
      <section className="card preference-card"><div className="section-card-heading"><div><div className="card-overline">MAKE IT YOURS</div><h3>What does today look like?</h3></div><span className="step-count">01 / 03</span></div>
        <label className="field-label">I’m planning to</label><div className="choice-row">{(['Exercise', 'Commute', 'Outdoor time'] as ActivityType[]).map((value) => <button key={value} className={`choice-chip${activity === value ? ' selected' : ''}`} onClick={() => setActivity(value)}>{value}</button>)}</div>
        <label htmlFor="preferred-hour" className="field-label">My preferred time <strong>{String(preferredHour).padStart(2, '0')}:00</strong></label><input id="preferred-hour" className="range-control" type="range" min="5" max="22" value={preferredHour} onChange={(event) => setPreferredHour(Number(event.target.value))} /><div className="range-labels"><span>5 am</span><span>10 am</span><span>3 pm</span><span>10 pm</span></div>
        <label className="field-label">Anyone in your household more sensitive to air pollution? <span className="optional">(optional)</span></label>
        <div className="sensitivity-list">{sensitivities.map((value) => <label key={value} className="check-option"><input type="checkbox" checked={selected.includes(value)} onChange={() => toggle(value)} /><span className="custom-check"><Check size={12} /></span><span>{value[0].toUpperCase() + value.slice(1)}</span></label>)}</div>
        <p className="privacy-caption"><ShieldCheck size={14} /> These preferences are used only to tailor this plan.</p>
        <button className="secondary-button save-preferences-button" disabled={saving} onClick={authenticated ? onSave : onCreateAccount}>{authenticated ? (saving ? 'Saving preferences…' : 'Save preferences to my account') : 'Create an account to save preferences'} <ArrowUpRight size={14} /></button>
      </section>
      <section className="planner-results"><div className="results-heading"><div><span className="card-overline">YOUR PLAN</span><h3>Today’s low-emission routine</h3></div><span className="status-pill muted-pill">{loading ? 'Updating' : 'Based on model data'}</span></div>
        {plan.map((item, index) => <article key={item.title} className={`card recommendation-card ${item.tone}`}><div className="rec-number">{String(index + 1).padStart(2, '0')}</div><div className="rec-body"><div className="rec-heading"><h4>{item.title}</h4><span className="rec-when"><Cloud size={13} />{item.when}</span></div><p>{item.action}</p><div className="rec-reason"><strong>Why</strong><span>{item.reason}</span></div><details className="rec-details"><summary>Data, effort & limitations <ChevronDown size={14} /></summary><div className="detail-grid"><div><strong>Data used</strong><span>{item.data}</span></div><div><strong>Effort / cost</strong><span>{item.effort} · {item.cost}</span></div><div><strong>Limitations</strong><span>{item.limitation}</span></div></div></details></div></article>)}
        <p className="medical-disclaimer"><ShieldCheck size={15} /> General information only—not medical advice. Follow local health advisories and your clinician’s guidance.</p>
      </section>
    </div>

    <section className="alternatives-section" aria-label="Sustainable alternatives">
      <div className="section-title-row">
        <div>
          <div className="eyebrow"><span className="eyebrow-line" /> SUSTAINABLE ALTERNATIVES</div>
          <h2>Lower-emission swaps for everyday habits.</h2>
        </div>
        <span className="status-pill muted-pill"><Leaf size={12} /> Cleaner habits</span>
      </div>
      <div className="alternatives-grid">
        {alternatives.map((item) => (
          <article key={item.title} className="card alternative-card">
            <div className="indoor-card-top">
              <span className="indoor-icon"><Leaf size={17} /></span>
              <span className="indoor-tag">{item.category}</span>
            </div>
            <h3>{item.title}</h3>
            <p>{item.action}</p>
            <div className="indoor-why"><strong>Why it helps</strong><span>{item.why}</span></div>
            <p className="alternative-tradeoff"><strong>Trade-off:</strong> {item.tradeoff}</p>
          </article>
        ))}
      </div>
    </section>
  </>;
}

function IndoorAir({ aqi, category }: { aqi: number | null; category: string }) {
  const advice = [
    {
      title: 'Cook with ventilation',
      body: 'Use a range hood that vents outdoors when available. Run it while cooking and afterward; prefer back burners when the hood captures them better.',
      why: 'Gas, wood, and high-heat frying release fine particles (PM2.5) and NO₂ directly indoors; exhausting them at the stove keeps pollutants from spreading through the home.',
      icon: Wind,
      tag: 'KITCHEN',
    },
    {
      title: 'Time your fresh air',
      body: 'Ventilate when outdoor air is cleaner. During an outdoor pollution episode, closing windows may help; balance this with indoor heat, moisture, and combustion safety.',
      why: 'Opening windows during cleaner hours flushes indoor CO₂ and cooking fumes without inviting peak outdoor smog inside.',
      icon: Cloud,
      tag: 'VENTILATION',
    },
    {
      title: 'Choose a right-sized HEPA cleaner',
      body: 'Affordable: a basic true-HEPA unit with enough clean-air delivery rate (CADR) for your room. Premium: consider a quieter, higher-CADR multi-speed model with replacement filters you can source; sensors are a convenience, not a guarantee.',
      why: 'Mechanical HEPA filtration physically traps airborne PM2.5 and dust without generating harmful chemical byproducts or ozone.',
      icon: Activity,
      tag: 'FILTRATION',
    },
    {
      title: 'Keep dust from taking flight',
      body: 'Use a damp cloth or a well-maintained vacuum with a high-efficiency filter. Avoid dry sweeping and fragrance-heavy sprays that can add particles or irritants.',
      why: 'Dry brooms kick settled particles back into breathing height, whereas damp wiping captures dust on the cloth.',
      icon: Sparkles,
      tag: 'CLEANING',
    },
    {
      title: 'Reduce smoke at its source',
      body: 'Avoid indoor smoking, incense, and burning. Never use an ozone generator; ozone can harm the lungs. Houseplants alone do not effectively clean room air.',
      why: 'Preventing smoke from forming indoors is far more effective than trying to filter it afterward, and avoiding ozone protects lung tissue from irritation.',
      icon: ShieldCheck,
      tag: 'SOURCES',
    },
  ];
  const ventilationContext = aqi == null
    ? 'Outdoor model AQI is currently unavailable for this location. Check local conditions before opening windows for cross-ventilation.'
    : aqi <= 100
      ? `Current model-estimated outdoor AQI is ${aqi} (${category}). Short window ventilation is generally reasonable, while still using exhaust fans during cooking.`
      : `Current model-estimated outdoor AQI is ${aqi} (${category}). Keep windows closed during peak pollution hours if comfortable, and rely on source control or HEPA filtration.`;
  return <>
    <section className="indoor-banner"><div className="indoor-banner-icon"><House size={24} /></div><div><span className="card-overline">A HEALTHIER HOME, ONE STEP AT A TIME</span><h2>Cleaner air starts with small changes.</h2><p>Practical guidance with why each step helps—no special equipment required for every step.</p></div></section>
    <div className="indoor-context"><Wind size={15} /><span>{ventilationContext}</span></div>
    <div className="indoor-grid">{advice.map(({ title, body, why, icon: Icon, tag }, index) => <article key={title} className="card indoor-card"><div className="indoor-card-top"><span className="indoor-icon"><Icon size={18} /></span><span className="indoor-tag">{tag}</span><span className="indoor-index">0{index + 1}</span></div><h3>{title}</h3><p>{body}</p><div className="indoor-why"><strong>Why it helps</strong><span>{why}</span></div></article>)}</div>
    <div className="indoor-note"><ShieldCheck size={18} /><p><strong>A note on purifiers</strong> A portable HEPA cleaner can reduce airborne particles in a room when correctly sized and maintained, but it does not remove every gas or pollutant. Avoid devices that intentionally produce ozone.</p></div>
  </>;
}

function Assistant({ messages, value, setValue, submit, loading, source, location, aqi, userInitial }: {
  messages: ChatMessage[]; value: string; setValue: (value: string) => void; submit: (event: React.FormEvent) => void;
  loading: boolean; source: 'gemini' | 'fallback' | null; location: Location; aqi: number | null; userInitial: string;
}) {
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);
  const pickPrompt = (prompt: string) => {
    setValue(prompt);
    inputRef.current?.focus();
  };
  const prompts = [
    'Is it a good time to go for a run?',
    'Explain today’s AQI in simple terms',
    'What are low-emission commute and home alternatives today?',
  ];
  return <section className="assistant-layout">
    <div className="card assistant-panel"><div className="assistant-header"><div className="assistant-avatar"><Bot size={21} /></div><div><h3>AirCare assistant</h3><span><span className="online-dot" /> Here to help with your air</span></div><span className="assistant-powered"><Sparkles size={13} /> Grounded answers</span></div>
      <div className="chat-context"><MapPin size={14} /><span>{location.name}</span><span>·</span><span>Estimated AQI {aqi ?? 'unavailable'}</span><span>·</span><span>Model estimate</span></div>
      <div className="chat-scroll">
        {!messages.length && <div className="welcome-chat"><div className="welcome-icon"><Sparkles size={18} /></div><h2>Hi there. Let’s make sense of your air.</h2><p>Ask a question and I’ll use your current location’s available data. I’m not a substitute for medical advice.</p><div className="suggestion-list">{prompts.map((prompt) => <button key={prompt} onClick={() => pickPrompt(prompt)}>{prompt}<ArrowUpRight size={14} /></button>)}</div></div>}
        {messages.map((message, index) => <div key={`${message.role}-${index}`} className={`message-row ${message.role}`}><div className="message-avatar">{message.role === 'assistant' ? <Bot size={15} /> : userInitial}</div><div className="message-content"><span className="message-author">{message.role === 'assistant' ? 'AirCare' : 'You'}</span><p>{message.text}</p></div></div>)}
        {loading && <div className="message-row assistant"><div className="message-avatar"><Bot size={15} /></div><div className="typing-indicator" aria-label="Generating response"><i /><i /><i /></div></div>}
        <div ref={endRef} />
      </div>
      <form className="chat-form" onSubmit={submit}><label htmlFor="chat-input" className="sr-only">Ask AirCare a question</label><input ref={inputRef} id="chat-input" value={value} onChange={(event) => setValue(event.target.value)} placeholder="Ask about your air…" maxLength={1000} /><button disabled={value.trim().length < 2 || loading} aria-label="Send message"><Send size={17} /></button></form>
      <div className="assistant-foot"><span>{source === 'fallback' ? 'Rule-based fallback · no AI key required' : source === 'gemini' ? 'Gemini · answers grounded in current data' : 'Your question is shared only with the assistant service.'}</span><span>Not medical advice</span></div>
    </div>
    <aside className="assistant-side"><div className="card ai-safety-card"><div className="safety-icon"><ShieldCheck size={17} /></div><h3>Helpful, with guardrails.</h3><p>AirCare uses available estimates—not diagnoses. When a reading is missing, we’ll say so rather than guess.</p><ul><li><Check size={13} /> Live location context only</li><li><Check size={13} /> No invented readings</li><li><Check size={13} /> Safe general guidance</li></ul></div><div className="card prompt-card"><span className="card-overline">TRY ASKING</span><button onClick={() => pickPrompt('What is causing poor air quality?')}>“What is driving the AQI here?” <ArrowUpRight size={14} /></button><button onClick={() => pickPrompt('When is the best time to be outdoors?')}>“When might be better to go out?” <ArrowUpRight size={14} /></button><button onClick={() => pickPrompt('How can I improve indoor air?')}>“How can I improve indoor air?” <ArrowUpRight size={14} /></button></div></aside>
  </section>;
}

function Reports({ reports, loading, submitting, onSubmit, notice, location, authenticated, onCreateAccount }: {
  reports: LocalReport[]; loading: boolean; submitting: boolean;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void; notice: string; location: Location;
  authenticated: boolean; onCreateAccount: () => void;
}) {
  return <>
    <div className="reports-layout">
      <section className="card report-form-card"><div className="section-card-heading"><div><div className="card-overline">COMMUNITY OBSERVATION</div><h3>Notice something in your neighborhood?</h3></div><div className="report-icon"><MapPin size={18} /></div></div>
        <p className="form-intro">{authenticated ? 'Record an observation privately in your account. Only you can access your reports.' : 'Record what you observed locally, or create an account to keep private reports across devices.'}</p>
        <form className="report-form" onSubmit={onSubmit}>
          <label htmlFor="report-type">What did you notice?</label><select id="report-type" name="type" required defaultValue=""><option value="" disabled>Select an observation</option><option>Construction dust</option><option>Vehicle smoke</option><option>Garbage burning</option><option>Industrial smoke</option><option>Other</option></select>
          <label htmlFor="report-description">Description <span className="optional">8–500 characters</span></label><textarea id="report-description" name="description" rows={4} minLength={8} maxLength={500} required placeholder="What did you observe? Avoid including personal information." />
          <label htmlFor="report-location">Approximate location <span className="optional">optional</span></label><input id="report-location" name="location" maxLength={120} placeholder={location.name} />
          {notice && <p className="form-notice" role="status">{notice}</p>}
          <button className="primary-button" type="submit" disabled={submitting}>{submitting ? <span className="small-spinner" /> : <Check size={15} />} {submitting ? 'Saving…' : 'Save privately'}</button>
        </form>
        <p className="privacy-caption"><ShieldCheck size={14} /> {authenticated ? 'Your account ID is used to apply private report access rules.' : 'Guest reports remain on this device only.'}</p>
        {!authenticated && <button className="secondary-button save-preferences-button" onClick={onCreateAccount}>Create an account for private reports <ArrowUpRight size={14} /></button>}
      </section>
      <section className="card reports-list-card"><div className="section-card-heading"><div><div className="card-overline">{authenticated ? 'PRIVATE ACCOUNT' : 'THIS DEVICE ONLY'}</div><h3>Your saved observations</h3></div><span className="status-pill muted-pill">{loading ? 'Loading…' : `${reports.length} saved`}</span></div>
        {loading ? <div className="empty-reports"><span className="small-spinner" /><p>Loading your observations…</p></div> : reports.length ? <div className="report-list">{reports.map((report) => <article key={report.id} className="report-item"><div className="report-type-icon"><Wind size={16} /></div><div><div className="report-item-heading"><strong>{report.type}</strong><time>{new Date(report.reportedAt).toLocaleString()}</time></div><p>{report.description}</p>{report.location && <span className="report-location"><MapPin size={12} />{report.location}</span>}</div></article>)}</div> : <div className="empty-reports"><div><MapPin size={22} /></div><h4>No observations yet</h4><p>{authenticated ? 'Anything you save will appear here privately in your account.' : 'Anything you save will appear here, only on this device.'}</p></div>}
      </section>
    </div>
    <div className="local-mode-note"><ShieldCheck size={16} /><span><strong>{authenticated ? 'Private reports:' : 'Guest mode:'}</strong> {authenticated ? 'Reports are stored in Supabase and protected by Row Level Security. They are never presented as verified sensor readings.' : 'Reports are stored in browser localStorage. Create an account to store reports privately in your Supabase profile.'}</span></div>
  </>;
}

function shortTime(value: string) {
  return formatModelTime(value).replace(/:\d{2}/, '');
}
