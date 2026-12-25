import { Component, Suspense, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ShieldAlert } from 'lucide-react';
import { SYSTEM_APPS } from '../systems/registry';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class SystemErrorBoundary extends Component<{ children: ReactNode; slug: string }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : 'Unexpected render error',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="min-h-screen bg-[#090A0C] px-6 pt-28 text-[#F2F3F0]">
          <div className="mx-auto max-w-2xl border border-[#D44B4B]/40 bg-[#0E1014] p-8">
            <div className="flex items-center gap-3 font-mono text-xs text-[#E57373] uppercase">
              <ShieldAlert className="h-4 w-4" />
              <span>SYSTEM RUNTIME FAULT // {this.props.slug}</span>
            </div>
            <p className="mt-4 font-mono text-sm text-white/75">{this.state.message}</p>
            <Link
              to="/systems"
              className="mt-6 inline-flex items-center gap-2 border border-white/20 px-4 py-2 font-mono text-xs uppercase hover:bg-white/[0.06]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Return to Systems</span>
            </Link>
          </div>
        </main>
      );
    }
    return this.props.children;
  }
}

export function SystemRouterPage() {
  const { slug } = useParams<{ slug: string }>();
  const AppComponent = slug ? SYSTEM_APPS[slug] : undefined;

  if (!slug || !AppComponent) {
    return (
      <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center bg-[#090A0C] px-6 pt-20 text-[#F2F3F0]">
        <p className="font-mono text-xs tracking-[0.16em] text-white/45 uppercase">
          404 // SYSTEM NOT FOUND
        </p>
        <h1 className="mt-3 text-4xl font-semibold tracking-[-0.03em]">
          Unknown operational module.
        </h1>
        <Link
          to="/systems"
          className="mt-6 inline-flex w-fit items-center gap-2 border border-white/25 px-4 py-2 font-mono text-xs text-[#F2F3F0] uppercase hover:bg-white/[0.06]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Browse All 25 Systems</span>
        </Link>
      </main>
    );
  }

  return (
    <SystemErrorBoundary key={slug} slug={slug}>
      <Suspense
        fallback={
          <main className="flex min-h-screen items-center justify-center bg-[#090A0C] pt-16 font-mono text-xs tracking-[0.18em] text-white/45 uppercase">
            LOADING MODULE // {slug}
          </main>
        }
      >
        <AppComponent />
      </Suspense>
    </SystemErrorBoundary>
  );
}
