import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { SidebarProvider } from './context/SidebarContext';
import { AcademicTermProvider } from './context/AcademicTermContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { Login } from './pages/Login';
import { Dashboard } from './pages/Dashboard';
import { TeacherAccounts } from './pages/TeacherAccounts';
import { QuestionBank } from './pages/QuestionBank';
import { Categories } from './pages/Categories';
import { SystemLogs } from './pages/SystemLogs';
import { Reports } from './pages/Reports';
import { ClassesAndStudents } from './pages/ClassesAndStudents';
import { ExamsAndShuffle } from './pages/ExamsAndShuffle';
import { GradingHistory } from './pages/GradingHistory';
import { OmrTemplates } from './pages/OmrTemplates';
import { SupportCenter } from './pages/SupportCenter';
import { GlobalDataManager } from './pages/GlobalDataManager';
import { AdminStatistics } from './pages/AdminStatistics';
import { QuickGrading } from './pages/QuickGrading';
import { OmrSheetLibrary } from './pages/OmrSheetLibrary';
import { StudentGradebook } from './pages/StudentGradebook';
import { TeacherSupport } from './pages/TeacherSupport';
import { TeacherQuotaProfile } from './pages/TeacherQuotaProfile';
import { NotFound } from './pages/NotFound';

export const App = () => {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AcademicTermProvider>
          <SidebarProvider>
          <Routes>
            {/* Public routes */}
            <Route path="/login" element={<Login />} />

            {/* Protected Admin routes */}
            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <Dashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/tai-khoan"
              element={
                <ProtectedRoute requiredRole="QUAN_TRI">
                  <TeacherAccounts />
                </ProtectedRoute>
              }
            />
            <Route
              path="/ngan-hang"
              element={
                <ProtectedRoute requiredRole="GIAO_VIEN">
                  <QuestionBank />
                </ProtectedRoute>
              }
            />
            <Route
              path="/de-thi"
              element={
                <ProtectedRoute requiredRole="GIAO_VIEN">
                  <ExamsAndShuffle />
                </ProtectedRoute>
              }
            />
            <Route
              path="/lich-su-cham"
              element={
                <ProtectedRoute requiredRole="GIAO_VIEN">
                  <GradingHistory />
                </ProtectedRoute>
              }
            />
            <Route
              path="/cham-bai"
              element={
                <ProtectedRoute requiredRole="GIAO_VIEN">
                  <QuickGrading />
                </ProtectedRoute>
              }
            />
            <Route
              path="/in-phieu-omr"
              element={
                <ProtectedRoute requiredRole="GIAO_VIEN">
                  <OmrSheetLibrary />
                </ProtectedRoute>
              }
            />
            <Route
              path="/so-diem"
              element={
                <ProtectedRoute requiredRole="GIAO_VIEN">
                  <StudentGradebook />
                </ProtectedRoute>
              }
            />
            <Route
              path="/ho-tro"
              element={
                <ProtectedRoute requiredRole="GIAO_VIEN">
                  <TeacherSupport />
                </ProtectedRoute>
              }
            />
            <Route
              path="/han-muc"
              element={
                <ProtectedRoute requiredRole="GIAO_VIEN">
                  <TeacherQuotaProfile />
                </ProtectedRoute>
              }
            />
            <Route
              path="/danh-muc"
              element={
                <ProtectedRoute requiredRole="QUAN_TRI">
                  <Categories />
                </ProtectedRoute>
              }
            />
            <Route
              path="/lop-hoc"
              element={
                <ProtectedRoute requiredRole="GIAO_VIEN">
                  <ClassesAndStudents />
                </ProtectedRoute>
              }
            />
            <Route
              path="/bao-cao"
              element={
                <ProtectedRoute requiredRole="GIAO_VIEN">
                  <Reports />
                </ProtectedRoute>
              }
            />
            <Route
              path="/mau-phieu-omr"
              element={
                <ProtectedRoute requiredRole="QUAN_TRI">
                  <OmrTemplates />
                </ProtectedRoute>
              }
            />
            <Route
              path="/thong-bao-ho-tro"
              element={
                <ProtectedRoute requiredRole="QUAN_TRI">
                  <SupportCenter />
                </ProtectedRoute>
              }
            />
            <Route
              path="/du-lieu-he-thong"
              element={
                <ProtectedRoute requiredRole="QUAN_TRI">
                  <GlobalDataManager />
                </ProtectedRoute>
              }
            />
            <Route
              path="/nhat-ky"
              element={
                <ProtectedRoute requiredRole="QUAN_TRI">
                  <SystemLogs />
                </ProtectedRoute>
              }
            />
            <Route
              path="/thong-ke/nguoi-dung"
              element={
                <ProtectedRoute requiredRole="QUAN_TRI">
                  <AdminStatistics section="nguoi-dung" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/thong-ke/cham-omr"
              element={
                <ProtectedRoute requiredRole="QUAN_TRI">
                  <AdminStatistics section="cham-omr" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/thong-ke/quota-luu-tru"
              element={
                <ProtectedRoute requiredRole="QUAN_TRI">
                  <AdminStatistics section="quota-luu-tru" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/thong-ke/noi-dung"
              element={
                <ProtectedRoute requiredRole="QUAN_TRI">
                  <AdminStatistics section="noi-dung" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/thong-ke/an-ninh"
              element={
                <ProtectedRoute requiredRole="QUAN_TRI">
                  <AdminStatistics section="an-ninh" />
                </ProtectedRoute>
              }
            />

            {/* 404 Route */}
            <Route path="*" element={<NotFound />} />
          </Routes>
          </SidebarProvider>
        </AcademicTermProvider>
      </AuthProvider>
    </BrowserRouter>
  );
};

export default App;
