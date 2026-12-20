import React, { Component, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { useStudioStore } from './stores/studioStore';
import { OverviewPage } from './pages/OverviewPage';
import { UploadStudioPage } from './pages/UploadStudioPage';
import { DistrictExtractorPage } from './pages/DistrictExtractorPage';
import { Twin3DStudioPage } from './pages/Twin3DStudioPage';
import { RealityIngestionPage } from './pages/RealityIngestionPage';
import { InfrastructureGraphPage } from './pages/InfrastructureGraphPage';
import { CascadeLabPage } from './pages/CascadeLabPage';
import { AIPredictionPage } from './pages/AIPredictionPage';
import { OptimizerPage } from './pages/OptimizerPage';
import { ImpactUncertaintyPage } from './pages/ImpactUncertaintyPage';
import RemoteControlPage from './pages/RemoteControlPage';

class StudioErrorBoundary extends Component<{ children: React.ReactNode }, { hasError: boolean; message: string }> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Unexpected UI error' };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen ct-bg-dark flex items-center justify-center p-6">
          <div className="ct-card p-6 max-w-md text-center space-y-3">
            <div className="font-display text-base text-rose-400">CASCADETWIN Studio Recovery</div>
            <p className="text-xs opacity-80">{this.state.message}</p>
            <button type="button" onClick={() => window.location.reload()} className="ct-btn-primary px-4 py-2 text-xs">
              Reload Studio
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function App() {
  const bootstrap = useStudioStore((s) => s.bootstrap);
  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  return (
    <StudioErrorBoundary>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<Navigate to="/overview" replace />} />
            <Route path="/overview" element={<OverviewPage />} />
            <Route path="/upload-studio" element={<UploadStudioPage />} />
            <Route path="/twin" element={<Twin3DStudioPage />} />
            <Route path="/districts" element={<DistrictExtractorPage />} />
            <Route path="/datasets" element={<RealityIngestionPage />} />
            <Route path="/graph" element={<InfrastructureGraphPage />} />
            <Route path="/cascade" element={<CascadeLabPage />} />
            <Route path="/ai" element={<AIPredictionPage />} />
            <Route path="/optimize" element={<OptimizerPage />} />
            <Route path="/counterfactual" element={<Navigate to="/optimize" replace />} />
            <Route path="/impact" element={<ImpactUncertaintyPage />} />
            <Route path="*" element={<Navigate to="/overview" replace />} />
          </Route>
          <Route path="/remote/:sessionId" element={<RemoteControlPage />} />
          <Route path="/remote" element={<RemoteControlPage />} />
        </Routes>
      </BrowserRouter>
    </StudioErrorBoundary>
  );
}

export default App;
