import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  ArrowRight,
  Clock,
  HeartPulse,
  LayoutGrid,
  Radio,
  Search,
  Siren,
  Star,
  Stethoscope,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiClient } from '../api/client';

function getSpecialtyIcon(specialty: string): typeof LayoutGrid {
  const lower = specialty.toLowerCase();
  if (lower === 'all') return LayoutGrid;
  if (lower.includes('cardio')) return HeartPulse;
  if (lower.includes('emerg')) return Siren;
  if (lower.includes('ortho') || lower.includes('surg')) return Activity;
  return Stethoscope;
}

function getSavedBookingToken(): string | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    const token =
      window.localStorage.getItem('clinicqueue_last_token') ??
      window.localStorage.getItem('clinicqueue_last_booking_token') ??
      window.localStorage.getItem('clinicqueue_booking_token');
    return token && token.trim().length > 0 ? token.trim() : null;
  } catch {
    return null;
  }
}

export function PatientHomePage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSpecialty, setSelectedSpecialty] = useState<string>('ALL');

  const activeBookingToken = useMemo(() => getSavedBookingToken(), []);

  const {
    data: doctors = [],
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['doctors'],
    queryFn: () => apiClient.getDoctors(),
  });

  const specialtyTiles = useMemo(() => {
    const seen = new Set<string>();
    const uniqueSpecialties: string[] = [];
    for (const doc of doctors) {
      const spec = doc.specialty.trim();
      if (spec && !seen.has(spec)) {
        seen.add(spec);
        uniqueSpecialties.push(spec);
      }
    }
    return [
      { id: 'ALL', label: 'All', icon: LayoutGrid },
      ...uniqueSpecialties.map((spec) => ({
        id: spec,
        label: spec,
        icon: getSpecialtyIcon(spec),
      })),
    ];
  }, [doctors]);

  const filteredDoctors = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return doctors.filter((doctor) => {
      if (
        selectedSpecialty !== 'ALL' &&
        doctor.specialty.toLowerCase() !== selectedSpecialty.toLowerCase()
      ) {
        return false;
      }
      if (!query) return true;
      return (
        doctor.fullName.toLowerCase().includes(query) ||
        doctor.specialty.toLowerCase().includes(query) ||
        doctor.clinicLocation.toLowerCase().includes(query)
      );
    });
  }, [doctors, searchQuery, selectedSpecialty]);

  return (
    <div className="space-y-6">
      {/* Greeting header */}
      <section className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wider text-muted">
            Outpatient Clinic
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-ink">
            Hello, Patient
          </h1>
        </div>

        {activeBookingToken && (
          <Link
            to={`/track/${encodeURIComponent(activeBookingToken)}`}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-2xl bg-soft-blue px-3.5 py-2 text-xs font-semibold text-primary hover:bg-indigo-100 transition-colors shrink-0"
          >
            <Radio className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Track Active Booking</span>
          </Link>
        )}
      </section>

      {/* Search input pill */}
      <section aria-label="Search Doctors">
        <label className="relative flex items-center">
          <Search
            className="pointer-events-none absolute left-4 h-4 w-4 text-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Search doctor or specialty..."
            aria-label="Search doctors by name or specialty"
            className="w-full min-h-[44px] rounded-full bg-white pl-11 pr-4 py-2.5 text-base text-ink placeholder:text-muted shadow-card border border-slate-100 focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
        </label>
      </section>

      {/* Services section */}
      <section aria-labelledby="services-heading" className="space-y-3">
        <h2 id="services-heading" className="text-base font-bold text-ink">
          Services
        </h2>

        <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar scroll-smooth snap-x pb-1">
          {specialtyTiles.map((tile) => {
            const Icon = tile.icon;
            const isSelected = selectedSpecialty === tile.id;
            return (
              <button
                key={tile.id}
                type="button"
                onClick={() => setSelectedSpecialty(tile.id)}
                aria-pressed={isSelected}
                className={`min-h-[80px] min-w-[96px] shrink-0 snap-start flex flex-col items-center justify-center gap-2 rounded-2xl bg-primary px-3 py-3 text-white transition-all cursor-pointer ${
                  isSelected
                    ? 'shadow-banner ring-2 ring-primary ring-offset-2 ring-offset-surface'
                    : 'opacity-90 hover:opacity-100 hover:bg-primary-hover'
                }`}
              >
                <Icon className="h-5 w-5 text-white shrink-0" aria-hidden="true" />
                <span className="text-xs font-semibold text-white text-center leading-tight whitespace-nowrap">
                  {tile.label}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Top Doctors list */}
      <section aria-labelledby="top-doctors-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="top-doctors-heading" className="text-base font-bold text-ink">
            Top Doctors
          </h2>
          {!isLoading && !isError && (
            <span className="text-xs font-medium text-muted">
              {filteredDoctors.length}{' '}
              {filteredDoctors.length === 1 ? 'specialist' : 'specialists'}
            </span>
          )}
        </div>

        {isLoading && (
          <div className="space-y-3" aria-label="Loading doctors">
            {[1, 2].map((skeleton) => (
              <div
                key={skeleton}
                className="h-24 rounded-3xl bg-white p-4 shadow-card animate-pulse"
              />
            ))}
          </div>
        )}

        {isError && (
          <div className="rounded-3xl bg-white p-5 shadow-card border border-slate-100 text-center space-y-3">
            <p className="text-sm text-muted">
              Unable to load doctors right now.
            </p>
            <button
              type="button"
              onClick={() => void refetch()}
              className="min-h-[44px] inline-flex items-center justify-center rounded-xl bg-primary hover:bg-primary-hover px-4 text-sm font-semibold text-white transition-colors cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {!isLoading && !isError && filteredDoctors.length === 0 && (
          <div className="rounded-3xl bg-white p-5 shadow-card border border-slate-100 text-center space-y-3">
            <p className="text-sm text-muted">
              No doctors match your search or selected service.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedSpecialty('ALL');
              }}
              className="min-h-[44px] inline-flex items-center justify-center rounded-xl bg-soft-blue px-4 text-sm font-semibold text-primary hover:bg-indigo-100 transition-colors cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        )}

        {!isLoading && !isError && filteredDoctors.length > 0 && (
          <div className="space-y-3">
            {filteredDoctors.map((doctor) => (
              <article
                key={doctor.id}
                className="rounded-3xl bg-white p-4 shadow-card border border-slate-100/80 flex items-center gap-3.5"
              >
                <img
                  src={doctor.avatarUrl}
                  alt={doctor.fullName}
                  className="h-16 w-16 rounded-2xl object-cover bg-soft-blue shrink-0"
                />

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-ink truncate">
                      {doctor.fullName}
                    </h3>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-ink shrink-0">
                      <Star
                        className="h-3.5 w-3.5 text-amber-alert fill-amber-alert"
                        aria-hidden="true"
                      />
                      <span>{Number(doctor.rating).toFixed(1)}</span>
                    </span>
                  </div>

                  <p className="text-xs text-muted truncate">
                    {doctor.specialty}
                  </p>

                  <div className="flex items-center gap-1.5 text-xs text-muted pt-0.5">
                    <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{doctor.hoursLabel}</span>
                  </div>
                </div>

                <Link
                  to={`/doctors/${encodeURIComponent(doctor.id)}`}
                  aria-label={`View profile and book ${doctor.fullName}`}
                  className="h-11 w-11 min-h-[44px] min-w-[44px] shrink-0 rounded-xl bg-ink hover:bg-slate-800 text-white flex items-center justify-center transition-colors"
                >
                  <ArrowRight className="h-4 w-4 text-white" aria-hidden="true" />
                </Link>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default PatientHomePage;
