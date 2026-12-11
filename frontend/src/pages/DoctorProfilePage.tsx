import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  Award,
  Clock,
  MapPin,
  MessageSquare,
  Star,
  Users,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { apiClient } from '../api/client';

export function DoctorProfilePage() {
  const { doctorId } = useParams<{ doctorId: string }>();

  const {
    data: doctors = [],
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['doctors'],
    queryFn: () => apiClient.getDoctors(),
  });

  const doctor = doctors.find((item) => item.id === doctorId);

  return (
    <div className="space-y-5">
      {/* Top header */}
      <header className="flex items-center justify-between gap-3">
        <Link
          to="/"
          aria-label="Back to doctors"
          className="h-11 w-11 min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-2xl bg-white text-ink shadow-card border border-slate-100 hover:bg-slate-50 transition-colors"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        </Link>
        <h1 className="text-base font-bold text-ink">Doctor</h1>
        <span className="h-11 w-11 shrink-0" aria-hidden="true" />
      </header>

      {isLoading && (
        <div className="space-y-4" aria-label="Loading doctor profile">
          <div className="h-64 rounded-3xl bg-white shadow-card animate-pulse" />
          <div className="h-24 rounded-3xl bg-white shadow-card animate-pulse" />
        </div>
      )}

      {isError && (
        <div className="rounded-3xl bg-white p-6 shadow-card border border-slate-100 text-center space-y-3">
          <p className="text-sm text-muted">
            Could not load this doctor&apos;s profile.
          </p>
          <button
            type="button"
            onClick={() => void refetch()}
            className="min-h-[44px] rounded-xl bg-primary hover:bg-primary-hover px-4 text-sm font-semibold text-white transition-colors cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {!isLoading && !isError && !doctor && (
        <div className="rounded-3xl bg-white p-6 shadow-card border border-slate-100 text-center space-y-3">
          <p className="text-sm font-semibold text-ink">Doctor not found</p>
          <p className="text-xs text-muted">
            The requested doctor profile does not exist or is unavailable.
          </p>
          <Link
            to="/"
            className="min-h-[44px] inline-flex items-center justify-center rounded-xl bg-primary hover:bg-primary-hover px-4 text-sm font-semibold text-white transition-colors"
          >
            Return Home
          </Link>
        </div>
      )}

      {!isLoading && !isError && doctor && (
        <>
          {/* Large rounded doctor hero card */}
          <section className="rounded-3xl bg-white p-4 shadow-card border border-slate-100/80 space-y-4">
            <div className="overflow-hidden rounded-2xl bg-soft-blue">
              <img
                src={doctor.avatarUrl}
                alt={doctor.fullName}
                className="h-56 w-full object-cover"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="text-xl font-bold text-ink truncate">
                    {doctor.fullName}
                  </h2>
                  <p className="text-sm font-medium text-muted truncate">
                    {doctor.specialty}
                  </p>
                </div>

                <div className="inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-1 text-xs font-semibold text-ink shrink-0 border border-slate-100">
                  <Star
                    className="h-3.5 w-3.5 text-amber-alert fill-amber-alert"
                    aria-hidden="true"
                  />
                  <span>{Number(doctor.rating).toFixed(1)}</span>
                  <span className="text-muted font-normal">
                    ({doctor.reviewCount})
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs text-muted">
                <span className="inline-flex items-center gap-1 min-w-0">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                  <span className="truncate">{doctor.clinicLocation}</span>
                </span>
                <span className="inline-flex items-center gap-1 shrink-0">
                  <Clock className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                  <span>{doctor.hoursLabel}</span>
                </span>
              </div>
            </div>
          </section>

          {/* 4-column metric strip */}
          <section
            aria-label="Doctor Metrics"
            className="rounded-3xl bg-white p-4 shadow-card border border-slate-100/80"
          >
            <div className="grid grid-cols-4 gap-2 text-center">
              <div className="flex flex-col items-center gap-1.5">
                <span className="h-12 w-12 rounded-full bg-soft-blue text-primary flex items-center justify-center shrink-0">
                  <Users className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="text-sm font-bold text-ink leading-tight">
                  {doctor.patientCountLabel}
                </span>
                <span className="text-[11px] font-medium text-muted">
                  Patients
                </span>
              </div>

              <div className="flex flex-col items-center gap-1.5">
                <span className="h-12 w-12 rounded-full bg-soft-blue text-primary flex items-center justify-center shrink-0">
                  <Award className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="text-sm font-bold text-ink leading-tight">
                  {doctor.yearsExperience}+
                </span>
                <span className="text-[11px] font-medium text-muted">
                  Years
                </span>
              </div>

              <div className="flex flex-col items-center gap-1.5">
                <span className="h-12 w-12 rounded-full bg-soft-blue text-primary flex items-center justify-center shrink-0">
                  <Star className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="text-sm font-bold text-ink leading-tight">
                  {Number(doctor.rating).toFixed(1)}
                </span>
                <span className="text-[11px] font-medium text-muted">
                  Rating
                </span>
              </div>

              <div className="flex flex-col items-center gap-1.5">
                <span className="h-12 w-12 rounded-full bg-soft-blue text-primary flex items-center justify-center shrink-0">
                  <MessageSquare className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="text-sm font-bold text-ink leading-tight">
                  {doctor.reviewCount}+
                </span>
                <span className="text-[11px] font-medium text-muted">
                  Reviews
                </span>
              </div>
            </div>
          </section>

          {/* About Me section */}
          <section
            aria-labelledby="about-me-heading"
            className="rounded-3xl bg-white p-5 shadow-card border border-slate-100/80 space-y-2"
          >
            <h3 id="about-me-heading" className="text-base font-bold text-ink">
              About Me
            </h3>
            <p className="text-sm leading-relaxed text-muted">{doctor.about}</p>
          </section>

          {/* Book Appointment CTA */}
          <Link
            to={`/book/${encodeURIComponent(doctor.id)}`}
            className="w-full h-[52px] min-h-[52px] rounded-full bg-primary hover:bg-primary-hover text-white text-sm font-semibold shadow-banner flex items-center justify-center transition-colors"
          >
            Book Appointment
          </Link>
        </>
      )}
    </div>
  );
}

export default DoctorProfilePage;
