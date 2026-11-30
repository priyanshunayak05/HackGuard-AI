import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './components/common/Toast';
import ProtectedRoute from './routes/ProtectedRoute';

// Layouts
import AdminLayout from './components/layout/AdminLayout';
import ParticipantLayout from './components/layout/ParticipantLayout';

// Public Pages
import LandingPage from './pages/public/LandingPage';
import DiscoverPage from './pages/public/DiscoverPage';
import HackathonDetailPage from './pages/public/HackathonDetailPage';
import LoginPage from './pages/public/LoginPage';
import RegisterPage from './pages/public/RegisterPage';

// Admin Pages
import AdminDashboard from './pages/admin/AdminDashboard';
import AdminHackathons from './pages/admin/AdminHackathons';
import CreateHackathonPage from './pages/admin/CreateHackathonPage';
import EditHackathonPage from './pages/admin/EditHackathonPage';
import AdminHackathonDetail from './pages/admin/AdminHackathonDetail';
import AdminParticipants from './pages/admin/AdminParticipants';
import AdminTeams from './pages/admin/AdminTeams';
import AdminEvaluationCriteria from './pages/admin/AdminEvaluationCriteria';
import AdminSubmissions from './pages/admin/AdminSubmissions';
import AdminPlagiarismReview from './pages/admin/AdminPlagiarismReview';
import AdminLeaderboard from './pages/admin/AdminLeaderboard';
import AIToolsPage from './pages/shared/AIToolsPage';

// Participant Pages
import ParticipantWorkspace from './pages/participant/ParticipantWorkspace';
import ParticipantDiscover from './pages/participant/ParticipantDiscover';
import ParticipantTeam from './pages/participant/ParticipantTeam';
import CreateTeamPage from './pages/participant/CreateTeamPage';
import MyHackathonsPage from './pages/participant/MyHackathonsPage';
import ParticipantSubmissions from './pages/participant/ParticipantSubmissions';
import ParticipantResults from './pages/participant/ParticipantResults';
import ParticipantLeaderboard from './pages/participant/ParticipantLeaderboard';
import ParticipantProfile from './pages/participant/ParticipantProfile';

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <Router future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <Routes>
            {/* Public Routes */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/discover" element={<DiscoverPage />} />
            <Route path="/hackathons/:id" element={<HackathonDetailPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />

            {/* Admin Workspace */}
            <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
              <Route path="/admin" element={<AdminLayout />}>
                <Route index element={<AdminDashboard />} />
                <Route path="hackathons" element={<AdminHackathons />} />
                <Route path="hackathons/create" element={<CreateHackathonPage />} />
                <Route path="hackathons/:id/edit" element={<EditHackathonPage />} />
                <Route path="hackathons/:id" element={<AdminHackathonDetail />} />
                <Route path="participants" element={<AdminParticipants />} />
                <Route path="teams" element={<AdminTeams />} />
                <Route path="criteria" element={<AdminEvaluationCriteria />} />
                <Route path="submissions" element={<AdminSubmissions />} />
                <Route path="plagiarism" element={<AdminPlagiarismReview />} />
                <Route path="leaderboard" element={<AdminLeaderboard />} />
                <Route path="ai-tools" element={<AIToolsPage />} />
              </Route>
            </Route>

            {/* Participant Workspace */}
            <Route element={<ProtectedRoute allowedRoles={['participant']} />}>
              <Route path="/participant" element={<ParticipantLayout />}>
                <Route index element={<ParticipantWorkspace />} />
                <Route path="discover" element={<ParticipantDiscover />} />
                <Route path="discover/:id" element={<HackathonDetailPage embedded />} />
                <Route path="teams" element={<ParticipantTeam />} />
                <Route path="teams/create" element={<CreateTeamPage />} />
                <Route path="invitations" element={<Navigate to="/participant/teams" replace />} />
                <Route path="hackathons" element={<MyHackathonsPage />} />
                <Route path="submissions" element={<ParticipantSubmissions />} />
                <Route path="results" element={<ParticipantResults />} />
                <Route path="leaderboard" element={<ParticipantLeaderboard />} />
                <Route path="profile" element={<ParticipantProfile />} />
                <Route path="ai-tools" element={<AIToolsPage />} />
              </Route>
            </Route>

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Router>
      </ToastProvider>
    </AuthProvider>
  );
}
